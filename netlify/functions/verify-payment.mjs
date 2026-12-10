/**
 * Netlify Function: /api/verify-payment
 * Verifies Razorpay payment signature using HMAC-SHA256.
 * Algorithm: HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET)
 */

import crypto from "node:crypto";
import { computeOrderTotals } from "../../api/_pricing.mjs";
import { buildSheetsOrderPayload, recordOrderToGoogleSheets } from "../../api/_sheets.mjs";
import { resolvePublicBaseUrl, sendInvoiceViaFast2Sms } from "../../api/_whatsapp.mjs";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function getEnv(name) {
  if (typeof Netlify !== "undefined" && Netlify.env) {
    return Netlify.env.get(name);
  }
  return process.env[name];
}

export default async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  // Only allow POST
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  }

  const keySecret = getEnv("RAZORPAY_KEY_SECRET");
  if (!keySecret) {
    return Response.json(
      { error: "Razorpay secret key not configured on server" },
      { status: 500, headers: corsHeaders }
    );
  }

  let body = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400, headers: corsHeaders });
  }

  const orderId = body.razorpay_order_id || body.order_id;
  const paymentId = body.razorpay_payment_id || body.payment_id;
  const signature = body.razorpay_signature || body.signature;

  if (!orderId || !paymentId || !signature) {
    return Response.json(
      {
        verified: false,
        error: "Missing required fields (order_id, payment_id, signature)"
      },
      { status: 400, headers: corsHeaders }
    );
  }

  // Compute HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET)
  const expectedSignature = crypto
    .createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expectedSignature, "utf8");
  const actualBuf = Buffer.from(String(signature), "utf8");

  const isValid =
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf);

  if (!isValid) {
    return Response.json(
      {
        status: "failure",
        verified: false,
        error: "Signature mismatch"
      },
      { status: 400, headers: corsHeaders }
    );
  }

  const hasQuantities =
    body.shivsmaranQty !== undefined ||
    body.shambhusmaranQty !== undefined ||
    body.comboQty !== undefined;

  const totals = hasQuantities
    ? computeOrderTotals({
        shivsmaranQty: body.shivsmaranQty,
        shambhusmaranQty: body.shambhusmaranQty,
        comboQty: body.comboQty,
        couponCode: body.couponCode,
        state: body.state
      })
    : undefined;

  let sheetsResult = { recorded: false, skipped: true };
  let whatsappResult = { sent: false, skipped: true };
  if (body.order && typeof body.order === "object") {
    const sheetsPayload = buildSheetsOrderPayload({
      order: body.order,
      totals,
      orderId: body.order.orderId,
      paymentId,
      razorpayOrderId: orderId,
      razorpaySignature: signature
    });
    sheetsResult = await recordOrderToGoogleSheets(sheetsPayload);

    const isDuplicateOrder = Boolean(sheetsResult?.response?.duplicate);
    if (!isDuplicateOrder && sheetsPayload.phone) {
      try {
        whatsappResult = await sendInvoiceViaFast2Sms({
          order: sheetsPayload,
          totals,
          paymentId,
          baseUrl: resolvePublicBaseUrl(req)
        });
      } catch (waErr) {
        console.warn("WhatsApp invoice send note:", waErr?.message || waErr);
        whatsappResult = { sent: false, error: waErr?.message || String(waErr) };
      }
    }
  }

  return Response.json({
    status: "success",
    verified: true,
    message: "Payment verified successfully",
    order_id: orderId,
    payment_id: paymentId,
    sheetsRecorded: Boolean(sheetsResult.recorded),
    whatsappSent: Boolean(whatsappResult.sent),
    ...(sheetsResult.error ? { sheetsError: sheetsResult.error } : {}),
    ...(whatsappResult.error ? { whatsappError: whatsappResult.error } : {}),
    ...(totals ? { totals } : {})
  }, { headers: corsHeaders });
};
