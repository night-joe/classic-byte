/*
 * Classic Byte — functions/_shared/http.js
 *
 * Small response and request helpers shared by the auth and API routes.
 */

/** JSON response with safe defaults. */
export function json(data, status = 200, extraHeaders = {}) {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", headers.get("Cache-Control") || "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(JSON.stringify(data), { status, headers });
}

/** Minimal HTML error page, styled to match the site's broadsheet palette. */
export function htmlError(status, heading, detail) {
  const body = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${heading} — Classic Byte</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
         font-family: Georgia, "Times New Roman", serif; background: #f6f1e7; color: #2b241c; padding: 2rem; }
  main { max-width: 34rem; text-align: center; }
  h1 { font-size: 1.65rem; margin: 0 0 0.75rem; }
  p { line-height: 1.6; color: #5c5143; }
  a { color: #8c3b2e; }
</style>
</head>
<body>
<main>
  <h1>${heading}</h1>
  <p>${detail}</p>
  <p><a href="/">Back to the catalog</a></p>
</main>
</body>
</html>`;
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

/** True when the request has no cross-site Origin header. */
export function isSameOriginRequest(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true; // non-browser client (curl, server-side fetch)
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

/**
 * Read and parse a JSON request body with a hard size cap.
 * @returns {Promise<{ok: true, value: any} | {ok: false, status: number, error: string}>}
 */
export async function readJsonBody(request, maxBytes = 64 * 1024) {
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared && declared > maxBytes) {
    return { ok: false, status: 413, error: "payload too large" };
  }
  let text;
  try {
    text = await request.text();
  } catch {
    return { ok: false, status: 400, error: "unreadable body" };
  }
  if (text.length > maxBytes) {
    return { ok: false, status: 413, error: "payload too large" };
  }
  if (!text.trim()) return { ok: true, value: {} };
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { ok: false, status: 400, error: "expected a JSON object" };
    }
    return { ok: true, value };
  } catch {
    return { ok: false, status: 400, error: "invalid JSON" };
  }
}
