/**
 * Shared Fast2SMS WhatsApp invoice dispatcher for Mitra Creations.
 * Targets approved template "invoice" (Message ID 51255):
 *   Header: PDF document (media_url + document_filename)
 *   Body:   Namaskar {{1}}, We have received your payment for Order ID {{2}} ({{3}}).
 */

import { computeOrderTotals, PRODUCTS } from "./_pricing.mjs";
import { createSignedInvoicePdfUrl, uploadInvoicePdfToBlob } from "./_pdf.mjs";

const FAST2SMS_WHATSAPP_URL = "https://www.fast2sms.com/dev/whatsapp";
const DEFAULT_FAST2SMS_TEMPLATE_ID = "51255";
const DEFAULT_PUBLIC_SITE_URL = "https://www.mitracreations.com";

function readEnv(name) {
  if (typeof Netlify !== "undefined" && Netlify.env) {
    return Netlify.env.get(name);
  }
  return process.env[name];
}

/**
 * Normalizes an Indian mobile number to WhatsApp digits without '+' (e.g. 919876543210).
 */
export function normalizeWhatsAppPhone(raw) {
  const digits = String(raw || "").replace(/[^0-9]/g, "");
  if (digits.length === 10) return "91" + digits;
  if (digits.length === 11 && digits.startsWith("0")) return "91" + digits.slice(1);
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return "";
}

/**
 * Normalizes an Indian mobile number to 10 digits for Fast2SMS.
 */
export function normalizeIndiaTenDigit(raw) {
  const digits = String(raw || "").replace(/[^0-9]/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  return "";
}

/**
 * Resolves a publicly reachable HTTPS origin for PDF media URLs fetched by WhatsApp servers.
 */
export function resolvePublicBaseUrl(request) {
  const configured = String(
    readEnv("SITE_URL") ||
    readEnv("URL") ||
    (readEnv("VERCEL_PROJECT_PRODUCTION_URL") ? `https://${readEnv("VERCEL_PROJECT_PRODUCTION_URL")}` : "") ||
    ""
  ).trim();
  if (configured && /^https:\/\//i.test(configured) && !configured.includes("localhost")) {
    return configured.replace(/\/+$/, "");
  }

  try {
    if (request && request.url) {
      const origin = new URL(request.url).origin;
      if (/^https:\/\//i.test(origin) && !origin.includes("localhost") && !origin.includes("127.0.0.1")) {
        return origin.replace(/\/+$/, "");
      }
    }
  } catch {
    // Fall back to canonical production domain
  }

  return DEFAULT_PUBLIC_SITE_URL;
}

export function buildItemsSummary(totals) {
  const parts = [];
  if (totals.shivQty > 0) {
    parts.push(`Shivsmaran x${totals.shivQty}`);
  }
  if (totals.shambhuQty > 0) {
    parts.push(`Shambhusmaran x${totals.shambhuQty}`);
  }
  if (totals.comboQty > 0) {
    parts.push(`Combo x${totals.comboQty}`);
  }
  return parts.join(", ");
}

function sanitizeTemplateVar(value, maxLen = 120) {
  return String(value == null ? "" : value)
    .replace(/[|\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

/**
 * Formats the 3 variables required by template "invoice" (ID 51255):
 *   {{1}} = Customer Name
 *   {{2}} = Order ID
 *   {{3}} = Paid amount & items summary shown inside parentheses
 */
export function buildTemplateVariables(order, totals) {
  const var1 = sanitizeTemplateVar(order.name || "Customer", 80) || "Customer";
  const var2 = sanitizeTemplateVar(order.orderId || "", 60);
  const items = buildItemsSummary(totals);
  const var3Raw = items ? `Rs. ${totals.totalAmount} - ${items}` : `Rs. ${totals.totalAmount}`;
  const var3 = sanitizeTemplateVar(var3Raw, 160);
  return { var1, var2, var3, joined: `${var1}|${var2}|${var3}` };
}

async function callFast2SmsGet(paramsObj) {
  const url = new URL(FAST2SMS_WHATSAPP_URL);
  for (const [key, val] of Object.entries(paramsObj)) {
    if (val !== undefined && val !== null && String(val) !== "") {
      url.searchParams.set(key, String(val));
    }
  }

  const resp = await fetch(url.toString(), {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(9000)
  });

  const data = await resp.json().catch(() => ({}));
  const ok = resp.ok && data.return !== false;
  return { ok, status: resp.status, data };
}

/**
 * Sends the PDF invoice + "invoice" template (ID 51255) to the customer via Fast2SMS.
 */
export async function sendInvoiceViaFast2Sms({
  order,
  totals,
  paymentId,
  baseUrl,
  pdfUrl,
  apiKey: explicitApiKey,
  phoneNumberId: explicitPhoneId,
  templateId: explicitTemplateId
}) {
  const apiKey = String(explicitApiKey || readEnv("FAST2SMS_API_KEY") || "").trim();
  if (!apiKey) {
    return {
      sent: false,
      configured: false,
      reason: "MISSING_FAST2SMS_API_KEY"
    };
  }

  const customerTenDigit = normalizeIndiaTenDigit(order?.phone);
  if (!customerTenDigit) {
    return {
      sent: false,
      configured: true,
      error: "Valid 10-digit customer mobile number is required"
    };
  }

  const resolvedTotals = totals || computeOrderTotals({
    shivsmaranQty: order.rawShivsmaranQty ?? order.shivsmaranQty,
    shambhusmaranQty: order.rawShambhusmaranQty ?? order.shambhusmaranQty,
    comboQty: order.comboQty,
    couponCode: order.appliedCoupon && order.appliedCoupon !== "None" ? order.appliedCoupon : "",
    state: order.state
  });
  if (!resolvedTotals || resolvedTotals.totalItems <= 0) {
    return {
      sent: false,
      configured: true,
      error: "Order must contain at least 1 item"
    };
  }

  const templateId = String(
    explicitTemplateId || readEnv("FAST2SMS_WHATSAPP_TEMPLATE_ID") || DEFAULT_FAST2SMS_TEMPLATE_ID
  ).trim();
  const phoneNumberId = String(
    explicitPhoneId || readEnv("FAST2SMS_WHATSAPP_PHONE_ID") || ""
  ).trim();

  const blobPdfUrl = (!pdfUrl && !order.invoicePdfUrl)
    ? await uploadInvoicePdfToBlob({ order, totals: resolvedTotals, paymentId })
    : "";

  const mediaUrl = String(
    pdfUrl ||
    order.invoicePdfUrl ||
    blobPdfUrl ||
    createSignedInvoicePdfUrl({
      order,
      totals: resolvedTotals,
      paymentId,
      baseUrl: baseUrl || resolvePublicBaseUrl()
    }) ||
    ""
  ).trim();

  const safeOrderId = String(order.orderId || "Invoice").replace(/[^A-Za-z0-9_-]/g, "");
  const documentFilename = `Mitra-Creations-Invoice-${safeOrderId}.pdf`;
  const vars = buildTemplateVariables(order, resolvedTotals);

  const baseParams = {
    authorization: apiKey,
    message_id: templateId,
    numbers: customerTenDigit,
    variables_values: vars.joined,
    ...(mediaUrl ? { media_url: mediaUrl, document_filename: documentFilename } : {})
  };

  let attempt = await callFast2SmsGet({
    ...baseParams,
    ...(phoneNumberId ? { phone_number_id: phoneNumberId } : {})
  });

  // Retry once without phone_number_id if a stale ID caused Fast2SMS to reject the call
  if (!attempt.ok && phoneNumberId) {
    const fallback = await callFast2SmsGet(baseParams);
    if (fallback.ok) {
      attempt = fallback;
    }
  }

  return {
    sent: attempt.ok,
    configured: true,
    provider: "fast2sms",
    templateId,
    sentToCustomer: attempt.ok,
    sentToBusiness: false,
    mediaUrl: mediaUrl || null,
    results: {
      customer: attempt
    }
  };
}

export { PRODUCTS };
