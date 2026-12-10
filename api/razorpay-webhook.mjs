/**
 * Vercel Serverless Function: /api/razorpay-webhook
 * Backup server-side handler for Razorpay `payment.captured` and `order.paid` events.
 * Ensures paid orders are recorded in Google Sheets even if the customer closes their
 * mobile browser or UPI app before the client-side Razorpay handler finishes.
 */

import crypto from "node:crypto";
import { computeOrderTotals } from "./_pricing.mjs";
import { buildSheetsOrderPayload, recordOrderToGoogleSheets } from "./_sheets.mjs";
import { handleOptions, jsonResponse } from "./_utils.mjs";
import { resolvePublicBaseUrl, sendInvoiceViaFast2Sms } from "./_whatsapp.mjs";

export function OPTIONS() {
  return handleOptions();
}

function verifyWebhookSignature(rawBody, signature, secret) {
  if (!rawBody || !signature || !secret) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(String(signature).trim(), "utf8");
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

function parseNotesItems(rawItems) {
  if (!rawItems) return {};
  try {
    const parsed = JSON.parse(rawItems);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export async function POST(request) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return jsonResponse(
      { error: "RAZORPAY_WEBHOOK_SECRET not configured on server" },
      500
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");
  if (!verifyWebhookSignature(rawBody, signature, webhookSecret)) {
    return jsonResponse({ error: "Invalid Razorpay webhook signature" }, 401);
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: "Invalid JSON payload" }, 400);
  }

  const eventType = event?.event;
  if (eventType !== "payment.captured" && eventType !== "order.paid") {
    return jsonResponse({ status: "ignored", event: eventType || "unknown" });
  }

  const payment = event?.payload?.payment?.entity || {};
  const orderEntity = event?.payload?.order?.entity || {};
  const notes = {
    ...(orderEntity.notes && typeof orderEntity.notes === "object" ? orderEntity.notes : {}),
    ...(payment.notes && typeof payment.notes === "object" ? payment.notes : {})
  };

  const items = parseNotesItems(notes.items);
  const state = notes.delivery_state || "Maharashtra";
  const hasItems = items.s !== undefined || items.sh !== undefined || items.c !== undefined;

  const totals = hasItems
    ? computeOrderTotals({
        shivsmaranQty: items.s || 0,
        shambhusmaranQty: items.sh || 0,
        comboQty: items.c || 0,
        couponCode: items.cp || "",
        state
      })
    : {
        shivQty: 0,
        shambhuQty: 0,
        comboQty: 0,
        totalItems: 1,
        subtotal: Math.round((Number(payment.amount) || 0) / 100),
        discountAmount: 0,
        shippingFee: String(state).trim().toLowerCase() === "maharashtra" ? 30 : 50,
        totalAmount: Math.round((Number(payment.amount) || 0) / 100),
        appliedCoupon: "None"
      };

  const internalOrderId =
    notes.receipt ||
    orderEntity.receipt ||
    payment.order_id ||
    `MC-RZP-${payment.id || Date.now()}`;

  const sheetsPayload = buildSheetsOrderPayload({
    order: {
      orderId: internalOrderId,
      name: notes.cust_name || payment.email || "Razorpay Customer",
      phone: notes.cust_phone || String(payment.contact || "").replace(/^\+91/, ""),
      email: notes.cust_email || payment.email || "",
      address: notes.cust_address || "",
      rawCity: notes.cust_city || "",
      district: notes.cust_district || "",
      state,
      pincode: notes.cust_pincode || "",
      deliveryPreference: notes.cust_delivery || "Courier",
      notes: notes.cust_notes || ""
    },
    totals,
    orderId: internalOrderId,
    paymentId: payment.id,
    razorpayOrderId: payment.order_id || orderEntity.id,
    razorpaySignature: ""
  });

  const sheetsResult = await recordOrderToGoogleSheets(sheetsPayload);
  if (!sheetsResult.recorded) {
    return jsonResponse(
      {
        status: "error",
        message: "Failed to record webhook payment in Google Sheets",
        details: sheetsResult.error || "Unknown error"
      },
      502
    );
  }

  let whatsappResult = { sent: false, skipped: true };
  const isDuplicateOrder = Boolean(sheetsResult?.response?.duplicate);
  if (!isDuplicateOrder && sheetsPayload.phone) {
    try {
      whatsappResult = await sendInvoiceViaFast2Sms({
        order: sheetsPayload,
        totals,
        paymentId: payment.id,
        baseUrl: resolvePublicBaseUrl(request)
      });
    } catch (waErr) {
      console.warn("Webhook WhatsApp invoice note:", waErr?.message || waErr);
      whatsappResult = { sent: false, error: waErr?.message || String(waErr) };
    }
  }

  return jsonResponse({
    status: "ok",
    event: eventType,
    orderId: internalOrderId,
    paymentId: payment.id,
    sheetsRecorded: true,
    whatsappSent: Boolean(whatsappResult.sent)
  });
}
