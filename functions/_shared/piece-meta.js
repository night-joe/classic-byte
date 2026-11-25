/*
 * Classic Byte — functions/_shared/piece-meta.js
 *
 * Pure helpers shared by Cloudflare Pages Functions for computing per-piece
 * Open Graph, Twitter Card, and canonical metadata from site.json and
 * site/data/{slug}.json.
 */

export function normalizeBaseUrl(baseUrl) {
  return String(baseUrl || "").trim().replace(/\/+$/, "");
}

export function resolveSiteUrl(baseUrl, pathOrUrl = "/") {
  const raw = String(pathOrUrl || "/").trim();
  if (/^https?:\/\//i.test(raw)) return raw;

  const base = normalizeBaseUrl(baseUrl);
  if (!base) return raw;
  if (!raw || raw === "/") return `${base}/`;
  if (raw.startsWith("?")) return `${base}/${raw}`;

  const cleanPath = raw.startsWith("/") ? raw : `/${raw}`;
  return `${base}${cleanPath}`;
}

export function formatPdLabel(pd) {
  const jurisdiction = pd && pd.jurisdiction ? String(pd.jurisdiction).trim() : "";
  if (!jurisdiction || /^worldwide$/i.test(jurisdiction)) {
    return "Public domain";
  }
  return `Public domain (${jurisdiction})`;
}

export function truncateDescription(text, maxLen = 220) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean || clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > Math.floor(maxLen * 0.6) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,;:\s]+$/, "")}…`;
}

export function escapeAttr(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Computes canonical, Open Graph, and Twitter Card metadata for a piece.
 * @param {object} siteConfig
 * @param {object} pieceData
 * @param {string} [requestedSlug]
 * @returns {object}
 */
export function buildPieceShareMeta(siteConfig = {}, pieceData = {}, requestedSlug = "") {
  const slug = String(pieceData.slug || requestedSlug || "").trim();
  const siteName = siteConfig.siteName || "Classic Byte";
  const pdLabel = formatPdLabel(pieceData.pd);

  const title = `${pieceData.title} — ${pieceData.author}, ${siteName}`;
  const fallbackDesc = `${pieceData.title} by ${pieceData.author} (${pieceData.year}) — ${pdLabel}. Reading room, curated quotes, and word cloud on ${siteName}.`;
  const description = truncateDescription(pieceData.remark || fallbackDesc, 220);

  const canonicalUrl = resolveSiteUrl(
    siteConfig.baseUrl,
    `/book/piece.html?slug=${encodeURIComponent(slug)}`
  );
  const image = resolveSiteUrl(
    siteConfig.baseUrl,
    pieceData.ogImage || siteConfig.defaultImage || "/assets/og-default.png"
  );
  const imageAlt = pieceData.ogImage
    ? `${pieceData.title} by ${pieceData.author} (${pieceData.year}) — ${siteName}`
    : (siteConfig.defaultImageAlt || title);

  return {
    slug,
    siteName,
    title,
    description,
    canonicalUrl,
    ogUrl: canonicalUrl,
    type: "article",
    author: pieceData.author || "",
    image,
    imageAlt,
    twitterCard: siteConfig.twitterCard || "summary_large_image",
    locale: siteConfig.locale || "en_US"
  };
}
