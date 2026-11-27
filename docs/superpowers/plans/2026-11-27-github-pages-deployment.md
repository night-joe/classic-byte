# GitHub-to-Pages Deployment Implementation Plan

> **Status: SUPERSEDED — do not execute.** *(27 November 2026)*
>
> Joe decided to remain on **Cloudflare Workers Static Assets**. **No task in this plan was ever executed**: `functions/worker.js` is still the Worker entry point, `wrangler.jsonc` still sets `main` to it, and `site/data/site.json` still names `https://classic-byte.joe-evil.workers.dev` as `baseUrl`.
>
> Why it was dropped:
> - The plan's real goal — edit locally, push to GitHub, auto-deploy — **already works** on the existing Workers project, which auto-deploys from `main`. Pages added no workflow capability.
> - Cloudflare recommends Workers Static Assets for new projects; Pages is the legacy product. This plan's own final risk note recorded that, then proceeded anyway.
> - Migration would forfeit `run_worker_first`, replace versioned `wrangler.jsonc` bindings with dashboard-configured Pages bindings per environment, and run two deploy targets on every `main` push.
> - Upcoming Google sign-in needs a D1 binding, which is materially simpler to configure and review on Workers.
>
> **If per-branch previews are wanted**, use `npx wrangler versions upload --preview-alias <name>` — same capability, no host migration.
>
> **Title note:** this plan concerns **Cloudflare Pages** (`pages.dev`), *not* **GitHub Pages** (`github.io`). GitHub Pages cannot run the edge metadata middleware this site depends on.
>
> Retained for the record. Companion spec, also superseded: `docs/superpowers/specs/2026-11-27-github-pages-deployment-design.md`.

> **For agentic workers:** This plan is superseded and must not be executed. If a human explicitly re-opens Cloudflare Pages migration, re-validate every assumption below first — several are now stale.

**Goal:** Enable local edits pushed to GitHub to auto-deploy Classic Byte to a Git-integrated Cloudflare Pages `pages.dev` host, while retaining the current Workers deployment until Pages preview verification is complete.

**Architecture:** Connect a new Pages project to `night-joe/classic-byte` with `main` as the production branch and `site/` as the static output. Keep Pages middleware under `functions/`, move the Workers entry point to the repository root so it is not interpreted as a Pages route, and preserve the Workers host as canonical throughout this stage.

**Tech Stack:** Cloudflare Pages Git integration and Pages Functions, Cloudflare Workers Static Assets, Wrangler 4, GitHub.

**Spec:** `docs/superpowers/specs/2026-11-27-github-pages-deployment-design.md`

## Global Constraints

- Repository: `night-joe/classic-byte`; Pages production branch: `main`.
- Pages project root is the repository root; build command is empty; build output directory is `site/`.
- Use a new Git-integrated Pages project; the existing Direct Upload project cannot be converted.
- Keep the Workers deployment available and configured until Pages preview verification is complete and Joe separately approves cutover.
- Keep `site/data/site.json` pointing to `https://classic-byte.joe-evil.workers.dev` throughout this stage.
- Do not include or modify the unrelated in-progress ticker changes in `site/app/common.js`, `site/app/main.js`, `site/app/ticker.js`, or `site/ticker.css`.
- Do not connect a custom domain, change the primary host, or implement a real readership counter.

## Review Focus

- GitHub integration may lack access to the repository: verify the Pages project shows `night-joe/classic-byte` and a feature-branch push creates a preview; if authorization is required, complete it in Cloudflare's sign-in flow.
- The preferred Pages project name may be unavailable: check existing Pages projects first; prefer `classic-byte`, and use an available fallback such as `classic-byte-pages-git` only if needed.
- A Worker entry point inside `functions/` can become an unintended Pages route: verify the Pages bundle no longer includes `functions/worker.js` and `/worker` does not run the Worker entry point.
- Pages metadata or assets may resolve to the wrong host or slug: check every piece's title, canonical URL, OG/Twitter metadata, and referenced image URL.
- Preview and production environments have different indexing expectations: verify a branch preview is `noindex` and that canonical URLs, sitemap, and robots continue to identify the Workers host.

---

## File Map

- `functions/worker.js` → `worker.js`: keep the Workers Static Assets entry point outside Pages' file-routed Functions directory.
- `wrangler.jsonc`: update `main` to `worker.js`, preserving the current Worker asset directory and `run_worker_first` routes.
- `functions/book/_middleware.js`, `functions/_shared/piece-meta.js`: retain the Pages piece metadata middleware and its shared helpers.
- `README.md`, `plan.md`: update current Worker entry-point paths and describe the additional Git-integrated Pages workflow.
- `implementation.md`: record the Git Pages setup and preview verification without rewriting historical task notes.
- Cloudflare Pages project settings: connect the GitHub repository and set the project root, branch, build command, and output directory. These settings are external to the repository.

## Task 1: Separate the Worker Entry Point from Pages Functions

**Files:**
- Move: `functions/worker.js` → `worker.js`
- Modify: `wrangler.jsonc`
- Modify: `README.md`
- Modify: `plan.md`
- Modify: `implementation.md`

**Interfaces:**
- The Worker entry point remains the default export with `fetch(request, env)` and imports `onRequest` from `./functions/book/_middleware.js`.
- Wrangler continues serving `./site` through the `ASSETS` binding and preserves the existing `run_worker_first` patterns.
- Pages continues discovering only the Pages middleware under `functions/`.

- [ ] **Step 1: Move the Worker entry point and update its middleware import.** Move `functions/worker.js` to repository-root `worker.js`; update the import to `./functions/book/_middleware.js` and adjust its file header comment.
- [ ] **Step 2: Point Wrangler at the relocated Worker entry point.** Set `wrangler.jsonc` `main` to `worker.js`; leave the `assets` block and `run_worker_first` values unchanged.
- [ ] **Step 3: Update current-path documentation.** Change current-state path references in `README.md` and `plan.md`; preserve the historical Batch 5.4 record and add a current-state note in `implementation.md` when recording this task.
- [ ] **Step 4: Verify the Worker still bundles without deploying it.** Run `npx wrangler deploy --dry-run` from the project root. Expected: successful bundle using root `worker.js`, no remote deployment.
- [ ] **Step 5: Check the staged file set.** Confirm no ticker files are staged or included in the change.
- [ ] **Step 6: Commit the entry-point relocation and docs.** Use a focused commit message such as `refactor: separate worker entrypoint from Pages functions`.

## Task 2: Create the Git-Integrated Pages Project

**Files:**
- No repository files; configure the Pages project in Cloudflare Dashboard.

**Interfaces:**
- Git repository: `night-joe/classic-byte`.
- Production branch: `main`.
- Project root: repository root.
- Build command: empty.
- Build output directory: `site`.
- Deployment method: Git integration, not Direct Upload.

- [ ] **Step 1: Check existing Pages project names.** Confirm the Direct Upload project `classic-byte-pages-preview` remains separate; choose `classic-byte` if available, otherwise use an available fallback such as `classic-byte-pages-git`.
- [ ] **Step 2: Create the new Pages project using Git integration.** Connect the Cloudflare GitHub app to `night-joe/classic-byte`; set `main`, repository root, empty build command, and `site` output.
- [ ] **Step 3: Verify project settings before relying on its first deployment.** Confirm the dashboard identifies the GitHub repo, production branch `main`, and output directory `site`. The initial `main` deployment will be publicly available on the new Pages host but must retain Workers canonicals until a separately approved cutover.

## Task 3: Push a Feature Branch and Trigger Pages Preview

**Files:**
- No additional repository files beyond Task 1.
- GitHub: push the implementation branch to `origin`.

**Interfaces:**
- Pages project: created in Task 2.
- Preview branch: a dedicated feature branch created from the current committed base in an isolated worktree.

- [ ] **Step 1: Create an isolated worktree from the current commit.** Keep the uncommitted ticker edits in the user's original working tree and out of this branch.
- [ ] **Step 2: Push the focused feature branch.** Push the Task 1 commit to `origin` under a dedicated branch such as `feat/github-pages-deploy`; do not push to `main`.
- [ ] **Step 3: Confirm Git-triggered Pages deployment.** Verify Cloudflare creates a preview deployment for the pushed branch without a manual file upload. Capture the deployment URL and status.

## Task 4: Verify the Git-Triggered Pages Preview

**Files:**
- No new files; validate the deployed preview and current Worker.

**Interfaces:**
- Pages preview URL from Task 3.
- Existing production Worker URL: `https://classic-byte.joe-evil.workers.dev`.

- [ ] **Step 1: Verify all five piece pages.** Confirm HTTP 200 and correct title, canonical URL (still on Workers), OG/Twitter metadata, and piece-specific image for `raven`, `stopping-by-woods`, `road-not-taken`, `sonnet-18`, and `death-be-not-proud`.
- [ ] **Step 2: Verify static SEO and image assets.** Confirm `sitemap.xml`, `robots.txt`, and all five OG PNGs return HTTP 200; sitemap has the catalog plus five pieces and excludes the redirect and bare template.
- [ ] **Step 3: Verify routing and headers.** Confirm `/book/raven.html` returns 301 to the universal Raven page, security headers are present, preview responses are `noindex`, and `/worker` does not execute the relocated Worker entry point.
- [ ] **Step 4: Verify the current Worker remains live.** Check the existing Worker URL and confirm Wrangler configuration still targets its current asset directory and route patterns.
- [ ] **Step 5: Record verification in `implementation.md`.** Add a dated task entry with the Pages project name, preview URL, workflow result, and any limitations found.

## Task 5: Push the Verification Record and Confirm the Final Pages Build

**Files:**
- Modify: `implementation.md`

**Interfaces:**
- Uses all checks from Task 4; does not change site runtime behavior or canonical URLs.

- [ ] **Step 1: Commit the verification record.** Stage only `implementation.md` and create a focused documentation commit.
- [ ] **Step 2: Push the feature branch update.** Push the verification-record commit; confirm this triggers a new Pages preview deployment.
- [ ] **Step 3: Verify the latest deployment is ready.** Check the latest Pages preview status and confirm the Pages production branch setting remains `main`; leave production cutover for a separate approval.

## Execution Notes

- Run implementation in an isolated worktree, since the current checkout contains unrelated modified ticker files.
- The isolated worktree will start from the committed spec. Preserve the existing Task 5.6–5.7 verification notes currently modified in `implementation.md` when carrying that file into the worktree; do not carry the unrelated ticker edits.
- Do not change `site/data/site.json` or regenerate SEO URLs in this stage.
- GitHub authorization is handled in Cloudflare's UI; never request or expose GitHub tokens in chat.
- The user has not yet selected an implementation method. Recommend **Native execution** because the code changes are small and ordered, while the Cloudflare project setup and Pages verification are sequential and share state.
