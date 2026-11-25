/*
 * Classic Byte — quotes.js
 *
 * Searchable quote gallery with fuzzy search (Fuse.js lazy-loading friendly).
 * Available as an ES module export and via window.Dom for classic scripts.
 */

import { esc, $ } from "./utils.js";

/**
 * Builds the HTML string for a single quote card.
 * @param {object} q - Quote object: { text, author, title, line, bookshelf, page }
 * @returns {string} HTML markup
 */
export function quoteCard(q) {
  const meta = [q.line ? `line ${q.line}` : null, q.bookshelf || q.page || null]
    .filter(Boolean)
    .join(" · ");
  const cite = [q.author, q.title].filter(Boolean).join(", ");
  return `<article class="quote-card">
            <p class="q-text">${esc(q.text)}</p>
            ${cite ? `<cite class="q-cite">${esc(cite)}</cite>` : ""}
            ${meta ? `<p class="q-meta">${esc(meta)}</p>` : ""}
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

/**
 * Renders quotes into a list element with instant search.
 * Supports fuzzy search via Fuse.js (with lazy-load on focus) and substring fallback.
 *
 * @param {HTMLElement} listEl - Target <ul> container
 * @param {Array<object>|{quotes: Array<object>}} data - Quote data
 * @param {object} [opts] - Configuration options
 * @param {number} [opts.limit=12] - Max quotes to show at once
 * @param {string|HTMLElement} [opts.searchEl] - Search input element or selector (defaults to "#quote-search")
 */
export function renderQuotes(listEl, data, opts = {}) {
  if (!listEl) return;
  const quotes = Array.isArray(data) ? data : (data?.quotes || []);
  listEl.innerHTML = "";
  const limit = opts.limit || 12;

  const searchEl = opts.searchEl
    ? (typeof opts.searchEl === "string" ? $(opts.searchEl) : opts.searchEl)
    : $("#quote-search");

  const show = (items) => {
    listEl.innerHTML = items.slice(0, limit).map(quoteCard).join("");
  };

  const manualSearch = () => {
    const q = (searchEl ? searchEl.value : "").trim().toLowerCase();
    show(q ? quotes.filter((x) => x.text && x.text.toLowerCase().includes(q)) : quotes.slice(0, limit));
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

    searchEl.addEventListener("input", () => {
      const q = searchEl.value.trim();
      if (!q) {
        show(quotes.slice(0, limit));
        return;
      }

      if (typeof window !== "undefined" && window.Fuse) {
        const fuse = new window.Fuse(quotes, {
          keys: ["text"],
          threshold: 0.4,
          limit: 80,
        });
        show(fuse.search(q).map((r) => r.item));
      } else {
        manualSearch();
      }
    });
  }
}

/* Backward compatibility: attach to window.Dom */
if (typeof window !== "undefined") {
  window.Dom = window.Dom || {};
  window.Dom.renderQuotes = renderQuotes;
  window.Dom.quoteCard = quoteCard;
  window.Dom.ensureFuse = ensureFuse;
}
