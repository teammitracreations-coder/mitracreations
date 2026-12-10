/**
 * Vercel Serverless Function: /api/invoice-pdf (rewritten from /invoices/:token.pdf)
 * Serves a dynamically generated, HMAC-signed A4 PDF invoice for WhatsApp template delivery.
 */

import { buildInvoicePdfBuffer, verifySignedInvoiceToken } from "./_pdf.mjs";
import { corsHeaders, jsonResponse } from "./_utils.mjs";

function parseInvoiceRequest(request) {
  const url = new URL(request.url);
  const tokenParam = url.searchParams.get("t") || "";
  if (tokenParam) {
    const clean = tokenParam.replace(/\.pdf$/i, "");
    const parts = clean.split(".");
    if (parts.length === 2 && parts[0] && parts[1]) {
      return { encoded: parts[0], sig: parts[1], source: "t" };
    }
  }

  const encoded = url.searchParams.get("p") || "";
  const sig = url.searchParams.get("s") || "";
  return { encoded, sig, source: "ps" };
}

function buildPdfHeaders(pdfBuffer, orderId) {
  const safeOrderId = String(orderId || "Invoice").replace(/[^A-Za-z0-9_-]/g, "");
  const filename = `Mitra-Creations-Invoice-${safeOrderId}.pdf`;
  return {
    "Content-Type": "application/pdf",
    "Content-Length": String(pdfBuffer.length),
    "Content-Disposition": `inline; filename="${filename}"`,
    "Cache-Control": "public, max-age=31536000, immutable"
  };
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function HEAD(request) {
  const { encoded, sig } = parseInvoiceRequest(request);
  const verified = verifySignedInvoiceToken(encoded, sig);
  if (!verified) {
    return new Response(null, { status: 403 });
  }
  const pdfBuffer = buildInvoicePdfBuffer(verified);
  return new Response(null, {
    status: 200,
    headers: buildPdfHeaders(pdfBuffer, verified.order.orderId)
  });
}

export async function GET(request) {
  const { encoded, sig, source } = parseInvoiceRequest(request);
  const verified = verifySignedInvoiceToken(encoded, sig);
  if (!verified) {
    console.warn("invoice-pdf rejected 403", {
      source,
      hasEncoded: Boolean(encoded),
      hasSig: Boolean(sig),
      ua: request.headers.get("user-agent") || ""
    });
    return jsonResponse({ error: "Invalid or expired invoice link" }, 403);
  }

  const pdfBuffer = buildInvoicePdfBuffer(verified);
  return new Response(pdfBuffer, {
    status: 200,
    headers: buildPdfHeaders(pdfBuffer, verified.order.orderId)
  });
}
