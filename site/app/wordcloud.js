/*
 * Classic Byte — Interactive SVG Word Cloud
 *
 * Upgrades the word cloud from a static canvas to an interactive, accessible,
 * responsive SVG visualization:
 * - Spiral layout (viewBox="0 0 800 420")
 * - Stopword filtering & frequency computation
 * - Interactive hover tooltip with word counts and sample line excerpts
 * - Click & keyboard jump: smoothly scrolls to and highlights the word in full text
 * - Ambient "↻ Shuffle" button for re-seeding the layout
 * - Accessibility: role="img", <title>, <desc> summarizing top 5 words,
 *   tabindex="0", aria-label on words, Enter/Space activation
 * - WCAG AA/AAA compliant theme palette (Light parchment & Dark Midnight Library)
 *
 * ES Module + window.Dom bridge.
 */

/* ---------------------------------------------------------------- Constants */
export const WORDCLOUD_PALETTE = [
  "#9a3b2a", "#b89340", "#3b2a20", "#5a4232", "#a3623e",
  "#7a5a3f", "#c49a54", "#2e2520", "#8c5f32", "#543928"
];

export const STOPWORDS = new Set(
  ("a about above after again against all am an and any are aren't as at be because been before " +
   "being below between both but by can cannot can't could couldn't did didn't do does doesn't " +
   "doing don't done down during each few for from further had hadn't has hasn't have haven't " +
   "having he he'd he'll he's her here here's hers herself him himself his how how's i i'd i'll " +
   "i'm i've if in into is isn't it it's its itself just me more most mustn't my myself no nor " +
   "not of off on once one only or other ought our ours ourselves out over own same shall " +
   "shan't she she'd she'll she's should shouldn't so some such than that that's the their " +
   "theirs them themselves then there there's these they they'd they'll they're they've this " +
   "those through to too under until up very was wasn't we we'd we'll we're we've were weren't " +
   "what what's when when's where where's which while who who's whom why why's with won't would " +
   "wouldn't you you'd you'll you're you've your yours yourself yourselves " +
   "thou thee thy thine hath doth dost upon").split(" ")
);

const FONT_STACK = '"Cormorant Garamond", "Playfair Display", "Lora", Georgia, serif';

/* ------------------------------------------------------------------ Helpers */
const escapeHtml = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const escapeRegExp = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

let measureCanvasCtx = null;
function getMeasureContext() {
  if (!measureCanvasCtx && typeof document !== "undefined") {
    try {
      const c = document.createElement("canvas");
      measureCanvasCtx = c.getContext("2d");
    } catch {
      measureCanvasCtx = null;
    }
  }
  return measureCanvasCtx;
}

function measureWordDimensions(word, fontSize, fontStack) {
  const ctx = getMeasureContext();
  if (ctx) {
    ctx.font = `500 ${fontSize}px ${fontStack}`;
    const m = ctx.measureText(word);
    const inkW =
      Number.isFinite(m.actualBoundingBoxLeft) && Number.isFinite(m.actualBoundingBoxRight)
        ? m.actualBoundingBoxLeft + m.actualBoundingBoxRight
        : 0;
    const inkH =
      Number.isFinite(m.actualBoundingBoxAscent) && Number.isFinite(m.actualBoundingBoxDescent)
        ? m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
        : 0;
    return {
      width: Math.max(m.width, inkW),
      height: Math.max(fontSize * 1.05, inkH)
    };
  }
  return {
    width: word.length * fontSize * 0.58,
    height: fontSize * 1.1
  };
}

/* ----------------------------------------------------------- Word Frequencies */
/**
 * Compute word frequencies from raw text, excluding stopwords and short tokens.
 *
 * @param {string} text
 * @param {object} [opts]
 * @param {Set<string>} [opts.stopwords]
 * @returns {Array<{text: string, count: number}>}
 */
export function wordFrequencies(text, opts = {}) {
  const customStopwords = opts.stopwords instanceof Set ? opts.stopwords : STOPWORDS;
  const matches = String(text || "")
    .toLowerCase()
    .match(/[a-z][a-z']{1,}/g) || [];

  const counts = new Map();
  for (let w of matches) {
    w = w.replace(/^'+|'+$/g, "");
    if (w.length < 3 || w.length > 30 || customStopwords.has(w)) continue;
    counts.set(w, (counts.get(w) || 0) + 1);
  }

  return [...counts.entries()]
    .map(([text, count]) => ({ text, count }))
    .sort((a, b) => b.count - a.count);
}

/* ---------------------------------------------------------- Excerpt Extraction */
/**
 * Locate a sample excerpt line containing the word.
 *
 * @param {string} word
 * @param {string} text
 * @returns {string}
 */
export function findWordExcerpt(word, text) {
  if (!text || !word) return "";
  const target = word.trim().toLowerCase();
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const regex = new RegExp(`(^|[^a-zA-Z0-9'])${escapeRegExp(target)}([^a-zA-Z0-9']|$)`, "i");

  for (const line of lines) {
    if (regex.test(line)) {
      let excerpt = line;
      if (excerpt.length > 100) {
        const idx = excerpt.toLowerCase().indexOf(target);
        const start = Math.max(0, idx - 30);
        const end = Math.min(excerpt.length, idx + target.length + 35);
        excerpt = (start > 0 ? "…" : "") + excerpt.slice(start, end).trim() + (end < excerpt.length ? "…" : "");
      }
      return excerpt;
    }
  }
  return "";
}

function formatExcerptWithHighlight(excerpt, word) {
  if (!excerpt) return "";
  const re = new RegExp(`(^|[^a-zA-Z0-9'])(${escapeRegExp(word)})([^a-zA-Z0-9']|$)`, "gi");
  return escapeHtml(excerpt).replace(re, '$1<mark class="wc-match">$2</mark>$3');
}

/* ------------------------------------------------------------ Spiral Layout */
/**
 * Places word items in a spiral pattern within the given bounds.
 *
 * @param {Array<{text: string, count: number}>} items
 * @param {object} [opts]
 * @returns {Array<object>}
 */
export function layoutWords(items, opts = {}) {
  if (!Array.isArray(items) || items.length === 0) return [];

  const W = opts.width || 800;
  const H = opts.height || 420;
  const margin = opts.margin !== undefined ? opts.margin : 16;
  const seed = opts.seed || 0;
  const fontStack = opts.fontFamily || FONT_STACK;
  const obstacles = Array.isArray(opts.obstacles) ? opts.obstacles : [];

  const total = items.length;
  const maxC = items[0]?.count || 1;
  const minC = items[total - 1]?.count || 1;
  const hasExplicitSizing =
    opts.minFontSize !== undefined ||
    opts.maxFontSize !== undefined ||
    opts.padding !== undefined;

  const baseMinFont = opts.minFontSize ?? (total < 25 ? 20 : (total <= 50 ? 17 : 15));
  const baseMaxFont = opts.maxFontSize ?? (total < 25 ? 58 : (total <= 50 ? 50 : 46));
  const basePadding = opts.padding !== undefined ? opts.padding : (total < 25 ? 14 : (total <= 50 ? 10.5 : 8.5));

  const angleSeed = (seed * 1.6180339887) % (2 * Math.PI);
  const spiralStep = opts.spiralStep || 4.8;
  const dTheta = opts.dTheta || 0.31;
  const maxSteps = opts.maxSteps || 4500;
  const scales = hasExplicitSizing ? [1] : [1, 0.94, 0.88, 0.82, 0.76];

  let bestPlaced = [];

  for (const scale of scales) {
    const occupied = obstacles.map((o) => ({ x: o.x, y: o.y, w: o.w, h: o.h }));
    const isFree = (x, y, w, h) =>
      occupied.every((o) => x >= o.x + o.w || x + w <= o.x || y >= o.y + o.h || y + h <= o.y);

    const minFontSize = baseMinFont * scale;
    const maxFontSize = Math.max(minFontSize, baseMaxFont * scale);
    const padX = Math.max(2, basePadding * 1.1 * scale);
    const padY = Math.max(2, basePadding * 0.95 * scale);
    const placed = [];

    for (let i = 0; i < total; i++) {
      const { text: word, count } = items[i];
      const t = maxC > minC ? (count - minC) / (maxC - minC) : 0.5;
      const size = Math.round(minFontSize + Math.pow(t, 0.65) * (maxFontSize - minFontSize));

      const dim = measureWordDimensions(word, size, fontStack);
      const boxW = Math.ceil(dim.width + padX * 2);
      const boxH = Math.ceil(dim.height + padY * 2);

      // Subtle angle on ~1 in 5 words for an organic bookish look
      let angleDeg = 0;
      if (i > 2 && (i + Math.floor(seed * 7)) % 5 === 0) {
        angleDeg = i % 2 === 0 ? 6 : -6;
      }

      const rad = (angleDeg * Math.PI) / 180;
      const cos = Math.abs(Math.cos(rad));
      const sin = Math.abs(Math.sin(rad));
      const bw = Math.ceil(boxW * cos + boxH * sin);
      const bh = Math.ceil(boxW * sin + boxH * cos);

      let isPlaced = false;
      for (let step = 0; step < maxSteps && !isPlaced; step++) {
        const r = Math.sqrt(step) * spiralStep;
        const theta = step * dTheta + angleSeed;

        // Elliptical stretch matching 800:420 aspect ratio
        const x = W / 2 + r * 1.42 * Math.cos(theta) - bw / 2;
        const y = H / 2 + r * 0.80 * Math.sin(theta) - bh / 2;

        if (
          x >= margin &&
          y >= margin &&
          x + bw <= W - margin &&
          y + bh <= H - margin &&
          isFree(x, y, bw, bh)
        ) {
          occupied.push({ x, y, w: bw, h: bh });
          placed.push({
            word,
            count,
            size,
            angleDeg,
            x: Math.round(x + bw / 2),
            y: Math.round(y + bh / 2),
            colorIndex: (i + Math.floor(seed * 3)) % WORDCLOUD_PALETTE.length
          });
          isPlaced = true;
        }
      }
    }

    if (placed.length === total) return placed;
    if (placed.length > bestPlaced.length) bestPlaced = placed;
  }

  return bestPlaced;
}

/* ---------------------------------------------------- Scroll & Jump to Text */
/**
 * Smoothly scroll to and highlight a word in the full text or opening excerpt.
 *
 * @param {string} word
 */
export function jumpToWordInText(word) {
  if (!word || typeof document === "undefined") return;
  const target = word.trim().toLowerCase();

  let targetEl = null;

  // 1. Check #full-text (reading view)
  const fullTextContainer = document.getElementById("full-text");
  if (fullTextContainer) {
    // If collapsed, auto-expand
    const bodyEl = fullTextContainer.querySelector(".full-text");
    const toggleBtn = fullTextContainer.querySelector(".full-text-toggle");
    if (bodyEl && bodyEl.classList.contains("collapsed")) {
      bodyEl.classList.remove("collapsed");
      if (toggleBtn) {
        toggleBtn.innerHTML = "Collapse text &#x25B2;";
        toggleBtn.setAttribute("aria-expanded", "true");
      }
    }

    const lineEls = fullTextContainer.querySelectorAll(".full-text-line");
    const wordRegex = new RegExp(`(^|[^a-zA-Z0-9'])${escapeRegExp(target)}([^a-zA-Z0-9']|$)`, "i");

    for (const el of lineEls) {
      const lineText = el.querySelector(".line-text")?.textContent || el.textContent || "";
      if (wordRegex.test(lineText)) {
        targetEl = el;
        break;
      }
    }
  }

  // 2. Fallback to #text-body or .text-excerpt
  if (!targetEl) {
    const excerptEl = document.getElementById("text-body") || document.querySelector(".text-excerpt");
    if (excerptEl) {
      const paras = excerptEl.querySelectorAll("p");
      const wordRegex = new RegExp(`(^|[^a-zA-Z0-9'])${escapeRegExp(target)}([^a-zA-Z0-9']|$)`, "i");
      for (const p of paras) {
        if (wordRegex.test(p.textContent || "")) {
          targetEl = p;
          break;
        }
      }
    }
  }

  // Execute scroll & highlight pulse
  if (targetEl) {
    targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
    targetEl.classList.remove("word-jump-highlight");
    // Force reflow to re-trigger CSS keyframes
    void targetEl.offsetWidth;
    targetEl.classList.add("word-jump-highlight");
    setTimeout(() => {
      targetEl.classList.remove("word-jump-highlight");
    }, 2400);
  }

  // Dispatch custom event
  const evt = new CustomEvent("wordcloud:select", {
    bubbles: true,
    detail: { word: target, element: targetEl }
  });
  window.dispatchEvent(evt);
}

/* --------------------------------------------------------- Render Wordcloud */
/**
 * Render the interactive SVG Word Cloud into the target container.
 *
 * @param {HTMLElement|string} target
 * @param {string} text
 * @param {object} [opts]
 * @param {number} [opts.limit=65]
 * @param {string} [opts.title]
 * @param {number} [opts.seed=0]
 */
export function renderWordcloud(target, text, opts = {}) {
  let targetEl = typeof target === "string" ? document.querySelector(target) : target;
  if (!targetEl || typeof text !== "string") return;

  // If a <canvas> was passed, hide canvas and host in its parent container
  let containerEl = targetEl;
  if (targetEl.tagName.toLowerCase() === "canvas") {
    targetEl.style.display = "none";
    containerEl = targetEl.parentElement || targetEl;
  }

  containerEl.classList.add("wordcloud-container");
  containerEl.style.position = "relative";

  const limit = opts.limit || 65;
  const items = wordFrequencies(text, opts).slice(0, limit);
  if (items.length === 0) {
    containerEl.innerHTML = '<p class="wordcloud-empty" style="text-align:center;padding:2rem;color:var(--ink-light)">No words available.</p>';
    return;
  }

  let currentSeed = opts.seed || 0;

  // Title & accessibility descriptions
  const pieceTitle = opts.title || document.getElementById("piece-title")?.textContent || "piece";
  const topWordsSummary = items.slice(0, 5)
    .map((item) => `${item.text} (${item.count} occurrence${item.count > 1 ? "s" : ""})`)
    .join(", ");

  const titleId = "wc-title-" + Math.random().toString(36).slice(2, 8);
  const descId = "wc-desc-" + Math.random().toString(36).slice(2, 8);

  // Store excerpts cache
  const excerptCache = new Map();
  function getExcerpt(word) {
    if (!excerptCache.has(word)) {
      excerptCache.set(word, findWordExcerpt(word, text));
    }
    return excerptCache.get(word);
  }

  // Function to build SVG markup for given seed
  function buildSvgMarkup(seed) {
    const layoutOpts = {
      ...opts,
      seed,
      obstacles: opts.obstacles !== undefined ? opts.obstacles : [{ x: 648, y: 0, w: 152, h: 62 }]
    };
    const placed = layoutWords(items, layoutOpts);

    const textNodes = placed.map((p) => {
      const textEl = `<text class="word-item wc-c-${p.colorIndex}" ` +
        `x="${p.x}" y="${p.y}" font-size="${p.size}" ` +
        `tabindex="0" role="button" ` +
        `aria-label="${escapeHtml(p.word)} (${p.count} occurrence${p.count > 1 ? "s" : ""})" ` +
        `data-word="${escapeHtml(p.word)}" data-count="${p.count}"` +
        ` fill="${WORDCLOUD_PALETTE[p.colorIndex]}">` +
        `${escapeHtml(p.word)}</text>`;
      // Wrap rotated words in <g> so SVG rotation uses viewBox coordinates while
      // CSS hover/focus scale on .word-item uses fill-box center without pivot drift.
      return p.angleDeg !== 0
        ? `<g class="word-rotate" transform="rotate(${p.angleDeg} ${p.x} ${p.y})">${textEl}</g>`
        : textEl;
    }).join("\n    ");

    return `<svg class="wordcloud-svg" viewBox="0 0 800 420" ` +
      `preserveAspectRatio="xMidYMid meet" role="group" ` +
      `aria-labelledby="${titleId} ${descId}" xmlns="http://www.w3.org/2000/svg">` +
      `\n  <title id="${titleId}">Word cloud for ${escapeHtml(pieceTitle)}</title>` +
      `\n  <desc id="${descId}">Word frequency visualization. Top words: ${escapeHtml(topWordsSummary)}.</desc>` +
      `\n  <g class="wordcloud-words">\n    ${textNodes}\n  </g>` +
      `\n</svg>`;
  }

  // Check / Inject Shuffle Button
  let sectionEl = containerEl.closest(".wordcloud-section") || containerEl;
  let shuffleBtn = sectionEl.querySelector(".wordcloud-shuffle-btn");
  if (!shuffleBtn) {
    shuffleBtn = document.createElement("button");
    shuffleBtn.className = "wordcloud-shuffle-btn";
    shuffleBtn.type = "button";
    shuffleBtn.setAttribute("aria-label", "Shuffle word cloud layout");
    shuffleBtn.title = "Re-seed layout";
    shuffleBtn.innerHTML = '<span class="shuffle-icon" aria-hidden="true">&#x21bb;</span> Shuffle';
    containerEl.appendChild(shuffleBtn);
  }

  // Check / Inject Tooltip
  let tooltip = containerEl.querySelector(".wordcloud-tooltip");
  if (!tooltip) {
    tooltip = document.createElement("div");
    tooltip.className = "wordcloud-tooltip";
    tooltip.setAttribute("role", "tooltip");
    tooltip.setAttribute("aria-hidden", "true");
    containerEl.appendChild(tooltip);
  }

  // Initial SVG Injection
  let svgWrap = containerEl.querySelector(".wordcloud-svg-wrap");
  if (!svgWrap) {
    svgWrap = document.createElement("div");
    svgWrap.className = "wordcloud-svg-wrap";
    svgWrap.style.width = "100%";
    svgWrap.style.height = "100%";
    containerEl.appendChild(svgWrap);
  }
  svgWrap.innerHTML = buildSvgMarkup(currentSeed);

  /* ---------------- Tooltip Positioning & Events ---------------- */
  function showTooltipForWord(textNode) {
    if (!textNode || !tooltip) return;
    const word = textNode.dataset.word;
    const count = textNode.dataset.count;
    const excerpt = getExcerpt(word);

    tooltip.innerHTML = `
      <div class="wc-tooltip-header">
        <strong class="wc-tooltip-word">${escapeHtml(word)}</strong>
        <span class="wc-tooltip-count">${count} occurrence${Number(count) > 1 ? "s" : ""}</span>
      </div>
      ${excerpt ? `<p class="wc-tooltip-excerpt">“${formatExcerptWithHighlight(excerpt, word)}”</p>` : ""}
      <span class="wc-tooltip-hint">Click or press Enter to find in text</span>
    `;

    const cRect = containerEl.getBoundingClientRect();
    const tRect = textNode.getBoundingClientRect();

    const midX = tRect.left - cRect.left + tRect.width / 2;
    const topY = tRect.top - cRect.top;

    let placement = "top";
    let y = topY - 10;
    if (topY < 95) {
      y = tRect.bottom - cRect.top + 10;
      placement = "bottom";
    }

    const minX = 135;
    const maxX = Math.max(minX, cRect.width - 135);
    const clampedX = Math.max(minX, Math.min(maxX, midX));

    tooltip.style.left = `${clampedX}px`;
    tooltip.style.top = `${y}px`;
    tooltip.dataset.placement = placement;
    tooltip.classList.add("visible");
    tooltip.setAttribute("aria-hidden", "false");
  }

  function hideTooltip() {
    if (!tooltip) return;
    tooltip.classList.remove("visible");
    tooltip.setAttribute("aria-hidden", "true");
  }

  svgWrap._wcHandlers = { showTooltipForWord, hideTooltip };

  // Bind delegated events on svgWrap once so re-renders never duplicate listeners
  if (!svgWrap._wcListenersBound) {
    svgWrap._wcListenersBound = true;

    svgWrap.addEventListener("mouseover", (e) => {
      const textNode = e.target.closest(".word-item");
      if (textNode) svgWrap._wcHandlers?.showTooltipForWord(textNode);
    });

    svgWrap.addEventListener("mouseout", (e) => {
      const textNode = e.target.closest(".word-item");
      if (textNode) svgWrap._wcHandlers?.hideTooltip();
    });

    svgWrap.addEventListener("focusin", (e) => {
      const textNode = e.target.closest(".word-item");
      if (textNode) svgWrap._wcHandlers?.showTooltipForWord(textNode);
    });

    svgWrap.addEventListener("focusout", (e) => {
      const textNode = e.target.closest(".word-item");
      if (textNode) svgWrap._wcHandlers?.hideTooltip();
    });

    svgWrap.addEventListener("click", (e) => {
      const textNode = e.target.closest(".word-item");
      if (textNode) {
        jumpToWordInText(textNode.dataset.word);
      }
    });

    svgWrap.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        const textNode = e.target.closest(".word-item");
        if (textNode) {
          e.preventDefault();
          jumpToWordInText(textNode.dataset.word);
        }
      }
    });
  }

  // Shuffle button handler
  shuffleBtn.onclick = () => {
    hideTooltip();
    shuffleBtn.classList.remove("spinning");
    void shuffleBtn.offsetWidth;
    shuffleBtn.classList.add("spinning");

    currentSeed = (currentSeed + 1 + Math.random() * 5);
    const svgEl = svgWrap.querySelector(".wordcloud-svg");
    if (svgEl) svgEl.classList.add("shuffling");

    setTimeout(() => {
      svgWrap.innerHTML = buildSvgMarkup(currentSeed);
      const newSvg = svgWrap.querySelector(".wordcloud-svg");
      if (newSvg) {
        newSvg.classList.add("shuffling");
        void newSvg.offsetWidth;
        newSvg.classList.remove("shuffling");
      }
      setTimeout(() => shuffleBtn.classList.remove("spinning"), 300);
    }, 180);
  };
}

/* ------------------------------------------- Compatibility bridge for window.Dom */
if (typeof window !== "undefined") {
  window.Dom = window.Dom || {};
  window.Dom.renderWordcloud = renderWordcloud;
  window.Dom.wordFrequencies = wordFrequencies;
}
