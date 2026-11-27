/*
 * Classic Byte — functions/api/index.js
 *
 * JSON endpoints for synced reader state and anonymous 7-day readership index.
 *
 *   GET  /api/me          → { configured, user }
 *   GET  /api/state       → { state: {reads, theme}, updatedAt }
 *   PUT  /api/state       → merge a client patch, return the merged state
 *   GET  /api/readership  → { configured, total7d, windowDays, pieces }
 *   POST /api/reads       → increment today's anonymous read counter for { slug }
 *
 * Per-user endpoints are `no-store` and cookie-dependent; state is keyed by
 * the internal user id so a Google-side email change cannot orphan history.
 */

import { readSession } from "../_shared/session.js";
import { isAuthConfigured } from "./auth.js";
import { json, isSameOriginRequest, readJsonBody } from "../_shared/http.js";
import { mergeState, parseStoredState, isValidSlug } from "../_shared/reader-state.js";
import { computeReadership } from "../_shared/readership.js";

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

/** GET /api/readership */
async function handleReadershipGet(env) {
  if (!env || !env.DB) {
    return json({ configured: false, total7d: 0, windowDays: 7, pieces: [] });
  }
  try {
    const result = await env.DB.prepare(
      "SELECT slug, day, count FROM piece_reads_daily WHERE day >= date('now', '-13 days')"
    ).all();
    const payload = computeReadership(result && result.results ? result.results : []);
    return json(
      { configured: true, ...payload },
      200,
      { "Cache-Control": "public, max-age=120, stale-while-revalidate=300" }
    );
  } catch (err) {
    console.warn("classic-byte: readership query failed", err);
    return json({ configured: false, total7d: 0, windowDays: 7, pieces: [] });
  }
}

/** POST /api/reads */
async function handleReadPost(request, env) {
  if (!isSameOriginRequest(request)) {
    return json({ error: "cross-origin request rejected" }, 403);
  }

  const body = await readJsonBody(request, 2048);
  if (!body.ok) return json({ error: body.error }, body.status);

  const slug = typeof body.value.slug === "string" ? body.value.slug.trim() : "";
  if (!isValidSlug(slug)) {
    return json({ error: "invalid slug" }, 400);
  }

  if (env && env.ASSETS && typeof env.ASSETS.fetch === "function") {
    const dataUrl = new URL(`/data/${encodeURIComponent(slug)}.json`, request.url);
    const assetRes = await env.ASSETS.fetch(new Request(dataUrl.toString()));
    if (!assetRes.ok) {
      return json({ error: "unknown piece" }, 404);
    }
  }

  if (!env || !env.DB) {
    return json({ ok: false, configured: false });
  }

  try {
    await env.DB.prepare(
      `INSERT INTO piece_reads_daily (slug, day, count)
       VALUES (?1, date('now'), 1)
       ON CONFLICT(slug, day) DO UPDATE SET count = count + 1`
    ).bind(slug).run();
    return json({ ok: true, slug });
  } catch (err) {
    console.warn("classic-byte: readership increment failed", err);
    return json({ ok: false, configured: false });
  }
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

  if (pathname === "/api/readership") {
    if (request.method !== "GET") return json({ error: "method not allowed" }, 405);
    return handleReadershipGet(env);
  }

  if (pathname === "/api/reads") {
    if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
    return handleReadPost(request, env);
  }

  return json({ error: "not found" }, 404);
}
