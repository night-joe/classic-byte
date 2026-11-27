/*
 * Classic Byte — functions/_shared/reader-state.js
 *
 * Validation and merge rules for synced reader state.
 *
 * The client stores reads as `cb_reads` ({slug: visitCount}) and the theme as
 * `cb-theme` ("light" | "dark"). Synced state mirrors that shape so the
 * browser remains the source of truth offline.
 *
 * Merge policy is deliberately conservative and idempotent:
 *   - reads:  max(local, stored) per slug — a visit count is a high-water
 *             mark, never a sum, so replaying a PUT cannot inflate it.
 *   - theme:  the newest explicit choice wins (last write wins).
 *
 * Pure functions only — no I/O — so this module is easy to reason about and
 * to exercise without a Worker runtime.
 */

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const MAX_READS = 500;
const MAX_VISIT_COUNT = 100000;

/** Return true when `slug` matches the safe URL/D1 piece identifier pattern. */
export function isValidSlug(slug) {
  return typeof slug === "string" && SLUG_RE.test(slug);
}

/**
 * Coerce arbitrary input into a well-formed state object.
 * Unknown keys, malformed slugs and negative/huge counts are dropped.
 *
 * @param {unknown} input
 * @returns {{reads?: Record<string, number>, theme?: "light"|"dark"}}
 */
export function sanitizeState(input) {
  const out = {};
  if (!input || typeof input !== "object") return out;

  const reads = input.reads;
  if (reads && typeof reads === "object" && !Array.isArray(reads)) {
    const clean = {};
    let kept = 0;
    for (const [slug, raw] of Object.entries(reads)) {
      if (kept >= MAX_READS) break;
      if (!SLUG_RE.test(slug)) continue;
      const count = Math.floor(Number(raw));
      if (!Number.isFinite(count) || count <= 0) continue;
      clean[slug] = Math.min(count, MAX_VISIT_COUNT);
      kept += 1;
    }
    out.reads = clean;
  }

  if (input.theme === "light" || input.theme === "dark") {
    out.theme = input.theme;
  }

  return out;
}

/**
 * Merge a client patch into stored state.
 *
 * @param {unknown} existing state previously stored for the user
 * @param {unknown} incoming patch sent by the client
 * @returns {{reads: Record<string, number>, theme: "light"|"dark"|null}}
 */
export function mergeState(existing, incoming) {
  const base = sanitizeState(existing);
  const patch = sanitizeState(incoming);

  const reads = { ...(base.reads || {}) };
  for (const [slug, count] of Object.entries(patch.reads || {})) {
    reads[slug] = Math.max(reads[slug] || 0, count);
  }

  return {
    reads,
    theme: patch.theme || base.theme || null
  };
}

/** Normalise a stored JSON string into state, tolerating corrupt rows. */
export function parseStoredState(raw) {
  if (!raw) return sanitizeState(null);
  try {
    return sanitizeState(JSON.parse(raw));
  } catch {
    return sanitizeState(null);
  }
}
