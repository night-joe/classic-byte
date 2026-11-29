/*
 * Classic Byte — app/auth.js
 *
 * Google sign-in UI and reader-state sync. Classic (non-module) script so it
 * can boot before the module graph and register on window.Dom, mirroring
 * theme-toggle-nav.js.
 *
 * Responsibilities:
 *   1. Render the masthead account control (sign in / avatar menu).
 *   2. Merge server reader state into localStorage on sign-in.
 *   3. Push local reads + theme to /api/state on change and page unload.
 *   4. Render a "Your shelf" strip on the catalog for signed-in readers.
 *
 * Cost note: the Worker free tier counts every /api/* invocation. A display-only
 * `cb_me` cookie lets the UI render without a request, and /api/me is only
 * revalidated every five minutes, so normal browsing does not invoke the
 * Worker on each page view.
 */
(function () {
  "use strict";

  const READS_KEY = "cb_reads";
  const THEME_KEY = "cb-theme";
  const ME_COOKIE = "cb_me";
  const CHECK_KEY = "cb_auth_check";
  const CHECK_INTERVAL_MS = 5 * 60 * 1000;
  const PUSH_DEBOUNCE_MS = 1200;

  let me = null;
  let configured = false;
  let pushTimer = null;
  let lastPushed = "";

  /* ------------------------------------------------------------------ utils */

  function esc(value) {
    if (value == null) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function readCookie(name) {
    const prefix = `${name}=`;
    for (const part of document.cookie.split(";")) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        try {
          return decodeURIComponent(trimmed.slice(prefix.length));
        } catch {
          return null;
        }
      }
    }
    return null;
  }

  function readJsonCookie(name) {
    const raw = readCookie(name);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }

  function writeCookie(name, value, maxAgeSeconds) {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secure}`;
  }

  function api(path, init) {
    return fetch(path, Object.assign({
      credentials: "same-origin",
      headers: { Accept: "application/json" }
    }, init || {}));
  }

  function readLocalReads() {
    try {
      const raw = localStorage.getItem(READS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeLocalReads(reads) {
    try {
      localStorage.setItem(READS_KEY, JSON.stringify(reads));
    } catch {
      /* storage full or blocked — sync is best-effort */
    }
  }

  function currentTheme() {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark") return stored;
    const applied = document.documentElement.dataset.theme;
    return applied === "dark" ? "dark" : "light";
  }

  function initialsFor(user) {
    const source = (user && (user.name || user.email)) || "";
    const parts = String(source).trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "CB";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  /* ------------------------------------------------------------------- sync */

  function mergeServerReads(serverReads) {
    if (!serverReads || typeof serverReads !== "object") return;
    const local = readLocalReads();
    let changed = false;
    for (const [slug, count] of Object.entries(serverReads)) {
      const n = Math.floor(Number(count));
      if (!Number.isFinite(n) || n <= 0) continue;
      if ((local[slug] || 0) < n) {
        local[slug] = n;
        changed = true;
      }
    }
    if (changed) writeLocalReads(local);
  }

  function applyServerTheme(theme) {
    if (theme !== "light" && theme !== "dark") return;
    // An explicit local choice is newer than whatever the server holds.
    if (localStorage.getItem(THEME_KEY)) return;
    if (document.documentElement.dataset.theme === theme) return;
    localStorage.setItem(THEME_KEY, theme);
    document.documentElement.dataset.theme = theme;
    document.dispatchEvent(new CustomEvent("theme-changed", { detail: { theme } }));
  }

  async function pullState() {
    if (!me) return;
    try {
      const res = await api("/api/state");
      if (!res.ok) return;
      const data = await res.json();
      const state = (data && data.state) || {};
      mergeServerReads(state.reads);
      applyServerTheme(state.theme);
      renderShelf();
    } catch {
      /* offline or API unavailable — local state still works */
    }
  }

  async function pushState(opts) {
    if (!me) return;
    const payload = { reads: readLocalReads(), theme: currentTheme() };
    const signature = JSON.stringify(payload);
    if (signature === lastPushed) return;
    try {
      const res = await api("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: signature,
        keepalive: Boolean(opts && opts.keepalive)
      });
      if (res.ok) lastPushed = signature;
    } catch {
      /* retried on the next unload */
    }
  }

  function schedulePush() {
    if (!me) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { void pushState(); }, PUSH_DEBOUNCE_MS);
  }

  /* ----------------------------------------------------------------- widget */

  function signInUrl() {
    const redirect = location.pathname + location.search;
    return `/auth/google?redirect=${encodeURIComponent(redirect)}`;
  }

  function signedOutMarkup() {
    return `<a class="auth-signin" href="${esc(signInUrl())}" rel="nofollow">
      <svg viewBox="0 0 18 18" width="15" height="15" aria-hidden="true" focusable="false">
        <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/>
        <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/>
        <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z"/>
        <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/>
      </svg>
      <span>Sign in</span>
    </a>`;
  }

  function signedInMarkup(user) {
    const label = user.name || user.email || "Reader";
    const avatar = user.picture
      ? `<img src="${esc(user.picture)}" alt="" loading="lazy" referrerpolicy="no-referrer" width="26" height="26">`
      : `<span class="auth-initials" aria-hidden="true">${esc(initialsFor(user))}</span>`;

    return `<details class="auth-account">
      <summary class="auth-avatar" aria-label="Account menu for ${esc(label)}" title="${esc(label)}">${avatar}</summary>
      <div class="auth-panel">
        <p class="auth-name">${esc(label)}</p>
        ${user.email ? `<p class="auth-email">${esc(user.email)}</p>` : ""}
        <p class="auth-sync">Reading history synced</p>
        <button type="button" class="auth-signout">Sign out</button>
      </div>
    </details>`;
  }

  function injectAuthWidget() {
    const slot = document.querySelector(".site-header #auth-slot-top");
    if (!slot) return;

    if (!configured) {
      slot.innerHTML = "";
      slot.hidden = true;
      return;
    }

    slot.hidden = false;
    slot.innerHTML = me ? signedInMarkup(me) : signedOutMarkup();

    const signin = slot.querySelector(".auth-signin");
    if (signin) {
      signin.addEventListener("click", clearCheck);
    }

    const signout = slot.querySelector(".auth-signout");
    if (signout) {
      signout.addEventListener("click", async () => {
        signout.disabled = true;
        try {
          await api("/auth/logout", { method: "POST", redirect: "follow" });
        } catch {
          /* cookie may not clear offline — reload still shows signed-out UI */
        }
        writeCookie(ME_COOKIE, "", 0);
        clearCheck();
        location.reload();
      });
    }

    // Close the account menu on outside click or Escape.
    const account = slot.querySelector(".auth-account");
    if (account) {
      document.addEventListener("click", (event) => {
        if (account.open && !account.contains(event.target)) account.open = false;
      });
      account.addEventListener("keydown", (event) => {
        if (event.key === "Escape") account.open = false;
      });
    }
  }

  /* ------------------------------------------------------------------ shelf */

  async function renderShelf() {
    const reads = readLocalReads();
    const existing = document.getElementById("reader-shelf");
    if (!me || !Object.keys(reads).length) {
      if (existing) existing.remove();
      return;
    }

    const controls = document.querySelector(".catalog-controls");
    if (!controls) return; // catalog page only

    let manifest = [];
    try {
      const load = (window.Dom && window.Dom.loadJson) || ((url) => fetch(url).then((r) => r.json()));
      manifest = await load("data/manifest.json");
    } catch {
      return;
    }

    const bySlug = new Map(manifest.filter((p) => p.status === "ready").map((p) => [p.slug, p]));
    const items = Object.entries(reads)
      .filter(([slug]) => bySlug.has(slug))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([slug]) => bySlug.get(slug));

    if (!items.length) {
      if (existing) existing.remove();
      return;
    }

    const shelf = existing || document.createElement("section");
    shelf.id = "reader-shelf";
    shelf.className = "reader-shelf";
    shelf.setAttribute("aria-label", "Your shelf");
    shelf.innerHTML = `
      <h2 class="shelf-title">Your shelf <span class="shelf-note">synced to your Google account</span></h2>
      <ul class="shelf-list">
        ${items.map((p) => `<li>
          <a class="shelf-item" href="book/piece.html?slug=${encodeURIComponent(p.slug)}">
            <span class="shelf-item-title">${esc(p.title)}</span>
            <span class="shelf-item-meta">${esc(p.author)}</span>
          </a>
        </li>`).join("")}
      </ul>`;

    if (!existing) controls.parentNode.insertBefore(shelf, controls);
  }

  /* -------------------------------------------------------------- auth errors */

  function showAuthError() {
    const params = new URLSearchParams(location.search);
    if (params.get("auth") !== "error") return;

    const reasons = {
      cancelled: "Sign-in was cancelled.",
      bad_state: "Sign-in expired or the security check failed. Please try again.",
      token_exchange: "Google would not complete the sign-in. Please try again.",
      missing_code: "Google did not return a sign-in code. Please try again.",
      storage: "Signed in, but your reader profile could not be saved.",
      profile: "Google did not return a profile for this account."
    };
    const reason = params.get("reason") || "";
    const message = reasons[reason] || "Sign-in failed. Please try again.";

    const banner = document.createElement("div");
    banner.className = "auth-error";
    banner.setAttribute("role", "alert");
    banner.textContent = message;
    document.body.insertBefore(banner, document.body.firstChild);

    // An OAuth error return invalidates any cached pre-login check.
    clearCheck();

    // Strip the query flag so a refresh does not repeat the message.
    const clean = new URL(location.href);
    clean.searchParams.delete("auth");
    clean.searchParams.delete("reason");
    history.replaceState({}, "", clean.pathname + clean.search + clean.hash);
  }

  /* ------------------------------------------------------------------- boot */

  function cacheUser(user) {
    if (!user) {
      writeCookie(ME_COOKIE, "", 0);
      return;
    }
    writeCookie(ME_COOKIE, JSON.stringify({
      id: user.id,
      name: user.name,
      picture: user.picture
    }), 60 * 60 * 24 * 30);
  }

  function readCheck() {
    try {
      const parsed = JSON.parse(sessionStorage.getItem(CHECK_KEY) || "null");
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }

  function writeCheck(configuredFlag, userId) {
    try {
      sessionStorage.setItem(CHECK_KEY, JSON.stringify({
        at: Date.now(),
        configured: Boolean(configuredFlag),
        uid: userId || null
      }));
    } catch {
      /* storage blocked — the check simply repeats next page */
    }
  }

  function clearCheck() {
    try {
      sessionStorage.removeItem(CHECK_KEY);
    } catch {
      /* storage blocked */
    }
  }

  async function validate() {
    try {
      const res = await api("/api/me");
      if (!res.ok) return;
      const data = await res.json();
      configured = Boolean(data && data.configured);
      me = (data && data.user) || null;
      cacheUser(me);
      writeCheck(configured, me && me.id);
      injectAuthWidget();
      if (me) await pullState();
      else await renderShelf();
    } catch {
      // Local dev without the Worker (e.g. python -m http.server): stay silent.
      configured = false;
      me = null;
      injectAuthWidget();
    }
  }

  async function boot() {
    showAuthError();

    const cached = readJsonCookie(ME_COOKIE);
    const check = readCheck();
    const cachedUid = cached && typeof cached.id === "string" ? cached.id : null;
    const checkUid = check && typeof check.uid === "string" ? check.uid : null;
    const userChanged = Boolean(check) && cachedUid !== checkUid;
    const fresh = Boolean(check) && !userChanged && Date.now() - check.at < CHECK_INTERVAL_MS;

    if (cached && cachedUid) {
      me = cached;
      configured = true;
      injectAuthWidget();
    } else if (check) {
      // Reuse the cached configured flag (true or false) without a Worker call.
      configured = Boolean(check.configured);
      injectAuthWidget();
    }

    // At most one /api/me per tab per five minutes while session state matches,
    // so ordinary page views never invoke the Worker.
    if (fresh) {
      if (me) void renderShelf();
    } else {
      await validate();
    }

    document.addEventListener("theme-changed", schedulePush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") void pushState({ keepalive: true });
    });
    window.addEventListener("pagehide", () => { void pushState({ keepalive: true }); });
  }

  window.Dom = window.Dom || {};
  window.Dom.injectAuthWidget = injectAuthWidget;
  window.Dom.auth = {
    signInUrl,
    get user() { return me; },
    get configured() { return configured; }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { void boot(); });
  } else {
    void boot();
  }
})();
