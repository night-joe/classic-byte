# Classic Byte

Interactive public-domain classics: quote vaults, stanza-aware reading rooms, SVG word clouds, catalog search.
**Broadsheet by day · Midnight Library by night.**

## Status

Batches 1–4 complete — see `implementation.md` for the sprint ledger and `plan.md` for the charter.
All 5 v1 pieces are ready in the catalog and fully extracted with lined quotes, including The Raven (Gutenberg #1065, 108 lines).

Google sign-in and synced reader state are **live** on `https://classic-byte.joe-evil.workers.dev` (`classic-byte-auth` D1 database, Worker secrets, and published Google OAuth client in the `Classic Byte` GCP project) — see `docs/integration/google-sign-in.md`. Without an active DB binding or secrets in another environment, the site behaves as static-only and the account control stays hidden.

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
- `site/sitemap.xml` — generated XML sitemap (excludes `raven.html` redirect stub)
- `site/robots.txt` — crawler rules and `Sitemap:` pointer
- `wrangler.jsonc` — Cloudflare Workers + Static Assets config (mounts `site/` and runs edge middleware on `/book/piece*`)
- `functions/worker.js` — Cloudflare Worker entry point: routes `/auth/*` and `/api/*`, delegates the rest to `functions/book/_middleware.js`
- `functions/book/_middleware.js` — edge middleware injecting per-piece OG/Twitter tags for non-JS crawlers
- `functions/api/auth.js` — Google sign-in start, callback (code exchange), logout
- `functions/api/index.js` — `/api/me` and `/api/state`
- `functions/_shared/session.js`, `reader-state.js`, `http.js` — signed cookies, state merge rules, response helpers
- `migrations/0001_auth.sql` — `users` and `user_state` tables for Google sign-in
- `site/app/auth.js`, `site/auth.css` — account control, cross-device sync, "Your shelf"
- `site/privacy.html` — privacy policy (required to publish the Google OAuth app)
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

## Tools in use

GitHub (repo), Notion (plan & bugs), Obsidian (personal notes), AI agents.
