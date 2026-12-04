/**
 * Vercel Serverless Function: /api/verify-payment
 * Verifies Razorpay payment signature using HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET).
 */

import crypto from "node:crypto";
import { computeOrderTotals } from "./_pricing.mjs";
import { handleOptions, jsonResponse, parseJsonBody } from "./_utils.mjs";

export function OPTIONS() {
  return handleOptions();
}

export async function POST(request) {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) {
    return jsonResponse(
      { error: "Razorpay secret key not configured on server" },
      500
    );
  }

  const body = await parseJsonBody(request);
  if (!body || typeof body !== "object") {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const orderId = body.razorpay_order_id || body.order_id;
  const paymentId = body.razorpay_payment_id || body.payment_id;
  const signature = body.razorpay_signature || body.signature;

  if (!orderId || !paymentId || !signature) {
    return jsonResponse(
      {
        verified: false,
        error: "Missing required fields (order_id, payment_id, signature)"
      },
      400
    );
  }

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
    return jsonResponse(
      {
        status: "failure",
        verified: false,
        error: "Signature mismatch"
      },
      400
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

  return jsonResponse({
    status: "success",
    verified: true,
    message: "Payment verified successfully",
    order_id: orderId,
    payment_id: paymentId,
    ...(totals ? { totals } : {})
  });
}
