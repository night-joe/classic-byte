/*
 * Classic Byte — Catalog Search, Filters & Sorting
 *
 * ES Module with backward-compatible attachment to window.Dom.renderCatalog.
 * Provides real-time instant search, type filters, status toggles, and sorting.
 */

import { esc, loadJson } from "./utils.js";

/* ------------------------------------------------------------------ cache */
let cachedManifest = null;

export function fetchManifest(manifestUrl = "data/manifest.json") {
  if (cachedManifest) return Promise.resolve(cachedManifest);
  return loadJson(manifestUrl).then((data) => {
    cachedManifest = Array.isArray(data) ? data : [];
    return cachedManifest;
  });
}

/* ---------------------------------------------------------------- helpers */
export function formatTypeLabel(type) {
  const map = {
    poem: "Poems",
    story: "Stories",
    essay: "Essays",
    novel: "Novels",
    play: "Plays",
    sonnet: "Sonnets"
  };
  const key = String(type || "").toLowerCase();
  if (map[key]) return map[key];
  if (!key) return "Other";
  return key.charAt(0).toUpperCase() + key.slice(1) + "s";
}

function sortItems(items, sortKey) {
  const sorted = [...items];
  switch (sortKey) {
    case "title-asc":
      return sorted.sort((a, b) => a.title.localeCompare(b.title));
    case "title-desc":
      return sorted.sort((a, b) => b.title.localeCompare(a.title));
    case "author-asc":
      return sorted.sort((a, b) => a.author.localeCompare(b.author));
    case "author-desc":
      return sorted.sort((a, b) => b.author.localeCompare(a.author));
    case "year-asc":
      return sorted.sort((a, b) => (Number(a.year) || 0) - (Number(b.year) || 0));
    case "year-desc":
      return sorted.sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
    default:
      return sorted;
  }
}

function cardHtml(p, index) {
  const isReady = p.status === "ready";
  const href = isReady ? `book/piece.html?slug=${encodeURIComponent(p.slug)}` : "#";
  const cls = isReady ? "piece-card ready" : "piece-card pending";
  const meta = isReady
    ? `${esc(p.author)} · ${esc(String(p.year))} · ${esc(p.type)} · ready`
    : `${esc(p.author)} · Coming soon`;
  const tags = (p.tags || [])
    .map((t) => `<span class="tag">${esc(t)}</span>`)
    .join(" ");

  return `<li style="--card-index: ${index}">
    <a class="${cls}" href="${href}"${isReady ? "" : ' aria-disabled="true" tabindex="-1" style="opacity:0.45;pointer-events:none;"'}>
      <span class="pc-badge ${isReady ? "badge-ready" : "badge-pending"}">${isReady ? "Ready" : "Coming soon"}</span>
      <strong class="pc-title">${esc(p.title)}</strong>
      <span class="pc-meta">${meta}</span>
      ${tags ? `<span class="pc-tags">${tags}</span>` : ""}
    </a>
  </li>`;
}

function emptyStateHtml() {
  return `<li class="catalog-empty-item">
    <div class="catalog-empty">
      <div class="empty-icon" aria-hidden="true">📜</div>
      <p class="empty-message">No classic matched your search in the library archives.</p>
      <button type="button" class="btn-reset-filters" id="btn-reset-filters">Reset filters</button>
    </div>
  </li>`;
}

/* ------------------------------------------------------------- CatalogApp */
export class CatalogApp {
  constructor(manifest, gridEl, controlsRoot = document) {
    this.manifest = manifest || [];
    this.gridEl = gridEl;
    this.root = controlsRoot;

    this.state = {
      query: "",
      type: "all",
      status: "all",
      sort: "title-asc"
    };

    this.searchEl = this.root.querySelector("#catalog-search");
    this.clearBtn = this.root.querySelector("#catalog-search-clear");
    this.sortEl = this.root.querySelector("#catalog-sort");
    this.typePillsContainer = this.root.querySelector("#type-pills");
    this.statusPillsContainer = this.root.querySelector("#status-pills");
    this.countEl = this.root.querySelector("#catalog-result-count");

    this.init();
  }

  init() {
    this.populateTypePills();
    this.bindEvents();
    this.render();
  }

  populateTypePills() {
    if (!this.typePillsContainer) return;

    // Discover unique types from manifest
    const types = Array.from(
      new Set(
        this.manifest
          .map((p) => (p.type || "").trim().toLowerCase())
          .filter(Boolean)
      )
    ).sort();

    // Preserve existing 'All' pill, append discovered types
    this.typePillsContainer.innerHTML = `
      <button type="button" class="filter-pill active" data-type="all">All</button>
      ${types
        .map(
          (t) =>
            `<button type="button" class="filter-pill" data-type="${esc(t)}">${esc(formatTypeLabel(t))}</button>`
        )
        .join("")}
    `;
  }

  bindEvents() {
    // Search input
    if (this.searchEl) {
      this.searchEl.addEventListener("input", () => {
        this.state.query = this.searchEl.value.trim().toLowerCase();
        if (this.clearBtn) {
          this.clearBtn.hidden = !this.state.query;
        }
        this.render();
      });

      this.searchEl.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          this.resetSearch();
        }
      });
    }

    // Search clear button
    if (this.clearBtn) {
      this.clearBtn.addEventListener("click", () => {
        this.resetSearch();
      });
    }

    // Sort select
    if (this.sortEl) {
      this.sortEl.addEventListener("change", () => {
        this.state.sort = this.sortEl.value;
        this.render();
      });
    }

    // Type pills
    if (this.typePillsContainer) {
      this.typePillsContainer.addEventListener("click", (e) => {
        const btn = e.target.closest("button.filter-pill");
        if (!btn) return;
        const type = btn.dataset.type;
        if (!type) return;

        this.state.type = type;
        this.typePillsContainer
          .querySelectorAll("button.filter-pill")
          .forEach((el) => el.classList.toggle("active", el === btn));
        this.render();
      });
    }

    // Status pills
    if (this.statusPillsContainer) {
      this.statusPillsContainer.addEventListener("click", (e) => {
        const btn = e.target.closest("button.filter-pill");
        if (!btn) return;
        const status = btn.dataset.status;
        if (!status) return;

        this.state.status = status;
        this.statusPillsContainer
          .querySelectorAll("button.filter-pill")
          .forEach((el) => el.classList.toggle("active", el === btn));
        this.render();
      });
    }

    // Delegate empty state reset button
    if (this.gridEl) {
      this.gridEl.addEventListener("click", (e) => {
        if (e.target && e.target.id === "btn-reset-filters") {
          this.resetFilters();
        }
      });
    }
  }

  resetSearch() {
    this.state.query = "";
    if (this.searchEl) {
      this.searchEl.value = "";
      this.searchEl.focus();
    }
    if (this.clearBtn) {
      this.clearBtn.hidden = true;
    }
    this.render();
  }

  resetFilters() {
    this.state.query = "";
    this.state.type = "all";
    this.state.status = "all";
    this.state.sort = "title-asc";

    if (this.searchEl) this.searchEl.value = "";
    if (this.clearBtn) this.clearBtn.hidden = true;
    if (this.sortEl) this.sortEl.value = "title-asc";

    if (this.typePillsContainer) {
      this.typePillsContainer.querySelectorAll("button.filter-pill").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.type === "all");
      });
    }

    if (this.statusPillsContainer) {
      this.statusPillsContainer.querySelectorAll("button.filter-pill").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.status === "all");
      });
    }

    if (this.searchEl) this.searchEl.focus();
    this.render();
  }

  filter() {
    const queryTokens = this.state.query
      ? this.state.query.split(/\s+/).filter(Boolean)
      : [];

    return this.manifest.filter((item) => {
      // 1. Status filter
      if (this.state.status !== "all") {
        if (item.status !== this.state.status) return false;
      }

      // 2. Type filter
      if (this.state.type !== "all") {
        if ((item.type || "").toLowerCase() !== this.state.type.toLowerCase()) {
          return false;
        }
      }

      // 3. Search query
      if (queryTokens.length > 0) {
        const titleStr = (item.title || "").toLowerCase();
        const authorStr = (item.author || "").toLowerCase();
        const tagsStr = (item.tags || []).join(" ").toLowerCase();
        const yearStr = String(item.year || "");
        const combined = `${titleStr} ${authorStr} ${tagsStr} ${yearStr}`;

        const matches = queryTokens.every((token) => combined.includes(token));
        if (!matches) return false;
      }

      return true;
    });
  }

  render() {
    if (!this.gridEl) return;

    const filtered = this.filter();
    const sorted = sortItems(filtered, this.state.sort);

    // Update count display
    if (this.countEl) {
      const total = this.manifest.length;
      const count = sorted.length;
      if (count === total) {
        this.countEl.textContent = `Showing all ${total} classics`;
      } else if (count === 1) {
        this.countEl.textContent = `Showing 1 of ${total} classics`;
      } else if (count === 0) {
        this.countEl.textContent = `0 classics found`;
      } else {
        this.countEl.textContent = `Showing ${count} of ${total} classics`;
      }
    }

    if (sorted.length === 0) {
      this.gridEl.innerHTML = emptyStateHtml();
    } else {
      this.gridEl.innerHTML = sorted.map((p, i) => cardHtml(p, i)).join("\n");
    }
  }
}

/* -------------------------------------------------------- renderCatalog */
/**
 * Loads a manifest.json and attaches real-time search, filters, and sorting.
 *
 * @param {string} manifestUrl - URL to manifest.json (default 'data/manifest.json')
 * @param {HTMLElement} containerEl - Target grid element (default #catalog-grid)
 * @param {object} opts - Optional configuration overrides
 * @returns {Promise<CatalogApp>}
 */
export function renderCatalog(manifestUrl = "data/manifest.json", containerEl, opts = {}) {
  const grid = containerEl || document.getElementById("catalog-grid");
  if (!grid) return Promise.resolve(null);

  return fetchManifest(manifestUrl).then((manifest) => {
    const controlsRoot = opts.controlsRoot || document.querySelector(".catalog-controls") || document;
    const app = new CatalogApp(manifest, grid, controlsRoot);
    return app;
  });
}

export function initCatalog(opts = {}) {
  const url = opts.manifestUrl || "data/manifest.json";
  const grid = opts.containerEl || document.getElementById("catalog-grid");
  return renderCatalog(url, grid, opts);
}

/* --- backward-compat: attach to window.Dom --- */
if (typeof window !== "undefined") {
  window.Dom = window.Dom || {};
  window.Dom.renderCatalog = renderCatalog;
  window.Dom.initCatalog = initCatalog;

  window.addEventListener("DOMContentLoaded", () => {
    if (window.Dom) {
      window.Dom.renderCatalog = renderCatalog;
      window.Dom.initCatalog = initCatalog;
    }
  });
}
