/*
 * Classic Byte — nav.js (Broadsheet Edition)
 *
 * 3-Tier Broadsheet Masthead (Economic Times Style):
 * - Tier 1: Dynamic Readership Ticker + Edition Dateline + Quick Search & Theme Toggle
 * - Tier 2: Grand Masthead with [CB] crimson badge & subline
 * - Tier 3: Signature Salmon / Peach Navigation Ribbon
 * - Compact Sticky Controller on scroll (> 110px)
 */

import { esc, $ } from "./utils.js";
import { renderReadershipTicker } from "./ticker.js";

/**
 * Format today's date in classic broadsheet style: e.g. "Tuesday, 24 November, 2026"
 */
export function formatEditionDate(d = new Date()) {
  const options = { weekday: "long", day: "numeric", month: "long", year: "numeric" };
  return d.toLocaleDateString("en-GB", options);
}

/**
 * Initialises smooth sticky compression of the header on scroll.
 *
 * The header's in-flow height is pinned to its expanded height via
 * --cb-header-expanded-h and the visible chrome lives on .broadsheet-wrapper.
 * Compacting therefore never reflows the page (the compact bar simply overlays
 * content), so scroll anchoring cannot feed scroll changes back into the
 * compact/expanded threshold and make the masthead flicker.
 */
function initStickyScroll(header) {
  if (!header || header._stickyInitialized) return;
  header._stickyInitialized = true;

  const SCROLL_THRESHOLD = 110;
  const SETTLE_MS = 450;
  const wrapper = header.querySelector(".broadsheet-wrapper");
  let expandedHeight = 0;
  let ticking = false;
  let transitionSettling = false;
  let settleTimer = null;
  let resizeTimer = null;

  const isCompact = () => header.classList.contains("is-compact");

  const setExpandedHeight = (height) => {
    const rounded = Math.ceil(height);
    if (!rounded || rounded < 1 || Math.abs(rounded - expandedHeight) < 1) return;
    expandedHeight = rounded;
    header.style.setProperty("--cb-header-expanded-h", `${rounded}px`);
  };

  // Measures the header as if expanded. Runs synchronously with transitions
  // disabled, so nothing is painted in an intermediate state.
  const measureExpanded = () => {
    if (!wrapper) return;
    const wasCompact = isCompact();
    header.classList.add("is-measuring");
    header.classList.remove("is-compact");
    setExpandedHeight(wrapper.getBoundingClientRect().height);
    if (wasCompact) header.classList.add("is-compact");
    header.classList.remove("is-measuring");
  };

  const applyScrollState = () => {
    const shouldCompact = window.scrollY > SCROLL_THRESHOLD;
    if (shouldCompact !== isCompact()) {
      // Refresh the pinned height before expanding so a stale measurement
      // can never shift the page when the full masthead returns.
      if (!shouldCompact) measureExpanded();
      header.classList.toggle("is-compact", shouldCompact);
      transitionSettling = true;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        transitionSettling = false;
        if (!isCompact() && wrapper) {
          setExpandedHeight(wrapper.getBoundingClientRect().height);
        }
      }, SETTLE_MS);
    }
    ticking = false;
  };

  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(applyScrollState);
    }
  };

  window.addEventListener("scroll", onScroll, { passive: true });

  // Track natural height changes while expanded (ticker load, auth slot, wrapping).
  if (typeof ResizeObserver !== "undefined" && wrapper) {
    const ro = new ResizeObserver(() => {
      if (transitionSettling || isCompact()) return;
      setExpandedHeight(wrapper.getBoundingClientRect().height);
    });
    ro.observe(wrapper);
  }

  // Re-measure after viewport changes (wrapping breakpoints); compact hides the
  // natural height, so measure with the temporary expanded state.
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(measureExpanded, 120);
  });

  // Initial measurement + state check
  measureExpanded();
  onScroll();
}

/**
 * Renders the site-wide 3-Tier Broadsheet header branding and navigation ribbon.
 */
export function renderNav() {
  const header = $("header.site-header");
  if (!header) return;

  // Determine correct links whether in root or subfolder (/book/)
  const pathname = typeof window !== "undefined" ? window.location.pathname : "";
  const isSubdir = pathname.includes("/book/");
  const isHomePage = !isSubdir && (pathname === "/" || pathname === "" || pathname.endsWith("/index.html"));
  const homeHref = isSubdir ? "../index.html" : "index.html";
  const catalogHref = homeHref;
  const editionDate = formatEditionDate();

  const quickSearchMarkup = isHomePage
    ? ""
    : `
          <span class="broadsheet-divider">|</span>
          <a href="${catalogHref}#catalog-search" class="broadsheet-quick-search" aria-label="Search Library Vault" title="Search Library Vault">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <span>Search Vault</span>
          </a>`;

  header.classList.add("broadsheet-header");
  header.innerHTML = `
    <div class="broadsheet-wrapper">
      <!-- Tier 1: Top Bar (Ticker + Edition Dateline + Utilities) -->
      <div class="broadsheet-top-bar">
        <div class="broadsheet-top-left" id="readership-ticker-container">
          <!-- Populated by ticker.js -->
        </div>
        <div class="broadsheet-top-right">
          <span class="broadsheet-edition-date">${editionDate}</span>${quickSearchMarkup}
          <div class="broadsheet-auth-slot" id="auth-slot-top" hidden>
            <!-- Populated by auth.js -->
          </div>
          <div class="broadsheet-theme-slot" id="theme-toggle-slot-top">
            <!-- Populated by theme-toggle-nav.js -->
          </div>
        </div>
      </div>

      <!-- Tier 2: Grand Broadsheet Masthead -->
      <div class="broadsheet-masthead">
        <div class="masthead-brand-cluster">
          <a href="${homeHref}" class="masthead-title-link" aria-label="Classic Byte Home">
            <span class="masthead-badge" aria-hidden="true">CB</span>
            <span class="masthead-title">The Classic Byte</span>
          </a>
        </div>
        <div class="masthead-subline">
          <span>English Edition</span>
          <span class="subline-dot" aria-hidden="true">&bull;</span>
          <span>Archival Volume I</span>
          <span class="subline-dot" aria-hidden="true">&bull;</span>
          <span>Public Domain Gazette</span>
          <span class="subline-dot" aria-hidden="true">&bull;</span>
          <span>Gutenberg Dispatch</span>
        </div>
      </div>

      <!-- Tier 3: Primary Navigation Ribbon (Signature Salmon / Peach) -->
      <div class="broadsheet-nav-ribbon">
        <div class="ribbon-inner">
          <div class="ribbon-compact-brand">
            <a href="${homeHref}" class="compact-brand-link" aria-label="Classic Byte">
              <span class="masthead-badge compact-badge" aria-hidden="true">CB</span>
              <span class="compact-title">Classic Byte</span>
            </a>
          </div>
          <nav class="ribbon-nav" aria-label="Primary sections">
            <a href="${homeHref}" class="ribbon-link${isHomePage ? " active" : ""}">Home</a>
            <a href="${homeHref}#type=poem" class="ribbon-link">Poetry</a>
            <a href="${homeHref}#type=story" class="ribbon-link">Short Fiction</a>
            <a href="${homeHref}#type=sonnet" class="ribbon-link">Sonnets</a>
            <a href="${homeHref}#quotes" class="ribbon-link">Quote Vault</a>
            <a href="${homeHref}#wordcloud" class="ribbon-link">Word Clouds</a>
          </nav>
          <div class="ribbon-compact-tools" id="theme-toggle-slot-compact">
            <!-- Compact theme toggle slot -->
          </div>
        </div>
      </div>
    </div>
  `;

  // Mount Ticker in Tier 1
  const tickerSlot = header.querySelector("#readership-ticker-container");
  if (tickerSlot) {
    const manifestPath = isSubdir ? "../data/manifest.json" : "data/manifest.json";
    renderReadershipTicker(tickerSlot, manifestPath);
  }

  // Initialise sticky compression controller
  initStickyScroll(header);

  // Trigger toggle injection if theme-toggle-nav is ready
  if (typeof window !== "undefined" && window.Dom && window.Dom.injectThemeToggle) {
    window.Dom.injectThemeToggle();
  }

  // Trigger account control injection if auth.js is ready
  if (typeof window !== "undefined" && window.Dom && window.Dom.injectAuthWidget) {
    window.Dom.injectAuthWidget();
  }
}

/**
 * Spawns ambient floating dust motes inside a .motes container.
 * @param {number} [count=18] - Number of motes to create
 */
export function renderDustMotes(count = 18) {
  let wrap = document.querySelector(".motes");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "motes";
    document.body.appendChild(wrap);
  }
  wrap.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const m = document.createElement("span");
    m.className = "mote";
    m.style.left = `${Math.random() * 100}%`;
    m.style.top = `${Math.random() * 100}%`;
    const size = 1 + Math.floor(Math.random() * 3);
    m.style.width = `${size}px`;
    m.style.height = `${size}px`;
    wrap.appendChild(m);
  }
}

/**
 * Renders tag badges inside a target container element.
 * @param {HTMLElement} container - Target container
 * @param {Array<string|{class?: string, label: string}>} tags - Tags list
 */
export function renderTags(container, tags) {
  if (!container) return;
  container.innerHTML = (tags || [])
    .map((t) => (typeof t === "string"
      ? `<span class="tag">${esc(t)}</span>`
      : `<span class="tag ${t.class || ""}">${esc(t.label)}</span>`))
    .join(" ");
}

/* Backward compatibility: attach to window.Dom */
if (typeof window !== "undefined") {
  window.Dom = window.Dom || {};
  window.Dom.renderNav = renderNav;
  window.Dom.renderDustMotes = renderDustMotes;
  window.Dom.renderTags = renderTags;
  window.Dom.formatEditionDate = formatEditionDate;
}
