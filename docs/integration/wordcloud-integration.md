# Interactive SVG Word Cloud — Integration Guide

## Overview

The interactive SVG Word Cloud replaces the static HTML5 `<canvas>` rendering with an accessible, interactive, and responsive SVG visualization adhering to the "Warm Dusty Library" and "Midnight Library" themes.

---

## Files

| File | Purpose |
|------|---------|
| `site/app/wordcloud.js` | ES module & `window.Dom.renderWordcloud` bridge. Word frequency engine, spiral layout placement, tooltip management, click/keyboard jump-to-text, and shuffle handlers. |
| `site/wordcloud.css` | Styles for `.wordcloud-container`, `.wordcloud-svg`, `.word-item` (hover/focus glow, transitions), palette colors (light & dark high contrast), `.wordcloud-tooltip`, and ambient `.wordcloud-shuffle-btn`. |
| `site/book/piece.html` | Updated with `<link rel="stylesheet" href="../wordcloud.css">` and `<script type="module" src="../app/wordcloud.js"></script>`. |

---

## Key Features

1. **Responsive SVG Spiral Layout**:
   - Renders with `viewBox="0 0 800 420"` and `preserveAspectRatio="xMidYMid meet"`, scaling seamlessly to any viewport or card width.
   - Elliptical Archimedean spiral placement matching the 800:420 aspect ratio to fill the entire container with uniform density.
   - Text measurements are calculated dynamically with bounding-box collision detection.

2. **Interactive Hover Tooltip**:
   - Hovering or focusing any word displays a styled library parchment card (`.wordcloud-tooltip`).
   - Displays the word, total occurrences count badge, and a **sample line excerpt** from the literary work with the matched word highlighted (`<mark class="wc-match">`).
   - Automatically repositions above or flips below the word based on distance to the container boundary.

3. **Click & Keyboard Jump to Text**:
   - Clicking a word (or pressing **Enter** / **Space** when focused) automatically locates the word in the reading view (`#full-text`).
   - If `#full-text` is collapsed, it **auto-expands** the text view and updates the collapse toggle button.
   - Smoothly scrolls the matching line into view (`block: 'center'`).
   - Triggers an ambient golden pulse animation (`.word-jump-highlight`) on the line for 2.4 seconds.
   - Dispatches a custom `wordcloud:select` DOM event with `{ word, element }`.

4. **Ambient "↻ Shuffle" Button**:
   - An ambient button (`.wordcloud-shuffle-btn`) is automatically injected into the word cloud container.
   - Clicking re-seeds the layout with varied spiral offsets, angle distributions, and color assignments.
   - Features a smooth opacity transition on the SVG and a 360° spin on the icon.

5. **Accessibility (WCAG AA/AAA)**:
   - `<svg>` element has `role="img"` and `aria-labelledby` referencing `<title>` and `<desc>`.
   - `<desc>` summarizes the top 5 most frequent words and their counts.
   - Each `<text>` element has `tabindex="0"`, `role="button"`, and an informative `aria-label` (e.g. `aria-label="nevermore (11 occurrences)"`).
   - Full keyboard navigation: focus rings, Enter/Space activation matching click behavior.

6. **Color Palette & Dark Mode Contrast**:
   - 10 theme-compatible palette colors in light mode:
     `#9a3b2a`, `#b89340`, `#3b2a20`, `#5a4232`, `#a3623e`, `#7a5a3f`, `#c49a54`, `#2e2520`, `#8c5f32`, `#543928`.
   - In dark mode (`:root[data-theme="dark"]` and `@media (prefers-color-scheme: dark)`), colors automatically switch via CSS classes (`.wc-c-0` .. `.wc-c-9`) to high-contrast antique gold, terracotta, ivory, and cream hues ensuring WCAG AA/AAA compliance against `#231e18` / `#1a1612`.

---

## Wiring Up

### 1. Stylesheet
Add `wordcloud.css` in the `<head>` after `reading.css`:
```html
<link rel="stylesheet" href="../theme.css">
<link rel="stylesheet" href="../dark.css">
<link rel="stylesheet" href="../reading.css">
<link rel="stylesheet" href="../wordcloud.css">
```

### 2. Script
Load `wordcloud.js` as an ES module:
```html
<script type="module" src="../app/wordcloud.js"></script>
```

### 3. Usage via `Dom.renderWordcloud` (Global Bridge)
```javascript
Dom.renderWordcloud(document.getElementById("wordcloud"), text, {
  limit: 65,
  title: "The Raven"
});
```

### 4. ES Module Import
```javascript
import { renderWordcloud, wordFrequencies, findWordExcerpt } from "../app/wordcloud.js";

renderWordcloud("#wordcloud", text, {
  limit: 65,
  title: "The Raven"
});
```

### Custom Event Listener
```javascript
window.addEventListener("wordcloud:select", (e) => {
  console.log("Selected word:", e.detail.word, "Element:", e.detail.element);
});
```
