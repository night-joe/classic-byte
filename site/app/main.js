/*
 * Classic Byte — main.js
 *
 * ES Module Aggregator & Application Bootstrapper.
 * Re-exports modular APIs and maintains 100% backward compatibility via window.Dom.
 */

import { $, $$, esc, loadJson, STOPWORDS } from "./utils.js";
import { renderNav, renderDustMotes, renderTags, formatEditionDate } from "./nav.js";
import { renderQuotes, quoteCard, ensureFuse } from "./quotes.js";
import {
  CARD_WIDTH,
  CARD_HEIGHT,
  splitQuoteLines,
  buildQuoteShareUrl,
  formatRichQuote,
  buildShareCardSpec,
  wrapQuoteSegments,
  copyTextWithFallback,
  drawQuoteShareCard,
  quoteShareCardToBlob,
  downloadQuoteCardPng,
  copyQuoteCardImage,
  openQuoteShareModal,
  jumpToQuoteLine,
  scrollToQuoteHash
} from "./quote-card.js";
import { renderWordcloud, wordFrequencies } from "./wordcloud.js";
import { renderReadershipTicker, recordPieceVisit, computeReadershipMetrics } from "./ticker.js";
import {
  loadSiteConfig,
  normalizeBaseUrl,
  resolveSiteUrl,
  buildPieceUrl,
  buildHeadMeta,
  applySiteMeta
} from "./site-config.js";

/* Re-export all submodules for direct consumer imports */
export { $, $$, esc, loadJson, STOPWORDS };
export { renderNav, renderDustMotes, renderTags, formatEditionDate };
export { renderQuotes, quoteCard, ensureFuse };
export {
  CARD_WIDTH,
  CARD_HEIGHT,
  splitQuoteLines,
  buildQuoteShareUrl,
  formatRichQuote,
  buildShareCardSpec,
  wrapQuoteSegments,
  copyTextWithFallback,
  drawQuoteShareCard,
  quoteShareCardToBlob,
  downloadQuoteCardPng,
  copyQuoteCardImage,
  openQuoteShareModal,
  jumpToQuoteLine,
  scrollToQuoteHash
};
export { renderWordcloud, wordFrequencies };
export { renderReadershipTicker, recordPieceVisit, computeReadershipMetrics };
export {
  loadSiteConfig,
  normalizeBaseUrl,
  resolveSiteUrl,
  buildPieceUrl,
  buildHeadMeta,
  applySiteMeta
};



/* ----------------------------------------------------------------- initPage */
const PAGE_HOOKS = {
  raven: (data) => {
    renderQuotes($("#quotes"), data.quotes || [], { searchEl: "#quote-search" });
    const canvas = $("#wordcloud canvas") || $("#wordcloud");
    const wcFn = window.Dom?.renderWordcloud || renderWordcloud;
    if (canvas) requestAnimationFrame(() => wcFn(canvas, data.text || ""));
  }
};

export function initPage(opts = {}) {
  const page = opts.page || "";
  renderNav();
  renderDustMotes();
  if (page === "catalog" || opts.meta) {
    const descEl = typeof document !== "undefined"
      ? document.querySelector('meta[name="description"]')
      : null;
    applySiteMeta({
      path: "/",
      title: typeof document !== "undefined" ? document.title : undefined,
      description: descEl ? descEl.getAttribute("content") : undefined,
      ...(opts.meta || {})
    });
  }
  const render = (data) => {
    const hook = PAGE_HOOKS[page] || (() => {});
    hook(data);
    if (opts.onData) opts.onData(data);
  };
  if (opts.data) {
    render(opts.data);
  } else if (opts.dataUrl) {
    loadJson(opts.dataUrl).then(render).catch((e) => console.error("classic-byte:", e));
  }
}

/* ---------------------------------------------------------- hydratePiece */
/**
 * Universal template-page bootstrapper: fetches /data/{slug}.json, then populates
 * the piece hero, text excerpt, wordcloud, quotes, and metadata.
 */
export function hydratePiece(slug) {
  recordPieceVisit(slug);
  renderNav();
  renderDustMotes();

  return Promise.all([
    loadJson(`../data/${encodeURIComponent(slug)}.json`),
    loadSiteConfig().catch(() => null)
  ]).then(([data, siteConfig]) => {
    /* ----- title bar / meta ----- */
    document.title = `${data.title} — ${data.author}, classic byte`;

    const titleEl = document.getElementById("piece-title");
    if (titleEl) titleEl.textContent = data.title;

    const jurisdiction = data.pd && data.pd.jurisdiction
      ? String(data.pd.jurisdiction)
      : "";
    const pdLabel = !jurisdiction || /^worldwide$/i.test(jurisdiction)
      ? "Public domain"
      : `Public domain (${jurisdiction})`;

    const subEl = document.getElementById("piece-subtitle");
    if (subEl) {
      subEl.innerHTML =
        `by <em>${esc(data.author)}</em> · ${esc(String(data.year))} · ${esc(data.type)} · ${esc(pdLabel)}`;
    }

    /* ----- tags ----- */
    renderTags(document.getElementById("tags"), data.tags);

    /* ----- text excerpt (first two stanzas / paragraphs) ----- */
    const textBody = document.getElementById("text-body");
    if (textBody && data.text) {
      const paras = data.text.split(/\n\n/).slice(0, 2);
      textBody.innerHTML = paras
        .map((p) => `<p>${esc(p).replace(/\n/g, "<br>\n       ")}</p>`)
        .join("\n");
    }

    /* ----- wordcloud ----- */
    const canvas = document.getElementById("wordcloud");
    const wordcloudFn = window.Dom?.renderWordcloud || renderWordcloud;
    if (canvas) {
      requestAnimationFrame(() => wordcloudFn(canvas, data.text || "", { title: data.title }));
    }

    /* ----- quotes ----- */
    renderQuotes(
      document.getElementById("quotes"),
      data.quotes || [],
      {
        searchEl: "#quote-search",
        baseUrl: siteConfig?.baseUrl || "",
        pdLabel,
        piece: {
          slug,
          title: data.title,
          author: data.author,
          year: data.year,
          form: data.form || data.type,
          pdLabel,
          baseUrl: siteConfig?.baseUrl || ""
        }
      }
    );

    /* ----- footer ----- */
    const footerEl = document.getElementById("piece-footer");
    if (footerEl) {
      const source = data.pd && data.pd.source
        ? ` · Text source: ${data.pd.source}`
        : "";
      footerEl.textContent = `${data.author} · ${data.year} · ${pdLabel}${source}`;
    }

    /* ----- aria label for wordcloud ----- */
    const wcDiv = $(".wordcloud[role='img']");
    if (wcDiv) wcDiv.setAttribute("aria-label", `Word cloud of ${data.title}`);

    /* ----- aria label for text section ----- */
    const textSection = $("section.text-excerpt");
    if (textSection) textSection.setAttribute("aria-label", `Opening of ${data.title}`);

    /* ----- canonical & share meta from site.json ----- */
    const pieceDescription = data.remark
      ? String(data.remark)
      : `${data.title} by ${data.author} (${data.year}) — ${pdLabel}. Reading room, curated quotes, and word cloud on Classic Byte.`;
    applySiteMeta({
      path: `/book/piece.html?slug=${encodeURIComponent(slug)}`,
      title: `${data.title} — ${data.author}, Classic Byte`,
      description: pieceDescription,
      image: data.ogImage || undefined,
      imageAlt: data.ogImage
        ? `${data.title} by ${data.author} (${data.year}) — Classic Byte`
        : undefined,
      author: data.author || undefined,
      type: "article"
    });

    return data;
  });
}

/* ---------------------------------------------------------- renderCatalog */
/**
 * Renders a catalog grid into the given container.
 * Delegates to window.Dom.renderCatalog if catalog.js has loaded an enhanced version.
 */
export function renderCatalog(manifestUrl, containerEl) {
  if (typeof window !== "undefined" && window.Dom?.renderCatalog && window.Dom.renderCatalog !== renderCatalog) {
    return window.Dom.renderCatalog(manifestUrl, containerEl);
  }
  if (!containerEl) return Promise.resolve();

  return loadJson(manifestUrl).then((manifest) => {
    containerEl.innerHTML = manifest.map((p) => {
      const isReady = p.status === "ready";
      const href = isReady ? `book/piece.html?slug=${encodeURIComponent(p.slug)}` : "#";
      const cls  = isReady ? "piece-card ready" : "piece-card pending";
      const meta = isReady
        ? `${esc(p.author)} · ${esc(String(p.year))} · ${esc(p.type)} · ready`
        : `${esc(p.author)} · Coming soon`;
      const tags = (p.tags || [])
        .map((t) => `<span class="tag">${esc(t)}</span>`)
        .join(" ");

      return `<li>
        <a class="${cls}" href="${href}"${isReady ? "" : ' aria-disabled="true" tabindex="-1"'}
           style="${isReady ? "" : "opacity:0.45;pointer-events:none;"}">
          <strong class="pc-title">${esc(p.title)}</strong>
          <span class="pc-meta">${meta}</span>
          ${tags ? `<span class="pc-tags">${tags}</span>` : ""}
        </a>
      </li>`;
    }).join("\n");
  });
}

/* --------------------------------------------------- Unified Dom Object */
export const Dom = {
  $,
  $$,
  esc,
  _esc: esc,
  loadJson,
  STOPWORDS,
  renderNav,
  renderDustMotes,
  renderTags,
  quoteCard,
  renderQuotes,
  ensureFuse,
  CARD_WIDTH,
  CARD_HEIGHT,
  splitQuoteLines,
  buildQuoteShareUrl,
  formatRichQuote,
  buildShareCardSpec,
  wrapQuoteSegments,
  copyTextWithFallback,
  drawQuoteShareCard,
  quoteShareCardToBlob,
  downloadQuoteCardPng,
  copyQuoteCardImage,
  openQuoteShareModal,
  jumpToQuoteLine,
  scrollToQuoteHash,
  wordFrequencies,
  renderWordcloud,
  renderReadershipTicker,
  recordPieceVisit,
  computeReadershipMetrics,
  loadSiteConfig,
  normalizeBaseUrl,
  resolveSiteUrl,
  buildPieceUrl,
  buildHeadMeta,
  applySiteMeta,
  initPage,
  hydratePiece,
  renderCatalog
};

/* Attach to window for global backwards compatibility */
if (typeof window !== "undefined") {
  window.Dom = Object.assign(window.Dom || {}, Dom);
  window.$ = window.$ || $;
}

export default Dom;
