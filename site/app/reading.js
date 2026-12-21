/*
 * Classic Byte — Full-text reading view.
 *
 * ES module.  Also attaches to window.Dom.renderFullText for compat with
 * the IIFE-based common.js bootstrap.
 *
 * Usage:
 *   import { renderFullText } from './app/reading.js';
 *   renderFullText(containerEl, text, { collapsed: true });
 *
 * Or:  Dom.renderFullText(containerEl, text, { collapsed: true });
 */

/* ------------------------------------------------------------------ helpers */
import { esc } from "./utils.js";

/** Show a brief "Copied!" toast near a target element. */
function showCopyToast(targetEl) {
  const existing = document.querySelector(".copy-toast");
  if (existing) existing.remove();

  const toast = document.createElement("span");
  toast.className = "copy-toast";
  toast.textContent = "Copied!";
  document.body.appendChild(toast);

  /* Position the toast near the clicked line while keeping it inside the viewport */
  const rect = targetEl.getBoundingClientRect();
  const toastWidth = toast.offsetWidth || 72;
  const rawLeft = rect.right + 12;
  const maxLeft = Math.max(12, window.innerWidth - toastWidth - 12);
  toast.style.top = `${rect.top + window.scrollY - 6}px`;
  toast.style.left = `${Math.min(rawLeft, maxLeft)}px`;

  /* Auto-remove after the CSS animation finishes */
  toast.addEventListener("animationend", () => toast.remove());
}

/* -------------------------------------------------------- renderFullText */

/**
 * Render a full literary text into `containerEl`.
 *
 * @param {HTMLElement} containerEl — target container (emptied first)
 * @param {string}      text       — raw text, stanzas separated by "\n\n"
 * @param {object}      opts
 * @param {boolean}     [opts.collapsed]  — force collapsed / expanded.
 *        Default: collapsed when > 40 lines, expanded otherwise.
 */
export function renderFullText(containerEl, text, opts = {}) {
  if (!containerEl || typeof text !== "string") return;

  containerEl.innerHTML = "";
  containerEl.classList.add("full-text-wrapper");

  /* --- count total lines (for auto-collapse logic) --- */
  const allLines = text.split("\n");
  const totalLines = allLines.length;
  const shouldCollapse =
    opts.collapsed !== undefined ? opts.collapsed : totalLines > 40;

  /* --- build the text body --- */
  const body = document.createElement("div");
  body.className = "full-text" + (shouldCollapse ? " collapsed" : "");
  body.setAttribute("role", "region");
  body.setAttribute("aria-label", "Full text");

  const stanzas = text.split(/\n{2,}/);
  let lineNum = 0;

  for (const stanza of stanzas) {
    const stanzaEl = document.createElement("div");
    stanzaEl.className = "full-text-stanza";

    const lines = stanza.split("\n");
    for (const line of lines) {
      lineNum++;
      const lineEl = document.createElement("div");
      lineEl.className = "full-text-line";
      lineEl.dataset.line = lineNum;

      const numSpan = document.createElement("span");
      numSpan.className = "line-num";
      numSpan.textContent = lineNum;
      numSpan.setAttribute("aria-hidden", "true");

      const textSpan = document.createElement("span");
      textSpan.className = "line-text";
      textSpan.innerHTML = esc(line) || "&nbsp;"; // keep empty lines visible

      lineEl.appendChild(numSpan);
      lineEl.appendChild(textSpan);
      stanzaEl.appendChild(lineEl);
    }

    body.appendChild(stanzaEl);
  }

  /* --- click-to-copy --- */
  body.addEventListener("click", (e) => {
    const lineEl = e.target.closest(".full-text-line");
    if (!lineEl) return;
    const lineText = lineEl.querySelector(".line-text")?.textContent ?? "";
    if (!lineText.trim()) return;

    navigator.clipboard
      .writeText(lineText)
      .then(() => showCopyToast(lineEl))
      .catch(() => {
        /* Fallback for insecure contexts */
        const ta = document.createElement("textarea");
        ta.value = lineText;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        showCopyToast(lineEl);
      });
  });

  containerEl.appendChild(body);

  /* --- toggle button (only when collapsed) --- */
  if (shouldCollapse) {
    const toggle = document.createElement("button");
    toggle.className = "full-text-toggle";
    toggle.type = "button";
    toggle.innerHTML = "Read more &#x25BC;";
    toggle.setAttribute("aria-expanded", "false");

    toggle.addEventListener("click", () => {
      const isCollapsed = body.classList.toggle("collapsed");
      toggle.innerHTML = isCollapsed
        ? "Read more &#x25BC;"
        : "Show less &#x25B2;";
      toggle.setAttribute("aria-expanded", String(!isCollapsed));
    });

    containerEl.appendChild(toggle);
  }
}

/* --------------------------------------------------- renderInterpretation */

/**
 * Render a structured interpretation block into `containerEl`.
 *
 * @param {HTMLElement} containerEl
 * @param {object} interpretation
 * @param {string} [interpretation.overview]
 * @param {Array<{heading: string, paragraphs?: string[], bullets?: string[]}>} [interpretation.sections]
 */
export function renderInterpretation(containerEl, interpretation) {
  if (!containerEl || !interpretation) return;

  containerEl.innerHTML = "";

  if (interpretation.overview) {
    const overview = document.createElement("p");
    overview.className = "interpretation-overview";
    overview.textContent = interpretation.overview;
    containerEl.appendChild(overview);
  }

  for (const section of interpretation.sections || []) {
    if (!section || !section.heading) continue;

    const heading = document.createElement("h3");
    heading.className = "interpretation-heading";
    heading.textContent = section.heading;
    containerEl.appendChild(heading);

    for (const paragraph of section.paragraphs || []) {
      const p = document.createElement("p");
      p.className = "interpretation-paragraph";
      p.textContent = paragraph;
      containerEl.appendChild(p);
    }

    if (section.bullets && section.bullets.length) {
      const ul = document.createElement("ul");
      ul.className = "interpretation-list";
      for (const bullet of section.bullets) {
        const li = document.createElement("li");
        li.textContent = bullet;
        ul.appendChild(li);
      }
      containerEl.appendChild(ul);
    }
  }
}

/* --- backward-compat: attach to window.Dom --- */
if (typeof window !== "undefined") {
  window.Dom = window.Dom || {};
  window.Dom.renderFullText = renderFullText;
  window.Dom.renderInterpretation = renderInterpretation;
}
