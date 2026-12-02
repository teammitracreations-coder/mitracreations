/**
 * Shared HTTP helpers for Mitra Creations Vercel API functions.
 */

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

/**
 * Returns a JSON Response with CORS headers attached.
 */
export function jsonResponse(data, status = 200) {
  return Response.json(data, { status, headers: corsHeaders });
}

/**
 * Handles CORS preflight OPTIONS requests.
 */
export function handleOptions() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

/**
 * Parses a JSON request body, returning null if parsing fails.
 */
export async function parseJsonBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
