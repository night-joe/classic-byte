/*
 * Classic Byte — theme-toggle.js
 *
 * Manages light/dark theme switching and persistence.
 * Load in <head> (before paint) to prevent flash of wrong theme:
 *   <script src="app/theme-toggle.js"></script>
 *
 * Public API:
 *   toggleTheme()           — switch between light and dark
 *   getTheme()              — returns current effective theme ("light" | "dark")
 *   window.Dom.toggleTheme  — alias for compat with common.js global
 */
(function () {
  "use strict";

  const STORAGE_KEY = "cb-theme";

  /**
   * Determine the effective theme:
   *  1. Explicit localStorage choice
   *  2. OS preference via matchMedia
   *  3. Fallback: "light"
   */
  function resolveTheme() {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "dark" || stored === "light") return stored;
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
    return "light";
  }

  /** Apply theme to <html> and dispatch a custom event for listeners. */
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    document.dispatchEvent(new CustomEvent("theme-changed", { detail: { theme } }));
  }

  /** Toggle between light ↔ dark, persist, and apply. */
  function toggleTheme() {
    const next = resolveTheme() === "dark" ? "light" : "dark";
    localStorage.setItem(STORAGE_KEY, next);
    applyTheme(next);
    return next;
  }

  /** Return the current effective theme. */
  function getTheme() {
    return resolveTheme();
  }

  /* --- Apply immediately (runs in <head>, before paint) --- */
  applyTheme(resolveTheme());

  /* --- Listen for OS-level preference changes --- */
  if (window.matchMedia) {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function (e) {
      // Only follow OS change when the user hasn't set an explicit preference
      if (!localStorage.getItem(STORAGE_KEY)) {
        applyTheme(e.matches ? "dark" : "light");
      }
    });
  }

  /* --- Expose on window.Dom (compat with common.js pattern) --- */
  function attachToGlobal() {
    window.Dom = window.Dom || {};
    window.Dom.toggleTheme = toggleTheme;
    window.Dom.getTheme = getTheme;
  }

  // Dom may not exist yet (common.js may load later), so try now and again at DOMContentLoaded
  attachToGlobal();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", attachToGlobal);
  }
})();
