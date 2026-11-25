/*
 * Classic Byte — functions/book/_middleware.js
 *
 * Cloudflare Pages Middleware for /book/* routes.
 * Intercepts requests to /book/piece.html?slug=... (and pretty /book/piece?slug=...)
 * and rewrites <title>, <meta name="description">, <link rel="canonical">,
 * Open Graph, and Twitter Card tags at the edge so non-JS social crawlers
 * unfurl rich per-piece metadata instead of "Loading… — Classic Byte".
 */

import { buildPieceShareMeta, escapeAttr } from "../_shared/piece-meta.js";

const SLUG_RE = /^[a-z0-9-]+$/;

/**
 * Rewrites HTML response head tags using Cloudflare's HTMLRewriter (or an
 * injected test-compatible rewriter).
 */
export function applyPieceMetaRewriter(response, meta, RewriterCtor = HTMLRewriter) {
  const metaUpdates = [
    ['meta[name="description"]', "content", meta.description],
    ['link[rel="canonical"]', "href", meta.canonicalUrl],
    ['meta[property="og:type"]', "content", meta.type],
    ['meta[property="og:site_name"]', "content", meta.siteName],
    ['meta[property="og:locale"]', "content", meta.locale],
    ['meta[property="og:url"]', "content", meta.ogUrl],
    ['meta[property="og:title"]', "content", meta.title],
    ['meta[property="og:description"]', "content", meta.description],
    ['meta[property="og:image"]', "content", meta.image],
    ['meta[property="og:image:alt"]', "content", meta.imageAlt],
    ['meta[name="twitter:card"]', "content", meta.twitterCard],
    ['meta[name="twitter:title"]', "content", meta.title],
    ['meta[name="twitter:description"]', "content", meta.description],
    ['meta[name="twitter:image"]', "content", meta.image],
    ['meta[name="twitter:image:alt"]', "content", meta.imageAlt]
  ];

  let rewriter = new RewriterCtor().on("title", {
    element(el) {
      el.setInnerContent(meta.title);
    }
  });

  for (const [selector, attr, val] of metaUpdates) {
    if (!val) continue;
    rewriter = rewriter.on(selector, {
      element(el) {
        el.setAttribute(attr, val);
      }
    });
  }

  if (meta.author) {
    rewriter = rewriter.on("head", {
      element(el) {
        el.append(`<meta property="article:author" content="${escapeAttr(meta.author)}">\n`, {
          html: true
        });
      }
    });
  }

  return rewriter.transform(response);
}

async function fetchJsonAsset(env, originUrl, assetPath) {
  if (!env || !env.ASSETS || typeof env.ASSETS.fetch !== "function") {
    return null;
  }
  const assetUrl = new URL(assetPath, originUrl);
  const res = await env.ASSETS.fetch(new Request(assetUrl.toString()));
  if (!res.ok) return null;
  return res.json();
}

export async function onRequest(context) {
  const { request, env, next } = context;

  if (request.method !== "GET" && request.method !== "HEAD") {
    return next();
  }

  const url = new URL(request.url);
  const isPieceRoute =
    url.pathname === "/book/piece.html" || url.pathname === "/book/piece";
  if (!isPieceRoute) {
    return next();
  }

  const slug = (url.searchParams.get("slug") || "").trim();
  if (!SLUG_RE.test(slug)) {
    return next();
  }

  let response = await next();

  // Cloudflare Pretty URLs may issue a 308 from /book/piece.html -> /book/piece.
  // Resolve the underlying asset directly so crawlers get 200 HTML with piece tags.
  if (
    response.status >= 300 &&
    response.status < 400 &&
    env &&
    env.ASSETS &&
    typeof env.ASSETS.fetch === "function"
  ) {
    const prettyUrl = new URL(`/book/piece${url.search}`, url.origin);
    const prettyRes = await env.ASSETS.fetch(
      new Request(prettyUrl.toString(), { method: request.method })
    );
    if (prettyRes.ok) {
      response = prettyRes;
    }
  }

  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  if (response.status !== 200 || !contentType.includes("text/html")) {
    return response;
  }

  try {
    const [siteConfig, pieceData] = await Promise.all([
      fetchJsonAsset(env, url.origin, "/data/site.json"),
      fetchJsonAsset(env, url.origin, `/data/${encodeURIComponent(slug)}.json`)
    ]);

    if (!siteConfig || !pieceData) {
      return response;
    }

    const meta = buildPieceShareMeta(siteConfig, pieceData, slug);
    const headers = new Headers(response.headers);
    headers.delete("etag");
    headers.delete("content-length");

    const baseResponse = new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });

    return applyPieceMetaRewriter(baseResponse, meta);
  } catch (err) {
    console.warn("classic-byte: piece meta middleware fallback", err);
    return response;
  }
}
