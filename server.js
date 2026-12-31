/*
 * Classic Byte — server.js (Node.js / Express adapter for AI Studio)
 *
 * Serves the static library in ./site on 0.0.0.0:3000 and wires the existing
 * Cloudflare Worker route modules (functions/api/* and functions/_shared/*)
 * using an in-memory D1-compatible store so the app runs cleanly in Node.js 22
 * without Wrangler or external databases.
 */

import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handleApi } from "./functions/api/index.js";
import { handleAuth } from "./functions/api/auth.js";
import { buildPieceShareMeta, escapeAttr } from "./functions/_shared/piece-meta.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.join(__dirname, "site");
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const SLUG_RE = /^[a-z0-9-]+$/;

/* ----------------------------------------------------- in-memory D1 adapter */

function createInMemoryD1() {
  const usersById = new Map();
  const usersBySub = new Map();
  const userStateById = new Map();
  const dailyReads = new Map(); // `${slug}|${day}` -> count

  const utcDay = (offsetDays = 0) => {
    const d = new Date(Date.now() + offsetDays * 86_400_000);
    return d.toISOString().slice(0, 10);
  };

  return {
    prepare(sql) {
      const normalized = sql.replace(/\s+/g, " ").trim().toLowerCase();
      let params = [];

      const stmt = {
        bind(...args) {
          params = args;
          return stmt;
        },

        async first() {
          if (normalized.includes("from users where id =")) {
            return usersById.get(params[0]) || null;
          }
          if (normalized.includes("from users where google_sub =")) {
            return usersBySub.get(params[0]) || null;
          }
          if (normalized.includes("from user_state where user_id =")) {
            return userStateById.get(params[0]) || null;
          }
          return null;
        },

        async all() {
          if (normalized.includes("from piece_reads_daily")) {
            const cutoff = utcDay(-13);
            const results = [];
            for (const [key, count] of dailyReads.entries()) {
              const sep = key.lastIndexOf("|");
              const slug = key.slice(0, sep);
              const day = key.slice(sep + 1);
              if (day >= cutoff) {
                results.push({ slug, day, count });
              }
            }
            return { results };
          }
          return { results: [] };
        },

        async run() {
          if (normalized.startsWith("insert into users")) {
            const [id, googleSub, email, name, picture] = params;
            const existing = usersBySub.get(googleSub);
            const now = new Date().toISOString();
            const record = existing
              ? { ...existing, email, name, picture, last_login_at: now }
              : {
                  id,
                  google_sub: googleSub,
                  email,
                  name,
                  picture,
                  created_at: now,
                  last_login_at: now
                };
            usersById.set(record.id, record);
            usersBySub.set(googleSub, record);
            return { success: true, meta: { changes: 1 } };
          }

          if (normalized.startsWith("insert into user_state")) {
            const [userId, data] = params;
            userStateById.set(userId, {
              user_id: userId,
              data,
              updated_at: new Date().toISOString()
            });
            return { success: true, meta: { changes: 1 } };
          }

          if (normalized.startsWith("insert into piece_reads_daily")) {
            const slug = params[0];
            const day = utcDay(0);
            const key = `${slug}|${day}`;
            dailyReads.set(key, (dailyReads.get(key) || 0) + 1);
            return { success: true, meta: { changes: 1 } };
          }

          return { success: true, meta: { changes: 0 } };
        }
      };

      return stmt;
    }
  };
}

/* ----------------------------------------------------- ASSETS fetch adapter */

const MIME_BY_EXT = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8"
};

function resolveSafeSitePath(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const clean = decoded.replace(/^\/+/, "");
  const resolved = path.resolve(SITE_DIR, clean);
  if (resolved !== SITE_DIR && !resolved.startsWith(SITE_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

const assetsBinding = {
  async fetch(request) {
    const { pathname } = new URL(request.url);
    const filePath = resolveSafeSitePath(pathname);
    if (!filePath) return new Response("Not found", { status: 404 });

    try {
      const stat = await fs.stat(filePath);
      if (!stat.isFile()) return new Response("Not found", { status: 404 });
      const data = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      return new Response(data, {
        status: 200,
        headers: { "Content-Type": MIME_BY_EXT[ext] || "application/octet-stream" }
      });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  }
};

const env = {
  DB: createInMemoryD1(),
  ASSETS: assetsBinding,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "",
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || "",
  SESSION_SECRET: process.env.SESSION_SECRET || ""
};

/* ------------------------------------------- Web Request / Response bridge */

function toWebRequest(req, rawBody) {
  const protoHeader = req.headers["x-forwarded-proto"];
  const protocol = (Array.isArray(protoHeader) ? protoHeader[0] : protoHeader || req.protocol || "http")
    .split(",")[0]
    .trim();
  const hostHeader = req.headers["x-forwarded-host"] || req.headers.host || `localhost:${PORT}`;
  const host = (Array.isArray(hostHeader) ? hostHeader[0] : hostHeader).split(",")[0].trim();
  const url = `${protocol}://${host}${req.originalUrl || req.url}`;

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value == null) continue;
    if (Array.isArray(value)) {
      for (const v of value) headers.append(key, v);
    } else {
      headers.set(key, String(value));
    }
  }

  const method = req.method.toUpperCase();
  const init = { method, headers };
  if (method !== "GET" && method !== "HEAD" && rawBody && rawBody.length > 0) {
    init.body = rawBody;
  }
  return new Request(url, init);
}

async function sendWebResponse(webRes, res) {
  res.status(webRes.status);
  const setCookies = typeof webRes.headers.getSetCookie === "function"
    ? webRes.headers.getSetCookie()
    : [];
  if (setCookies.length > 0) {
    res.setHeader("Set-Cookie", setCookies);
  }
  webRes.headers.forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie") return;
    res.setHeader(key, value);
  });
  const buf = Buffer.from(await webRes.arrayBuffer());
  res.end(buf);
}

/* -------------------------------------------- SSR OG meta tag substitution */

function replaceMetaTag(html, attrName, attrVal, contentAttr, newValue) {
  if (!newValue) return html;
  const escapedVal = attrVal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `(<meta\\s+${attrName}="${escapedVal}"\\s+${contentAttr}=")([^"]*)(")`,
    "i"
  );
  if (re.test(html)) {
    return html.replace(re, `$1${escapeAttr(newValue)}$3`);
  }
  return html;
}

function replaceLinkHref(html, relVal, newValue) {
  if (!newValue) return html;
  const escapedVal = relVal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `(<link\\s+rel="${escapedVal}"\\s+href=")([^"]*)(")`,
    "i"
  );
  if (re.test(html)) {
    return html.replace(re, `$1${escapeAttr(newValue)}$3`);
  }
  return html;
}

async function renderPieceHtml(slug) {
  const htmlPath = path.join(SITE_DIR, "book", "piece.html");
  let html = await fs.readFile(htmlPath, "utf-8");
  if (!slug || !SLUG_RE.test(slug)) return html;

  try {
    const [siteRaw, pieceRaw] = await Promise.all([
      fs.readFile(path.join(SITE_DIR, "data", "site.json"), "utf-8"),
      fs.readFile(path.join(SITE_DIR, "data", `${slug}.json`), "utf-8")
    ]);
    const meta = buildPieceShareMeta(JSON.parse(siteRaw), JSON.parse(pieceRaw), slug);

    html = html.replace(/<title>[^<]*<\/title>/i, `<title>${escapeAttr(meta.title)}</title>`);
    html = replaceLinkHref(html, "canonical", meta.canonicalUrl);
    html = replaceMetaTag(html, "name", "description", "content", meta.description);
    html = replaceMetaTag(html, "property", "og:type", "content", meta.type);
    html = replaceMetaTag(html, "property", "og:site_name", "content", meta.siteName);
    html = replaceMetaTag(html, "property", "og:locale", "content", meta.locale);
    html = replaceMetaTag(html, "property", "og:url", "content", meta.ogUrl);
    html = replaceMetaTag(html, "property", "og:title", "content", meta.title);
    html = replaceMetaTag(html, "property", "og:description", "content", meta.description);
    html = replaceMetaTag(html, "property", "og:image", "content", meta.image);
    html = replaceMetaTag(html, "property", "og:image:alt", "content", meta.imageAlt);
    html = replaceMetaTag(html, "name", "twitter:card", "content", meta.twitterCard);
    html = replaceMetaTag(html, "name", "twitter:title", "content", meta.title);
    html = replaceMetaTag(html, "name", "twitter:description", "content", meta.description);
    html = replaceMetaTag(html, "name", "twitter:image", "content", meta.image);
    html = replaceMetaTag(html, "name", "twitter:image:alt", "content", meta.imageAlt);

    if (meta.author) {
      html = html.replace(
        /<\/head>/i,
        `<meta property="article:author" content="${escapeAttr(meta.author)}">\n</head>`
      );
    }
  } catch {
    // Unknown slug or missing JSON — fall back to client-side piece error handling.
  }

  return html;
}

/* ------------------------------------------------------------------- Express */

const app = express();
app.disable("x-powered-by");

// Capture raw body for /api/* and /auth/* so the Web Request bridge handles JSON/size limits identically.
app.use(["/api", "/auth"], express.raw({ type: "*/*", limit: "128kb" }));

// Safe baseline headers (omits X-Frame-Options/frame-ancestors so preview iframes work).
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  next();
});

// Redirects mirrored from site/_redirects
app.get("/favicon.ico", (req, res) => {
  res.status(204).end();
});

app.get("/book/raven.html", (req, res) => {
  res.redirect(301, "/book/piece.html?slug=raven");
});

// Worker routes: /auth/* and /api/*
app.use("/auth", async (req, res) => {
  try {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : undefined;
    const webRes = await handleAuth(toWebRequest(req, rawBody), env);
    await sendWebResponse(webRes, res);
  } catch (err) {
    console.error("classic-byte: /auth error", err);
    res.status(500).json({ error: "internal error" });
  }
});

app.use("/api", async (req, res) => {
  try {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : undefined;
    const webRes = await handleApi(toWebRequest(req, rawBody), env);
    await sendWebResponse(webRes, res);
  } catch (err) {
    console.error("classic-byte: /api error", err);
    res.status(500).json({ error: "internal error" });
  }
});

// Per-piece reading room with server-side OG/Twitter tag rewriting
app.get(["/book/piece", "/book/piece.html"], async (req, res) => {
  try {
    const slug = typeof req.query.slug === "string" ? req.query.slug.trim() : "";
    const html = await renderPieceHtml(slug);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
    res.send(html);
  } catch (err) {
    console.error("classic-byte: piece route error", err);
    res.status(500).send("Internal Server Error");
  }
});

// Pretty URLs for static HTML pages (mirroring Cloudflare Pages behavior)
for (const page of ["contact", "privacy", "thanks"]) {
  app.get(`/${page}`, (req, res) => {
    res.sendFile(path.join(SITE_DIR, `${page}.html`));
  });
}

// Static assets from ./site
app.use(express.static(SITE_DIR, {
  index: "index.html",
  extensions: ["html"]
}));

const server = app.listen(PORT, HOST, () => {
  console.log(`Classic Byte listening on http://localhost:${PORT} (bound to ${HOST}:${PORT})`);
});

server.on("error", (err) => {
  console.error("classic-byte: server failed to start", err);
  process.exit(1);
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  });
}
