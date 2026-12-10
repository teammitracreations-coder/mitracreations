/**
 * Vercel Serverless Function: /api/invoice-pdf
 * Serves a dynamically generated, HMAC-signed A4 PDF invoice for WhatsApp template delivery.
 */

import { buildInvoicePdfBuffer, verifySignedInvoiceToken } from "./_pdf.mjs";
import { corsHeaders, jsonResponse } from "./_utils.mjs";

export function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export async function GET(request) {
  const url = new URL(request.url);
  const encoded = url.searchParams.get("p") || "";
  const sig = url.searchParams.get("s") || "";

  const verified = verifySignedInvoiceToken(encoded, sig);
  if (!verified) {
    return jsonResponse({ error: "Invalid or expired invoice link" }, 403);
  }

  const pdfBuffer = buildInvoicePdfBuffer(verified);
  const safeOrderId = String(verified.order.orderId || "Invoice").replace(/[^A-Za-z0-9_-]/g, "");
  const filename = `Mitra-Creations-Invoice-${safeOrderId}.pdf`;

  return new Response(pdfBuffer, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "public, max-age=31536000, immutable"
    }
  });
}
