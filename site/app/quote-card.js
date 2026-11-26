/*
 * Classic Byte — quote-card.js
 *
 * Rich quote copy, reading-room line deep-linking, and 1200x630 PNG/Canvas
 * social share card generator (Broadsheet Day & Midnight Library Night).
 *
 * Zero external dependencies. Available as an ES module and on window.Dom.
 */

import { esc } from "./utils.js";
import { loadSiteConfig, resolveSiteUrl, buildPieceUrl } from "./site-config.js";

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

const CARD_PALETTES = {
  day: {
    bg: "#fbf9f5",
    outerBorder: "#d4c7b5",
    innerBorder: "#e7dfd2",
    ribbonBg: "#fae3d9",
    ribbonRule: "#df2029",
    badgeBg: "#df2029",
    badgeText: "#ffffff",
    mastheadText: "#12100e",
    metaTopText: "#5a4232",
    cardBg: "#f5f0e5",
    cardBorder: "#d4c7b5",
    accentBar: "#df2029",
    glyphColor: "rgba(223, 32, 41, 0.16)",
    quoteText: "#12100e",
    authorText: "#9a3b2a",
    titleText: "#3b2a20",
    subMetaText: "#5a4232",
    footerBg: "#1a1612",
    footerRule: "#d4a64a",
    footerLeft: "#e8dcc8",
    footerRight: "#d4a64a"
  },
  night: {
    bg: "#1a1612",
    outerBorder: "#3d342a",
    innerBorder: "#2d261f",
    ribbonBg: "#231e18",
    ribbonRule: "#d4a64a",
    badgeBg: "#c95a42",
    badgeText: "#1a1612",
    mastheadText: "#e8dcc8",
    metaTopText: "#b8a890",
    cardBg: "#231e18",
    cardBorder: "#3d342a",
    accentBar: "#d4a64a",
    glyphColor: "rgba(212, 166, 74, 0.2)",
    quoteText: "#e8dcc8",
    authorText: "#d4a64a",
    titleText: "#e8dcc8",
    subMetaText: "#b8a890",
    footerBg: "#12100e",
    footerRule: "#d4a64a",
    footerLeft: "#b8a890",
    footerRight: "#d4a64a"
  }
};

/* --------------------------------------------------------- Pure Text Helpers */

/**
 * Splits a quote string on editorial slash separators (" / ") or newlines
 * so verse line breaks are preserved on share cards and rich copies.
 * @param {string} text
 * @returns {string[]}
 */
export function splitQuoteLines(text) {
  return String(text || "")
    .trim()
    .split(/\s+\/\s+|\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Normalizes a slug for filenames and anchor fragments.
 * @param {string} value
 * @returns {string}
 */
function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "quote";
}

/**
 * Resolves the canonical share URL for a quote (including #quote-line-N anchor when available).
 * @param {object} [quote]
 * @param {object} [opts]
 * @returns {string}
 */
export function buildQuoteShareUrl(quote = {}, opts = {}) {
  const piece = opts.piece || {};
  const slug = opts.slug || piece.slug || "";
  const baseUrl = opts.baseUrl || piece.baseUrl || "";
  const line = quote?.line;
  const hash = line ? `#quote-line-${encodeURIComponent(String(line))}` : "";

  let url = "";
  if (opts.url) {
    url = String(opts.url).split("#")[0];
  } else if (baseUrl && slug) {
    url = buildPieceUrl(baseUrl, slug);
  } else if (baseUrl) {
    url = resolveSiteUrl(baseUrl, "/");
  } else if (typeof window !== "undefined" && window.location) {
    const { protocol, href } = window.location;
    if (protocol === "http:" || protocol === "https:") {
      url = href.split("#")[0];
    }
  }

  return url ? `${url}${hash}` : "";
}

/**
 * Formats a quote into rich, citation-ready text for clipboard sharing.
 * @param {object} quote
 * @param {object} [opts]
 * @returns {string}
 */
export function formatRichQuote(quote = {}, opts = {}) {
  const lines = splitQuoteLines(quote.text || "");
  const body = lines.length ? `“${lines.join("\n")}”` : "";

  const piece = opts.piece || {};
  const author = quote.author || piece.author || "";
  const title = quote.title || piece.title || "";
  const year = quote.year || piece.year || "";
  const lineNum = quote.line ? `line ${quote.line}` : "";
  const locator = quote.bookshelf || quote.page || "";

  const workParts = [author, title].filter(Boolean).join(", ");
  const parenParts = [year ? String(year) : "", lineNum, locator].filter(Boolean).join(" · ");
  const attribution = workParts
    ? `— ${workParts}${parenParts ? ` (${parenParts})` : ""}`
    : (parenParts ? `— ${parenParts}` : "");

  const shareUrl = buildQuoteShareUrl(quote, opts);

  return [body, attribution, shareUrl].filter(Boolean).join("\n\n");
}

/**
 * Computes display metadata used by both Canvas rendering and tests.
 * @param {object} quote
 * @param {object} [opts]
 * @returns {object}
 */
export function buildShareCardSpec(quote = {}, opts = {}) {
  const piece = opts.piece || {};
  const author = quote.author || piece.author || "Classic Byte";
  const title = quote.title || piece.title || "Archival Excerpt";
  const year = quote.year || piece.year || "";
  const form = piece.form || piece.type || "Literary Quote";
  const line = quote.line || "";
  const locator = quote.bookshelf || quote.page || "";
  const pdLabel = opts.pdLabel || piece.pdLabel || "Public domain";

  const topMeta = [
    String(form).toUpperCase(),
    year ? String(year) : "",
    line ? `LINE ${line}` : ""
  ].filter(Boolean).join("   •   ");

  const subMeta = [
    line ? `Line ${line}` : "",
    locator
  ].filter(Boolean).join(" · ");

  const shareUrl = buildQuoteShareUrl(quote, opts);
  let hostLabel = "classic-byte.pages.dev";
  if (shareUrl) {
    try {
      hostLabel = new URL(shareUrl).host;
    } catch {
      /* keep default */
    }
  }

  return {
    lines: splitQuoteLines(quote.text || ""),
    author,
    title,
    year,
    line,
    topMeta,
    subMeta,
    pdLabel,
    hostLabel,
    shareUrl,
    filename: `classic-byte-${slugify(piece.slug || title)}${line ? `-line-${line}` : ""}.png`
  };
}

/**
 * Wraps verse lines into lines bounded by `maxWidth` using a text-measuring function.
 * @param {string[]} segments
 * @param {(text: string) => number} measureFn
 * @param {number} maxWidth
 * @param {number} maxLines
 * @returns {{ lines: string[], truncated: boolean }}
 */
export function wrapQuoteSegments(segments, measureFn, maxWidth, maxLines = 6) {
  const wrapped = [];
  let truncated = false;

  for (let s = 0; s < segments.length; s++) {
    const words = segments[s].split(/\s+/).filter(Boolean);
    if (!words.length) continue;

    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (measureFn(candidate) <= maxWidth) {
        current = candidate;
      } else {
        wrapped.push(current);
        current = words[i];
        if (wrapped.length >= maxLines) {
          truncated = true;
          break;
        }
      }
    }

    if (wrapped.length >= maxLines) {
      truncated = true;
      break;
    }
    wrapped.push(current);
    if (wrapped.length >= maxLines && s < segments.length - 1) {
      truncated = true;
      break;
    }
  }

  if (truncated && wrapped.length) {
    let last = wrapped[wrapped.length - 1].replace(/[,;:\-—\s]+$/, "");
    while (measureFn(`${last}…`) > maxWidth && last.includes(" ")) {
      last = last.slice(0, last.lastIndexOf(" ")).replace(/[,;:\-—\s]+$/, "");
    }
    while (measureFn(`${last}…`) > maxWidth && last.length > 1) {
      last = last.slice(0, -1);
    }
    wrapped[wrapped.length - 1] = `${last}…`;
  }

  return { lines: wrapped, truncated };
}

/* ----------------------------------------------------------- Clipboard Utils */

/**
 * Copies plain/rich text with an insecure-context textarea fallback.
 * @param {string} text
 * @returns {Promise<void>}
 */
export function copyTextWithFallback(text) {
  const value = String(text || "");
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(value).catch(() => fallbackExecCopy(value));
  }
  return fallbackExecCopy(value);
}

function fallbackExecCopy(text) {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new Error("Clipboard unavailable"));
      return;
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    ta.style.pointerEvents = "none";
    document.body.appendChild(ta);
    ta.select();
    try {
      const ok = document.execCommand("copy");
      ta.remove();
      if (ok) resolve();
      else reject(new Error("Copy command failed"));
    } catch (err) {
      ta.remove();
      reject(err);
    }
  });
}

/* -------------------------------------------------------- Theme & Line Jump */

export function getActiveCardTheme() {
  if (typeof document === "undefined") return "day";
  const explicit = document.documentElement.getAttribute("data-theme");
  if (explicit === "dark") return "night";
  if (explicit === "light") return "day";
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
    return "night";
  }
  return "day";
}

function pulseHighlight(el, className = "word-jump-highlight") {
  if (!el) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
  setTimeout(() => el.classList.remove(className), 2400);
}

/**
 * Auto-expands #full-text if needed and smoothly jumps to a specific line number.
 * @param {number|string} lineNumber
 * @returns {boolean}
 */
export function jumpToQuoteLine(lineNumber) {
  if (typeof document === "undefined" || !lineNumber) return false;
  const targetLine = String(lineNumber);
  const fullTextContainer = document.getElementById("full-text");
  if (!fullTextContainer) return false;

  const bodyEl = fullTextContainer.querySelector(".full-text");
  const toggleBtn = fullTextContainer.querySelector(".full-text-toggle");
  if (bodyEl && bodyEl.classList.contains("collapsed")) {
    bodyEl.classList.remove("collapsed");
    if (toggleBtn) {
      toggleBtn.innerHTML = "Collapse text &#x25B2;";
      toggleBtn.setAttribute("aria-expanded", "true");
    }
  }

  const lineEl = fullTextContainer.querySelector(`.full-text-line[data-line="${CSS.escape(targetLine)}"]`);
  if (!lineEl) return false;

  lineEl.scrollIntoView({ behavior: "smooth", block: "center" });
  pulseHighlight(lineEl, "word-jump-highlight");
  return true;
}

/**
 * Handles #quote-line-N or #line-N hash navigation after a piece hydrates.
 */
export function scrollToQuoteHash() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const hash = window.location.hash || "";
  const quoteMatch = hash.match(/^#quote-line-(\d+)$/);
  if (quoteMatch) {
    const lineNum = quoteMatch[1];
    const card =
      document.getElementById(`quote-line-${lineNum}`) ||
      document.querySelector(`.quote-card[data-line="${CSS.escape(lineNum)}"]`);
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      pulseHighlight(card, "quote-card-highlight");
    }
    return;
  }

  const lineMatch = hash.match(/^#line-(\d+)$/);
  if (lineMatch) {
    jumpToQuoteLine(lineMatch[1]);
  }
}

/* ----------------------------------------------------------- Canvas Renderer */

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, r);
  } else {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
  }
  ctx.closePath();
}

/**
 * Draws a 1200x630 Classic Byte social share card for a quote onto `canvas`.
 * @param {HTMLCanvasElement} canvas
 * @param {object} quote
 * @param {object} [opts]
 */
export function drawQuoteShareCard(canvas, quote = {}, opts = {}) {
  if (!canvas || typeof canvas.getContext !== "function") return;
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const themeKey = opts.theme === "night" ? "night" : "day";
  const pal = CARD_PALETTES[themeKey];
  const spec = buildShareCardSpec(quote, opts);

  const serifFamily = '"Cormorant Garamond", "Playfair Display", Georgia, serif';
  const sansFamily = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif';

  // Canvas background
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Outer double-rule broadsheet frame
  ctx.strokeStyle = pal.outerBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, CARD_WIDTH - 40, CARD_HEIGHT - 40);

  ctx.strokeStyle = pal.innerBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(28, 28, CARD_WIDTH - 56, CARD_HEIGHT - 56);

  // Top broadsheet ribbon
  ctx.fillStyle = pal.ribbonBg;
  ctx.fillRect(29, 29, CARD_WIDTH - 58, 66);

  ctx.strokeStyle = pal.ribbonRule;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(29, 95);
  ctx.lineTo(CARD_WIDTH - 29, 95);
  ctx.stroke();

  // [CB] monogram badge + masthead
  const bx = 56;
  const by = 42;
  const bsize = 40;
  ctx.fillStyle = pal.badgeBg;
  drawRoundedRect(ctx, bx, by, bsize, bsize, 4);
  ctx.fill();

  ctx.fillStyle = pal.badgeText;
  ctx.font = `700 21px ${serifFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("CB", bx + bsize / 2, by + bsize / 2 + 1);

  ctx.textAlign = "left";
  ctx.fillStyle = pal.mastheadText;
  ctx.font = `700 17px ${sansFamily}`;
  ctx.fillText("THE CLASSIC BYTE", bx + bsize + 14, by + bsize / 2);

  // Top-right metadata pill (Form • Year • Line)
  if (spec.topMeta) {
    ctx.textAlign = "right";
    ctx.fillStyle = pal.metaTopText;
    ctx.font = `600 15px ${sansFamily}`;
    ctx.fillText(spec.topMeta, CARD_WIDTH - 56, by + bsize / 2);
  }

  // Pull-quote card frame
  const boxX = 56;
  const boxY = 122;
  const boxW = CARD_WIDTH - 112;
  const boxH = 304;

  ctx.fillStyle = pal.cardBg;
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.fill();
  ctx.stroke();

  // Left accent bar inside quote box
  ctx.save();
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.clip();
  ctx.fillStyle = pal.accentBar;
  ctx.fillRect(boxX, boxY, 8, boxH);
  ctx.restore();

  // Decorative opening quotation glyph
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = pal.glyphColor;
  ctx.font = `700 108px ${serifFamily}`;
  ctx.fillText("“", boxX + 26, boxY + 6);

  // Auto-fit serif quote typography inside quote frame
  const textMaxW = boxW - 116;
  const maxBoxTextH = boxH - 56;
  const candidateSizes = [40, 35, 30, 26];
  let chosenSize = 26;
  let wrapped = { lines: spec.lines, truncated: false };

  for (let i = 0; i < candidateSizes.length; i++) {
    const size = candidateSizes[i];
    const lineHeight = Math.round(size * 1.38);
    const maxLines = Math.max(1, Math.floor(maxBoxTextH / lineHeight));
    ctx.font = `italic 400 ${size}px ${serifFamily}`;
    const attempt = wrapQuoteSegments(
      spec.lines,
      (txt) => ctx.measureText(txt).width,
      textMaxW,
      maxLines
    );
    chosenSize = size;
    wrapped = attempt;
    if (!attempt.truncated && attempt.lines.length * lineHeight <= maxBoxTextH) {
      break;
    }
  }

  const lineHeight = Math.round(chosenSize * 1.38);
  const blockH = wrapped.lines.length * lineHeight;
  let qy = boxY + Math.max(28, Math.round((boxH - blockH) / 2)) + Math.round(lineHeight * 0.12);

  ctx.fillStyle = pal.quoteText;
  ctx.font = `italic 400 ${chosenSize}px ${serifFamily}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  for (const line of wrapped.lines) {
    ctx.fillText(line, boxX + 76, qy);
    qy += lineHeight;
  }

  // Attribution row below quote box
  const attrY = 460;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  const authorPrefix = `— ${spec.author}`;
  const titleSuffix = spec.title ? `, ${spec.title}` : "";

  let attrSize = 28;
  while (attrSize > 20) {
    ctx.font = `600 ${attrSize}px ${serifFamily}`;
    const authorW = ctx.measureText(authorPrefix).width;
    ctx.font = `italic 400 ${attrSize}px ${serifFamily}`;
    const titleW = ctx.measureText(titleSuffix).width;
    if (authorW + titleW <= CARD_WIDTH - 120) break;
    attrSize -= 2;
  }

  ctx.font = `600 ${attrSize}px ${serifFamily}`;
  ctx.fillStyle = pal.authorText;
  ctx.fillText(authorPrefix, 64, attrY);
  const authorWidth = ctx.measureText(authorPrefix).width;

  if (titleSuffix) {
    ctx.font = `italic 400 ${attrSize}px ${serifFamily}`;
    ctx.fillStyle = pal.titleText;
    ctx.fillText(titleSuffix, 64 + authorWidth, attrY);
  }

  if (spec.subMeta) {
    ctx.font = `600 15px ${sansFamily}`;
    ctx.fillStyle = pal.subMetaText;
    ctx.fillText(spec.subMeta.toUpperCase(), 64, attrY + 34);
  }

  // Footer band
  const bandTop = 532;
  ctx.fillStyle = pal.footerBg;
  ctx.fillRect(29, bandTop, CARD_WIDTH - 58, CARD_HEIGHT - 29 - bandTop);

  ctx.strokeStyle = pal.footerRule;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(29, bandTop);
  ctx.lineTo(CARD_WIDTH - 29, bandTop);
  ctx.stroke();

  const footerMidY = bandTop + (CARD_HEIGHT - 29 - bandTop) / 2;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = pal.footerLeft;
  ctx.font = `400 20px ${serifFamily}`;
  ctx.fillText(spec.pdLabel, 60, footerMidY);

  ctx.textAlign = "right";
  ctx.fillStyle = pal.footerRight;
  ctx.font = `600 16px ${sansFamily}`;
  ctx.fillText(spec.hostLabel.toUpperCase(), CARD_WIDTH - 60, footerMidY);
}

/**
 * Renders a quote share card into a PNG Blob.
 * @param {object} quote
 * @param {object} [opts]
 * @returns {Promise<Blob>}
 */
export function quoteShareCardToBlob(quote = {}, opts = {}) {
  if (typeof document === "undefined") {
    return Promise.reject(new Error("Canvas rendering requires a browser document."));
  }
  const canvas = opts.canvas || document.createElement("canvas");
  drawQuoteShareCard(canvas, quote, opts);

  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not encode quote share card PNG."));
      }, "image/png");
      return;
    }

    try {
      const dataUrl = canvas.toDataURL("image/png");
      const base64 = dataUrl.split(",")[1];
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      resolve(new Blob([bytes], { type: "image/png" }));
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Downloads the rendered quote share card as a 1200x630 PNG file.
 * @param {object} quote
 * @param {object} [opts]
 * @returns {Promise<string>} Downloaded filename
 */
export async function downloadQuoteCardPng(quote = {}, opts = {}) {
  const spec = buildShareCardSpec(quote, opts);
  const blob = await quoteShareCardToBlob(quote, opts);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = spec.filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return spec.filename;
}

/**
 * Copies the rendered quote share card PNG directly to the clipboard when supported.
 * @param {object} quote
 * @param {object} [opts]
 * @returns {Promise<void>}
 */
export async function copyQuoteCardImage(quote = {}, opts = {}) {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem !== "function"
  ) {
    throw new Error("Image clipboard is not supported in this browser.");
  }
  const blob = await quoteShareCardToBlob(quote, opts);
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}

/* ----------------------------------------------------------- Share Card UI */

let modalState = null;

function ensureShareModal() {
  if (typeof document === "undefined") return null;
  if (modalState && document.body.contains(modalState.backdrop)) {
    return modalState;
  }

  const backdrop = document.createElement("div");
  backdrop.className = "quote-share-backdrop";
  backdrop.hidden = true;
  backdrop.innerHTML = `
    <div class="quote-share-dialog" role="dialog" aria-modal="true" aria-labelledby="quote-share-dialog-title">
      <div class="quote-share-header">
        <div class="quote-share-title-group">
          <h3 class="quote-share-title" id="quote-share-dialog-title">Quote Share Card</h3>
          <p class="quote-share-subtitle" id="quote-share-dialog-subtitle"></p>
        </div>
        <button type="button" class="quote-share-close" aria-label="Close share dialog">&times;</button>
      </div>

      <div class="quote-share-controls">
        <div class="quote-theme-switch" role="group" aria-label="Card palette">
          <button type="button" class="quote-theme-pill" data-card-theme="day">Broadsheet (Day)</button>
          <button type="button" class="quote-theme-pill" data-card-theme="night">Midnight Library</button>
        </div>
        <span class="quote-share-dims">1200 &times; 630 PNG</span>
      </div>

      <div class="quote-share-preview-wrap">
        <canvas class="quote-share-canvas" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" aria-label="Preview of generated quote share card"></canvas>
      </div>

      <div class="quote-share-actions">
        <button type="button" class="quote-modal-btn is-primary" data-modal-action="download">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
            <polyline points="7 10 12 15 17 10"></polyline>
            <line x1="12" y1="15" x2="12" y2="3"></line>
          </svg>
          <span>Download PNG</span>
        </button>

        <button type="button" class="quote-modal-btn" data-modal-action="copy-image">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2"></rect>
            <circle cx="8.5" cy="8.5" r="1.5"></circle>
            <polyline points="21 15 16 10 5 21"></polyline>
          </svg>
          <span>Copy image</span>
        </button>

        <button type="button" class="quote-modal-btn" data-modal-action="copy-text">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <rect x="9" y="9" width="13" height="13" rx="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
          <span>Copy quote &amp; link</span>
        </button>

        <button type="button" class="quote-modal-btn" data-modal-action="native-share" hidden>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="18" cy="5" r="3"></circle>
            <circle cx="6" cy="12" r="3"></circle>
            <circle cx="18" cy="19" r="3"></circle>
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
          </svg>
          <span>Share&hellip;</span>
        </button>
      </div>

      <p class="quote-share-status" role="status" aria-live="polite"></p>
    </div>
  `;
  document.body.appendChild(backdrop);

  const dialog = backdrop.querySelector(".quote-share-dialog");
  const closeBtn = backdrop.querySelector(".quote-share-close");
  const subtitleEl = backdrop.querySelector("#quote-share-dialog-subtitle");
  const canvas = backdrop.querySelector(".quote-share-canvas");
  const statusEl = backdrop.querySelector(".quote-share-status");
  const themeBtns = [...backdrop.querySelectorAll("[data-card-theme]")];
  const copyImgBtn = backdrop.querySelector('[data-modal-action="copy-image"]');
  const nativeShareBtn = backdrop.querySelector('[data-modal-action="native-share"]');

  if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
    nativeShareBtn.hidden = true;
  } else {
    nativeShareBtn.hidden = false;
  }

  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem !== "function"
  ) {
    copyImgBtn.hidden = true;
  }

  const state = {
    backdrop,
    dialog,
    closeBtn,
    subtitleEl,
    canvas,
    statusEl,
    themeBtns,
    quote: null,
    opts: {},
    theme: "day",
    triggerEl: null
  };

  const setStatus = (msg, isError = false) => {
    state.statusEl.textContent = msg;
    state.statusEl.classList.toggle("is-error", Boolean(isError));
  };

  const renderPreview = () => {
    for (const btn of state.themeBtns) {
      const active = btn.dataset.cardTheme === state.theme;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    if (state.quote) {
      drawQuoteShareCard(state.canvas, state.quote, {
        ...state.opts,
        theme: state.theme
      });
    }
  };

  const closeModal = () => {
    state.backdrop.classList.remove("is-open");
    state.backdrop.hidden = true;
    document.removeEventListener("keydown", onKeyDown);
    if (state.triggerEl && typeof state.triggerEl.focus === "function") {
      state.triggerEl.focus();
    }
    state.triggerEl = null;
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeModal();
    }
  };

  closeBtn.addEventListener("click", closeModal);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal();
  });

  for (const btn of themeBtns) {
    btn.addEventListener("click", () => {
      state.theme = btn.dataset.cardTheme === "night" ? "night" : "day";
      setStatus("");
      renderPreview();
    });
  }

  backdrop.querySelector('[data-modal-action="download"]').addEventListener("click", async () => {
    if (!state.quote) return;
    try {
      const filename = await downloadQuoteCardPng(state.quote, {
        ...state.opts,
        canvas: state.canvas,
        theme: state.theme
      });
      setStatus(`Downloaded ${filename}`);
    } catch (err) {
      setStatus(err?.message || "Failed to download PNG.", true);
    }
  });

  copyImgBtn.addEventListener("click", async () => {
    if (!state.quote) return;
    try {
      await copyQuoteCardImage(state.quote, {
        ...state.opts,
        canvas: state.canvas,
        theme: state.theme
      });
      setStatus("Share card image copied to clipboard.");
    } catch (err) {
      setStatus(err?.message || "Could not copy image; use Download PNG instead.", true);
    }
  });

  backdrop.querySelector('[data-modal-action="copy-text"]').addEventListener("click", async () => {
    if (!state.quote) return;
    try {
      await copyTextWithFallback(formatRichQuote(state.quote, state.opts));
      setStatus("Quote, citation, and link copied to clipboard.");
    } catch {
      setStatus("Could not access clipboard.", true);
    }
  });

  nativeShareBtn.addEventListener("click", async () => {
    if (!state.quote || typeof navigator === "undefined" || !navigator.share) return;
    try {
      const spec = buildShareCardSpec(state.quote, state.opts);
      const richText = formatRichQuote(state.quote, state.opts);
      const payload = {
        title: `${spec.title} — ${spec.author}`,
        text: richText,
        url: spec.shareUrl || undefined
      };

      const blob = await quoteShareCardToBlob(state.quote, {
        ...state.opts,
        canvas: state.canvas,
        theme: state.theme
      });
      if (typeof File === "function") {
        const file = new File([blob], spec.filename, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) {
          payload.files = [file];
        }
      }

      await navigator.share(payload);
      setStatus("Shared successfully.");
    } catch (err) {
      if (err && err.name === "AbortError") return;
      setStatus(err?.message || "Native share unavailable.", true);
    }
  });

  state.open = (quote, opts = {}) => {
    state.quote = quote;
    state.opts = opts;
    state.theme = opts.theme || getActiveCardTheme();
    state.triggerEl = opts.triggerEl || document.activeElement;

    const spec = buildShareCardSpec(quote, opts);
    state.subtitleEl.textContent = [spec.author, spec.title, spec.line ? `Line ${spec.line}` : ""]
      .filter(Boolean)
      .join(" · ");
    setStatus("");

    state.backdrop.hidden = false;
    renderPreview();
    requestAnimationFrame(() => state.backdrop.classList.add("is-open"));
    document.addEventListener("keydown", onKeyDown);
    state.closeBtn.focus();

    // Ensure canonical baseUrl from site.json is reflected if opts.baseUrl wasn't passed yet
    if (!opts.baseUrl && !opts.piece?.baseUrl) {
      loadSiteConfig()
        .then((cfg) => {
          if (cfg?.baseUrl && state.quote === quote) {
            state.opts = { ...state.opts, baseUrl: cfg.baseUrl };
            renderPreview();
          }
        })
        .catch(() => {});
    }
  };

  modalState = state;
  return modalState;
}

/**
 * Opens the Quote Share Card modal for a quote.
 * @param {object} quote
 * @param {object} [opts]
 */
export function openQuoteShareModal(quote, opts = {}) {
  const modal = ensureShareModal();
  if (!modal || !quote) return;
  modal.open(quote, opts);
}

/* Backward compatibility: attach to window.Dom */
if (typeof window !== "undefined") {
  window.Dom = window.Dom || {};
  window.Dom.splitQuoteLines = splitQuoteLines;
  window.Dom.buildQuoteShareUrl = buildQuoteShareUrl;
  window.Dom.formatRichQuote = formatRichQuote;
  window.Dom.buildShareCardSpec = buildShareCardSpec;
  window.Dom.wrapQuoteSegments = wrapQuoteSegments;
  window.Dom.copyTextWithFallback = copyTextWithFallback;
  window.Dom.drawQuoteShareCard = drawQuoteShareCard;
  window.Dom.quoteShareCardToBlob = quoteShareCardToBlob;
  window.Dom.downloadQuoteCardPng = downloadQuoteCardPng;
  window.Dom.copyQuoteCardImage = copyQuoteCardImage;
  window.Dom.openQuoteShareModal = openQuoteShareModal;
  window.Dom.jumpToQuoteLine = jumpToQuoteLine;
  window.Dom.scrollToQuoteHash = scrollToQuoteHash;
  window.Dom._esc = window.Dom._esc || esc;
}