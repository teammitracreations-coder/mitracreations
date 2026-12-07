/**
 * Shared Google Sheets webhook & Razorpay metadata helpers for Mitra Creations API functions.
 */

import config from "../js/config.js";
import { PRODUCTS } from "./_pricing.mjs";

const DEFAULT_TIMEOUT_MS = 9000;

function readEnv(name) {
  if (typeof Netlify !== "undefined" && Netlify.env) {
    return Netlify.env.get(name);
  }
  return process.env[name];
}

/**
 * Resolves the active Google Apps Script Web App URL from env or js/config.js.
 */
export function getGoogleSheetsWebhookUrl() {
  const fromEnv = String(readEnv("GOOGLE_SHEET_WEBHOOK_URL") || "").trim();
  if (fromEnv) return fromEnv;
  return String(config?.googleSheets?.webhookUrl || "").trim();
}

/**
 * Packs compact order & customer metadata into Razorpay order notes (<=15 keys, <=256 chars each)
 * so webhooks can recover full order details even if the customer's browser closes mid-UPI flow.
 */
export function buildRazorpayOrderNotes(body, totals) {
  const order = body?.order && typeof body.order === "object" ? body.order : {};
  const receipt = String(body?.receipt || order.orderId || "").trim().slice(0, 40);
  const state = String(order.state || body?.state || "Maharashtra").trim().slice(0, 60);
  const couponCode = String(body?.couponCode || order.appliedCoupon || "").trim().toUpperCase();

  const itemsCompact = JSON.stringify({
    s: totals?.shivQty || 0,
    sh: totals?.shambhuQty || 0,
    c: totals?.comboQty || 0,
    cp: couponCode && couponCode !== "NONE" ? couponCode.slice(0, 24) : ""
  });

  const notes = {
    receipt,
    source: "mitracreations",
    delivery_state: state,
    items: itemsCompact.slice(0, 256)
  };

  const optionalFields = {
    cust_name: order.name,
    cust_phone: order.phone,
    cust_email: order.email,
    cust_address: order.address,
    cust_city: order.rawCity || order.city,
    cust_district: order.district,
    cust_pincode: order.pincode,
    cust_delivery: order.deliveryPreference,
    cust_notes: order.notes
  };

  for (const [key, val] of Object.entries(optionalFields)) {
    const cleaned = String(val || "").trim();
    if (cleaned) {
      notes[key] = cleaned.slice(0, 256);
    }
  }

  return notes;
}

function appendMetaNotesIfMissing(baseNotes, { comboQty, district, shippingFee }) {
  const trimmed = String(baseNotes || "").trim();
  if (/\[(?:Combo x\d+|District:|Delivery:)[^\]]*\]\s*$/i.test(trimmed)) {
    return trimmed;
  }

  const meta = [];
  if (comboQty > 0) {
    meta.push(`Combo x${comboQty} (₹${comboQty * PRODUCTS.combo.price})`);
  }
  if (district) {
    meta.push(`District: ${district}`);
  }
  if (shippingFee !== undefined && shippingFee !== null) {
    meta.push(`Delivery: ₹${shippingFee}`);
  }

  return [trimmed, meta.length ? `[${meta.join(" | ")}]` : ""].filter(Boolean).join(" ");
}

/**
 * Builds the normalized payload expected by google-sheets/Code.gs doPost(e).
 */
export function buildSheetsOrderPayload({
  order = {},
  totals,
  orderId,
  paymentId,
  razorpayOrderId,
  razorpaySignature
}) {
  const shivQty = totals
    ? totals.shivQty
    : Math.max(0, parseInt(order.rawShivsmaranQty ?? order.shivsmaranQty, 10) || 0);
  const shambhuQty = totals
    ? totals.shambhuQty
    : Math.max(0, parseInt(order.rawShambhusmaranQty ?? order.shambhusmaranQty, 10) || 0);
  const comboQty = totals
    ? totals.comboQty
    : Math.max(0, parseInt(order.comboQty, 10) || 0);

  const rawCity = String(order.rawCity || order.city || "").trim();
  const district = String(order.district || "").trim();
  const cityWithDistrict =
    district && rawCity && !rawCity.toLowerCase().includes(district.toLowerCase())
      ? `${rawCity}, ${district}`
      : (rawCity || district);

  const subtotal = totals ? totals.subtotal : (Number(order.subtotal) || 0);
  const discountAmount = totals ? totals.discountAmount : (Number(order.discountAmount) || 0);
  const shippingFee = totals ? totals.shippingFee : (Number(order.shippingFee) || 0);
  const totalAmount = totals ? totals.totalAmount : (Number(order.totalAmount) || 0);
  const totalItems = totals
    ? totals.totalItems
    : (Number(order.totalItems) || (shivQty + shambhuQty + comboQty * 2));
  const appliedCoupon = totals
    ? totals.appliedCoupon
    : (order.appliedCoupon || "None");

  const resolvedOrderId = String(orderId || order.orderId || razorpayOrderId || "").trim();
  const resolvedPaymentId = String(paymentId || order.razorpayPaymentId || order.utrNumber || "N/A").trim();

  return {
    orderId: resolvedOrderId,
    timestamp: order.timestamp || new Date().toISOString(),
    name: String(order.name || "").trim(),
    phone: String(order.phone || "").trim(),
    whatsapp: String(order.whatsapp || order.phone || "").trim(),
    instagram: String(order.instagram || "").trim(),
    email: String(order.email || "").trim(),
    address: String(order.address || "").trim(),
    rawCity,
    city: cityWithDistrict,
    district,
    state: String(order.state || "Maharashtra").trim() || "Maharashtra",
    pincode: String(order.pincode || "").trim(),
    deliveryPreference: String(order.deliveryPreference || "Courier").trim() || "Courier",
    rawShivsmaranQty: shivQty,
    rawShambhusmaranQty: shambhuQty,
    shivsmaranQty: shivQty + comboQty,
    shambhusmaranQty: shambhuQty + comboQty,
    comboQty,
    includesComboInItemQty: comboQty > 0,
    totalItems,
    subtotal,
    appliedCoupon,
    discountAmount,
    shippingFee,
    shippingStatus: `₹${shippingFee}`,
    totalAmount,
    paymentStatus: "Paid — Razorpay Verified",
    utrNumber: resolvedPaymentId,
    razorpayOrderId: String(razorpayOrderId || order.razorpayOrderId || "").trim(),
    razorpayPaymentId: resolvedPaymentId,
    razorpaySignature: String(razorpaySignature || order.razorpaySignature || "").trim(),
    paymentVerified: true,
    notes: appendMetaNotesIfMissing(order.notes, { comboQty, district, shippingFee }),
    orderStatus: "Paid & Confirmed"
  };
}

/**
 * Posts a verified order payload directly to Google Apps Script from the server.
 */
export async function recordOrderToGoogleSheets(payload, options = {}) {
  const webhookUrl = String(options.webhookUrl || getGoogleSheetsWebhookUrl() || "").trim();
  if (!webhookUrl) {
    return { recorded: false, skipped: true, reason: "MISSING_WEBHOOK_URL" };
  }

  const timeoutMs = Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS;

  try {
    const resp = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs)
    });

    const text = await resp.text();
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }

    if (!resp.ok || !parsed || parsed.status !== "success") {
      const reason = parsed?.message || parsed?.error || `HTTP ${resp.status}`;
      console.error("Google Sheets webhook rejected order:", {
        orderId: payload?.orderId,
        status: resp.status,
        reason
      });
      return { recorded: false, status: resp.status, error: reason, response: parsed };
    }

    return { recorded: true, response: parsed };
  } catch (err) {
    console.error("Google Sheets server sync error:", {
      orderId: payload?.orderId,
      message: err?.message || String(err)
    });
    return { recorded: false, error: err?.message || String(err) };
  }
}
