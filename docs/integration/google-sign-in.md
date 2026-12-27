# Google sign-in & synced reader state

**Status:** Live on `https://classic-byte.joe-evil.workers.dev` (D1 `classic-byte-auth` created & migrated, Worker secrets uploaded, Google OAuth consent screen published to **In production** in GCP project `Classic Byte`, Worker deployed).
**Added:** 27 November 2026

Sign-in is optional. When it is not configured the site behaves exactly as before:
the account control stays hidden, `/auth/*` returns a setup notice, and all static
pages keep serving from the edge cache.

## What it does

| Route | Purpose |
|---|---|
| `GET /auth/google` | Starts the OAuth authorization-code flow |
| `GET /auth/google/callback` | Verifies `state`, exchanges the code, sets the session |
| `POST /auth/logout` | Clears the session cookie |
| `GET /api/me` | Returns `{configured, user}` for the header control |
| `GET /api/state` | Returns synced `{reads, theme}` |
| `PUT /api/state` | Merges a client patch and returns the merged state |

Signed-in readers get:

- their read history and theme preference synced across devices;
- a **Your shelf** strip on the catalog, ordered by most-read piece;
- an account menu in the masthead with a display avatar.

## Design decisions

**Workers, not Pages.** The routes live in `functions/api/` and are dispatched by
`functions/worker.js`. Cloudflare recommends Workers Static Assets for new
projects, and the D1 binding is versioned in `wrangler.jsonc` rather than
configured per environment in a dashboard. See the superseded banner in the
original GitHub Pages deployment plan (kept locally, no longer tracked).

**Stateless sessions.** The session cookie is an HMAC-SHA256 signed payload
(`v1.<body>.<sig>`) holding only an internal user id and an expiry. No session
table, no database read to identify a caller, and nothing sensitive inside the
cookie. Rotating `SESSION_SECRET` invalidates every session at once.

**Authorization-code flow, not popup.** A full-page redirect means no Google
script is loaded into the page, no `frame-src` is needed, and the existing
`Cross-Origin-Opener-Policy: same-origin` header can stay strict.

**State as one JSON document.** `user_state.data` holds the same shape the client
keeps in `localStorage`. Merge rules live in `functions/_shared/reader-state.js`:
visit counts take the **maximum** per slug (a high-water mark, never a sum), and
theme is last-write-wins. Replaying a `PUT` cannot inflate a count. Revisit if
state grows into per-passage annotations.

**Cheap on the free tier.** `/api/me` is revalidated at most every five minutes
per tab, and a display-only `cb_me` cookie lets the header paint without a
request. Normal page views do not invoke the Worker at all; only the first view
in a five-minute window, a theme toggle, or a page unload with pending changes
does.

## 1. Create the Google OAuth client

1. Open <https://console.cloud.google.com/apis/credentials> and pick or create a project.
2. **Configure consent screen** → User type: *External* → fill app name, support email.
3. Scopes: `openid`, `email`, `profile`. These are **non-sensitive**, so no Google verification review is required.
4. Add the privacy policy URL: `https://classic-byte.joe-evil.workers.dev/privacy.html`.
5. **Create credentials → OAuth client ID → Web application.**
6. Authorised JavaScript origins:
   - `https://classic-byte.joe-evil.workers.dev`
   - `http://localhost:8787` (for `wrangler dev`)
7. Authorised redirect URIs:
   - `https://classic-byte.joe-evil.workers.dev/auth/google/callback`
   - `http://localhost:8787/auth/google/callback`
8. Copy the client ID and client secret.

> While the consent screen is in **Testing**, only accounts listed under *Test users*
> (up to 100) can sign in. Use **Publish app** when you are ready for anyone. Because
> the scopes are non-sensitive, publishing does not require a review.

## 2. Create the database and secrets

```bash
npx wrangler d1 create classic-byte-auth
```

Copy the printed `database_id` into `wrangler.jsonc`, uncommenting the
`d1_databases` block, then apply the schema:

```bash
npx wrangler d1 execute classic-byte-auth --remote --file=./migrations/0001_auth.sql
```

Set the three secrets (never commit these):

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put SESSION_SECRET        # e.g. openssl rand -hex 32
```

PowerShell equivalent for the session secret:

```powershell
-join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Max 256) })
```

Deploy:

```bash
npx wrangler deploy
```

## 3. Local development

`wrangler dev` provides local D1 storage and local secrets, so the whole flow
works without touching production:

```bash
npx wrangler d1 execute classic-byte-auth --local --file=./migrations/0001_auth.sql
npx wrangler dev --local --var GOOGLE_CLIENT_ID:<id> --var GOOGLE_CLIENT_SECRET:<secret> --var SESSION_SECRET:<random>
```

Add `http://localhost:8787/auth/google/callback` to the Google client's redirect
URIs or the exchange will fail with `redirect_uri_mismatch`.

Plain `python -m http.server` still serves the static site for layout work; the
account control simply stays hidden because `/api/me` is absent. `auth.js` treats
that as "not configured" and never throws.

## 4. Verification checklist

- [x] Signed out: header shows **Sign in**; navigating its `/auth/google?redirect=%2F` link reaches Google's account chooser / consent screen.
- [x] Cancelling at Google returns to `/` with a readable banner, not a crash. *(Verified 29 Nov 2026 via `prompt=select_account consent`.)*
- [x] Completing sign-in returns to the page you started from (query string preserved). *(Verified 29 Nov 2026 via `/book/piece.html?slug=sonnet-116`.)*
- [x] Revisiting in a new tab shows the avatar without a visible flash of "Sign in". *(Verified 29 Nov 2026 in same browser; server also sets `cb_me` on callback.)*
- [x] Read a piece, then open the catalog on another device: it appears under **Your shelf**. *(Verified 30 Nov 2026 across Edge profiles `Default` and `Profile 1` signed into the same Google account: reading `the-good-morrow` in `Default` synced to `Profile 1`, and reading `sonnet-18` in `Profile 1` reverse-synced to `Default`.)*
- [x] Toggle the theme on device A; a fresh device B with no stored theme adopts it. *(Verified 30 Nov 2026: toggling `light` → `dark` → `light` in Edge `Default` updated `/api/state`, and a fresh tab in Edge `Profile 1` with `cb-theme` cleared adopted `light` despite OS `prefers-color-scheme: dark`.)*
- [x] Sign out clears `cb_session` and `cb_me` and hides the shelf.
- [x] `curl -i https://<host>/api/state` returns `401`, not data.
- [x] `curl -i https://<host>/auth/google` returns `302` to `accounts.google.com`.

## 5. Security notes

- The client secret is used only in the Worker; it is never sent to the browser.
- `state` is a 128-bit random token stored in a short-lived `HttpOnly` cookie
  scoped to `/auth`, and compared in constant time. A callback without a matching
  state cookie is rejected before any token exchange.
- Post-login redirects are restricted to same-site absolute paths; `//host`,
  absolute URLs, and `/auth/*` / `/api/*` targets fall back to `/`.
- Session cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` on HTTPS.
  `SameSite=Lax` already blocks cross-site `PUT`, and `/api/state` additionally
  rejects mismatched `Origin` headers.
- State input is validated: slugs must match `^[a-z0-9][a-z0-9-]{0,79}$`, counts
  are capped, and unknown keys are dropped.
- Cookies intentionally omit the `__Host-` prefix so the flow also works on
  `http://localhost` during development.

## 6. Known limitations

- **No account deletion UI.** Data removal is by request; `migrations/0001_auth.sql`
  cascades when a user row is deleted manually.
- **No rate limiting** on `/auth/*`. Cloudflare's free tier caps total Worker
  requests per day, which is the only current backstop.
- **No CSRF token** on `PUT /api/state`; the control is `SameSite=Lax` plus the
  `Origin` check.
- **`picture` URLs** come from `*.googleusercontent.com`. CSP allows that host in
  `img-src`; if that ever changes, avatars fall back to initials only when the
  image fails to load, not when CSP blocks it.
- **Shelf ordering** uses local visit counts, merged with the server's high-water
  marks. It is a rough "most revisited" list, not a reading-progress tracker.

## Files

| File | Role |
|---|---|
| `functions/worker.js` | Dispatches `/auth/*` and `/api/*` before the asset router |
| `functions/api/auth.js` | OAuth start, callback, logout |
| `functions/api/index.js` | `/api/me` and `/api/state` |
| `functions/_shared/session.js` | Cookie signing, parsing, session verification |
| `functions/_shared/reader-state.js` | State sanitising and merge rules |
| `functions/_shared/http.js` | JSON/HTML responses, origin check, body limits |
| `migrations/0001_auth.sql` | `users` and `user_state` tables |
| `site/app/auth.js` | Account control, sync, shelf, error banner |
| `site/auth.css` | Styles for the above |
| `site/privacy.html` | Privacy policy required by Google's consent screen |
