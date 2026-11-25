# Reading View — Integration Guide

How to wire `renderFullText` into a Classic Byte piece page.

---

## 1. Add the stylesheet

In the `<head>`, after `theme.css`:

```html
<link rel="stylesheet" href="../reading.css">
```

## 2. Add the HTML section

Place a **Full Text** section between the existing `.text-excerpt` and `.wordcloud-section` sections:

```html
<!-- After </section>  (text-excerpt) and before <section class="wordcloud-section"> -->

<section class="full-text-section" aria-label="Full text">
  <h2 class="section-title">Full text</h2>
  <div id="full-text"></div>
</section>
```

## 3. Load the module

Add the script tag (after `common.js`):

```html
<script type="module" src="../app/reading.js"></script>
```

> **Note:** Because the module attaches itself to `window.Dom.renderFullText`,
> it can also be called from non-module `<script>` blocks that run after it
> has loaded.

## 4. Call `renderFullText`

Inside the page's data callback, call:

```js
Dom.renderFullText(
  document.querySelector('#full-text'),
  data.text,
  { collapsed: true }
);
```

### Options

| Option      | Type    | Default                       | Description                              |
|-------------|---------|-------------------------------|------------------------------------------|
| `collapsed` | boolean | `true` if > 40 lines, else `false` | Whether the text starts collapsed   |

### Full example (inside a `<script>` block)

```js
Dom.initPage({
  page: "raven",
  dataUrl: "../data/raven.json",
  onData: (d) => {
    Dom.renderTags(document.querySelector("#tags"), d.tags);
    Dom.renderFullText(
      document.querySelector("#full-text"),
      d.text,
      { collapsed: true }
    );
  }
});
```

### ES module import (alternative)

```js
import { renderFullText } from '../app/reading.js';

renderFullText(
  document.querySelector('#full-text'),
  data.text,
  { collapsed: true }
);
```

---

## Features

- **Stanza-aware**: double newlines in the text produce visual stanza breaks.
- **Line numbers**: subtle gutter numbers for every line.
- **Collapsible**: long texts (> 40 lines) default to collapsed with a gradient
  fade-out and a "Read full text ▼" toggle.
- **Click-to-copy**: clicking any line copies its text to the clipboard and
  shows a brief "Copied!" toast.
