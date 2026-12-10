/**
 * Vercel Serverless Function: /api/send-invoice
 * Dispatches the PDF order invoice via Fast2SMS WhatsApp template ("invoice", ID 51255)
 * or Meta WhatsApp Cloud API fallback.
 */

import { computeOrderTotals } from "./_pricing.mjs";
import { handleOptions, jsonResponse, parseJsonBody } from "./_utils.mjs";
import {
  buildItemsSummary,
  normalizeWhatsAppPhone,
  PRODUCTS,
  resolvePublicBaseUrl,
  sendInvoiceViaFast2Sms
} from "./_whatsapp.mjs";

const DEFAULT_BUSINESS_WHATSAPP = "917823088724";
const DEFAULT_TEMPLATE_NAME = "mitra_order_invoice";
const DEFAULT_TEMPLATE_LANG = "en";
const DEFAULT_API_VERSION = "v23.0";

export { normalizeWhatsAppPhone };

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

function buildMetaMessagePayload({ to, order, totals, sendMode, templateName, templateLang }) {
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

  const itemsText = [
    totals.shivQty > 0 ? `Shivsmaran x${totals.shivQty} (₹${totals.shivQty * PRODUCTS.shivsmaran.price})` : "",
    totals.shambhuQty > 0 ? `Shambhusmaran x${totals.shambhuQty} (₹${totals.shambhuQty * PRODUCTS.shambhusmaran.price})` : "",
    totals.comboQty > 0 ? `Combo x${totals.comboQty} (₹${totals.comboQty * PRODUCTS.combo.price})` : ""
  ].filter(Boolean).join(", ");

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
            { type: "text", text: itemsText.slice(0, 200) },
            { type: "text", text: `₹${totals.totalAmount}` },
            { type: "text", text: String(order.paymentStatus || "Recorded").slice(0, 80) },
            { type: "text", text: locationSummary.slice(0, 120) }
          ]
        }
      ]
    }
  };
}

async function sendToMetaRecipient({ endpoint, token, payload }) {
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
    shivsmaranQty: order.rawShivsmaranQty ?? order.shivsmaranQty,
    shambhusmaranQty: order.rawShambhusmaranQty ?? order.shambhusmaranQty,
    comboQty: order.comboQty,
    couponCode: order.appliedCoupon && order.appliedCoupon !== "None" ? order.appliedCoupon : "",
    state: order.state
  });
  if (totals.totalItems <= 0) {
    return jsonResponse({ error: "Order must contain at least 1 item" }, 400);
  }

  const fast2SmsKey = process.env.FAST2SMS_API_KEY;
  if (fast2SmsKey) {
    try {
      const dispatch = await sendInvoiceViaFast2Sms({
        order,
        totals,
        paymentId: order.razorpayPaymentId || order.utrNumber,
        baseUrl: resolvePublicBaseUrl(request),
        pdfUrl: body?.pdfUrl || body?.mediaUrl || order.invoicePdfUrl
      });
      return jsonResponse(dispatch, dispatch.sent ? 200 : 502);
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

  const businessPhone = normalizeWhatsAppPhone(
    process.env.WHATSAPP_BUSINESS_NUMBER || DEFAULT_BUSINESS_WHATSAPP
  );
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
        const payload = buildMetaMessagePayload({
          to,
          order,
          totals,
          sendMode,
          templateName,
          templateLang
        });
        results[role] = await sendToMetaRecipient({ endpoint, token, payload });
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
