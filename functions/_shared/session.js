/*
 * Classic Byte — functions/_shared/session.js
 *
 * Stateless session cookies and OAuth state cookies.
 *
 * Sessions are HMAC-SHA256 signed payloads ("v1.<body>.<sig>") so the Worker
 * needs no session table and no per-request database read to identify a user.
 * The signing key comes from the SESSION_SECRET secret.
 *
 * The payload only ever contains the internal user id and an expiry — never
 * an email, name, or Google subject.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const SESSION_COOKIE = "cb_session";
export const ME_COOKIE = "cb_me";
export const OAUTH_STATE_COOKIE = "cb_oauth_state";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
export const OAUTH_STATE_TTL_SECONDS = 60 * 10; // 10 minutes

/** Base64url-encode an ArrayBuffer or typed array. */
export function toBase64Url(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < arr.length; i++) binary += String.fromCharCode(arr[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Decode a base64url string into bytes. */
export function fromBase64Url(str) {
  const padded = str.length % 4 === 0 ? str : str + "=".repeat(4 - (str.length % 4));
  const binary = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/** Constant-time string comparison for signatures. */
export function timingSafeEqual(a, b) {
  const left = encoder.encode(String(a));
  const right = encoder.encode(String(b));
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}

/* Importing an HMAC key is comparatively expensive, so cache per isolate. */
const keyCache = new Map();

async function hmacKey(secret) {
  const cached = keyCache.get(secret);
  if (cached) return cached;
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  keyCache.set(secret, key);
  return key;
}

async function sign(secret, body) {
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  return toBase64Url(sig);
}

/**
 * Sign a session payload.
 * @param {{uid: string}} payload
 * @param {string} secret
 * @returns {Promise<string>}
 */
export async function signSession(payload, secret) {
  const body = `v1.${toBase64Url(encoder.encode(JSON.stringify({
    uid: String(payload.uid),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS
  })))}`;
  return `${body}.${await sign(secret, body)}`;
}

/**
 * Verify a session token and return its payload, or null when invalid/expired.
 * @param {string} token
 * @param {string} secret
 * @returns {Promise<{uid: string, exp: number}|null>}
 */
export async function verifySession(token, secret) {
  if (!token || typeof token !== "string" || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return null;

  const body = `${parts[0]}.${parts[1]}`;
  let expected;
  try {
    expected = await sign(secret, body);
  } catch {
    return null;
  }
  if (!timingSafeEqual(expected, parts[2])) return null;

  let payload;
  try {
    payload = JSON.parse(decoder.decode(fromBase64Url(parts[1])));
  } catch {
    return null;
  }
  if (!payload || typeof payload.uid !== "string" || !payload.uid) return null;
  if (typeof payload.exp !== "number" || payload.exp * 1000 <= Date.now()) return null;
  return { uid: payload.uid, exp: payload.exp };
}

/** Parse a Cookie request header into a plain object. */
export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    const name = part.slice(0, eq).trim();
    if (!name) continue;
    const raw = part.slice(eq + 1).trim();
    try {
      out[name] = decodeURIComponent(raw);
    } catch {
      out[name] = raw;
    }
  }
  return out;
}

/** True when the request arrived over HTTPS. */
export function isSecureRequest(request) {
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return true;
  }
}

/**
 * Build a Set-Cookie value.
 * @param {string} name
 * @param {string} value
 * @param {{path?: string, maxAge?: number, secure?: boolean, httpOnly?: boolean}} [opts]
 */
export function serializeCookie(name, value, opts = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${opts.path || "/"}`);
  if (typeof opts.maxAge === "number") parts.push(`Max-Age=${opts.maxAge}`);
  if (opts.httpOnly !== false) parts.push("HttpOnly");
  parts.push("SameSite=Lax");
  if (opts.secure) parts.push("Secure");
  return parts.join("; ");
}

/**
 * Resolve the caller's session from the request cookie, or null.
 * @param {Request} request
 * @param {{SESSION_SECRET?: string}} env
 */
export async function readSession(request, env) {
  if (!env || !env.SESSION_SECRET) return null;
  const cookies = parseCookies(request.headers.get("Cookie"));
  return verifySession(cookies[SESSION_COOKIE], env.SESSION_SECRET);
}

/** Generate a random opaque token (hex) for OAuth state. */
export function randomToken(bytes = 16) {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}
