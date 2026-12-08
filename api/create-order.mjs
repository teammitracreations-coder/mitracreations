/**
 * Vercel Serverless Function: /api/create-order
 * Creates a Razorpay Order from product quantities and coupon, or explicit paise amount.
 */

import { computeOrderTotals, resolveActiveCoupons } from "./_pricing.mjs";
import { buildRazorpayOrderNotes, getGoogleSheetsWebhookUrl } from "./_sheets.mjs";
import { handleOptions, jsonResponse, parseJsonBody } from "./_utils.mjs";

async function computeOrderDetails(body) {
  const hasQuantities =
    body.shivsmaranQty !== undefined ||
    body.shambhusmaranQty !== undefined ||
    body.comboQty !== undefined;

  if (hasQuantities) {
    const couponsMap = body.couponCode
      ? await resolveActiveCoupons(getGoogleSheetsWebhookUrl())
      : undefined;
    const totals = computeOrderTotals({
      shivsmaranQty: body.shivsmaranQty,
      shambhusmaranQty: body.shambhusmaranQty,
      comboQty: body.comboQty,
      couponCode: body.couponCode,
      state: body.state,
      couponsMap
    });
    return {
      totals,
      amountInPaise: totals.totalAmount > 0 ? totals.totalAmount * 100 : 0
    };
  }

  return {
    totals: null,
    amountInPaise: parseInt(body.amount, 10) || 0
  };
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

  const { totals, amountInPaise } = await computeOrderDetails(body);
  if (amountInPaise < 100) {
    return jsonResponse({ error: "Amount must be at least 100 paise (₹1)" }, 400);
  }

  const currency = String(body.currency || "INR").toUpperCase();
  const receipt = String(body.receipt || "MC-" + Date.now()).slice(0, 40);
  const notes = buildRazorpayOrderNotes({ ...body, receipt }, totals);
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
        notes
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
      key_id: keyId,
      total_amount: amountInPaise / 100
    });
  } catch (err) {
    console.error("Razorpay order creation error:", err);
    return jsonResponse(
      { error: "Failed to connect to Razorpay", details: err.message },
      500
    );
  }
}
