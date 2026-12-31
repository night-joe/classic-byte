# Classic Byte

Interactive public-domain classics: quote vaults, stanza-aware reading rooms, SVG word clouds, catalog search.
**Broadsheet by day · Midnight Library by night.**

## Status

Batches 1–4 complete — see `implementation.md` for the sprint ledger and `plan.md` for the charter.
All 12 pieces (v1 + v2 + *The Solitary Reaper*: Poe, Frost ×2, Shakespeare Sonnets 18/27/116/127/130, Wordsworth ×2, and Donne ×2) are ready in the catalog with lined quotes, stanza-aware reading rooms, and OG share cards.

Google sign-in, synced reader state, and the 7-day D1 readership index are wired (`classic-byte-auth` D1 database + published Google OAuth client; latest Task 6.2 v2 catalog & live readership endpoints ready to deploy to `workers.dev`) — see `docs/integration/google-sign-in.md`. Without an active DB binding or secrets in another environment, the site falls back cleanly to static-only mode with `"Sample"` demo ticker data.

## Stack

- Vanilla JS ES modules — zero build step
- Fuse.js (lazy-loaded) quote search
- SVG word cloud visualizer
- Python 3 standard-library extract pipeline (`scripts/extract.py`) — no `pip install` needed
- Sources: Project Gutenberg mirrors + Wikisource API
- `Cloudflare Workers / Pages` (free static hosting + edge middleware)
- Optional Google Sign-In (OAuth 2.0 authorization-code flow) + Cloudflare D1 for synced reader state

## Local development

Serve `site/` over HTTP — ES modules don't work from `file://`:

```bash
python -m http.server 8000 --directory site
```

Open `http://localhost:8000/`.

### Node preview server (AI Studio / local API testing only)

```bash
npm install
npm run dev   # node server.js on http://localhost:3000 (PORT overridable)
```

`server.js` is an Express adapter for previewing the Worker API locally. **It is not production:** it uses an in-memory D1 stand-in (users, reader state, and read counts reset on restart), serves no `site/_headers` CSP/cache rules, and omits `frame-ancestors` so preview iframes work. Production is Cloudflare Workers + Static Assets via `wrangler.jsonc` (see Deploy). Optional secrets (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`) go in a local `.env` — see `.env.example`; `.env` is gitignored.

### Piece data

```bash
python scripts/extract.py --all                 # rebuild all configured pieces + manifest
python scripts/extract.py --slug sonnet-18      # rebuild one piece
python scripts/extract.py --list                # list configured pieces and sources
python scripts/extract.py --check               # validate site/data/*.json
python scripts/extract.py --search "raven poe"  # Gutendex candidates (no extraction)
```

The pipeline falls back between Gutenberg mirrors, handles CP1252/UTF-8 text, and records source + public-domain jurisdiction in each JSON file.

## Project layout

- `site/` — static webapp (pages, CSS, ES modules, JSON data)
- `site/index.html` — catalog (search, filters, sorting)
- `site/book/piece.html` — universal reading room (`?slug=...`)
- `site/book/raven.html` — redirect stub → `piece.html?slug=raven`
- `site/_headers` — Cloudflare Pages security headers and static caching rules
- `site/_redirects` — Cloudflare Pages rules (301s)
- `site/app/quote-card.js` — rich quote copy, `#quote-line-N` deep linking, and 1200×630 PNG quote share card generator
- `site/data/manifest.json` — catalog source of truth
- `site/data/site.json` — site config single source of truth (`baseUrl`, `siteName`, `defaultImage`)
- `site/data/{slug}.json` — full text, curated quotes, metadata, PD record
- `site/assets/og-default.png` — default Open Graph / Twitter share card image
- `site/assets/og/{slug}.png` — per-piece Open Graph / Twitter share card images
- `site/sitemap.xml` — generated XML sitemap (excludes `raven.html` redirect stub and noindex pages)
- `site/robots.txt` — crawler rules and `Sitemap:` pointer
- `wrangler.jsonc` — Cloudflare Workers + Static Assets config (mounts `site/` and runs edge middleware on `/book/piece*`)
- `server.js`, `package.json`, `.env.example` — local/AI Studio preview server only (in-memory D1, not production; see Local development)
- `functions/worker.js` — Cloudflare Worker entry point: routes `/auth/*` and `/api/*`, delegates the rest to `functions/book/_middleware.js`
- `functions/book/_middleware.js` — edge middleware injecting per-piece OG/Twitter tags for non-JS crawlers
- `functions/api/auth.js` — Google sign-in start, callback (code exchange), logout
- `functions/api/index.js` — `/api/me`, `/api/state`, `/api/readership`, and `/api/reads`
- `functions/_shared/session.js`, `reader-state.js`, `readership.js`, `http.js` — signed cookies, state merge rules, 7-day readership aggregation, response helpers
- `migrations/0001_auth.sql`, `0002_readership.sql` — `users`, `user_state`, and `piece_reads_daily` D1 tables
- `site/app/auth.js`, `site/auth.css` — account control, cross-device sync, "Your shelf"
- `site/privacy.html` — privacy policy (required to publish the Google OAuth app)
- `site/contact.html` — contact form (Web3Forms + hCaptcha; contact-only CSP override in `site/_headers`, no backend)
- `site/thanks.html` — post-submit thank-you page for the contact form (noindex)
- `docs/integration/google-sign-in.md` — credentials, D1, local dev and verification steps
- `scripts/extract.py` — Gutenberg/Wikisource extract pipeline
- `scripts/sync_site.py` — syncs static canonical/OG tags, sitemap, and `robots.txt` from `site.json`
- `scripts/generate_sitemap.py` — generates `site/sitemap.xml` and `site/robots.txt`
- `scripts/generate_og_images.py` — renders per-piece 1200×630 share images in `site/assets/og/`
- `docs/sources.md` — per-piece provenance and PD status
- `docs/integration/` — feature integration notes

## Public domain note

Shakespeare, Donne, and Poe are public domain worldwide. The two Frost poems are public domain in the **US and India**, but remain protected in life + 70 jurisdictions until 2034. The site labels them accordingly; see `docs/sources.md`.

## Deploy (free)

Cloudflare Workers + Static Assets (live at `https://classic-byte.joe-evil.workers.dev`, auto-deploys from GitHub `main`):

```bash
npx wrangler deploy
```
