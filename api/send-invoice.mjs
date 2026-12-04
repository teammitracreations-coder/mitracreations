/**
 * Vercel Serverless Function: /api/send-invoice
 * Dispatches the generated order invoice via Meta WhatsApp Cloud API to both
 * the customer's WhatsApp number and the Mitra Creations business WhatsApp number.
 */

import { computeOrderTotals, PRODUCTS } from "./_pricing.mjs";
import { handleOptions, jsonResponse, parseJsonBody } from "./_utils.mjs";

const DEFAULT_BUSINESS_WHATSAPP = "917823088724";
const DEFAULT_TEMPLATE_NAME = "mitra_order_invoice";
const DEFAULT_TEMPLATE_LANG = "en";
const DEFAULT_API_VERSION = "v23.0";
const FAST2SMS_WHATSAPP_ENDPOINT = "https://www.fast2sms.com/dev/whatsapp-bulk";

/**
 * Normalizes an Indian mobile number to WhatsApp digits without '+' (e.g., 919876543210).
 */
export function normalizeWhatsAppPhone(raw) {
  const digits = String(raw || "").replace(/[^0-9]/g, "");
  if (digits.length === 10) {
    return "91" + digits;
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return "91" + digits.slice(1);
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return digits;
  }
  return "";
}

function buildItemsSummary(totals) {
  const parts = [];
  if (totals.shivQty > 0) {
    parts.push(`Shivsmaran x${totals.shivQty} (₹${totals.shivQty * PRODUCTS.shivsmaran.price})`);
  }
  if (totals.shambhuQty > 0) {
    parts.push(`Shambhusmaran x${totals.shambhuQty} (₹${totals.shambhuQty * PRODUCTS.shambhusmaran.price})`);
  }
  if (totals.comboQty > 0) {
    parts.push(`Combo x${totals.comboQty} (₹${totals.comboQty * PRODUCTS.combo.price})`);
  }
  return parts.join(", ");
}

function buildTextInvoice(order, totals) {
  const locationParts = [order.address, order.city, order.district, order.state]
    .filter(Boolean)
    .join(", ");
  const lines = [
    "🚩 *MITRA CREATIONS — ORDER INVOICE* 🚩",
    `Invoice / Order No: *${order.orderId}*`,
    `Customer: ${order.name}`,
    `Mobile: +${normalizeWhatsAppPhone(order.phone)}`,
    `Items: ${buildItemsSummary(totals)}`,
    `Subtotal: ₹${totals.subtotal}`
  ];

  if (totals.discountAmount > 0) {
    lines.push(`Discount (${totals.appliedCoupon}): -₹${totals.discountAmount}`);
  }

  lines.push(
    `Delivery Charges: ₹${totals.shippingFee}`,
    `Total Paid: *₹${totals.totalAmount}*`,
    `Payment Status: ${order.paymentStatus || "Pending"}`,
    order.utrNumber && order.utrNumber !== "N/A" ? `Ref / Payment ID: ${order.utrNumber}` : null,
    `Delivery: ${locationParts} - ${order.pincode}`,
    order.notes ? `Notes: ${order.notes}` : null,
    "Thank you for ordering from Mitra Creations (https://www.mitracreations.com)!"
  );

  return lines.filter(Boolean).join("\n");
}

function buildMessagePayload({ to, order, totals, sendMode, templateName, templateLang }) {
  if (sendMode === "text") {
    return {
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: {
        preview_url: false,
        body: buildTextInvoice(order, totals)
      }
    };
  }

  const locationSummary = [order.city, order.pincode].filter(Boolean).join(" - ") || "India";
  return {
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: templateName,
      language: { code: templateLang },
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: String(order.name || "Customer").slice(0, 100) },
            { type: "text", text: String(order.orderId || "").slice(0, 60) },
            { type: "text", text: buildItemsSummary(totals).slice(0, 200) },
            { type: "text", text: `₹${totals.totalAmount}` },
            { type: "text", text: String(order.paymentStatus || "Recorded").slice(0, 80) },
            { type: "text", text: locationSummary.slice(0, 120) }
          ]
        }
      ]
    }
  };
}

async function sendToRecipient({ endpoint, token, payload }) {
  const resp = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  const data = await resp.json().catch(() => ({}));
  return {
    ok: resp.ok,
    status: resp.status,
    messageId: data?.messages?.[0]?.id || null,
    error: resp.ok ? null : data?.error?.message || "Meta WhatsApp API error"
  };
}

async function sendViaFast2SmsWhatsApp({
  apiKey,
  phoneNumberId,
  templateId,
  order,
  totals,
  customerPhone,
  businessPhone
}) {
  const to10 = (digits) => (digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits);
  const locationSummary = [order.city, order.pincode].filter(Boolean).join(" - ") || "India";
  const vars = [
    String(order.name || "Customer").replace(/\|/g, " ").slice(0, 100),
    String(order.orderId || "").slice(0, 60),
    buildItemsSummary(totals).replace(/\|/g, " ").slice(0, 200),
    `Rs.${totals.totalAmount}`,
    String(order.paymentStatus || "Recorded").replace(/\|/g, " ").slice(0, 80),
    locationSummary.replace(/\|/g, " ").slice(0, 120)
  ].join("|");

  const targets = [{ role: "customer", numbers: to10(customerPhone) }];
  if (businessPhone && businessPhone !== customerPhone) {
    targets.push({ role: "business", numbers: to10(businessPhone) });
  }

  const resp = await fetch(FAST2SMS_WHATSAPP_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: apiKey,
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      route: "v3",
      phone_number_id: String(phoneNumberId),
      requests: targets.map(({ numbers }) => ({
        message_id: String(templateId),
        numbers,
        variables_values: vars
      }))
    })
  });

  const data = await resp.json().catch(() => ({}));
  const ok = resp.ok && data.return !== false;
  const results = {
    customer: { ok, status: resp.status, data }
  };
  results.business = businessPhone === customerPhone ? results.customer : { ok, status: resp.status, data };

  return jsonResponse({
    sent: ok,
    configured: true,
    provider: "fast2sms",
    sentToCustomer: ok,
    sentToBusiness: ok,
    results
  });
}

export function OPTIONS() {
  return handleOptions();
}

export async function POST(request) {
  const body = await parseJsonBody(request);
  const order = body && (body.order || body);
  if (!order || typeof order !== "object" || !order.orderId) {
    return jsonResponse({ error: "Invalid order payload" }, 400);
  }

  const customerPhone = normalizeWhatsAppPhone(order.phone);
  if (!customerPhone) {
    return jsonResponse({ error: "Valid customer phone number is required" }, 400);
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

  const businessPhone = normalizeWhatsAppPhone(
    process.env.WHATSAPP_BUSINESS_NUMBER || DEFAULT_BUSINESS_WHATSAPP
  );

  const fast2SmsKey = process.env.FAST2SMS_API_KEY;
  const fast2SmsPhoneId = process.env.FAST2SMS_WHATSAPP_PHONE_ID;
  const fast2SmsTemplateId = process.env.FAST2SMS_WHATSAPP_TEMPLATE_ID;

  if (fast2SmsKey && fast2SmsPhoneId && fast2SmsTemplateId) {
    try {
      return await sendViaFast2SmsWhatsApp({
        apiKey: fast2SmsKey,
        phoneNumberId: fast2SmsPhoneId,
        templateId: fast2SmsTemplateId,
        order,
        totals,
        customerPhone,
        businessPhone
      });
    } catch (err) {
      return jsonResponse({
        sent: false,
        configured: true,
        provider: "fast2sms",
        error: err.message
      }, 502);
    }
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    return jsonResponse({
      sent: false,
      configured: false,
      reason: "MISSING_WHATSAPP_CONFIG",
      message: "WhatsApp API credentials are not configured yet."
    });
  }
  const apiVersion = process.env.WHATSAPP_API_VERSION || DEFAULT_API_VERSION;
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME || DEFAULT_TEMPLATE_NAME;
  const templateLang = process.env.WHATSAPP_TEMPLATE_LANG || DEFAULT_TEMPLATE_LANG;
  const sendMode = (process.env.WHATSAPP_SEND_MODE || "template").toLowerCase();
  const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;

  const targets = [{ role: "customer", to: customerPhone }];
  if (businessPhone && businessPhone !== customerPhone) {
    targets.push({ role: "business", to: businessPhone });
  }

  const results = {};
  await Promise.all(
    targets.map(async ({ role, to }) => {
      try {
        const payload = buildMessagePayload({
          to,
          order,
          totals,
          sendMode,
          templateName,
          templateLang
        });
        results[role] = await sendToRecipient({ endpoint, token, payload });
      } catch (err) {
        results[role] = { ok: false, error: err.message };
      }
    })
  );

  if (businessPhone === customerPhone) {
    results.business = results.customer;
  }

  const sentToCustomer = Boolean(results.customer?.ok);
  const sentToBusiness = Boolean(results.business?.ok);

  return jsonResponse({
    sent: sentToCustomer || sentToBusiness,
    configured: true,
    sentToCustomer,
    sentToBusiness,
    results
  });
}
