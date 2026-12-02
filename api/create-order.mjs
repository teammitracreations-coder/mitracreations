/**
 * Vercel Serverless Function: /api/create-order
 * Creates a Razorpay Order from product quantities and coupon, or explicit paise amount.
 */

import { handleOptions, jsonResponse, parseJsonBody } from "./_utils.mjs";

const PRODUCTS = {
  shivsmaran: { price: 249 },
  shambhusmaran: { price: 249 }
};

const COUPONS = {
  SWARAJYA10: { type: "percentage", value: 10 },
  MITRA50: { type: "flat", value: 50, minSubtotal: 249 },
  SHAMBHU15: { type: "percentage", value: 15 }
};

function computeAmountInPaise(body) {
  const hasQuantities =
    body.shivsmaranQty !== undefined || body.shambhusmaranQty !== undefined;

  if (hasQuantities) {
    const shivQty = Math.max(0, parseInt(body.shivsmaranQty, 10) || 0);
    const shambhuQty = Math.max(0, parseInt(body.shambhusmaranQty, 10) || 0);
    const subtotal =
      shivQty * PRODUCTS.shivsmaran.price +
      shambhuQty * PRODUCTS.shambhusmaran.price;

    if (subtotal <= 0) {
      return 0;
    }

    const couponCode = String(body.couponCode || "").trim().toUpperCase();
    const coupon = couponCode ? COUPONS[couponCode] : null;
    let discount = 0;
    if (coupon && (!coupon.minSubtotal || subtotal >= coupon.minSubtotal)) {
      discount =
        coupon.type === "percentage"
          ? Math.round((subtotal * coupon.value) / 100)
          : Math.min(subtotal, coupon.value);
    }

    const totalAmountInr = Math.max(1, subtotal - discount);
    return totalAmountInr * 100;
  }

  return parseInt(body.amount, 10) || 0;
}

export function OPTIONS() {
  return handleOptions();
}

export async function POST(request) {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    return jsonResponse(
      { error: "Razorpay credentials not configured on server", code: "MISSING_KEYS" },
      401
    );
  }

  const body = await parseJsonBody(request);
  if (!body || typeof body !== "object") {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const amountInPaise = computeAmountInPaise(body);
  if (amountInPaise < 100) {
    return jsonResponse({ error: "Amount must be at least 100 paise (₹1)" }, 400);
  }

  const currency = String(body.currency || "INR").toUpperCase();
  const receipt = String(body.receipt || "MC-" + Date.now()).slice(0, 40);
  const authHeader =
    "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");

  try {
    const rzpResp = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency,
        receipt,
        notes: {
          receipt,
          source: "mitracreations"
        }
      })
    });

    const rzpData = await rzpResp.json();
    if (!rzpResp.ok) {
      return jsonResponse(
        {
          error: rzpData?.error?.description || "Razorpay order creation failed",
          details: rzpData?.error
        },
        500
      );
    }

    return jsonResponse({
      order_id: rzpData.id,
      amount: rzpData.amount,
      currency: rzpData.currency,
      key_id: keyId
    });
  } catch (err) {
    console.error("Razorpay order creation error:", err);
    return jsonResponse(
      { error: "Failed to connect to Razorpay", details: err.message },
      500
    );
  }
}
