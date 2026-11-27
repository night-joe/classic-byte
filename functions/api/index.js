/*
 * Classic Byte — functions/api/index.js
 *
 * JSON endpoints for synced reader state.
 *
 *   GET /api/me      → { configured, user }
 *   GET /api/state   → { state: {reads, theme}, updatedAt }
 *   PUT /api/state   → merge a client patch, return the merged state
 *
 * All responses are `no-store`: they are per-user and cookie-dependent.
 * State is keyed by the internal user id, never by email or Google subject,
 * so a Google-side email change cannot orphan a reader's history.
 */

import { readSession } from "../_shared/session.js";
import { isAuthConfigured } from "./auth.js";
import { json, isSameOriginRequest, readJsonBody } from "../_shared/http.js";
import { mergeState, parseStoredState } from "../_shared/reader-state.js";

const PUBLIC_COLUMNS = "id, email, name, picture";

async function loadUser(env, uid) {
  if (!uid) return null;
  return env.DB.prepare(
    `SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = ?1`
  ).bind(uid).first();
}

async function loadState(env, uid) {
  const row = await env.DB.prepare(
    "SELECT data, updated_at FROM user_state WHERE user_id = ?1"
  ).bind(uid).first();
  return {
    state: row ? parseStoredState(row.data) : { reads: {}, theme: null },
    updatedAt: row ? row.updated_at : null
  };
}

/** GET /api/me */
async function handleMe(request, env) {
  const configured = isAuthConfigured(env);
  if (!configured) return json({ configured: false, user: null });

  let session = null;
  try {
    session = await readSession(request, env);
  } catch (err) {
    console.warn("classic-byte: session read failed", err);
  }
  if (!session) return json({ configured: true, user: null });

  const user = await loadUser(env, session.uid);
  if (!user) return json({ configured: true, user: null });

  return json({
    configured: true,
    user: { id: user.id, name: user.name, email: user.email, picture: user.picture }
  });
}

/** GET /api/state */
async function handleStateGet(request, env) {
  const session = await readSession(request, env);
  if (!session) return json({ error: "not signed in" }, 401);
  const result = await loadState(env, session.uid);
  return json(result);
}

/** PUT /api/state */
async function handleStatePut(request, env) {
  // SameSite=Lax already blocks this cookie on cross-site POST/PUT, but an
  // explicit Origin check keeps non-browser clients honest too.
  if (!isSameOriginRequest(request)) {
    return json({ error: "cross-origin request rejected" }, 403);
  }

  const session = await readSession(request, env);
  if (!session) return json({ error: "not signed in" }, 401);

  const body = await readJsonBody(request);
  if (!body.ok) return json({ error: body.error }, body.status);

  const existing = await loadState(env, session.uid);
  const merged = mergeState(existing.state, body.value);

  await env.DB.prepare(
    `INSERT INTO user_state (user_id, data, updated_at)
     VALUES (?1, ?2, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET
       data = excluded.data,
       updated_at = excluded.updated_at`
  ).bind(session.uid, JSON.stringify(merged)).run();

  return json({ state: merged, updatedAt: new Date().toISOString() });
}

/** Router for /api/* */
export async function handleApi(request, env) {
  const { pathname } = new URL(request.url);

  if (pathname === "/api/me") {
    if (request.method !== "GET") return json({ error: "method not allowed" }, 405);
    return handleMe(request, env);
  }

  if (pathname === "/api/state") {
    if (request.method === "GET") return handleStateGet(request, env);
    if (request.method === "PUT") return handleStatePut(request, env);
    return json({ error: "method not allowed" }, 405);
  }

  return json({ error: "not found" }, 404);
}
