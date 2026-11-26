/*
 * Classic Byte — quotes.js
 *
 * Searchable quote gallery with fuzzy search (Fuse.js lazy-loading friendly),
 * rich copy, reading-room line jump, and 1200x630 Quote Share Card export.
 * Available as an ES module export and via window.Dom for classic scripts.
 */

import { esc, $ } from "./utils.js";
import {
  formatRichQuote,
  copyTextWithFallback,
  openQuoteShareModal,
  jumpToQuoteLine
} from "./quote-card.js";

const listState = new WeakMap();
const boundSearchInputs = new WeakMap();

/**
 * Builds the HTML string for a single quote card.
 * @param {object} q - Quote object: { text, author, title, line, bookshelf, page }
 * @param {object} [opts] - Rendering options: { index, skipId, showJump }
 * @returns {string} HTML markup
 */
export function quoteCard(q, opts = {}) {
  const meta = [q.line ? `line ${q.line}` : null, q.bookshelf || q.page || null]
    .filter(Boolean)
    .join(" · ");
  const cite = [q.author, q.title].filter(Boolean).join(", ");
  const hasLine = q.line != null && q.line !== "";
  const idAttr = hasLine && !opts.skipId ? ` id="quote-line-${esc(q.line)}"` : "";
  const lineAttr = hasLine ? ` data-line="${esc(q.line)}"` : "";
  const indexAttr = opts.index != null ? ` data-quote-index="${esc(opts.index)}"` : "";
  const showJump = hasLine && opts.showJump !== false;

  return `<article class="quote-card"${idAttr}${lineAttr}${indexAttr}>
            <p class="q-text">${esc(q.text)}</p>
            <div class="quote-card-footer">
              <div class="quote-card-attribution">
                ${cite ? `<cite class="q-cite">${esc(cite)}</cite>` : ""}
                ${meta ? `<p class="q-meta">${esc(meta)}</p>` : ""}
              </div>
              <div class="quote-card-actions" role="group" aria-label="Quote actions">
                ${showJump ? `<button type="button" class="quote-action-btn" data-action="jump-line" title="Jump to line ${esc(q.line)} in full text">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <path d="M4 6h16"></path>
                    <path d="M4 12h10"></path>
                    <path d="M4 18h14"></path>
                    <polyline points="17 9 20 12 17 15"></polyline>
                  </svg>
                  <span class="quote-action-label">In text</span>
                </button>` : ""}
                <button type="button" class="quote-action-btn" data-action="copy-quote" title="Copy quote with citation and link">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <rect x="9" y="9" width="13" height="13" rx="2"></rect>
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                  </svg>
                  <span class="quote-action-label">Copy</span>
                </button>
                <button type="button" class="quote-action-btn" data-action="share-quote" title="Create 1200x630 quote share card">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <rect x="3" y="3" width="18" height="18" rx="2"></rect>
                    <circle cx="8.5" cy="8.5" r="1.5"></circle>
                    <polyline points="21 15 16 10 5 21"></polyline>
                  </svg>
                  <span class="quote-action-label">Share card</span>
                </button>
              </div>
            </div>
          </article>`;
}

/**
 * Ensures Fuse.js is loaded dynamically if needed.
 * @returns {Promise<any>}
 */
export function ensureFuse() {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.Fuse) return Promise.resolve(window.Fuse);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src*="fuse.js"]');
    if (existing) {
      if (window.Fuse) return resolve(window.Fuse);
      existing.addEventListener("load", () => resolve(window.Fuse));
      existing.addEventListener("error", reject);
      return;
    }
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/fuse.js/dist/fuse.js";
    s.onload = () => resolve(window.Fuse);
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

function bindListDelegation(listEl) {
  const existing = listState.get(listEl);
  if (existing?.bound) return existing;

  const state = {
    displayed: [],
    opts: {},
    bound: true
  };

  listEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn || !listEl.contains(btn)) return;

    const card = btn.closest(".quote-card");
    const idx = card ? Number(card.dataset.quoteIndex) : -1;
    const current = listState.get(listEl);
    const quote = current && Number.isInteger(idx) ? current.displayed[idx] : null;
    if (!quote) return;

    const action = btn.dataset.action;
    if (action === "copy-quote") {
      const rich = formatRichQuote(quote, current.opts);
      copyTextWithFallback(rich)
        .then(() => {
          const label = btn.querySelector(".quote-action-label");
          const prev = label ? label.textContent : "";
          btn.classList.add("is-copied");
          if (label) label.textContent = "Copied!";
          clearTimeout(btn._copyTimer);
          btn._copyTimer = setTimeout(() => {
            btn.classList.remove("is-copied");
            if (label) label.textContent = prev || "Copy";
          }, 1600);
        })
        .catch(() => {});
      return;
    }

    if (action === "share-quote") {
      openQuoteShareModal(quote, {
        ...current.opts,
        triggerEl: btn
      });
      return;
    }

    if (action === "jump-line" && quote.line) {
      jumpToQuoteLine(quote.line);
    }
  });

  listState.set(listEl, state);
  return state;
}

/**
 * Renders quotes into a list element with instant search and share actions.
 * Supports fuzzy search via Fuse.js (with lazy-load on focus) and substring fallback.
 *
 * @param {HTMLElement} listEl - Target <ul> or container element
 * @param {Array<object>|{quotes: Array<object>}} data - Quote data
 * @param {object} [opts] - Configuration options
 * @param {number} [opts.limit=12] - Max quotes to show at once
 * @param {string|HTMLElement} [opts.searchEl] - Search input element or selector (defaults to "#quote-search")
 * @param {object} [opts.piece] - Piece metadata for share cards & canonical links
 * @param {string} [opts.baseUrl] - Canonical base URL override
 */
export function renderQuotes(listEl, data, opts = {}) {
  if (!listEl) return;
  const quotes = Array.isArray(data) ? data : (data?.quotes || []);
  listEl.innerHTML = "";
  const limit = opts.limit || 12;
  const isList = listEl.tagName === "UL" || listEl.tagName === "OL";
  const hasReadingRoom = typeof document !== "undefined" && Boolean(document.getElementById("full-text"));

  const state = bindListDelegation(listEl);
  state.opts = opts;

  const searchEl = opts.searchEl
    ? (typeof opts.searchEl === "string" ? $(opts.searchEl) : opts.searchEl)
    : $("#quote-search");

  const show = (items) => {
    const slice = items.slice(0, limit);
    state.displayed = slice;
    const seenLines = new Set();

    listEl.innerHTML = slice
      .map((q, idx) => {
        const lineKey = q.line != null && q.line !== "" ? String(q.line) : null;
        const skipId = lineKey ? seenLines.has(lineKey) : false;
        if (lineKey) seenLines.add(lineKey);
        const cardHtml = quoteCard(q, {
          index: idx,
          skipId,
          showJump: opts.showJump != null ? opts.showJump : hasReadingRoom
        });
        return isList ? `<li class="quote-item">${cardHtml}</li>` : cardHtml;
      })
      .join("");
  };

  show(quotes.slice(0, limit));

  if (searchEl) {
    searchEl.value = "";

    // Lazy load Fuse on focus if not already present
    if (typeof window !== "undefined" && !window.Fuse) {
      searchEl.addEventListener(
        "focus",
        () => {
          ensureFuse().catch(() => {});
        },
        { once: true }
      );
    }

    const onInput = () => {
      const q = searchEl.value.trim();
      if (!q) {
        show(quotes.slice(0, limit));
        return;
      }

      if (typeof window !== "undefined" && window.Fuse) {
        const fuse = new window.Fuse(quotes, {
          keys: ["text"],
          threshold: 0.4,
          limit: 80
        });
        show(fuse.search(q).map((r) => r.item));
      } else {
        const lower = q.toLowerCase();
        show(quotes.filter((x) => x.text && x.text.toLowerCase().includes(lower)));
      }
    };

    const prevHandler = boundSearchInputs.get(searchEl);
    if (prevHandler) {
      searchEl.removeEventListener("input", prevHandler);
    }
    searchEl.addEventListener("input", onInput);
    boundSearchInputs.set(searchEl, onInput);
  }
}

/* Backward compatibility: attach to window.Dom */
if (typeof window !== "undefined") {
  window.Dom = window.Dom || {};
  window.Dom.renderQuotes = renderQuotes;
  window.Dom.quoteCard = quoteCard;
  window.Dom.ensureFuse = ensureFuse;
}