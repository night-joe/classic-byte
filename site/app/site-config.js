/*
 * Classic Byte — site-config.js
 *
 * Single-source-of-truth reader for site/data/site.json.
 * Resolves canonical URLs, Open Graph / Twitter metadata, and site-wide defaults
 * from one config file so changing baseUrl updates the entire site.
 */

import { loadJson } from "./utils.js";

const configCache = new Map();

/**
 * Normalizes a base URL by trimming whitespace and stripping trailing slashes.
 * @param {string} baseUrl
 * @returns {string}
 */
export function normalizeBaseUrl(baseUrl) {
  return String(baseUrl || "").trim().replace(/\/+$/, "");
}

/**
 * Resolves a site-relative path (or already-absolute URL) against baseUrl.
 * @param {string} baseUrl
 * @param {string} [pathOrUrl="/"]
 * @returns {string}
 */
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

/**
 * Builds the canonical URL for a reading-room piece page.
 * @param {string} baseUrl
 * @param {string} [slug]
 * @returns {string}
 */
export function buildPieceUrl(baseUrl, slug) {
  if (!slug) return resolveSiteUrl(baseUrl, "/book/piece.html");
  return resolveSiteUrl(baseUrl, `/book/piece.html?slug=${encodeURIComponent(slug)}`);
}

/**
 * Returns the relative path to site/data/site.json from the current page.
 * @returns {string}
 */
export function defaultSiteConfigUrl() {
  const isSubdir =
    typeof window !== "undefined" &&
    window.location &&
    window.location.pathname.includes("/book/");
  return isSubdir ? "../data/site.json" : "data/site.json";
}

/**
 * Fetches and caches site configuration from site/data/site.json.
 * @param {string} [configUrl]
 * @param {{ force?: boolean }} [opts]
 * @returns {Promise<object>}
 */
export function loadSiteConfig(configUrl, opts = {}) {
  const url = configUrl || defaultSiteConfigUrl();
  if (!opts.force && configCache.has(url)) {
    return configCache.get(url);
  }
  const promise = loadJson(url).catch((err) => {
    configCache.delete(url);
    throw err;
  });
  configCache.set(url, promise);
  return promise;
}

/**
 * Merges site.json defaults with per-page metadata overrides.
 * @param {object} config
 * @param {object} [overrides]
 * @returns {object}
 */
export function buildHeadMeta(config = {}, overrides = {}) {
  const baseUrl = normalizeBaseUrl(config.baseUrl || "");
  const siteName = overrides.siteName || config.siteName || "Classic Byte";
  const path = overrides.path != null ? overrides.path : "/";
  const canonicalUrl = baseUrl ? resolveSiteUrl(baseUrl, path) : "";
  const ogUrl = overrides.ogUrl
    ? resolveSiteUrl(baseUrl, overrides.ogUrl)
    : canonicalUrl;

  const rawImage =
    overrides.image != null ? overrides.image : (config.defaultImage || "");
  const image = rawImage
    ? (baseUrl ? resolveSiteUrl(baseUrl, rawImage) : rawImage)
    : "";

  return {
    canonicalUrl,
    ogUrl,
    siteName,
    title: overrides.title || siteName,
    description:
      overrides.description != null
        ? overrides.description
        : (config.description || ""),
    image,
    imageAlt:
      overrides.imageAlt != null
        ? overrides.imageAlt
        : (config.defaultImageAlt || ""),
    type: overrides.type || "website",
    author: overrides.author || "",
    twitterCard:
      overrides.twitterCard || config.twitterCard || "summary_large_image",
    locale: overrides.locale || config.locale || "en_US"
  };
}

function upsertLink(rel, href) {
  if (typeof document === "undefined" || !document.head || !href) return;
  let link = document.head.querySelector(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", rel);
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
}

function upsertMeta(attrName, attrValue, content) {
  if (typeof document === "undefined" || !document.head || !content) return;
  let tag = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attrName, attrValue);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

/**
 * Loads site.json and updates <link rel="canonical"> and Open Graph / Twitter tags.
 * Safe no-op on fetch failure so page rendering is never blocked.
 * @param {object} [overrides]
 * @param {string} [configUrl]
 * @returns {Promise<object|null>}
 */
export async function applySiteMeta(overrides = {}, configUrl) {
  try {
    const config = await loadSiteConfig(configUrl);
    const meta = buildHeadMeta(config, overrides);

    upsertLink("canonical", meta.canonicalUrl);
    if (overrides.description) {
      upsertMeta("name", "description", meta.description);
    }

    upsertMeta("property", "og:type", meta.type);
    upsertMeta("property", "og:site_name", meta.siteName);
    upsertMeta("property", "og:locale", meta.locale);
    upsertMeta("property", "og:url", meta.ogUrl);
    upsertMeta("property", "og:title", meta.title);
    upsertMeta("property", "og:description", meta.description);
    upsertMeta("property", "og:image", meta.image);
    upsertMeta("property", "og:image:alt", meta.imageAlt);
    if (meta.author) {
      upsertMeta("property", "article:author", meta.author);
    }

    upsertMeta("name", "twitter:card", meta.twitterCard);
    upsertMeta("name", "twitter:title", meta.title);
    upsertMeta("name", "twitter:description", meta.description);
    upsertMeta("name", "twitter:image", meta.image);
    upsertMeta("name", "twitter:image:alt", meta.imageAlt);

    return meta;
  } catch (err) {
    console.warn("classic-byte: could not apply site meta", err);
    return null;
  }
}

/* Backward compatibility: attach to window.Dom */
if (typeof window !== "undefined") {
  window.Dom = window.Dom || {};
  window.Dom.normalizeBaseUrl = normalizeBaseUrl;
  window.Dom.resolveSiteUrl = resolveSiteUrl;
  window.Dom.buildPieceUrl = buildPieceUrl;
  window.Dom.loadSiteConfig = loadSiteConfig;
  window.Dom.buildHeadMeta = buildHeadMeta;
  window.Dom.applySiteMeta = applySiteMeta;
}
