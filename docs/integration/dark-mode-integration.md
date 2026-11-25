# Dark Mode Integration Guide — "Midnight Library"

## Files

| File | Purpose |
|------|---------|
| `site/dark.css` | Dark theme CSS overrides (custom-property swap + component adjustments) |
| `site/app/theme-toggle.js` | Theme persistence, OS preference detection, `toggleTheme()` API |
| `site/app/theme-toggle-nav.js` | Injects sun/moon toggle button into `.site-header` |

---

## Wiring It Up

### 1. Add `dark.css` after `theme.css`

In every HTML file's `<head>`, add the dark stylesheet **immediately after** `theme.css`:

```html
<link rel="stylesheet" href="theme.css">
<link rel="stylesheet" href="dark.css">       <!-- ← add this -->
```

For pages in subdirectories (e.g. `book/raven.html`), adjust the path:

```html
<link rel="stylesheet" href="../theme.css">
<link rel="stylesheet" href="../dark.css">     <!-- ← add this -->
```

### 2. Add `theme-toggle.js` in `<head>` (before paint)

> [!IMPORTANT]
> `theme-toggle.js` **must** load in `<head>` **without `defer`** to prevent a
> flash of the wrong theme (FOWT). It reads `localStorage` and sets
> `data-theme` on `<html>` before the browser paints.

```html
<head>
  <link rel="stylesheet" href="theme.css">
  <link rel="stylesheet" href="dark.css">
  <script src="app/theme-toggle.js"></script>   <!-- ← synchronous, in <head> -->
  <script src="app/common.js" defer></script>
</head>
```

For pages in subdirectories:

```html
<script src="../app/theme-toggle.js"></script>
```

### 3. Add `theme-toggle-nav.js` (deferred)

Add after `common.js`. This script injects the toggle button into the header
rendered by `renderNav()`, so it must run after the DOM is ready:

```html
<script src="app/common.js" defer></script>
<script src="app/theme-toggle-nav.js" defer></script>  <!-- ← add this -->
```

For pages in subdirectories:

```html
<script src="../app/common.js"></script>
<script src="../app/theme-toggle-nav.js" defer></script>
```

---

## Complete `<head>` Example (index.html)

```html
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Classic Byte — Interactive classics</title>
  <link rel="stylesheet" href="theme.css">
  <link rel="stylesheet" href="dark.css">
  <script src="app/theme-toggle.js"></script>
  <script src="app/common.js" defer></script>
  <script src="app/theme-toggle-nav.js" defer></script>
</head>
```

---

## How It Works

### Theme Resolution Order

1. **`localStorage("cb-theme")`** — if the user has explicitly toggled, that
   choice wins (`"light"` or `"dark"`).
2. **`prefers-color-scheme: dark`** — if no explicit choice exists, the OS
   dark-mode setting is respected (via JS `matchMedia` *and* a CSS
   `@media` fallback).
3. **Fallback** — `"light"` (the original warm library theme).

### CSS Mechanism

`dark.css` overrides CSS custom properties on two selectors:

- `:root[data-theme="dark"]` — when JS has set an explicit dark preference.
- `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }` —
  pure-CSS fallback for OS dark mode when JS hasn't loaded yet or the user
  hasn't made an explicit choice.

This means the page never flashes light on a dark-mode OS, even if JS is slow.

### JS API

```js
// Toggle theme (returns "light" or "dark")
window.Dom.toggleTheme();

// Read current theme
window.Dom.getTheme();

// Listen for changes
document.addEventListener("theme-changed", (e) => {
  console.log("Theme is now:", e.detail.theme);
});
```

### Toggle Button

The nav toggle button (sun ☀️ / moon 🌙) is injected into `.site-header` by
`theme-toggle-nav.js`. It uses inline SVG (no external assets) and animates
with a rotate + fade transition on click.

- **Sun icon** → shown in dark mode (click to go light)
- **Moon icon** → shown in light mode (click to go dark)

---

## Notes

- **No existing files are modified.** `dark.css` is a pure additive overlay;
  `theme.css`, `common.js`, and all HTML files remain untouched.
- **WCAG AA contrast** is verified for all dark-mode text/background
  combinations (see contrast notes at the top of `dark.css`).
- **Smooth transition**: `body` has a `transition` on `background-color` and
  `color` for a 300ms ease when switching themes.
- The toggle button's styling is defined in `dark.css` under `.theme-toggle`
  so it works in both light and dark modes.
