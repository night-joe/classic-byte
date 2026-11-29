/*
 * Classic Byte — functions/api/auth.js
 *
 * Google Sign-In using the OAuth 2.0 authorization-code flow.
 *
 *   GET  /auth/google            → redirect to Google's consent screen
 *   GET  /auth/google/callback   → verify state, exchange the code, set session
 *   POST /auth/logout            → clear the session cookie
 *
 * The authorization-code exchange happens here, on the Worker, so the client
 * secret never reaches the browser. User identity is read from Google's
 * userinfo endpoint over TLS immediately after the exchange, which means no
 * client-supplied profile data is ever trusted.
 *
 * No popup is used, so the site's `Cross-Origin-Opener-Policy: same-origin`
 * header does not need to be relaxed.
 */

import {
  SESSION_COOKIE,
  ME_COOKIE,
  OAUTH_STATE_COOKIE,
  SESSION_TTL_SECONDS,
  OAUTH_STATE_TTL_SECONDS,
  signSession,
  readSession,
  parseCookies,
  serializeCookie,
  isSecureRequest,
  randomToken,
  timingSafeEqual
} from "../_shared/session.js";
import { json, htmlError } from "../_shared/http.js";

const GOOGLE_AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";

/** All required bindings and secrets are present. */
export function isAuthConfigured(env) {
  return Boolean(
    env &&
    env.GOOGLE_CLIENT_ID &&
    env.GOOGLE_CLIENT_SECRET &&
    env.SESSION_SECRET &&
    env.DB
  );
}

const NOT_CONFIGURED_DETAIL =
  "Google sign-in is not configured on this deployment yet. See " +
  "docs/integration/google-sign-in.md for the setup steps.";

/**
 * Only allow same-site absolute paths as post-login destinations.
 * Rejects protocol-relative ("//evil.com"), absolute URLs, and API routes.
 */
export function safeRedirectPath(value) {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  if (value.startsWith("//")) return "/";
  if (value.length > 512) return "/";
  if (/[\r\n]/.test(value)) return "/";
  if (value.startsWith("/auth") || value.startsWith("/api")) return "/";
  return value;
}

function redirectResponse(location, cookies, secure) {
  const headers = new Headers();
  headers.set("Location", location);
  headers.set("Cache-Control", "no-store");
  for (const cookie of cookies) {
    headers.append("Set-Cookie", serializeCookie(cookie.name, cookie.value, {
      path: cookie.path,
      maxAge: cookie.maxAge,
      secure,
      httpOnly: cookie.httpOnly
    }));
  }
  return new Response(null, { status: 302, headers });
}

/* ------------------------------------------------------------------ start */

async function handleStart(request, env) {
  if (!isAuthConfigured(env)) {
    return htmlError(503, "Sign-in unavailable", NOT_CONFIGURED_DETAIL);
  }

  const url = new URL(request.url);
  const redirectTo = safeRedirectPath(url.searchParams.get("redirect"));
  const state = randomToken(16);

  const authorize = new URL(GOOGLE_AUTHORIZE_URL);
  authorize.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  authorize.searchParams.set("redirect_uri", `${url.origin}/auth/google/callback`);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("scope", "openid email profile");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("prompt", "select_account");
  authorize.searchParams.set("access_type", "online");

  return redirectResponse(authorize.toString(), [
    {
      name: OAUTH_STATE_COOKIE,
      value: JSON.stringify({ state, redirectTo }),
      path: "/auth",
      maxAge: OAUTH_STATE_TTL_SECONDS,
      httpOnly: true
    }
  ], isSecureRequest(request));
}

/* --------------------------------------------------------------- callback */

async function exchangeCode(code, redirectUri, env) {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json"
    },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: "authorization_code"
    }).toString()
  });

  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  if (!data || !data.access_token) return null;
  return data;
}

async function fetchProfile(accessToken) {
  const res = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" }
  });
  if (!res.ok) return null;
  const profile = await res.json().catch(() => null);
  if (!profile || !profile.sub) return null;
  return profile;
}

function truncate(value, max) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

/**
 * Insert or refresh the user row, then return the internal record.
 * `ON CONFLICT` keeps a single identity per Google subject.
 */
async function upsertUser(env, profile) {
  const sub = truncate(profile.sub, 255);
  if (!sub) return null;

  const email = truncate(profile.email, 320);
  const name = truncate(profile.name, 200);
  const picture = truncate(profile.picture, 500);

  await env.DB.prepare(
    `INSERT INTO users (id, google_sub, email, name, picture)
     VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(google_sub) DO UPDATE SET
       email = excluded.email,
       name = excluded.name,
       picture = excluded.picture,
       last_login_at = datetime('now')`
  ).bind(crypto.randomUUID(), sub, email, name, picture).run();

  return env.DB.prepare(
    "SELECT id, email, name, picture FROM users WHERE google_sub = ?1"
  ).bind(sub).first();
}

async function handleCallback(request, env) {
  if (!isAuthConfigured(env)) {
    return htmlError(503, "Sign-in unavailable", NOT_CONFIGURED_DETAIL);
  }

  const url = new URL(request.url);
  const secure = isSecureRequest(request);
  const fail = (reason) => redirectResponse(`/?auth=error&reason=${reason}`, [
    { name: OAUTH_STATE_COOKIE, value: "", path: "/auth", maxAge: 0, httpOnly: true }
  ], secure);

  if (url.searchParams.get("error")) return fail("cancelled");

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return fail("missing_code");

  // The state cookie is the CSRF anchor: it must exist and match exactly.
  const cookies = parseCookies(request.headers.get("Cookie"));
  let expected = null;
  try {
    expected = JSON.parse(cookies[OAUTH_STATE_COOKIE] || "");
  } catch {
    expected = null;
  }
  if (!expected || typeof expected.state !== "string" || !timingSafeEqual(expected.state, state)) {
    return fail("bad_state");
  }

  const token = await exchangeCode(code, `${url.origin}/auth/google/callback`, env);
  if (!token) return fail("token_exchange");

  const profile = await fetchProfile(token.access_token);
  if (!profile) return fail("profile");

  let user;
  try {
    user = await upsertUser(env, profile);
  } catch (err) {
    console.warn("classic-byte: could not persist user", err);
    return fail("storage");
  }
  if (!user) return fail("storage");

  const session = await signSession({ uid: user.id }, env.SESSION_SECRET);
  const destination = safeRedirectPath(expected.redirectTo);

  return redirectResponse(destination, [
    {
      name: SESSION_COOKIE,
      value: session,
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
      httpOnly: true
    },
    {
      name: ME_COOKIE,
      value: JSON.stringify({
        id: user.id,
        name: user.name,
        picture: user.picture
      }),
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
      httpOnly: false
    },
    { name: OAUTH_STATE_COOKIE, value: "", path: "/auth", maxAge: 0, httpOnly: true }
  ], secure);
}

/* ----------------------------------------------------------------- logout */

async function handleLogout(request, env) {
  const secure = isSecureRequest(request);
  return redirectResponse("/", [
    { name: SESSION_COOKIE, value: "", path: "/", maxAge: 0, httpOnly: true },
    { name: ME_COOKIE, value: "", path: "/", maxAge: 0, httpOnly: false }
  ], secure);
}

/* ----------------------------------------------------------------- router */

export async function handleAuth(request, env) {
  const { pathname } = new URL(request.url);

  if (pathname === "/auth/google") {
    if (request.method !== "GET") return json({ error: "method not allowed" }, 405);
    return handleStart(request, env);
  }

  if (pathname === "/auth/google/callback") {
    if (request.method !== "GET") return json({ error: "method not allowed" }, 405);
    return handleCallback(request, env);
  }

  if (pathname === "/auth/logout") {
    if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
    return handleLogout(request, env);
  }

  return json({ error: "not found" }, 404);
}

export { readSession };
