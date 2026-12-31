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

/* Live 7-day readership (same guard as ticker.js): only trust
 * /api/readership when configured with recorded reads; otherwise the
 * catalog keeps the manifest's seeded sample readership as fallback. */
export function fetchLiveReadership() {
  return loadJson("/api/readership").catch(() => null);
}

export function mergeLiveReadership(manifest, liveData) {
  const usable =
    liveData &&
    liveData.configured &&
    Number(liveData.total7d) > 0 &&
    Array.isArray(liveData.pieces);
  if (!usable) return { pieces: manifest, liveApplied: false };

  // /api/readership pieces arrive sorted by reads7d desc; index + 1 is the rank.
  const bySlug = new Map();
  liveData.pieces.forEach((p, i) => {
    if (p && p.slug) bySlug.set(p.slug, { ...p, rank: i + 1 });
  });
  const pieces = manifest.map((p) => {
    const live = bySlug.get(p.slug);
    if (!live) return p;
    return {
      ...p,
      readership: {
        reads7d: Number(live.reads7d) || 0,
        rank: live.rank,
        share: live.share,
        trend: live.trend,
        direction: live.direction
      }
    };
  });
  return { pieces, liveApplied: true };
}

/* ---------------------------------------------------------------- helpers */
const CARD_TAG_LIMIT = 4;
const EXCERPT_LINE_LIMIT = 4;
const MASONRY_MAX_STANZA_LINES = 8;
const VIEW_STORAGE_KEY = "classic-byte-catalog-view";

function readStoredView() {
  try {
    const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
    return saved === "masonry" ? "masonry" : "grid";
  } catch {
    return "grid";
  }
}

function saveStoredView(view) {
  try {
    window.localStorage.setItem(VIEW_STORAGE_KEY, view);
  } catch {
    // Ignore storage errors (private browsing, disabled storage, etc.).
  }
}

function getMasonryColumnCount() {
  const width = typeof window !== "undefined" ? window.innerWidth : 1200;
  if (width <= 640) return 1;
  if (width <= 980) return 2;
  return 3;
}

function poemLines(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function parsePieceMeta(piece) {
  const text = String((piece && piece.text) || "");
  const stanzas = text
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.split(/\r?\n/).map((line) => line.trim()).filter(Boolean))
    .filter((block) => block.length > 0);
  const allLines = poemLines(text);
  const firstStanza = stanzas.length ? stanzas[0] : allLines;
  const rawRemark = String((piece && (piece.remark || piece.description)) || "").trim();
  const sentenceMatch = rawRemark.match(/^[^.!?]+[.!?]/);
  const remarkSnippet = sentenceMatch ? sentenceMatch[0].trim() : rawRemark;
  return {
    lines: allLines,
    stanzaCount: stanzas.length,
    firstStanza,
    remarkSnippet
  };
}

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

function getCardTags(p) {
  const typeTag = String(p.type || "").trim().toLowerCase();
  const authorParts = String(p.author || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const surnameTag = authorParts.length ? authorParts[authorParts.length - 1] : "";
  const redundant = new Set([typeTag, surnameTag].filter(Boolean));
  return (p.tags || []).filter((t) => !redundant.has(String(t || "").trim().toLowerCase()));
}

function sortItems(items, sortKey) {
  const sorted = [...items];
  const natOpts = { numeric: true, sensitivity: "base" };
  switch (sortKey) {
    case "title-asc":
      return sorted.sort((a, b) => a.title.localeCompare(b.title, undefined, natOpts));
    case "title-desc":
      return sorted.sort((a, b) => b.title.localeCompare(a.title, undefined, natOpts));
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

function cardHtml(p, index, opts = {}) {
  const isReady = p.status === "ready";
  const isMasonry = Boolean(opts.isMasonry);
  const isFeatured = isMasonry && p.readership && p.readership.rank === 1;
  const href = isReady ? `book/piece.html?slug=${encodeURIComponent(p.slug)}` : "#";
  const cls = [
    "piece-card",
    isReady ? "ready" : "pending",
    isFeatured ? "is-featured" : ""
  ]
    .filter(Boolean)
    .join(" ");
  const meta = p.year
    ? `${esc(p.author)} · ${esc(String(p.year))}`
    : `${esc(p.author)}`;
  const badge = isReady
    ? ""
    : `<span class="pc-badge badge-pending">Coming soon</span>`;

  const allTags = getCardTags(p);
  const shownTags = allTags.slice(0, CARD_TAG_LIMIT);
  const hiddenTags = allTags.slice(CARD_TAG_LIMIT);
  const tags = shownTags.map((t) => `<span class="tag">${esc(t)}</span>`).join(" ");
  const moreTags = hiddenTags.length
    ? `<span class="tag tag-more" title="${esc(hiddenTags.join(", "))}">+${hiddenTags.length}</span>`
    : "";
  const tagRow = tags || moreTags ? `<span class="pc-tags">${tags}${moreTags ? ` ${moreTags}` : ""}</span>` : "";

  // The excerpt toggle lives outside the link: no nested interactive elements.
  const excerptId = `excerpt-${p.slug}`;
  const excerpt = isReady
    ? `<span class="pc-excerpt" id="${esc(excerptId)}" data-excerpt-slug="${esc(p.slug)}"></span>`
    : "";
  const remark = isReady
    ? `<p class="pc-remark" data-remark-slug="${esc(p.slug)}" hidden></p>`
    : "";
  const expandBtn = isReady
    ? `<button type="button" class="pc-expand" data-expand-slug="${esc(p.slug)}" aria-controls="${esc(excerptId)}" aria-expanded="false" hidden>Expand poem</button>`
    : "";
  const footer = expandBtn || tagRow
    ? `<div class="pc-footer">${expandBtn}${tagRow}</div>`
    : "";
  const linkState = isReady ? "" : ' aria-disabled="true" tabindex="-1"';

  return `<li style="--card-index: ${index}">
    <div class="${cls}">
      <a class="pc-link" href="${href}"${linkState}>
        ${badge}
        <strong class="pc-title">${esc(p.title)}</strong>
        <span class="pc-meta">${meta}</span>
      </a>
      ${excerpt}
      ${remark}
      ${footer}
    </div>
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
  constructor(manifest, gridEl, controlsRoot = document, opts = {}) {
    this.manifest = manifest || [];
    this.gridEl = gridEl;
    this.root = controlsRoot;
    this.dataBase = opts.dataBase || "data/";
    this.excerptCache = new Map();
    this.pieceMetaCache = new Map();
    this.expandedSlugs = new Set();
    this.renderToken = 0;
    this.resizeTimer = null;
    this.lastMasonryCols = getMasonryColumnCount();

    this.state = {
      query: "",
      type: "all",
      status: "all",
      sort: "title-asc",
      view: readStoredView()
    };

    this.searchEl = this.root.querySelector("#catalog-search");
    this.clearBtn = this.root.querySelector("#catalog-search-clear");
    this.sortEl = this.root.querySelector("#catalog-sort");
    this.viewToggleEl = this.root.querySelector("#catalog-view-toggle");
    this.filterRow = this.root.querySelector("#catalog-filter-row");
    this.typeGroup = this.root.querySelector("#type-filter-group");
    this.statusGroup = this.root.querySelector("#status-filter-group");
    this.typePillsContainer = this.root.querySelector("#type-pills");
    this.statusPillsContainer = this.root.querySelector("#status-pills");
    this.countEl = this.root.querySelector("#catalog-result-count");
    this.spotlightEl = document.getElementById("catalog-spotlight");
    this.liveReadership = Boolean(opts.liveReadership);
    this.featuredPiece = this.selectFeatured();

    this.init();
  }

  init() {
    this.populateTypePills();
    this.syncViewToggleUI();
    this.bindEvents();
    this.hydrateSpotlight();
    this.render();
  }

  syncViewToggleUI() {
    if (!this.viewToggleEl) return;
    this.viewToggleEl.querySelectorAll("button.view-toggle-btn").forEach((btn) => {
      const active = btn.dataset.view === this.state.view;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  setView(view) {
    const next = view === "masonry" ? "masonry" : "grid";
    if (this.state.view === next) return;
    this.state.view = next;
    saveStoredView(next);
    this.syncViewToggleUI();
    this.render();
  }

  selectFeatured() {
    const ready = (this.manifest || []).filter((p) => p.status === "ready");
    if (!ready.length) return null;
    const byReads = [...ready].sort(
      (a, b) => ((b.readership && b.readership.reads7d) || 0) - ((a.readership && a.readership.reads7d) || 0)
    );
    return byReads[0];
  }

  hydrateSpotlight() {
    if (!this.spotlightEl || !this.featuredPiece) return;
    const piece = this.featuredPiece;
    const href = `book/piece.html?slug=${encodeURIComponent(piece.slug)}`;
    const eyebrow = this.liveReadership && piece.readership && piece.readership.rank === 1
      ? `Featured in the Vault · Most read`
      : `Featured in the Vault`;
    const byline = piece.year
      ? `${esc(piece.author)} · ${esc(String(piece.year))}`
      : esc(piece.author);

    const paint = (excerptLines, fallbackRemark) => {
      const verseHtml = excerptLines && excerptLines.length
        ? excerptLines.map((line) => esc(line)).join("<br>")
        : esc(fallbackRemark || "");
      const rightCol = verseHtml
        ? `<div class="spotlight-verse-col"><p class="spotlight-excerpt">${verseHtml}</p></div>`
        : "";
      this.spotlightEl.innerHTML = `
        <div class="spotlight-meta-col">
          <span class="spotlight-eyebrow">${esc(eyebrow)}</span>
          <h2 class="spotlight-title"><a href="${href}">${esc(piece.title)}</a></h2>
          <p class="spotlight-byline">${byline}</p>
          <a class="spotlight-cta" href="${href}">Enter reading room &rarr;</a>
        </div>
        ${rightCol}
      `;
      this.updateSpotlightVisibility();
    };

    const url = `${this.dataBase}${encodeURIComponent(piece.slug)}.json`;
    loadJson(url)
      .then((data) => {
        const meta = parsePieceMeta(data);
        if (meta.lines.length && !this.excerptCache.has(piece.slug)) {
          this.excerptCache.set(piece.slug, meta.lines);
        }
        if (!this.pieceMetaCache.has(piece.slug)) {
          this.pieceMetaCache.set(piece.slug, meta);
        }
        paint(meta.lines.slice(0, 3), data && (data.remark || data.description));
      })
      .catch(() => {
        paint([], "");
      });
  }

  updateSpotlightVisibility() {
    if (!this.spotlightEl) return;
    const isFiltering =
      Boolean(this.state.query) ||
      this.state.type !== "all" ||
      this.state.status !== "all";
    this.spotlightEl.hidden = !this.featuredPiece || isFiltering || !this.spotlightEl.innerHTML.trim();
  }

  populateTypePills() {
    // Discover unique types & statuses from manifest
    const types = Array.from(
      new Set(
        this.manifest
          .map((p) => (p.type || "").trim().toLowerCase())
          .filter(Boolean)
      )
    ).sort();

    const statuses = Array.from(
      new Set(
        this.manifest
          .map((p) => (p.status || "").trim().toLowerCase())
          .filter(Boolean)
      )
    );

    const showTypes = types.length > 1;
    const showStatuses = statuses.length > 1;

    if (this.typePillsContainer) {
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

    if (this.typeGroup) this.typeGroup.hidden = !showTypes;
    if (this.statusGroup) this.statusGroup.hidden = !showStatuses;
    if (this.filterRow) this.filterRow.hidden = !showTypes && !showStatuses;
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

    // View toggle (Grid / Masonry)
    if (this.viewToggleEl) {
      this.viewToggleEl.addEventListener("click", (e) => {
        const btn = e.target.closest("button.view-toggle-btn");
        if (!btn) return;
        this.setView(btn.dataset.view);
      });
    }

    // Re-distribute masonry columns only when crossing a column breakpoint.
    if (typeof window !== "undefined") {
      window.addEventListener("resize", () => {
        if (this.state.view !== "masonry") return;
        window.clearTimeout(this.resizeTimer);
        this.resizeTimer = window.setTimeout(() => {
          const cols = getMasonryColumnCount();
          if (cols !== this.lastMasonryCols) {
            this.lastMasonryCols = cols;
            this.render();
          }
        }, 120);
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

    // Delegate empty-state reset and excerpt expand/collapse
    if (this.gridEl) {
      this.gridEl.addEventListener("click", (e) => {
        if (e.target && e.target.id === "btn-reset-filters") {
          this.resetFilters();
          return;
        }

        const expandBtn = e.target && e.target.closest && e.target.closest("button.pc-expand");
        if (!expandBtn) return;

        e.preventDefault();
        const slug = expandBtn.dataset.expandSlug;
        if (!slug) return;

        if (this.expandedSlugs.has(slug)) {
          this.expandedSlugs.delete(slug);
        } else {
          this.expandedSlugs.add(slug);
        }
        this.applyExcerpt(slug, this.excerptCache.get(slug) || []);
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

  getMasonryPreviewConfig(item, meta) {
    const allLines = (meta && meta.lines) || this.excerptCache.get(item.slug) || [];
    if (!allLines.length) {
      return { lines: [], limit: EXCERPT_LINE_LIMIT, remark: "" };
    }
    const isMultiStanza = meta && meta.stanzaCount > 1;
    const stanzaLines = isMultiStanza ? meta.firstStanza : [];
    const limit = isMultiStanza
      ? Math.max(2, Math.min(stanzaLines.length, MASONRY_MAX_STANZA_LINES))
      : EXCERPT_LINE_LIMIT;
    const showRemark =
      !isMultiStanza &&
      Boolean(item.readership && item.readership.rank) &&
      Boolean(meta && meta.remarkSnippet);
    return {
      lines: allLines,
      limit,
      remark: showRemark ? meta.remarkSnippet : ""
    };
  }

  estimateMasonryWeight(item) {
    const meta = this.pieceMetaCache.get(item.slug);
    let weight = 4.2; // base header, padding & footer
    if ((item.title || "").length > 26) weight += 1.0;
    if (getCardTags(item).length > 2) weight += 0.6;
    if (meta) {
      const cfg = this.getMasonryPreviewConfig(item, meta);
      weight += Math.min(cfg.lines.length, cfg.limit) * 0.95;
      if (cfg.remark) {
        weight += Math.ceil(cfg.remark.length / 44) * 0.72 + 0.5;
      }
      if (this.expandedSlugs.has(item.slug)) {
        weight += Math.max(0, cfg.lines.length - cfg.limit) * 0.75;
      }
    } else {
      weight += EXCERPT_LINE_LIMIT * 0.95;
    }
    return weight;
  }

  renderMasonryHtml(sorted, colCount) {
    const columns = Array.from({ length: colCount }, () => ({ weight: 0, html: [] }));

    sorted.forEach((item, index) => {
      let target = columns[0];
      for (let c = 1; c < columns.length; c++) {
        if (columns[c].weight < target.weight) {
          target = columns[c];
        }
      }
      target.html.push(cardHtml(item, index, { isMasonry: true }));
      target.weight += this.estimateMasonryWeight(item);
    });

    return columns
      .map(
        (col) =>
          `<li class="masonry-col" role="presentation"><ul class="masonry-col-list">${col.html.join("\n")}</ul></li>`
      )
      .join("\n");
  }

  render(opts = {}) {
    if (!this.gridEl) return;

    const token = ++this.renderToken;
    const filtered = this.filter();
    const sorted = sortItems(filtered, this.state.sort);
    const isMasonry = this.state.view === "masonry";
    const colCount = getMasonryColumnCount();
    this.lastMasonryCols = colCount;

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

    const useMasonry = isMasonry && sorted.length > 0 && colCount > 1;
    this.gridEl.classList.toggle("is-masonry", isMasonry && sorted.length > 0);
    this.gridEl.classList.toggle("is-masonry-multi", useMasonry);

    if (sorted.length === 0) {
      this.gridEl.innerHTML = emptyStateHtml();
    } else if (useMasonry) {
      this.gridEl.innerHTML = this.renderMasonryHtml(sorted, colCount);
      this.hydrateExcerpts(sorted, { rebalanceOnReady: !opts.skipRebalance, token });
    } else {
      this.gridEl.innerHTML = sorted.map((p, i) => cardHtml(p, i, { isMasonry })).join("\n");
      this.hydrateExcerpts(sorted, { rebalanceOnReady: false, token });
    }

    this.updateSpotlightVisibility();
  }

  /* ------------------------------------------------------- verse excerpts */
  hydrateExcerpts(items, opts = {}) {
    if (!this.gridEl) return;
    const fetches = [];

    items.forEach((p) => {
      if (p.status !== "ready") return;

      if (this.pieceMetaCache.has(p.slug)) {
        this.applyExcerpt(p.slug, this.excerptCache.get(p.slug));
        return;
      }

      const url = `${this.dataBase}${encodeURIComponent(p.slug)}.json`;
      const req = loadJson(url)
        .then((piece) => {
          const meta = parsePieceMeta(piece);
          this.excerptCache.set(p.slug, meta.lines);
          this.pieceMetaCache.set(p.slug, meta);
          this.applyExcerpt(p.slug, meta.lines);
        })
        .catch(() => {
          // A missing piece file should not break the catalog; keep the card usable.
          this.excerptCache.set(p.slug, []);
          this.pieceMetaCache.set(p.slug, {
            lines: [],
            stanzaCount: 0,
            firstStanza: [],
            remarkSnippet: ""
          });
        });
      fetches.push(req);
    });

    // Once all piece metadata loads on the first masonry paint, rebalance columns once
    // so variable stanza heights pack tightly without jumping later during interaction.
    if (opts.rebalanceOnReady && fetches.length > 0 && this.state.view === "masonry") {
      Promise.allSettled(fetches).then(() => {
        if (
          this.renderToken === opts.token &&
          this.state.view === "masonry" &&
          this.expandedSlugs.size === 0
        ) {
          this.render({ skipRebalance: true });
        }
      });
    }
  }

  applyExcerpt(slug, lines) {
    if (!this.gridEl) return;

    const el = this.gridEl.querySelector(`.pc-excerpt[data-excerpt-slug="${slug}"]`);
    const remarkEl = this.gridEl.querySelector(`.pc-remark[data-remark-slug="${slug}"]`);
    const btn = this.gridEl.querySelector(`.pc-expand[data-expand-slug="${slug}"]`);
    const allLines = lines || [];
    const expanded = this.expandedSlugs.has(slug);
    const isMasonry = this.state.view === "masonry";
    const item = this.manifest.find((p) => p.slug === slug) || { slug };
    const meta = this.pieceMetaCache.get(slug);

    let limit = EXCERPT_LINE_LIMIT;
    let remarkText = "";
    if (isMasonry) {
      const cfg = this.getMasonryPreviewConfig(item, meta);
      limit = cfg.limit;
      remarkText = cfg.remark;
    }

    const visible = expanded ? allLines : allLines.slice(0, limit);

    if (el) {
      el.textContent = visible.join("\n");
      el.classList.toggle("has-excerpt", allLines.length > 0);
      el.classList.toggle("is-expanded", expanded);
    }

    if (remarkEl) {
      if (isMasonry && remarkText) {
        remarkEl.textContent = remarkText;
        remarkEl.hidden = false;
      } else {
        remarkEl.textContent = "";
        remarkEl.hidden = true;
      }
    }

    if (btn) {
      btn.hidden = allLines.length <= limit;
      btn.textContent = expanded ? "Collapse poem" : "Expand poem";
      btn.setAttribute("aria-expanded", String(expanded));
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

  return fetchManifest(manifestUrl)
    .then((manifest) => fetchLiveReadership().then((live) => mergeLiveReadership(manifest, live)))
    .then(({ pieces, liveApplied }) => {
      const controlsRoot = opts.controlsRoot || document.querySelector(".catalog-controls") || document;
      const dataBase =
        opts.dataBase ||
        (manifestUrl.includes("/") ? manifestUrl.slice(0, manifestUrl.lastIndexOf("/") + 1) : "data/");
      const app = new CatalogApp(pieces, grid, controlsRoot, { ...opts, dataBase, liveReadership: liveApplied });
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
