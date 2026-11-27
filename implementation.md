# Classic Byte — Implementation & Sprint Tracker

> **Live Operational Command Center** for Classic Byte.
> Tracks completed milestones, active sprint tasks, architectural conventions, and upcoming batches.
> Maintained alongside `plan.md` (high-level charter) and `README.md`.

---

## 🏛️ Project & Architectural Summary

- **Product:** Classic Byte — an interactive, public-domain classics web application presenting books, poems, and short stories via quote vaults, stanza-aware reading rooms, and SVG word clouds.
- **Design Philosophy:** Broadside newsprint meets warm dusty library by day; "Midnight Library" dark mahogany by night.
- **Tech Stack:** Vanilla JavaScript (ES modules + classic fallback), CSS3 Custom Properties, SVG, Fuse.js (lazy-loaded), Python 3 standard-library extract pipeline (Gutenberg mirrors + Wikisource API). Zero build step, free static hosting (Cloudflare Pages).

---

## 📜 Completed Batches Ledger

### Batch 1: P0 Core Foundations ✅

*Completed: 23 November 2026*

- [x] **Universal Template Page** (`site/book/piece.html`): Reads `?slug=<id>` query parameter, dynamically loads `data/{slug}.json`, hydrates hero, metadata, excerpt, word cloud, and quote gallery with full error fallback.
- [x] **Catalog Manifest Model** (`site/data/manifest.json`): Centralized metadata repository for all v1 literary works with ready/pending flags.
- [x] **Stanza-Aware Reading Room** (`site/app/reading.js`, `site/reading.css`): Double-newline stanza breaks, gutter line numbering, collapsible accordion with gradient fade-out for long verses, and click-to-copy line interactions with toast confirmation.
- [x] **Midnight Library Dark Mode** (`site/dark.css`, `site/app/theme-toggle.js`, `site/app/theme-toggle-nav.js`): High-contrast mahogany & gold palette (`#1a1612`, `#e8dcc8`, `#d4a64a`), zero Flash of Wrong Theme (FOWT), OS preference detection, and smooth animated Sun ☀️ / Moon 🌙 SVG toggle.

### Batch 2: P1 Interactivity & Modularization ✅

*Completed: 23 November 2026*

- [x] **Interactive SVG Word Cloud** (`site/app/wordcloud.js`, `site/wordcloud.css`): Replaced canvas with responsive SVG (`viewBox="0 0 800 420"`), Archimedean spiral collision detection, hover excerpt tooltips, click-to-line highlighting (`.word-jump-highlight`), ambient "↻ Shuffle" layout re-seeding, and full WCAG accessibility.
- [x] **Catalog Live Search & Filtering** (`site/app/catalog.js`, `site/catalog.css`): Real-time keyword filter across titles, authors, and tags, type filter pills, status toggle (*All* vs *Ready to read* vs *Coming soon*), 6-way sorting, staggered entrance transitions, and empty search state.
- [x] **Lightweight ES Module Architecture** (`site/app/utils.js`, `site/app/nav.js`, `site/app/quotes.js`, `site/app/main.js`): Decomposed monolithic code into clean single-responsibility ES modules with non-destructive `window.Dom` backward compatibility.

---

## 🚀 Completed Sprint — Batch 3: The Broadsheet Header & Dynamic Ticker (ET Style) ✅

*Completed: 24 November 2026*

Bringing *The Economic Times* broadsheet newspaper aesthetic to Classic Byte Day Mode, while keeping Midnight Library Dark Mode untouched.

### Task Breakdown & Progress

- [x] **Task 3.1 — Readership Data & Metrics Model** ✅
  - **Description:** Enhanced `site/data/manifest.json` with baseline 7-day readership distribution (`readership.share`, `readership.trend`, `direction`, `rank`, `reads7d`). Created dynamic metrics engine in `site/app/ticker.js` with `recordPieceVisit(slug)` and `computeReadershipMetrics(manifest)` that blends local `localStorage` reads with baseline data.
  - **Verification:** Unit test passed; baseline shares sum to 100.0% (`The Raven` leading at 48.2% +12.3%).

- [x] **Task 3.2 — Dynamic Readership Ticker Engine (`site/app/ticker.js`, `site/ticker.css`)** ✅
  - **Description:** Implemented **Option 1 Horizontal Step-Slide** ticker:
    - 4000ms hold loop with CSS transform step-slide transition (`.exit-left` / `.enter-right` / `.active`).
    - **Pause on Hover/Focus:** Active listener halts interval timer on `mouseenter` / `focusin` and resumes on `mouseleave` / `focusout`.
    - **Click-to-Read:** Active item links directly to its reading room (`book/piece.html?slug=...` or `piece.html?slug=...`).
    - **Interactive Broadsheet Tooltip:** Real-time popover explaining what the numbers represent (*"48.2% of library readers this week · +12.3% relative traffic change over the past 7 days"*).
    - **Accessibility & Contrast:** High-contrast market green (`#0b733b` / dark mode `#34d399`) and red (`#c93a2b` / dark mode `#f87171`), pulsing live indicator dot, full screen reader support.
  - **Verification:** Node syntax and ES module checks passed with zero errors.

- [x] **Task 3.3 — 3-Tier Broadsheet DOM Architecture (`site/app/nav.js`)** ✅
  - **Description:** Re-engineered the global navigation rendered across all pages into a 3-tier broadsheet masthead:
    - **Tier 1 (Top Bar):** Dynamic readership ticker mount (`#readership-ticker-container`) + Today's live broadsheet edition date (`formatEditionDate()`) + Search Vault link + animated theme toggle slot.
    - **Tier 2 (Grand Masthead):** Signature `[CB]` red square monogram badge (`#df2029`), bold Roman serif `THE CLASSIC BYTE` (`2.65rem`), and sub-dateline (*English Edition &bull; Archival Volume I &bull; Public Domain Gazette &bull; Gutenberg Dispatch*).
    - **Tier 3 (Primary Navigation Ribbon):** Categorical sections (`Home`, `Poetry`, `Short Fiction`, `Sonnets`, `Quote Vault`, `Word Clouds`).
  - **Verification:** Verified cross-page rendering on `index.html`, `piece.html`, and `raven.html`.

- [x] **Task 3.4 — ET Day Mode Styling & Night Mode Protection (`site/broadsheet.css`)** ✅
  - **Description:** Styled the broadsheet components using *The Economic Times* visual cues:
    - Signature salmon/peach ribbon background (`#fae3d9`) with crimson baseline accent (`#df2029`).
    - Crisp broadsheet off-white newsprint page base (`#fbf9f5`).
    - Deep charcoal typography (`#12100e`) and refined hover highlights.
    - **Crucial Rule:** Zero visual regressions to Midnight Library Dark Mode (`dark.css` overrides keep dark mahogany `#1a1612`, dark leather ribbon `#231e18`, and old gold `#d4a64a` accents).
  - **Verification:** Verified WCAG AA contrast compliance across both light and dark themes.

- [x] **Task 3.5 — Smooth Compact Sticky Roll-Up Controller** ✅
  - **Description:** Implemented an optimized scroll listener (`initStickyScroll`):
    - At top of page, the majestic broadsheet header is shown in full.
    - When scrolling past 110px, Tier 1 and Tier 2 smoothly collapse (`max-height: 0; opacity: 0;`), and Tier 3 compacts into a sleek **42px sticky bar** displaying the mini `[CB]` badge, section links, and compact theme toggle.
    - Zero layout jitter, GPU-accelerated CSS transitions.
  - **Verification:** Tested scroll behavior across desktop and responsive mobile breakpoints.

- [x] **Task 3.6 — Cross-Page Integration & Quality Verification** ✅
  - **Description:** Updated `site/index.html`, `site/book/piece.html`, and `site/book/raven.html` with `broadsheet.css` and `ticker.css`. Harmonized catalog headlines with masthead. Full syntax and integration test suite passing with 0 errors.

---

## ✅ Completed Sprint — Batch 4: Public-Domain Content Expansion

*Completed: 24 November 2026*

### Task 4.1 — Extraction pipeline v0.2 (`scripts/extract.py`) ✅

- **Stdlib only:** replaced `requests` with `urllib.request` (the old script would have exited on import — `requests` is not installed in this environment).
- **Mirror fallback:** tries `gutenberg.pglaf.org` first, then `www.gutenberg.org`; the main site is currently returning 503, the mirror is healthy.
- **Encoding fix:** older Gutenberg files are CP1252, not UTF-8; decoding now tries UTF-8 then falls back cleanly instead of producing `` mojibake.
- **Poem slicing:** anchor + optional end-marker + line cap, so a book source yields the poem body with stanza breaks intact.
- **Wikisource support:** API `<poem>` extraction, nested template resolution (drop caps), and a per-piece replacement table for light spelling modernization.
- **Editorial quotes:** curated lines (Notion favorite lines + well-known lines) matched by **exact whole-line sequence**, with line numbers aligned to the reading room's non-empty-line numbering.
- **Manifest sync:** auto-emits standardized quote objects, enriches tags, and flips `status` to `ready` without touching readership data.
- **Validator:** `--check` audits JSON shape, quote placement, and ready/manifest consistency.
- **CLI:** `--all`, `--slug`, `--list`, `--check`, `--search` (Gutendex candidates only).

### Task 4.2 — Pieces extracted ✅

| Piece | Source | Lines | Quotes |
| --- | --- | --- | --- |
| **The Raven** — Poe, 1845 | Project Gutenberg **#1065** | 108 (18 stanzas) | 12 |
| **The Road Not Taken** — Frost, 1916 | Project Gutenberg **#29345** (*Mountain Interval*) | 20 (4 stanzas) | 10 |
| **Stopping by Woods on a Snowy Evening** — Frost, 1923 | Wikisource scan of *New Hampshire* (1923), p. 87 | 16 (4 stanzas) | 9 |
| **Sonnet 18** — Shakespeare, 1609 | Project Gutenberg **#1041** (*Shakespeare's Sonnets*) | 14 | 10 |
| **Death Be Not Proud** — Donne, 1633 | Wikisource *Holy Sonnet 10* (1633 text, light modernization) | 14 | 8 |

### Task 4.3 — Integration & verification ✅

- Notion Poetry Database metadata (form, meter, era, themes, first line, remark) stored in each piece JSON; tags enriched for catalog filters.
- Public-domain jurisdiction is now explicit on the page: Frost reads **Public domain (US, India)**; Poe, Shakespeare, and Donne read **Public domain**. Footer names the actual text source.
- Catalog: **5 of 5 pieces ready**; no “Coming soon” cards.
- Browser verification: all five pages load with **0 console errors**, correct line counts, 8–12 quotes, and working SVG word clouds (45–65 words).
- Fuse search verified (`"woods"` → 3 matching quotes) and reading-room expand/collapse verified (16 lines).
- Notion MCP was not connected in this session; the Notion pages were read through the logged-in browser instead. Metadata provenance is recorded per piece.

### Notes / follow-ups

- **The Raven** was refreshed from Project Gutenberg **#1065**: 108 lines, 18 stanzas, 12 lined quotes. The old hand-seeded excerpt is gone.
- **Frost copyright caveat:** both Frost poems are public domain in the US (pre-1929) and India (life + 60), but remain protected in life + 70 jurisdictions until 2034. This is recorded in `plan.md` and `docs/sources.md`.
- **`raven.html`** is superseded. **Resolved 24 Nov 2026** — see "Resolved — `raven.html` consolidation" below.

---

## ✅ Resolved — `raven.html` consolidation (Batch 4 follow-up)

*Resolved: 24 November 2026*

- **Decision:** redirect, not delete.
- **`site/book/raven.html`** reduced from 71 lines to an 8-line stub: `<title>`, description, `rel="canonical"`, `robots: noindex, follow`, `location.replace("piece.html?slug=raven")`, plus a `<meta http-equiv="refresh">` fallback and a visible anchor for no-JS visitors.
- **`site/_redirects`** (new) issues a real **301** `/book/raven.html → /book/piece.html?slug=raven`. Verified against Cloudflare's `_redirects` docs that query strings in the destination are supported (`/querystrings /?query=string 301` is their own example), so this is a permanent redirect rather than a soft one.
- **Sitemap exclusion:** the stub is `noindex` and will be omitted from `scripts/generate_sitemap.py` when Batch 5.2 lands.
- **Rationale:** `raven.html` had no full-text section and loaded neither `reading.css` nor `reading.js`, so the universal template is strictly more capable. Deleting outright would 404 any existing bookmark; keeping it would ship a duplicate, thinner Raven page into the search index.
- **Verification:** zero inbound links to `raven.html` anywhere in `site/` (HTML, JS, CSS). The hardcoded opening it carried is already present in `site/data/raven.json`.
- **Known leftover:** `PAGE_HOOKS.raven` in `site/app/main.js` and the duplicate hook in `site/app/common.js` are now unreachable (nothing calls `initPage({ page: "raven" })`). Harmless; fold into the Batch 5 module cleanup.

---

## 🚀 Active & Upcoming Batches

### Batch 5: Polish, SEO & Launch Prep

- [x] **Task 5.1 — Site config single source of truth** ✅ *(Completed: 25 November 2026)*
  - Added `site/data/site.json` (`baseUrl`, `siteName`, `titleSuffix`, `tagline`, `description`, `defaultImage`, `defaultImageAlt`, `twitterCard`, `locale`) as the single configuration file.
  - Added default 1200×630 share card `site/assets/og-default.png` matching the broadsheet + Midnight Library palette.
  - Added `site/app/site-config.js` (re-exported via `site/app/main.js`, backward-compatible on `window.Dom` and `site/app/common.js`) to dynamically emit `rel="canonical"` and Open Graph / Twitter tags on `index.html` and `book/piece.html?slug=...`.
  - Added `scripts/sync_site.py` (`--check` supported) to stamp static `rel="canonical"` and base OG/Twitter tags from `site/data/site.json` into `site/index.html`, `site/book/piece.html`, and `site/book/raven.html`.
  - Updated `scripts/extract.py --check` to skip `site.json` in the piece-JSON scan and validate `site.json` schema + `defaultImage` existence.
- [x] **Task 5.3 — Open Graph & Twitter meta tags per piece page** ✅ *(Completed: 25 November 2026)*
  - Added `scripts/generate_og_images.py` (`--check` supported) generating bespoke 1200×630 share cards (`site/assets/og/{slug}.png`) for all 5 ready pieces and storing `"ogImage"` in each `site/data/{slug}.json` (preserved by `scripts/extract.py`).
  - Added Cloudflare Pages middleware (`functions/book/_middleware.js` + `functions/_shared/piece-meta.js`) using `HTMLRewriter` to rewrite `<title>`, `<meta name="description">`, `<link rel="canonical">`, Open Graph (`og:type="article"`, `og:url`, `og:title`, `og:description`, `og:image`, `og:image:alt`, `article:author`), and Twitter Card tags at the edge for `/book/piece.html?slug=...` and `/book/piece?slug=...` so non-JS social crawlers unfurl full piece previews cleanly.
  - Updated `site/app/site-config.js`, `site/app/main.js`, and `site/app/common.js` so client-side hydration passes `data.ogImage`, `imageAlt`, and `author` consistently.
- [x] **Task 5.2 — Sitemap generator & `robots.txt`** ✅ *(Completed: 25 November 2026)*
  - Added `scripts/generate_sitemap.py` (`--check` supported), reading `site/data/site.json` and `site/data/manifest.json` with shared helpers from `scripts/sync_site.py`.
  - Generated `site/sitemap.xml` (6 URLs: `/` at priority `1.0` plus all 5 `ready` pieces at `/book/piece.html?slug=...` at priority `0.8`).
  - Enforced exclusion of `noindex` HTML (`site/book/raven.html`), bare template (`site/book/piece.html`), and any non-`ready` manifest entries.
  - Generated `site/robots.txt` (`Allow: /` + `Sitemap: {baseUrl}/sitemap.xml`).
  - Wired `scripts/sync_site.py` (`--check` and sync) to also verify/update `site/sitemap.xml` and `site/robots.txt` so updating `baseUrl` in `site.json` remains one command.
- [x] **Task 5.4 — Cloudflare Workers + Static Assets deployment configuration (`site/_headers`, `wrangler.jsonc`, `functions/worker.js`)** ✅ *(Completed: 26 November 2026)*
  - Added `site/_headers` with global security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Content-Security-Policy` allowing `cdn.jsdelivr.net` for Fuse.js, `static.cloudflareinsights.com` / `cloudflareinsights.com` for analytics, and `blob:`/`data:` for client-side quote card PNG exports).
  - Configured tailored `Cache-Control` rules for zero-build unhashed assets: revalidating HTML (`/`, `/index.html`, `/book/*`), 1h + `stale-while-revalidate` for `/*.css`, `/app/*`, `/sitemap.xml`, and `/robots.txt`, 5m + `stale-while-revalidate` for `/data/*`, 24h + `stale-while-revalidate` for `/assets/*`, and `X-Robots-Tag: noindex, follow` on `/book/raven.html`.
  - Added `wrangler.jsonc` (`assets.directory: "./site"`, `run_worker_first: ["/book/piece", "/book/piece.html"]`) and `functions/worker.js` so `functions/book/_middleware.js` runs on Cloudflare Workers Static Assets (`https://classic-byte.joe-evil.workers.dev`), and synced `site/data/site.json` + generated SEO files via `scripts/sync_site.py`.
- [x] **Task 5.5 — Social share card generation for quotes (`quote-card` export & rich copy)** ✅ *(Completed: 26 November 2026)*
  - Added `site/app/quote-card.js` and `site/quote-card.css` (re-exported through `site/app/main.js`, wired into `site/app/quotes.js`, `site/app/common.js`, and `site/book/piece.html`).
  - Added per-quote actions: **Copy** (rich citation with preserved verse breaks, year/line attribution, and canonical `#quote-line-{N}` deep link), **In text** (auto-expands reading room and highlights the line in `#full-text`), and **Share card** (accessible modal rendering a 1200×630 Canvas PNG with Broadsheet Day / Midnight Library Night toggle, PNG download, clipboard image copy, rich text copy, and Web Share API support).
- [x] **Task 5.6 — Live production smoke + SEO verification** ✅ *(Completed: 27 November 2026)*
  - Checked the live catalog and all five piece URLs. The catalog search returned the expected result for `woods`; clearing it restored all five pieces. All five piece pages rendered their title and metadata without visible error messages.
  - On *Death Be Not Proud*, verified dark-mode toggle, reading-room expansion, **In text** line highlighting, and Share Card modal opening.
  - Verified production `robots.txt` and `sitemap.xml` return HTTP 200. The sitemap contains the catalog plus all five ready pieces and excludes both the Raven redirect and bare template page.
  - Verified all five piece pages expose canonical URLs and piece-specific Open Graph/Twitter metadata; each referenced OG PNG returns HTTP 200.
  - No production defects found; no fixes required. Mobile overflow check showed no document-level horizontal overflow, but the browser reported a 433 px viewport after a 390 px request, so the exact 390 px layout remains unverified.
- [x] **Task 5.7 — Cloudflare Pages migration probe** ✅ *(Completed: 27 November 2026; staging only)*
  - Created a separate Pages project and preview deployment at `https://pages-migration-probe.classic-byte-pages-preview.pages.dev`; the production Workers deployment was not changed.
  - Tested from a temporary copy of `site/` and the Pages middleware/shared metadata helper, excluding the Workers-only `functions/worker.js` entry point.
  - Pages compiled the Functions bundle and parsed `_headers` and `_redirects`. All 5 piece routes returned HTTP 200 with correct piece-specific title, canonical, Open Graph image, and Twitter card metadata. All 5 OG images, `sitemap.xml`, and `robots.txt` returned HTTP 200; the sitemap contained 6 URLs and omitted the Raven redirect and bare template.
  - `/book/raven.html` returned HTTP 301 to the universal Raven page. Security headers were present. The Pages preview response included `X-Robots-Tag: noindex`.
  - The preview intentionally retains the production `baseUrl` in `site/data/site.json`, so canonical URLs and the sitemap point to the live Workers domain. Before a Pages production cutover, update `baseUrl` and regenerate the SEO files; keep a separate Pages Wrangler configuration and omit the Workers entry point from Pages Functions.
- [x] **Task 5.8 — Hosting decision: stay on Workers Static Assets** ✅ *(Completed: 27 November 2026)*
  - Decided not to migrate to Cloudflare Pages. The Git push → auto-deploy workflow already works on the Workers project, so Pages added no capability; Cloudflare also recommends Workers Static Assets for new projects.
  - Marked `docs/superpowers/plans/2026-11-27-github-pages-deployment.md` and its design spec as superseded rather than deleting them, and noted that both docs are about Cloudflare Pages, not GitHub Pages.
  - Rationale factored in the planned Google sign-in work, which needs a D1 binding that is simpler to configure and review in `wrangler.jsonc` than through per-environment Pages dashboard settings. Branch previews, if wanted later, come from `npx wrangler versions upload --preview-alias <name>`.
- [x] **Task 6.1 — Google sign-in & synced reader state** ✅ *(Completed: 27 November 2026; inactive until credentials exist)*
  - Added Workers routes `/auth/google`, `/auth/google/callback`, `/auth/logout`, `/api/me`, `/api/state` (`functions/api/auth.js`, `functions/api/index.js`) dispatched from `functions/worker.js`; extended `run_worker_first` to `/auth/*` and `/api/*`.
  - Sessions are HMAC-SHA256 signed cookies holding only an internal user id and expiry, so there is no session table and no database read to identify a caller. OAuth `state` is a 128-bit random token in a short-lived `HttpOnly` cookie, compared in constant time.
  - Added `migrations/0001_auth.sql` (`users` keyed by an internal UUID with `google_sub` as a unique alternate key; `user_state` holding one validated JSON document) and `functions/_shared/reader-state.js` for merge rules: per-slug visit counts take the maximum and theme is last-write-wins, so replaying a `PUT` cannot inflate a count.
  - Added `site/app/auth.js` + `site/auth.css`: masthead sign-in/account control, merge of synced reads and theme into `localStorage`, debounced pushes on change and page unload, and a "Your shelf" strip on the catalog. `/api/me` is revalidated at most every five minutes per tab so ordinary page views do not invoke the Worker.
  - Added `site/privacy.html` (Google's consent screen requires a privacy policy URL) and allowed `https://*.googleusercontent.com` in the CSP `img-src` for avatars. No `frame-src` or `COOP` relaxation was needed because the flow is a redirect, not a popup.
  - Verification: `npx wrangler deploy --dry-run` bundles cleanly; 17 checks covered merge/sanitise and session signing; 21 integration checks drove the real Worker against in-memory SQLite with Google mocked — start → callback → `/api/me` → `PUT`/`GET` state → replay protection → origin/size rejection → returning user keeps the same id → no duplicate rows.
  - Inactive until configured: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, a D1 database and the uncommented `d1_databases` block. Until then the account control stays hidden and `/auth/*` returns a setup notice. See `docs/integration/google-sign-in.md`.
- [ ] Wire real readership counter for ticker (replace baseline + `localStorage` sample data; see `plan.md` → "Ticker data honesty"). **Blocked** on choosing an analytics provider.
- [ ] Optional: remove dead `PAGE_HOOKS.raven` in `site/app/main.js` / `site/app/common.js`.

---

*Last Updated: 27 November 2026*
