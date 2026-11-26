/*
 * Classic Byte — common.js (Classic script & compatibility entry point)
 *
 * For ES module usage, import from './main.js' or dedicated modules:
 *   import { Dom, renderNav, renderQuotes, hydratePiece } from './app/main.js';
 *   import { esc, loadJson } from './app/utils.js';
 *   import { renderNav, renderDustMotes } from './app/nav.js';
 *   import { renderQuotes } from './app/quotes.js';
 *
 * For classic <script> usage:
 *   <script src="app/common.js"></script>
 *
 * Exposes: window.Dom, window.$
 * No build step.
 */
(function () {
  "use strict";

  const FONT_STACK = '"Cormorant Garamond", "Playfair Display", "Lora", Georgia, serif';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => [...(root || document).querySelectorAll(sel)];

  const esc = (s) => {
    if (s == null) return "";
    return String(s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };

  /* ------------------------------------------------------------------ data */
  function loadJson(url) {
    return fetch(url).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} fetching ${url}`);
      return r.json();
    });
  }

  /* ------------------------------------------------------------------ nav */
  function formatEditionDate(d = new Date()) {
    const options = { weekday: "long", day: "numeric", month: "long", year: "numeric" };
    return d.toLocaleDateString("en-GB", options);
  }

  function initStickyScroll(header) {
    if (!header || header._stickyInitialized) return;
    header._stickyInitialized = true;
    const SCROLL_THRESHOLD = 110;
    let ticking = false;
    window.addEventListener("scroll", () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          if (window.scrollY > SCROLL_THRESHOLD) header.classList.add("is-compact");
          else header.classList.remove("is-compact");
          ticking = false;
        });
        ticking = true;
      }
    }, { passive: true });
  }

  function renderNav() {
    const header = $("header.site-header");
    if (!header) return;

    const isSubdir = typeof window !== "undefined" && window.location.pathname.includes("/book/");
    const homeHref = isSubdir ? "../index.html" : "index.html";
    const catalogHref = homeHref;
    const editionDate = formatEditionDate();

    header.classList.add("broadsheet-header");
    header.innerHTML = `
      <div class="broadsheet-wrapper">
        <div class="broadsheet-top-bar">
          <div class="broadsheet-top-left" id="readership-ticker-container"></div>
          <div class="broadsheet-top-right">
            <span class="broadsheet-edition-date">${editionDate}</span>
            <span class="broadsheet-divider">|</span>
            <a href="${catalogHref}#catalog-search" class="broadsheet-quick-search" aria-label="Search Library Vault">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <span>Search Vault</span>
            </a>
            <div class="broadsheet-theme-slot" id="theme-toggle-slot-top"></div>
          </div>
        </div>
        <div class="broadsheet-masthead">
          <div class="masthead-brand-cluster">
            <a href="${homeHref}" class="masthead-title-link" aria-label="Classic Byte Home">
              <span class="masthead-badge" aria-hidden="true">CB</span>
              <h1 class="masthead-title">The Classic Byte</h1>
            </a>
          </div>
          <div class="masthead-subline">
            <span>English Edition</span>
            <span class="subline-dot" aria-hidden="true">&bull;</span>
            <span>Archival Volume I</span>
            <span class="subline-dot" aria-hidden="true">&bull;</span>
            <span>Public Domain Gazette</span>
            <span class="subline-dot" aria-hidden="true">&bull;</span>
            <span>Gutenberg Dispatch</span>
          </div>
        </div>
        <div class="broadsheet-nav-ribbon">
          <div class="ribbon-inner">
            <div class="ribbon-compact-brand">
              <a href="${homeHref}" class="compact-brand-link" aria-label="Classic Byte">
                <span class="masthead-badge compact-badge" aria-hidden="true">CB</span>
                <span class="compact-title">Classic Byte</span>
              </a>
            </div>
            <nav class="ribbon-nav" aria-label="Primary sections">
              <a href="${homeHref}" class="ribbon-link active">Home</a>
              <a href="${homeHref}#type=poem" class="ribbon-link">Poetry</a>
              <a href="${homeHref}#type=story" class="ribbon-link">Short Fiction</a>
              <a href="${homeHref}#type=sonnet" class="ribbon-link">Sonnets</a>
              <a href="${homeHref}#quotes" class="ribbon-link">Quote Vault</a>
              <a href="${homeHref}#wordcloud" class="ribbon-link">Word Clouds</a>
            </nav>
            <div class="ribbon-compact-tools" id="theme-toggle-slot-compact"></div>
          </div>
        </div>
      </div>`;

    const tickerSlot = header.querySelector("#readership-ticker-container");
    if (tickerSlot && window.Dom && window.Dom.renderReadershipTicker) {
      const manifestPath = isSubdir ? "../data/manifest.json" : "data/manifest.json";
      window.Dom.renderReadershipTicker(tickerSlot, manifestPath);
    }

    initStickyScroll(header);

    if (window.Dom && window.Dom.injectThemeToggle) {
      window.Dom.injectThemeToggle();
    }
  }

  /* ------------------------------------------------------------------ tags */
  function renderTags(container, tags) {
    if (!container) return;
    container.innerHTML = (tags || [])
      .map((t) => (typeof t === "string"
        ? `<span class="tag">${esc(t)}</span>`
        : `<span class="tag ${t.class || ""}">${esc(t.label)}</span>`))
      .join(" ");
  }

  /* -------------------------------------------------------------- quotes */
  const STOPWORDS = new Set(
    ("a about above after again against all am an and any are as at be because been before " +
     "being below between both but by can could did do does done down during each few for from " +
     "further had has have he her here hers herself him himself his how i if in into is it its " +
     "just me my no not of off on once one or other our out over own shall she should so some " +
     "such than that the their theirs them themselves then there these they this those through " +
     "to under until up very was we were what when where which while who will with would you your").split(" ")
  );

  function quoteCard(q, opts) {
    if (typeof window !== "undefined" && window.Dom?.quoteCard && window.Dom.quoteCard !== quoteCard) {
      return window.Dom.quoteCard(q, opts);
    }
    const meta = [q.line ? `line ${q.line}` : null, q.bookshelf || q.page || null]
      .filter(Boolean).join(" · ");
    const cite = [q.author, q.title].filter(Boolean).join(", ");
    return `<article class="quote-card">
              <p class="q-text">${esc(q.text)}</p>
              ${cite ? `<cite class="q-cite">${esc(cite)}</cite>` : ""}
              ${meta ? `<p class="q-meta">${esc(meta)}</p>` : ""}
            </article>`;
  }

  function ensureFuse() {
    if (typeof window === "undefined") return Promise.resolve(null);
    if (window.Fuse) return Promise.resolve(window.Fuse);
    return new Promise((resolve, reject) => {
      const existing = document.querySelector('script[src*="fuse.js"]');
      if (existing) {
        if (window.Fuse) return resolve(window.Fuse);
        existing.addEventListener("load", () => resolve(window.Fuse));
        existing.addEventListener("error", reject);
        return;
      }
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/fuse.js/dist/fuse.js";
      s.onload = () => resolve(window.Fuse);
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  let quotes = [];

  function renderQuotes(listEl, data, opts = {}) {
    if (typeof window !== "undefined" && window.Dom?.renderQuotes && window.Dom.renderQuotes !== renderQuotes) {
      return window.Dom.renderQuotes(listEl, data, opts);
    }
    if (!listEl) return;
    quotes = Array.isArray(data) ? data : (data?.quotes || []);
    listEl.innerHTML = "";
    const limit = opts.limit || 12;

    const searchEl = opts.searchEl ? $(opts.searchEl) : $("#quote-search");

    const show = (items) => {
      listEl.innerHTML = items.slice(0, limit).map(quoteCard).join("");
    };
    const manualSearch = () => {
      const q = (searchEl ? searchEl.value : "").trim().toLowerCase();
      show(q ? quotes.filter((x) => x.text && x.text.toLowerCase().includes(q)) : quotes.slice(0, limit));
    };

    show(quotes.slice(0, limit));
    if (searchEl) {
      searchEl.value = "";
      searchEl.addEventListener("input", () => {
        if (window.Fuse) {
          const fuse = new window.Fuse(quotes, { keys: ["text"], threshold: 0.4, limit: 80 });
          const q = searchEl.value.trim();
          show(q ? fuse.search(q).map((r) => r.item) : quotes.slice(0, limit));
        } else {
          manualSearch();
        }
      });
    }
  }

  /* ------------------------------------------------------------ wordcloud */
  const WORDCLOUD_PALETTE = [
    "#9a3b2a", "#b89340", "#3b2a20", "#5a4232", "#a3623e",
    "#7a5a3f", "#c49a54", "#2e2520", "#d4b686", "#8c5f32"
  ];

  function wordFrequencies(text) {
    const words = String(text).toLowerCase().match(/[a-z][a-z']{2,}/g) || [];
    const counts = new Map();
    for (const w of words) {
      if (STOPWORDS.has(w) || w.length > 30) continue;
      counts.set(w, (counts.get(w) || 0) + 1);
    }
    return [...counts.entries()]
      .map(([text, count]) => ({ text, count }))
      .sort((a, b) => b.count - a.count);
  }

  function renderWordcloud(canvasEl, text, opts = {}) {
    if (!canvasEl) return;
    if (typeof window !== "undefined" && window.Dom?.renderWordcloud && window.Dom.renderWordcloud !== renderWordcloud) {
      return window.Dom.renderWordcloud(canvasEl, text, opts);
    }
    const limit = opts.limit || 70;
    const ctx = canvasEl.getContext ? canvasEl.getContext("2d") : null;
    if (!ctx) return;
    const W = canvasEl.clientWidth || canvasEl.width || 800;
    const H = canvasEl.clientHeight || canvasEl.height || 420;
    canvasEl.width = W;
    canvasEl.height = H;

    const occupied = [];
    const free = (x, y, w, h) =>
      occupied.every((o) => x >= o.x + o.w || x + w <= o.x || y >= o.y + o.h || y + h <= o.y);

    const items = wordFrequencies(text).slice(0, limit);
    const maxC = items[0]?.count || 1;

    ctx.clearRect(0, 0, W, H);
    for (const { text: word, count } of items) {
      const size = Math.max(16, Math.min(58, Math.round(20 + (count / maxC) * 40)));
      ctx.font = `${size}px ${FONT_STACK}`;
      const w = ctx.measureText(word).width + 6;
      const h = size * 1.35;
      const angle = (Math.random() - 0.5) * 0.10;

      let placed = false;
      for (let step = 0; step < 700 && !placed; step++) {
        const r = Math.sqrt(step * 2) * 9 + 4;
        const theta = step * 0.8;
        const x = W / 2 + r * Math.cos(theta) - w / 2;
        const y = H / 2 + r * Math.sin(theta) - h / 2;
        if (x > 1 && y > 1 && x + w < W - 1 && y + h < H - 1 && free(x, y, w, h)) {
          ctx.save();
          ctx.translate(x + w / 2, y + h / 2);
          ctx.rotate(angle);
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = WORDCLOUD_PALETTE[Math.floor(Math.random() * WORDCLOUD_PALETTE.length)];
          ctx.fillText(word, 0, 0);
          ctx.restore();
          occupied.push({ x, y, w, h });
          placed = true;
        }
      }
    }
  }

  /* ------------------------------------------------------------ dust motes */
  function renderDustMotes(count = 18) {
    let wrap = document.querySelector(".motes");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "motes";
      document.body.appendChild(wrap);
    }
    wrap.innerHTML = "";
    for (let i = 0; i < count; i++) {
      const m = document.createElement("span");
      m.className = "mote";
      m.style.left = `${Math.random() * 100}%`;
      m.style.top = `${Math.random() * 100}%`;
      const size = 1 + Math.floor(Math.random() * 3);
      m.style.width = `${size}px`;
      m.style.height = `${size}px`;
      wrap.appendChild(m);
    }
  }

  /* ----------------------------------------------------------------- init */
  const PAGE_HOOKS = {
    raven: (data) => {
      renderQuotes($("#quotes"), data.quotes || [], { searchEl: "#quote-search" });
      const canvas = $("#wordcloud canvas") || $("#wordcloud");
      const wcFn = window.Dom?.renderWordcloud || renderWordcloud;
      if (canvas) requestAnimationFrame(() => wcFn(canvas, data.text || ""));
    }
  };

  function initPage(opts = {}) {
    const page = opts.page || "";
    renderNav();
    renderDustMotes();
    const render = (data) => {
      const hook = PAGE_HOOKS[page] || (() => {});
      hook(data);
      if (opts.onData) opts.onData(data);
    };
    if (opts.data) render(opts.data);
    else if (opts.dataUrl) loadJson(opts.dataUrl).then(render).catch((e) => console.error("classic-byte:", e));
  }

  /* ---------------------------------------------------------- hydratePiece */
  /**
   * Template-page bootstrapper: fetches /data/{slug}.json, then fills in the
   * piece hero, text excerpt, wordcloud, and quotes.
   */
  function hydratePiece(slug) {
    renderNav();
    renderDustMotes();

    return loadJson(`../data/${encodeURIComponent(slug)}.json`).then((data) => {
      /* ----- title bar / meta ----- */
      document.title = `${data.title} — ${data.author}, classic byte`;

      const titleEl = document.getElementById("piece-title");
      if (titleEl) titleEl.textContent = data.title;

      const subEl = document.getElementById("piece-subtitle");
      if (subEl) {
        subEl.innerHTML =
          `by <em>${esc(data.author)}</em> · ${esc(String(data.year))} · ${esc(data.type)} · Public domain`;
      }

      /* ----- tags ----- */
      renderTags(document.getElementById("tags"), data.tags);

      /* ----- text excerpt (first two stanzas / paragraphs) ----- */
      const textBody = document.getElementById("text-body");
      if (textBody && data.text) {
        const paras = data.text.split(/\n\n/).slice(0, 2);
        textBody.innerHTML = paras
          .map((p) => `<p>${esc(p).replace(/\n/g, "<br>\n       ")}</p>`)
          .join("\n");
      }

      /* ----- wordcloud ----- */
      const canvas = document.getElementById("wordcloud");
      const wordcloudFn = window.Dom?.renderWordcloud || renderWordcloud;
      if (canvas) {
        requestAnimationFrame(() => wordcloudFn(canvas, data.text || "", { title: data.title }));
      }

      /* ----- quotes ----- */
      renderQuotes(
        document.getElementById("quotes"),
        data.quotes || [],
        { searchEl: "#quote-search" }
      );

      /* ----- footer ----- */
      const footerEl = document.getElementById("piece-footer");
      if (footerEl) {
        footerEl.textContent = `© ${data.author} — public domain · extracted via Project Gutenberg.`;
      }

      /* ----- aria label for wordcloud ----- */
      const wcDiv = $(".wordcloud[role='img']");
      if (wcDiv) wcDiv.setAttribute("aria-label", `Word cloud of ${data.title}`);

      /* ----- aria label for text section ----- */
      const textSection = $("section.text-excerpt");
      if (textSection) textSection.setAttribute("aria-label", `Opening of ${data.title}`);

      if (window.Dom && window.Dom.applySiteMeta) {
        window.Dom.applySiteMeta({
          path: `/book/piece.html?slug=${encodeURIComponent(slug)}`,
          title: `${data.title} — ${data.author}, Classic Byte`,
          description: data.remark || undefined,
          image: data.ogImage || undefined,
          imageAlt: data.ogImage
            ? `${data.title} by ${data.author} (${data.year}) — Classic Byte`
            : undefined,
          author: data.author || undefined,
          type: "article"
        });
      }

      return data;
    });
  }

  /* ---------------------------------------------------------- renderCatalog */
  /**
   * Loads a manifest.json and renders a catalog grid into the given container.
   * Ready pieces link to piece.html?slug=…; pending ones are grayed-out.
   */
  function renderCatalog(manifestUrl, containerEl) {
    if (typeof window !== "undefined" && window.Dom?.renderCatalog && window.Dom.renderCatalog !== renderCatalog) {
      return window.Dom.renderCatalog(manifestUrl, containerEl);
    }
    if (!containerEl) return Promise.resolve();

    return loadJson(manifestUrl).then((manifest) => {
      containerEl.innerHTML = manifest.map((p) => {
        const isReady = p.status === "ready";
        const href = isReady ? `book/piece.html?slug=${encodeURIComponent(p.slug)}` : "#";
        const cls  = isReady ? "piece-card ready" : "piece-card pending";
        const meta = isReady
          ? `${esc(p.author)} · ${esc(String(p.year))} · ${esc(p.type)} · ready`
          : `${esc(p.author)} · Coming soon`;
        const tags = (p.tags || [])
          .map((t) => `<span class="tag">${esc(t)}</span>`)
          .join(" ");

        return `<li>
          <a class="${cls}" href="${href}"${isReady ? "" : ' aria-disabled="true" tabindex="-1"'}
             style="${isReady ? "" : "opacity:0.45;pointer-events:none;"}">
            <strong class="pc-title">${esc(p.title)}</strong>
            <span class="pc-meta">${meta}</span>
            ${tags ? `<span class="pc-tags">${tags}</span>` : ""}
          </a>
        </li>`;
      }).join("\n");
    });
  }

  /* Preserve existing properties on window.Dom (e.g. from theme-toggle.js or catalog.js) */
  window.Dom = Object.assign(window.Dom || {}, {
    initPage,
    renderWordcloud: window.Dom?.renderWordcloud || renderWordcloud,
    wordFrequencies,
    renderQuotes,
    quoteCard,
    ensureFuse,
    renderTags,
    renderNav,
    renderDustMotes,
    loadJson,
    hydratePiece,
    renderCatalog: window.Dom?.renderCatalog || renderCatalog,
    _esc: esc,
    esc,
    STOPWORDS,
    $,
    $$
  });

  window.$ = window.$ || $;
})();
