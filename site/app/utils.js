/*
 * Classic Byte — utils.js
 *
 * Core utility functions: HTML escaping, JSON fetch wrapper, and stopwords.
 * Available as an ES module export and via window.Dom for classic scripts.
 */

export const $ = (sel, root) => (root || document).querySelector(sel);
export const $$ = (sel, root) => [...(root || document).querySelectorAll(sel)];

/**
 * Escapes characters for safe inclusion in HTML.
 * @param {any} s
 * @returns {string}
 */
export function esc(s) {
  if (s == null) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const jsonCache = new Map();

/**
 * Fetches JSON from a URL with error handling and per-page-load deduplication.
 * @param {string} url
 * @returns {Promise<any>}
 */
export function loadJson(url) {
  const key = typeof document !== "undefined"
    ? new URL(url, document.baseURI).href
    : String(url);
  if (jsonCache.has(key)) return jsonCache.get(key);

  const req = fetch(url).then((r) => {
    if (!r.ok) {
      throw new Error(`HTTP ${r.status} fetching ${url}`);
    }
    return r.json();
  }).catch((err) => {
    jsonCache.delete(key);
    throw err;
  });

  jsonCache.set(key, req);
  return req;
}

/**
 * Standard English stopwords for text processing and frequency calculations.
 */
export const STOPWORDS = new Set(
  ("a about above after again against all am an and any are as at be because been before " +
   "being below between both but by can could did do does done down during each few for from " +
   "further had has have he her here hers herself him himself his how i if in into is it its " +
   "just me my no not of off on once one or other our out over own shall she should so some " +
   "such than that the their theirs them themselves then there these they this those through " +
   "to under until up very was we were what when where which while who will with would you your").split(" ")
);

/* Backward compatibility: attach to window.Dom */
if (typeof window !== "undefined") {
  window.Dom = window.Dom || {};
  window.Dom.esc = esc;
  window.Dom._esc = esc;
  window.Dom.loadJson = loadJson;
  window.Dom.STOPWORDS = STOPWORDS;
  window.Dom.$ = $;
  window.Dom.$$ = $$;
  window.$ = window.$ || $;
}
