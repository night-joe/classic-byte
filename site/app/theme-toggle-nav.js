/*
 * Classic Byte — theme-toggle-nav.js
 *
 * Injects animated sun/moon toggle button into .site-header
 * (specifically into .broadsheet-theme-slot and .ribbon-compact-tools).
 *
 * Relies on:
 *   - window.Dom.toggleTheme  (from theme-toggle.js)
 *   - document.documentElement.dataset.theme
 */
(function () {
  "use strict";

  /* ---- Inline SVG icons ------------------------------------------------- */
  const SUN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="5"/>
    <line x1="12" y1="1"  x2="12" y2="3"/>
    <line x1="12" y1="21" x2="12" y2="23"/>
    <line x1="4.22" y1="4.22"  x2="5.64" y2="5.64"/>
    <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
    <line x1="1"  y1="12" x2="3"  y2="12"/>
    <line x1="21" y1="12" x2="23" y2="12"/>
    <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
    <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
  </svg>`;

  const MOON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
  </svg>`;

  /** Return the right icon for the current theme. */
  function iconForTheme(theme) {
    return theme === "dark" ? SUN_SVG : MOON_SVG;
  }

  /** Create an individual toggle button element. */
  function createButton() {
    const btn = document.createElement("button");
    btn.className = "theme-toggle";
    btn.type = "button";
    btn.setAttribute("aria-label", "Toggle dark mode");
    btn.innerHTML = iconForTheme(document.documentElement.dataset.theme || "light");

    btn.addEventListener("click", function () {
      if (!window.Dom || !window.Dom.toggleTheme) return;

      /* Animate all toggle buttons simultaneously */
      const allButtons = document.querySelectorAll(".theme-toggle");
      allButtons.forEach((b) => {
        const svg = b.querySelector("svg");
        if (svg) {
          svg.style.transform = "rotate(90deg)";
          svg.style.opacity = "0";
        }
      });

      const newTheme = window.Dom.toggleTheme();

      setTimeout(function () {
        allButtons.forEach((b) => {
          b.innerHTML = iconForTheme(newTheme);
          const newSvg = b.querySelector("svg");
          if (newSvg) {
            newSvg.style.transform = "rotate(-90deg)";
            newSvg.style.opacity = "0";
            void newSvg.offsetWidth;
            newSvg.style.transform = "rotate(0deg)";
            newSvg.style.opacity = "1";
          }
        });
      }, 180);
    });

    return btn;
  }

  /** Create and inject toggle buttons into the designated slots. */
  function injectToggle() {
    const header = document.querySelector("header.site-header");
    if (!header) return;

    const slotTop = header.querySelector("#theme-toggle-slot-top");
    const slotCompact = header.querySelector("#theme-toggle-slot-compact");

    if (slotTop && !slotTop.querySelector(".theme-toggle")) {
      slotTop.appendChild(createButton());
    }

    if (slotCompact && !slotCompact.querySelector(".theme-toggle")) {
      slotCompact.appendChild(createButton());
    }

    // Fallback if broadsheet slots aren't present
    if (!slotTop && !slotCompact && !header.querySelector(".theme-toggle")) {
      header.appendChild(createButton());
    }
  }

  /* Update all toggle buttons when theme changes */
  document.addEventListener("theme-changed", function (e) {
    document.querySelectorAll(".theme-toggle").forEach((btn) => {
      btn.innerHTML = iconForTheme(e.detail.theme);
    });
  });

  // Attach to window.Dom so renderNav can call it when rebuilding header
  if (typeof window !== "undefined") {
    window.Dom = window.Dom || {};
    window.Dom.injectThemeToggle = injectToggle;
  }

  /* Boot */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", injectToggle);
  } else {
    setTimeout(injectToggle, 0);
  }
})();
