/**
 * Zero-dependency A4 PDF invoice generator and HMAC-signed URL helpers
 * for Mitra Creations WhatsApp document delivery.
 */

import crypto from "node:crypto";
import { computeOrderTotals, PRODUCTS } from "./_pricing.mjs";

function readEnv(name) {
  if (typeof Netlify !== "undefined" && Netlify.env) {
    return Netlify.env.get(name);
  }
  return process.env[name];
}

function getPdfSigningSecret() {
  return String(
    readEnv("INVOICE_PDF_SECRET") ||
    readEnv("RAZORPAY_KEY_SECRET") ||
    readEnv("FAST2SMS_API_KEY") ||
    ""
  ).trim();
}

/**
 * Escapes PDF literal string characters and normalizes non-Latin-1 glyphs
 * so standard Type1 Helvetica renders cleanly without corrupting PDF streams.
 */
function toPdfSafeText(input) {
  const normalized = String(input == null ? "" : input)
    .replace(/₹/g, "Rs. ")
    .replace(/[—–]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return normalized
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapText(text, maxChars) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const words = clean.split(" ");
  const lines = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if ((current.length + 1 + word.length) <= maxChars) {
      current += " " + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatIstTimestamp(isoOrString) {
  try {
    const d = isoOrString ? new Date(isoOrString) : new Date();
    if (Number.isNaN(d.getTime())) {
      return String(isoOrString || "");
    }
    return d.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }) + " IST";
  } catch {
    return new Date().toISOString();
  }
}

/**
 * Builds a single-page A4 PDF Buffer for an order invoice.
 */
export function buildInvoicePdfBuffer({ order = {}, totals, paymentId }) {
  const resolvedTotals = totals || computeOrderTotals({
    shivsmaranQty: order.rawShivsmaranQty ?? order.shivsmaranQty,
    shambhusmaranQty: order.rawShambhusmaranQty ?? order.shambhusmaranQty,
    comboQty: order.comboQty,
    couponCode: order.appliedCoupon && order.appliedCoupon !== "None" ? order.appliedCoupon : "",
    state: order.state
  });

  const orderId = String(order.orderId || "MC-INVOICE").trim();
  const dateText = formatIstTimestamp(order.timestamp);
  const custName = String(order.name || "Customer").trim();
  const custPhone = String(order.phone || "").replace(/[^0-9]/g, "").slice(-10);
  const custEmail = String(order.email || "").trim();
  const address = String(order.address || "").trim();
  const rawCity = String(order.rawCity || order.city || "").trim();
  const district = String(order.district || "").trim();
  const state = String(order.state || "Maharashtra").trim();
  const pincode = String(order.pincode || "").trim();
  const cityLine = [
    district && rawCity && !rawCity.toLowerCase().includes(district.toLowerCase())
      ? `${rawCity}, ${district}`
      : (rawCity || district),
    state,
    pincode ? `- ${pincode}` : ""
  ].filter(Boolean).join(", ");

  const paymentStatus = String(order.paymentStatus || "Paid - Razorpay Verified").trim();
  const refId = String(paymentId || order.razorpayPaymentId || order.utrNumber || "").trim();
  const deliveryMethod = String(order.deliveryPreference || "Courier").trim();

  const items = [];
  if (resolvedTotals.shivQty > 0) {
    items.push({
      name: "Shivsmaran Desk Calendar (2027-2028)",
      qty: resolvedTotals.shivQty,
      price: PRODUCTS.shivsmaran.price,
      amount: resolvedTotals.shivQty * PRODUCTS.shivsmaran.price
    });
  }
  if (resolvedTotals.shambhuQty > 0) {
    items.push({
      name: "Shambhusmaran Desk Calendar (2027-2028)",
      qty: resolvedTotals.shambhuQty,
      price: PRODUCTS.shambhusmaran.price,
      amount: resolvedTotals.shambhuQty * PRODUCTS.shambhusmaran.price
    });
  }
  if (resolvedTotals.comboQty > 0) {
    items.push({
      name: "Shivsmaran + Shambhusmaran Combo (2027-2028)",
      qty: resolvedTotals.comboQty,
      price: PRODUCTS.combo.price,
      amount: resolvedTotals.comboQty * PRODUCTS.combo.price
    });
  }

  const cmds = [];
  const MAROON = "0.345 0.031 0.031";
  const GOLD = "0.773 0.608 0.153";
  const IVORY = "0.988 0.976 0.949";
  const CREAM_BORDER = "0.918 0.863 0.761";
  const DARK_TEXT = "0.169 0.106 0.090";
  const MUTED_TEXT = "0.373 0.337 0.302";
  const GREEN_TEXT = "0.082 0.502 0.239";

  const drawRect = (x, y, w, h, fillRgb, strokeRgb, lineWidth = 1) => {
    if (fillRgb) cmds.push(`${fillRgb} rg`);
    if (strokeRgb) cmds.push(`${strokeRgb} RG ${lineWidth} w`);
    cmds.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${fillRgb && strokeRgb ? "B" : fillRgb ? "f" : "S"}`);
  };

  const drawText = (x, y, font, size, rgb, text) => {
    const safe = toPdfSafeText(text);
    if (!safe) return;
    cmds.push(`BT /${font} ${size} Tf ${rgb} rg ${x.toFixed(2)} ${y.toFixed(2)} Td (${safe}) Tj ET`);
  };

  const drawRightText = (rightX, y, font, size, rgb, text) => {
    const clean = String(text == null ? "" : text).replace(/₹/g, "Rs. ");
    const estWidth = clean.length * size * 0.52;
    drawText(Math.max(36, rightX - estWidth), y, font, size, rgb, clean);
  };

  // Page outer background & gold frame
  drawRect(0, 0, 595.28, 841.89, "0.969 0.953 0.922", null);
  drawRect(24, 24, 547.28, 793.89, "1 1 1", GOLD, 1.5);

  const left = 48;
  const right = 547.28;
  const contentW = right - left;

  // Header
  drawRect(left, 738, 44, 44, MAROON, GOLD, 1);
  drawText(left + 11, 754, "F2", 16, "1 0.96 0.87", "MC");

  drawText(left + 56, 768, "F2", 16, MAROON, "MITRA CREATIONS");
  drawText(left + 56, 752, "F1", 9.5, MUTED_TEXT, "+91 78230 88724  |  team.mitra.creations@gmail.com");
  drawText(left + 56, 739, "F1", 9.5, MUTED_TEXT, "https://www.mitracreations.com");

  drawRightText(right, 768, "F2", 15, MAROON, "ORDER INVOICE");
  drawRightText(right, 752, "F1", 9.5, DARK_TEXT, `Invoice No: ${orderId}`);
  drawRightText(right, 739, "F1", 9.5, DARK_TEXT, `Date: ${dateText}`);

  // Header divider
  drawRect(left, 722, contentW, 2.5, MAROON, null);

  // Info boxes
  const custLines = [
    custName,
    `Mobile / WhatsApp: +91 ${custPhone}`,
    ...(custEmail ? [`Email: ${custEmail}`] : []),
    ...wrapText(address, 38),
    ...wrapText(cityLine, 38)
  ].slice(0, 7);

  const payLines = [
    `Status: ${paymentStatus}`,
    ...(refId && refId !== "N/A" ? [`Payment ID: ${refId}`] : []),
    `Delivery Method: ${deliveryMethod}`,
    `Courier Fee: Rs. ${resolvedTotals.shippingFee}`
  ];

  const maxLines = Math.max(custLines.length, payLines.length);
  const boxH = Math.max(106, 36 + maxLines * 14 + 12);
  const boxTop = 706;
  const boxY = boxTop - boxH;
  const boxGap = 14;
  const boxW = (contentW - boxGap) / 2;

  drawRect(left, boxY, boxW, boxH, IVORY, CREAM_BORDER, 0.8);
  drawRect(left + boxW + boxGap, boxY, boxW, boxH, IVORY, CREAM_BORDER, 0.8);

  drawText(left + 12, boxTop - 20, "F2", 9, "0.545 0.369 0.094", "CUSTOMER & SHIPPING DETAILS");
  drawText(left + boxW + boxGap + 12, boxTop - 20, "F2", 9, "0.545 0.369 0.094", "PAYMENT INFORMATION");

  custLines.forEach((line, idx) => {
    drawText(left + 12, boxTop - 38 - idx * 14, idx === 0 ? "F2" : "F1", 9.5, DARK_TEXT, line);
  });
  payLines.forEach((line, idx) => {
    drawText(left + boxW + boxGap + 12, boxTop - 38 - idx * 14, idx === 0 ? "F2" : "F1", 9.5, DARK_TEXT, line);
  });

  // Table header
  let y = boxY - 24;
  const headerH = 26;
  drawRect(left, y - headerH, contentW, headerH, MAROON, null);
  drawText(left + 10, y - 17, "F2", 10, "1 1 1", "Item Description");
  drawText(left + contentW * 0.61, y - 17, "F2", 10, "1 1 1", "Qty");
  drawRightText(left + contentW * 0.80, y - 17, "F2", 10, "1 1 1", "Price");
  drawRightText(right - 10, y - 17, "F2", 10, "1 1 1", "Amount");
  y -= headerH;

  const rowH = 26;
  items.forEach((item) => {
    y -= rowH;
    drawText(left + 10, y + 9, "F1", 10, DARK_TEXT, item.name);
    drawText(left + contentW * 0.62, y + 9, "F1", 10, DARK_TEXT, String(item.qty));
    drawRightText(left + contentW * 0.80, y + 9, "F1", 10, DARK_TEXT, `Rs. ${item.price}`);
    drawRightText(right - 10, y + 9, "F2", 10, DARK_TEXT, `Rs. ${item.amount}`);
    drawRect(left, y, contentW, 0.75, CREAM_BORDER, null);
  });

  const drawSummaryRow = (label, value, rgb = DARK_TEXT) => {
    y -= 24;
    drawRightText(left + contentW * 0.80, y + 8, "F1", 10, rgb, label);
    drawRightText(right - 10, y + 8, "F1", 10, rgb, value);
    drawRect(left, y, contentW, 0.75, CREAM_BORDER, null);
  };

  drawSummaryRow("Subtotal", `Rs. ${resolvedTotals.subtotal}`);
  if (resolvedTotals.discountAmount > 0) {
    drawSummaryRow(
      `Coupon Discount (${resolvedTotals.appliedCoupon})`,
      `- Rs. ${resolvedTotals.discountAmount}`,
      GREEN_TEXT
    );
  }
  drawSummaryRow("Courier Fee", `Rs. ${resolvedTotals.shippingFee}`);

  // Total Paid bar
  drawRect(left, y - 2, contentW, 2, MAROON, null);
  y -= 32;
  drawRect(left, y, contentW, 30, IVORY, null);
  drawRightText(left + contentW * 0.80, y + 10, "F2", 12, MAROON, "Total Paid");
  drawRightText(right - 10, y + 10, "F2", 12, MAROON, `Rs. ${resolvedTotals.totalAmount}`);

  // Footer
  drawRect(left, 76, contentW, 0.75, CREAM_BORDER, null);
  drawText(
    left + 44,
    56,
    "F1",
    9,
    MUTED_TEXT,
    "Thank you for supporting Mitra Creations! Contact +91 78230 88724 | team.mitra.creations@gmail.com"
  );

  const streamContent = cmds.join("\n") + "\n";
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
    `6 0 obj\n<< /Length ${Buffer.byteLength(streamContent, "utf8")} >>\nstream\n${streamContent}endstream\nendobj\n`
  ];

  const parts = ["%PDF-1.4\n"];
  const offsets = [0];
  let byteOffset = Buffer.byteLength(parts[0], "utf8");

  for (const obj of objects) {
    offsets.push(byteOffset);
    parts.push(obj);
    byteOffset += Buffer.byteLength(obj, "utf8");
  }

  const xrefStart = byteOffset;
  let xref = `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  }
  xref += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  parts.push(xref);

  return Buffer.from(parts.join(""), "utf8");
}

/**
 * Uploads the generated PDF buffer to Vercel Blob (when BLOB_READ_WRITE_TOKEN is set)
 * and returns a short, public CDN .pdf URL (<120 chars) safe for Fast2SMS & Meta.
 */
export async function uploadInvoicePdfToBlob({ order = {}, totals, paymentId }) {
  const token = String(readEnv("BLOB_READ_WRITE_TOKEN") || "").trim();
  if (!token) return "";

  const pdfBuffer = buildInvoicePdfBuffer({ order, totals, paymentId });
  const safeOrderId = String(order.orderId || `MC-${Date.now()}`).replace(/[^A-Za-z0-9_-]/g, "");
  const blobPath = `invoices/${safeOrderId}.pdf`;

  try {
    const resp = await fetch(`https://blob.vercel-storage.com/${blobPath}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "x-api-version": "7",
        "content-type": "application/pdf",
        "x-add-random-suffix": "1"
      },
      body: pdfBuffer,
      signal: AbortSignal.timeout(7000)
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data && data.url) {
      return String(data.url);
    }
    console.warn("Vercel Blob PDF upload failed:", resp.status, data);
  } catch (err) {
    console.warn("Vercel Blob PDF upload error:", err?.message || err);
  }
  return "";
}

function signEncodedPayload(encoded) {
  const secret = getPdfSigningSecret();
  if (!secret) return "";
  return crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url")
    .slice(0, 32);
}

/**
 * Generates an HMAC-signed public HTTPS URL pointing to /api/invoice-pdf.
 */
export function createSignedInvoicePdfUrl({ order = {}, totals, paymentId, baseUrl }) {
  const secret = getPdfSigningSecret();
  if (!secret) return "";

  const resolvedTotals = totals || computeOrderTotals({
    shivsmaranQty: order.rawShivsmaranQty ?? order.shivsmaranQty,
    shambhusmaranQty: order.rawShambhusmaranQty ?? order.shambhusmaranQty,
    comboQty: order.comboQty,
    couponCode: order.appliedCoupon && order.appliedCoupon !== "None" ? order.appliedCoupon : "",
    state: order.state
  });

  const compact = {
    id: String(order.orderId || "").slice(0, 40),
    ts: String(order.timestamp || new Date().toISOString()).slice(0, 32),
    n: String(order.name || "Customer").slice(0, 60),
    ph: String(order.phone || "").replace(/[^0-9]/g, "").slice(-10),
    em: String(order.email || "").slice(0, 60),
    a: String(order.address || "").slice(0, 140),
    c: String(order.rawCity || order.city || "").slice(0, 40),
    d: String(order.district || "").slice(0, 40),
    st: String(order.state || "Maharashtra").slice(0, 40),
    pin: String(order.pincode || "").slice(0, 10),
    del: String(order.deliveryPreference || "Courier").slice(0, 24),
    s: resolvedTotals.shivQty,
    sh: resolvedTotals.shambhuQty,
    cb: resolvedTotals.comboQty,
    cp: resolvedTotals.appliedCoupon !== "None" ? String(resolvedTotals.appliedCoupon).slice(0, 24) : "",
    pay: String(order.paymentStatus || "Paid - Razorpay Verified").slice(0, 40),
    utr: String(paymentId || order.razorpayPaymentId || order.utrNumber || "").slice(0, 40)
  };

  const encoded = Buffer.from(JSON.stringify(compact), "utf8").toString("base64url");
  const sig = signEncodedPayload(encoded);
  const origin = String(baseUrl || "https://www.mitracreations.com").replace(/\/+$/, "");
  return `${origin}/invoices/${encoded}.${sig}.pdf`;
}

/**
 * Verifies an HMAC-signed token from /api/invoice-pdf and returns normalized order + totals.
 */
export function verifySignedInvoiceToken(encoded, sig) {
  const secret = getPdfSigningSecret();
  if (!secret || !encoded || !sig) return null;

  const expectedSig = signEncodedPayload(encoded);
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const actualBuf = Buffer.from(String(sig), "utf8");
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return null;
  }

  try {
    const compact = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!compact || typeof compact !== "object" || !compact.id) return null;

    const order = {
      orderId: compact.id,
      timestamp: compact.ts,
      name: compact.n,
      phone: compact.ph,
      email: compact.em,
      address: compact.a,
      rawCity: compact.c,
      city: compact.c,
      district: compact.d,
      state: compact.st || "Maharashtra",
      pincode: compact.pin,
      deliveryPreference: compact.del || "Courier",
      rawShivsmaranQty: compact.s || 0,
      rawShambhusmaranQty: compact.sh || 0,
      comboQty: compact.cb || 0,
      appliedCoupon: compact.cp || "None",
      paymentStatus: compact.pay || "Paid - Razorpay Verified",
      utrNumber: compact.utr || ""
    };

    const totals = computeOrderTotals({
      shivsmaranQty: order.rawShivsmaranQty,
      shambhusmaranQty: order.rawShambhusmaranQty,
      comboQty: order.comboQty,
      couponCode: compact.cp || "",
      state: order.state
    });

    if (totals.totalItems <= 0) return null;
    return { order, totals, paymentId: compact.utr || "" };
  } catch {
    return null;
  }
}
