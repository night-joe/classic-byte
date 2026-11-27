/*
 * Classic Byte — worker.js
 *
 * Cloudflare Worker entry point for Workers Static Assets deployments.
 * Delegates /book/piece and /book/piece.html requests to the shared
 * edge metadata middleware (functions/book/_middleware.js) so social
 * crawlers receive rewritten per-piece Open Graph & Twitter tags while
 * static routes keep serving directly from ASSETS.
 */

import { onRequest as onBookRequest } from "./functions/book/_middleware.js";

export default {
  async fetch(request, env) {
    const next = () => {
      if (env && env.ASSETS && typeof env.ASSETS.fetch === "function") {
        return env.ASSETS.fetch(request);
      }
      return new Response("Not found", { status: 404 });
    };

    return onBookRequest({ request, env, next });
  }
};
