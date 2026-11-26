# Classic Byte — Implementation Plan (living doc)

*Updated: 26 Nov 2026 · High-level charter. Sprint ledger lives in `implementation.md`.*

Interactive public-domain classics — quote vaults, stanza-aware reading rooms, SVG word clouds, catalog search.
Design: **broadsheet newsprint by day · Midnight Library dark mahogany by night.**

## Current state (v1)

- **Batches 1–4 + 5.1–5.5 complete + live Workers deploy** (23–26 Nov 2026): universal piece page + manifest, stanza-aware reading room, Midnight Library dark mode, SVG wordcloud, catalog search/filter/sort, ES module refactor, broadsheet masthead + readership ticker + sticky roll-up, v0.2 extraction pipeline, single-source site config (`site/data/site.json` pointing to `https://classic-byte.joe-evil.workers.dev`, default OG card, runtime + synced static canonical/OG tags), generated `site/sitemap.xml` + `site/robots.txt`, per-piece OG/Twitter edge rewriting (`wrangler.jsonc` + `functions/worker.js` + `functions/book/_middleware.js`) + per-piece OG share cards (`site/assets/og/{slug}.png`), Cloudflare `site/_headers` (security + caching rules), and quote share cards (`site/app/quote-card.js` + `site/quote-card.css` with 1200×630 PNG export, rich copy, and `#quote-line-N` deep links).
- **Catalog: 5 of 5 pieces fully extracted** with lined quotes, including The Raven (Gutenberg #1065, 108 lines). Details in `implementation.md`.

## v1 Pieces (5)

| # | Piece | Author / Year | Status | Public domain |
|---|---|---|---|---|
| 1 | **The Raven** | Poe, 1845 | ✅ Extracted (Gutenberg #1065) | Worldwide |
| 2 | **Stopping by Woods on a Snowy Evening** | Frost, 1923 | ✅ Extracted (Wikisource scan) | US + India |
| 3 | **The Road Not Taken** | Frost, 1916 | ✅ Extracted (Gutenberg #29345) | US + India |
| 4 | **Sonnet 18** | Shakespeare, 1609 | ✅ Extracted (Gutenberg #1041) | Worldwide |
| 5 | **Death Be Not Proud** (Holy Sonnet X) | Donne, 1633 | ✅ Extracted (Wikisource; light modernization) | Worldwide |

## v2 candidates (later, unlocked as space allows)

- Shakespeare Sonnets **116, 127, 130**
- Wordsworth — **I Wandered Lonely as a Cloud**
- Donne — **The Good Morrow**

Each addition gets its own PD check before it enters the manifest.

## Content provenance & PD (decision)

- Source text, edition/scan, and quote policy are recorded per piece in `docs/sources.md` and in each `site/data/{slug}.json` under `pd`.
- **Frost caveat:** both Frost poems are public domain in the **US** (published before 1929) and **India** (Frost died 1963; life + 60). They remain protected in **life + 70 jurisdictions until 2034** (EU/UK). The site labels them “Public domain (US, India)” rather than claiming worldwide PD.
- Shakespeare, Donne, and Poe are public domain worldwide.
- Quotes are curated from verified lines (Notion favorite lines plus well-known lines) and matched to exact line numbers; the pipeline does not invent quotations.

## Ticker data honesty (decision)

The readership ticker currently shows **sample data**: seeded baseline shares blended with the visitor's local `localStorage` visit counts. It is **not** global readership. A real analytics-backed counter will be wired in a later batch (tracked in `implementation.md`, Batch 5); until then, ticker percentages are indicative/demo only — do not present them as factual traffic.

## Resolved decisions

- **`raven.html` vs `piece.html`** — ***Resolved 24 November 2026***: redirect, not delete.
  - `site/book/raven.html` is now an 8-line stub that sends visitors to `piece.html?slug=raven` (JS `location.replace`, with a `<meta http-equiv="refresh">` fallback and a visible anchor for no-JS/no-CSS).
  - `site/_redirects` issues a real **301** `/book/raven.html → /book/piece.html?slug=raven` on Cloudflare Pages. Cloudflare's `_redirects` supports query strings in the destination, so this is a genuine permanent redirect, not a soft one.
  - The stub is marked `noindex, follow` and is **excluded from the sitemap**.
  - **Why not delete:** the page was the original flagship and may exist in bookmarks. **Why not keep it:** it had no full-text section and loaded neither `reading.css` nor `reading.js`, so it was strictly less capable than the universal template. Every line of its hardcoded opening is already in `site/data/raven.json`.

## Open decisions

- **Domain name & TLD:** not yet chosen; no domain purchased. Candidates are a `.com`/`.dev` and the optional `.in` mentioned earlier. **This does not block Batch 5** — see the deploy path below.
- **Readership data source:** the ticker is still sample data. See "Ticker data honesty".

## Deploy path — what happens after buying a domain

The order matters, and the domain comes **last**, not first. The site can go live, get indexed, and be shared on a free `*.pages.dev` subdomain while the domain question is still open.

1. **Deploy now, free** — `npx wrangler deploy` (or connect the GitHub repo in Cloudflare Workers Builds for auto-deploy on push). Live preview URL: `https://classic-byte.joe-evil.workers.dev`. No domain, no card.
2. **Then decide the domain.** Nothing in steps 1 or 3 depends on it.
3. **Attach the domain** — Cloudflare dashboard → Worker (`classic-byte`) → *Settings → Domains & Routes* → *Add Custom Domain*. If the domain's DNS is already on Cloudflare, it configures itself; if it is registered elsewhere (Namecheap, Porkbun, BigRock/GoDaddy for `.in`), either move the nameservers to Cloudflare or add the `CNAME` record the dashboard tells you to.
4. **Wait for the certificate** — automatic, usually minutes. Then force HTTPS.
5. **Point the code at it** — set `baseUrl` in `site/data/site.json` (created in Batch 5.1) and run `python scripts/sync_site.py`. This is what makes canonical URLs, `og:url`, the sitemap, and `robots.txt` correct. **One value, one file** — this is why 5.1 exists.
6. **Handle the old `*.workers.dev` host** — it stays live unless disabled in *Domains & Routes*, and it cannot be 301'd from `_redirects` (**`_redirects` does not match hostnames**). The correct fix is the `rel="canonical"` tag pointing at the custom domain, which 5.1 emits from `baseUrl` (both statically via `scripts/sync_site.py` and at runtime via `site/app/site-config.js`), or disabling the `*.workers.dev` route once the custom domain is live.

> **Key point:** steps 1–2 mean the site can be published and shared *this week*. The domain is a naming decision, not a launch blocker. Do not stall Batch 5 waiting on it.

## Timeline (flexible, no hard deadline)

| When | Milestone |
|---|---|
| Nov 23–24 | ✅ Batches 1–4 (foundations, interactivity, broadsheet header, content expansion) |
| Nov 24 | ✅ `raven.html` consolidation resolved (redirect stub + 301) |
| Nov 25 | ✅ Batch 5.1 — `site/data/site.json`, default OG share card, canonical/OG wiring & `sync_site.py` |
| Nov 25 | ✅ Batch 5.2 — `scripts/generate_sitemap.py`, `site/sitemap.xml`, `site/robots.txt` (excludes `raven.html`) |
| Nov 25 | ✅ Batch 5.3 — per-piece OG/Twitter cards (`site/assets/og/{slug}.png`) & Cloudflare Pages edge middleware (`functions/book/_middleware.js`) |
| Nov 26 | ✅ Batch 5.4–5.5 — `site/_headers` + quote share cards; live Workers deploy (`https://classic-byte.joe-evil.workers.dev`) wired with `wrangler.jsonc` & `functions/worker.js` |
| Dec | Early live indexing & smoke QA on `classic-byte.joe-evil.workers.dev` |
| Jan | Mobile/a11y/performance audit; cross-browser pass |
| Feb–Mar | **Launch** — real domain attached + Web Analytics |
| Apr+ | v2 content (Sonnets 116/127/130, Wordsworth, The Good Morrow) |

## Stack

Vanilla JS ES modules (zero build step), Fuse.js (lazy-loaded), SVG wordcloud, CSS custom properties, Python 3 standard-library extract pipeline (Gutenberg mirrors + Wikisource API). Hosting: Cloudflare Pages. Tools: GitHub, Notion, Obsidian.

## Docs

- `implementation.md` — sprint ledger
- `docs/sources.md` — per-piece provenance, editions, PD status, quote policy
- `docs/integration/` — feature integration notes
- `site/` — static webapp
