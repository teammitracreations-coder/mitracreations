/**
 * Vercel Serverless Function: /api/send-sms
 * Sends payment confirmation SMS via Fast2SMS (supports both Indian DLT route and Quick SMS route)
 * to both the customer's 10-digit Indian mobile and the Mitra Creations business number.
 */

import { computeOrderTotals } from "./_pricing.mjs";
import { handleOptions, jsonResponse, parseJsonBody } from "./_utils.mjs";

const FAST2SMS_ENDPOINT = "https://www.fast2sms.com/dev/bulkV2";
const DEFAULT_BUSINESS_MOBILE = "7823088724";

/**
 * Extracts a 10-digit Indian mobile number for Fast2SMS.
 */
export function normalizeIndiaTenDigit(raw) {
  const digits = String(raw || "").replace(/[^0-9]/g, "");
  if (digits.length === 10) {
    return digits;
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  return "";
}

function buildFast2SmsPayload({ order, totals, numbers }) {
  const senderId = process.env.FAST2SMS_SENDER_ID;
  const templateId = process.env.FAST2SMS_TEMPLATE_ID;
  const requestedRoute = (process.env.FAST2SMS_ROUTE || "").toLowerCase();
  const useDlt = requestedRoute === "dlt" || (requestedRoute !== "q" && senderId && templateId);

  if (useDlt) {
    if (!senderId || !templateId) {
      return { error: "FAST2SMS_SENDER_ID and FAST2SMS_TEMPLATE_ID are required for DLT route" };
    }
    const cleanName = String(order.name || "Customer").replace(/\|/g, " ").trim().slice(0, 30);
    return {
      payload: {
        route: "dlt",
        sender_id: senderId,
        message: String(templateId),
        variables_values: `${cleanName}|${order.orderId}|Rs.${totals.totalAmount}`,
        numbers
      }
    };
  }

  if (process.env.FAST2SMS_ALLOW_QUICK_SMS !== "true") {
    return {
      disabledQuickSms: true,
      error: "Quick SMS (route q) is disabled to prevent ₹7/SMS charges."
    };
  }

  return {
    payload: {
      route: "q",
      message: `Namaskar ${String(order.name || "Customer").slice(0, 30)}, your payment of Rs.${totals.totalAmount} for Mitra Creations order ${order.orderId} is received. Thank you!`,
      numbers
    }
  };
}

export function OPTIONS() {
  return handleOptions();
}

export async function POST(request) {
  const apiKey = process.env.FAST2SMS_API_KEY;
  if (!apiKey) {
    return jsonResponse({
      sent: false,
      configured: false,
      reason: "MISSING_SMS_CONFIG",
      message: "Fast2SMS API key is not configured yet."
    });
  }

  const body = await parseJsonBody(request);
  const order = body && (body.order || body);
  if (!order || typeof order !== "object" || !order.orderId) {
    return jsonResponse({ error: "Invalid order payload" }, 400);
  }

  const customerMobile = normalizeIndiaTenDigit(order.phone);
  if (!customerMobile) {
    return jsonResponse({ error: "Valid 10-digit customer mobile number is required" }, 400);
  }

  const totals = computeOrderTotals({
    shivsmaranQty: order.shivsmaranQty,
    shambhusmaranQty: order.shambhusmaranQty,
    comboQty: order.comboQty,
    couponCode: order.appliedCoupon !== "None" ? order.appliedCoupon : "",
    state: order.state
  });
  if (totals.totalItems <= 0) {
    return jsonResponse({ error: "Order must contain at least 1 item" }, 400);
  }

  const businessMobile = normalizeIndiaTenDigit(
    process.env.BUSINESS_SMS_NUMBER || DEFAULT_BUSINESS_MOBILE
  );
  const recipients = Array.from(new Set([customerMobile, businessMobile].filter(Boolean)));
  const { payload, disabledQuickSms, error: buildError } = buildFast2SmsPayload({
    order,
    totals,
    numbers: recipients.join(",")
  });

  if (disabledQuickSms) {
    return jsonResponse({
      sent: false,
      configured: false,
      reason: "QUICK_SMS_DISABLED",
      message: buildError
    });
  }

  if (buildError) {
    return jsonResponse({ sent: false, configured: false, error: buildError }, 400);
  }

  try {
    const resp = await fetch(FAST2SMS_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(payload)
    });

    const data = await resp.json().catch(() => ({}));
    const ok = resp.ok && data.return === true;
    return jsonResponse(
      {
        sent: ok,
        configured: true,
        route: payload.route,
        recipients,
        requestId: data.request_id || null,
        providerMessage: data.message || null
      },
      ok ? 200 : 502
    );
  } catch (err) {
    return jsonResponse(
      { sent: false, configured: true, error: "Failed to connect to Fast2SMS", details: err.message },
      502
    );
  }
}
