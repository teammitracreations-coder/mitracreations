/**
 * Netlify Function: /api/create-order
 * Creates a Razorpay Order.
 * Request: { amount (paise), currency, receipt, shivsmaranQty, shambhusmaranQty, couponCode }
 * Minimum amount: 100 paise (₹1)
 */

import { computeOrderTotals } from "../../api/_pricing.mjs";
import { buildRazorpayOrderNotes } from "../../api/_sheets.mjs";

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

  const keyId = getEnv("RAZORPAY_KEY_ID");
  const keySecret = getEnv("RAZORPAY_KEY_SECRET");

  if (!keyId || !keySecret) {
    return Response.json(
      { error: "Razorpay credentials not configured on server", code: "MISSING_KEYS" },
      { status: 401, headers: corsHeaders }
    );
  }

  let body = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400, headers: corsHeaders });
  }

  const hasQuantities =
    body.shivsmaranQty !== undefined ||
    body.shambhusmaranQty !== undefined ||
    body.comboQty !== undefined;

  let totals = null;
  let amountInPaise = 0;

  if (hasQuantities) {
    totals = computeOrderTotals({
      shivsmaranQty: body.shivsmaranQty,
      shambhusmaranQty: body.shambhusmaranQty,
      comboQty: body.comboQty,
      couponCode: body.couponCode,
      state: body.state
    });

    if (totals.subtotal <= 0) {
      return Response.json({ error: "At least one item is required" }, { status: 400, headers: corsHeaders });
    }

    amountInPaise = totals.totalAmount * 100;
  } else {
    amountInPaise = parseInt(body.amount, 10) || 0;
  }

  // Minimum amount check: 100 paise (₹1)
  if (amountInPaise < 100) {
    return Response.json(
      { error: "Amount must be at least 100 paise (₹1)" },
      { status: 400, headers: corsHeaders }
    );
  }

  const currency = (body.currency || "INR").toUpperCase();
  const receipt = String(body.receipt || ("MC-" + Date.now())).slice(0, 40);
  const notes = buildRazorpayOrderNotes({ ...body, receipt }, totals);

  const authHeader = "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");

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
        notes
      })
    });

    const rzpData = await rzpResp.json();

    if (!rzpResp.ok) {
      return Response.json(
        {
          error: rzpData?.error?.description || "Razorpay order creation failed",
          details: rzpData?.error
        },
        { status: 500, headers: corsHeaders }
      );
    }

    return Response.json({
      order_id: rzpData.id,
      amount: rzpData.amount,
      currency: rzpData.currency,
      key_id: keyId,
      total_amount: amountInPaise / 100
    }, { headers: corsHeaders });
  } catch (err) {
    return Response.json(
      { error: "Failed to connect to Razorpay", details: err.message },
      { status: 500, headers: corsHeaders }
    );
  }
};
