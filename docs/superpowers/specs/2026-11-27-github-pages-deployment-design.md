# Classic Byte: GitHub-to-Pages Deployment Design

**Status:** **Superseded — not pursued** *(27 November 2026)*. Joe decided to remain on Cloudflare Workers Static Assets, so this design is retained for the record only. Reasoning is recorded in the banner of `docs/superpowers/plans/2026-11-27-github-pages-deployment.md`.

**Title note:** this design concerns **Cloudflare Pages** (`pages.dev`), not **GitHub Pages** (`github.io`).

**Original status:** Draft for Joe's review
**Date:** 27 November 2026

## Goal

Support Joe's preferred workflow: edit files locally, commit and push to GitHub, and have Cloudflare Pages automatically deploy the site to its `pages.dev` hostname. Keep the currently working Workers deployment available as a fallback until Pages is verified and Joe approves making Pages the primary host.

## Current state

- Repository: `night-joe/classic-byte`; production branch is `main`.
- The live `classic-byte` Workers project currently auto-deploys from GitHub `main` and serves `site/` through Workers Static Assets.
- `wrangler.jsonc` points to `functions/worker.js` as the Worker entry point.
- `functions/book/_middleware.js` and `functions/_shared/piece-meta.js` implement the per-piece metadata rewrite. A temporary Pages probe verified that this middleware works with the Pages runtime.
- `site/data/site.json` currently names `https://classic-byte.joe-evil.workers.dev` as `baseUrl`, so static canonical tags, share URLs, `sitemap.xml`, and `robots.txt` identify the Worker host.
- The existing `classic-byte-pages-preview` project was created with Direct Upload. Cloudflare does not allow switching a Direct Upload project to Git integration, so it cannot serve as the Git-connected project.

## Proposed design

1. **Create a new Git-integrated Pages project** connected to `night-joe/classic-byte`, with repository root as the project root, `main` as its production branch, no build command, and `site/` as the build output directory. Use an available project name with a `pages.dev` host; no custom domain is part of this task.
2. **Keep Pages Functions and Workers entry points unambiguous.** Retain `functions/book/_middleware.js` and `functions/_shared/piece-meta.js` for Pages. Move the Worker entry point from `functions/worker.js` to a root-level `worker.js`, and update `wrangler.jsonc` to point to it. This avoids Pages interpreting the Worker entry point as an unwanted `/worker` function route while preserving the existing Worker deployment.
3. **Preserve the Worker host as canonical during the Pages preview.** Do not change `site/data/site.json` during this setup. Pages preview responses remain non-indexable, and canonical, OG image, sitemap, and robots URLs continue to refer to the live Worker host. At a later, separately approved cutover, update `baseUrl` to the chosen Pages host and regenerate static SEO files.
4. **Validate the Git-connected deployment before any cutover.** Push a feature branch and verify Cloudflare creates a Pages preview from the Git push. Check the catalog, all five piece pages, middleware-generated Open Graph/Twitter metadata, quote cards and images, sitemap, robots file, security headers, and the Raven 301 redirect. Confirm that the existing Worker remains live and still deploys from `main`.

## Success criteria

- A Git push to the connected repository triggers a Pages deployment without a manual upload.
- The Pages preview serves all required static assets and Pages middleware behavior correctly.
- The Pages preview is not treated as the canonical site; the current Worker remains unchanged as the primary host during this stage.
- The repo supports both deployment configurations without accidental cross-routing or requiring changes to Joe's unrelated working-tree edits.

## Out of scope

- Promoting Pages to the primary production host or disabling the Worker deployment.
- Changing `baseUrl`, sitemap, or robots output to the Pages host.
- Connecting a custom domain or buying a domain.
- Implementing a real readership counter.
- Modifying the unrelated in-progress ticker files.

## Risks and decisions

- The Pages project name must be available in Cloudflare. If the preferred name is taken, choose another before creating the project.
- Cloudflare may require GitHub authorization or installation access for this repository. Complete that through Cloudflare's Git integration flow; do not paste credentials or tokens into chat.
- Pages and Workers will both deploy on pushes to `main`. The two deployments must remain independently configured, and the Pages host stays non-canonical until cutover.
- Cloudflare currently recommends Workers Static Assets for new projects. This Pages project is being proposed to satisfy the explicit `pages.dev` plus GitHub integration workflow, not because GitHub auto-deploy requires Pages.
