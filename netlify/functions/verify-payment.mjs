/**
 * Netlify Function: /api/verify-payment
 * Verifies Razorpay payment signature using HMAC-SHA256.
 * Algorithm: HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET)
 */

import crypto from "node:crypto";

const PRODUCTS = { shivsmaran: 249, shambhusmaran: 249, combo: 479 };
const COUPONS = {
  SWARAJYA10: { type: "percentage", value: 10 },
  MITRA50: { type: "flat", value: 50, minSubtotal: 249 },
  SHAMBHU15: { type: "percentage", value: 15 }
};

function computeTotals(body) {
  const shivQty = Math.max(0, parseInt(body.shivsmaranQty, 10) || 0);
  const shambhuQty = Math.max(0, parseInt(body.shambhusmaranQty, 10) || 0);
  const comboQty = Math.max(0, parseInt(body.comboQty, 10) || 0);
  const subtotal = shivQty * PRODUCTS.shivsmaran + shambhuQty * PRODUCTS.shambhusmaran + comboQty * PRODUCTS.combo;
  const code = String(body.couponCode || "").trim().toUpperCase();
  const coupon = COUPONS[code];
  const discountAmount = coupon && (!coupon.minSubtotal || subtotal >= coupon.minSubtotal)
    ? (coupon.type === "percentage" ? Math.round(subtotal * coupon.value / 100) : Math.min(subtotal, coupon.value))
    : 0;
  const shippingFee = String(body.state || "Maharashtra").trim().toLowerCase() === "maharashtra" ? 30 : 50;
  return {
    shivQty,
    shambhuQty,
    comboQty,
    totalItems: shivQty + shambhuQty + comboQty * 2,
    subtotal,
    discountAmount,
    shippingFee,
    totalAmount: subtotal > 0 ? Math.max(1, subtotal - discountAmount + shippingFee) : 0,
    appliedCoupon: coupon ? code : "None"
  };
}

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

  return Response.json({
    status: "success",
    verified: true,
    message: "Payment verified successfully",
    order_id: orderId,
    payment_id: paymentId,
    ...(hasQuantities ? { totals: computeTotals(body) } : {})
  }, { headers: corsHeaders });
};
