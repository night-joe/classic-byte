/*
 * Classic Byte — Readership Ticker Module (Broadsheet ET Style)
 *
 * Implements Option 1: Horizontal Step-Slide dynamic ticker
 * with pause-on-hover, direct click-through, and explanatory broadsheet tooltips.
 *
 * NOTE: Shares are demo data — a seeded manifest baseline blended with the
 * visitor's local visit counts. They are not global traffic measurements.
 */

import { esc, loadJson } from "./utils.js";

const STORAGE_KEY = "cb_reads";
const STEP_INTERVAL_MS = 4000;

/**
 * Record a reader visit for a piece to blend with baseline metrics.
 * @param {string} slug
 */
export function recordPieceVisit(slug) {
  if (!slug) return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const reads = raw ? JSON.parse(raw) : {};
    reads[slug] = (reads[slug] || 0) + 1;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reads));
  } catch (e) {
    console.warn("classic-byte: could not record visit", e);
  }
}

/**
 * Blends local reads with seeded sample baseline metrics to compute demo
 * readership shares. These numbers are illustrative, not global traffic.
 * @param {Array} manifest
 * @returns {Array} Array of calculated ticker items
 */
export function computeReadershipMetrics(manifest) {
  if (!Array.isArray(manifest) || manifest.length === 0) return [];

  let localReads = {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) localReads = JSON.parse(raw);
  } catch (_) {}

  // Calculate weighted totals
  let totalReads = 0;
  const items = manifest.map((item) => {
    const baseReads = item.readership?.reads7d || 100;
    const userReads = (localReads[item.slug] || 0) * 45; // weight local engagement
    const effectiveReads = baseReads + userReads;
    totalReads += effectiveReads;

    return {
      slug: item.slug,
      title: item.title,
      author: item.author,
      year: item.year,
      status: item.status,
      baseTrend: item.readership?.trend || "+0.0%",
      direction: item.readership?.direction || "up",
      effectiveReads
    };
  });

  // Calculate exact percentage shares
  const evaluated = items.map((item) => {
    const shareNum = totalReads > 0 ? (item.effectiveReads / totalReads) * 100 : 0;
    const share = shareNum.toFixed(1);
    const isUp = item.direction === "up";

    return {
      ...item,
      share: `${share}%`,
      trend: item.baseTrend,
      direction: item.direction,
      tooltipText: `Sample share: ${share}% of a seeded baseline plus your local visits — not global traffic. ${item.baseTrend} is an illustrative trend.`
    };
  });

  // Sort by share descending
  return evaluated.sort((a, b) => b.effectiveReads - a.effectiveReads);
}

/**
 * Resolves appropriate relative link for a piece given current page URL.
 */
function resolvePieceLink(slug) {
  const isBookSubdir = window.location.pathname.includes("/book/");
  return isBookSubdir ? `piece.html?slug=${encodeURIComponent(slug)}` : `book/piece.html?slug=${encodeURIComponent(slug)}`;
}

/**
 * Renders and starts the dynamic horizontal step-slide readership ticker.
 * @param {HTMLElement} containerEl
 * @param {string|Array} manifestDataOrUrl
 */
export async function renderReadershipTicker(containerEl, manifestDataOrUrl = "data/manifest.json") {
  if (!containerEl) return;

  let manifest = [];
  if (Array.isArray(manifestDataOrUrl)) {
    manifest = manifestDataOrUrl;
  } else {
    // If running in /book/ subdirectory, adjust relative data path if needed
    let fetchUrl = manifestDataOrUrl;
    if (window.location.pathname.includes("/book/") && !fetchUrl.startsWith("http") && !fetchUrl.startsWith("../")) {
      fetchUrl = `../${fetchUrl}`;
    }
    manifest = await loadJson(fetchUrl).catch((err) => {
      console.warn("classic-byte: ticker could not fetch manifest", err);
      return [];
    });
  }

  const items = computeReadershipMetrics(manifest);
  if (items.length === 0) return;

  // Build Ticker HTML DOM
  containerEl.innerHTML = `
    <div class="readership-ticker" role="region" aria-label="Sample Library Readership Index (demo data)">
      <div class="ticker-badge-wrap">
        <span class="ticker-pulse-dot" aria-hidden="true"></span>
        <span class="ticker-label">Readership Index</span>
        <span class="ticker-demo-badge" title="Demo data: seeded baseline plus your local visits, not global traffic">Sample</span>
      </div>
      <div class="ticker-window" aria-live="polite">
        ${items
          .map((item, idx) => {
            const isReady = item.status === "ready";
            const linkHref = isReady ? resolvePieceLink(item.slug) : "#";
            const metricClass = item.direction === "up" ? "metric-up" : "metric-down";
            const arrowIcon = item.direction === "up" ? "↑" : "↓";

            return `
              <div class="ticker-slide ${idx === 0 ? "active" : ""}" data-index="${idx}" aria-hidden="${idx === 0 ? "false" : "true"}">
                <a href="${linkHref}" class="ticker-link"${isReady ? "" : ' aria-disabled="true" style="opacity:0.65;"'}${idx === 0 ? "" : ' tabindex="-1"'}>
                  <strong class="ticker-title">${esc(item.title)}</strong>
                </a>
                <button type="button" class="ticker-metric ${metricClass}" aria-expanded="false" aria-label="${esc(item.title)} sample readership ${item.share}, ${item.trend} illustrative trend — show details" data-tooltip="${esc(item.tooltipText)}" data-title="${esc(item.title)}" data-author="${esc(item.author)}"${idx === 0 ? "" : ' tabindex="-1"'}>
                  <span class="ticker-arrow" aria-hidden="true">${arrowIcon}</span>
                  <span>${item.share}</span>
                  <span class="ticker-delta">${item.trend}</span>
                </button>
              </div>
            `;
          })
          .join("")}
      </div>
      <div class="ticker-tooltip" id="ticker-tooltip" role="tooltip" aria-hidden="true"></div>
    </div>
  `;

  // Animation controller
  const slides = containerEl.querySelectorAll(".ticker-slide");
  const tooltipEl = containerEl.querySelector("#ticker-tooltip");
  let currentIndex = 0;
  let timerId = null;
  let isPaused = false;

  function showNextSlide() {
    if (slides.length <= 1 || isPaused) return;

    const currentSlide = slides[currentIndex];
    currentIndex = (currentIndex + 1) % slides.length;
    const nextSlide = slides[currentIndex];

    const setSlideTabState = (slide, active) => {
      slide.setAttribute("aria-hidden", active ? "false" : "true");
      slide.querySelectorAll("a, button").forEach((el) => {
        if (active) el.removeAttribute("tabindex");
        else el.setAttribute("tabindex", "-1");
      });
    };

    // Current slide slides out to the left
    currentSlide.classList.remove("active");
    currentSlide.classList.add("exit-left");
    setSlideTabState(currentSlide, false);

    // Next slide prepares on the right and slides in
    nextSlide.classList.remove("exit-left");
    nextSlide.classList.add("enter-right");

    // Force reflow for smooth transition
    void nextSlide.offsetWidth;

    nextSlide.classList.remove("enter-right");
    nextSlide.classList.add("active");
    setSlideTabState(nextSlide, true);

    // Clean up exit class after animation
    setTimeout(() => {
      currentSlide.classList.remove("exit-left");
    }, 500);
  }

  function startTimer() {
    stopTimer();
    timerId = setInterval(showNextSlide, STEP_INTERVAL_MS);
  }

  function stopTimer() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  // Two cool features: Pause on Hover / Focus
  const tickerWrap = containerEl.querySelector(".readership-ticker");
  tickerWrap.addEventListener("mouseenter", () => {
    isPaused = true;
    stopTimer();
  });

  tickerWrap.addEventListener("mouseleave", () => {
    isPaused = false;
    hideTooltip();
    startTimer();
  });

  tickerWrap.addEventListener("focusin", () => {
    isPaused = true;
    stopTimer();
  });

  tickerWrap.addEventListener("focusout", () => {
    isPaused = false;
    hideTooltip();
    startTimer();
  });

  let activeMetric = null;

  // Interactive Tooltip on metric hover/focus/click
  function showTooltip(targetMetric) {
    if (!tooltipEl || !targetMetric) return;
    const desc = targetMetric.getAttribute("data-tooltip") || "";
    const title = targetMetric.getAttribute("data-title") || "";
    const author = targetMetric.getAttribute("data-author") || "";

    tooltipEl.innerHTML = `
      <div class="tooltip-header">
        <span class="tooltip-title">${esc(title)}</span>
        <span class="tooltip-badge">7D Sample Share</span>
      </div>
      <p class="tooltip-desc">
        ${desc} Illustrative demo for <em>${esc(author)}</em> — not measured traffic.
      </p>
    `;

    // Position tooltip relative to the metric while clamping inside ticker bounds
    const rect = targetMetric.getBoundingClientRect();
    const parentRect = tickerWrap.getBoundingClientRect();
    const tipWidth = tooltipEl.offsetWidth || 280;
    const maxOffset = Math.max(0, parentRect.width - tipWidth);
    const leftOffset = Math.max(0, Math.min(rect.left - parentRect.left - 20, maxOffset));
    tooltipEl.style.left = `${leftOffset}px`;

    if (activeMetric && activeMetric !== targetMetric) {
      activeMetric.setAttribute("aria-expanded", "false");
    }
    activeMetric = targetMetric;
    targetMetric.setAttribute("aria-expanded", "true");
    tooltipEl.classList.add("visible");
    tooltipEl.setAttribute("aria-hidden", "false");
  }

  function hideTooltip() {
    if (!tooltipEl) return;
    tooltipEl.classList.remove("visible");
    tooltipEl.setAttribute("aria-hidden", "true");
    tooltipEl.style.left = "0px";
    if (activeMetric) {
      activeMetric.setAttribute("aria-expanded", "false");
      activeMetric = null;
    }
  }

  const metricBadges = containerEl.querySelectorAll(".ticker-metric");
  let openedByHover = null;
  let wasOpenBeforePointer = false;

  metricBadges.forEach((badge) => {
    badge.addEventListener("pointerdown", (e) => {
      const isVisible = activeMetric === e.currentTarget && tooltipEl.classList.contains("visible");
      wasOpenBeforePointer = isVisible && openedByHover !== e.currentTarget;
    });
    badge.addEventListener("mouseenter", (e) => {
      openedByHover = e.currentTarget;
      showTooltip(e.currentTarget);
    });
    badge.addEventListener("mouseleave", () => {
      openedByHover = null;
      hideTooltip();
    });
    badge.addEventListener("focus", (e) => showTooltip(e.currentTarget));
    badge.addEventListener("blur", () => {
      openedByHover = null;
      hideTooltip();
    });
    badge.addEventListener("click", (e) => {
      e.preventDefault();
      if (wasOpenBeforePointer) {
        wasOpenBeforePointer = false;
        hideTooltip();
        isPaused = false;
        startTimer();
      } else {
        openedByHover = null;
        isPaused = true;
        stopTimer();
        showTooltip(e.currentTarget);
      }
    });
  });

  document.addEventListener("pointerdown", (e) => {
    if (tooltipEl.classList.contains("visible") && !tickerWrap.contains(e.target)) {
      openedByHover = null;
      wasOpenBeforePointer = false;
      hideTooltip();
      isPaused = false;
      startTimer();
    }
  });

  tickerWrap.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && tooltipEl.classList.contains("visible")) {
      hideTooltip();
      isPaused = false;
      startTimer();
    }
  });

  startTimer();
}

// Global attachment for backward compatibility
if (typeof window !== "undefined") {
  window.Dom = window.Dom || {};
  window.Dom.recordPieceVisit = recordPieceVisit;
  window.Dom.renderReadershipTicker = renderReadershipTicker;
  window.Dom.computeReadershipMetrics = computeReadershipMetrics;
}
