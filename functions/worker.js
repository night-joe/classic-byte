/*
 * Classic Byte — functions/worker.js
 *
 * Cloudflare Worker entry point for Workers Static Assets deployments.
 * Routes /auth/* to the Google sign-in handler and /api/* to the reader-state
 * API, then delegates /book/piece and /book/piece.html requests to the shared
 * edge metadata middleware (functions/book/_middleware.js) so social crawlers
 * receive rewritten per-piece Open Graph & Twitter tags while static routes
 * keep serving directly from ASSETS.
 */

import { onRequest as onBookRequest } from "./book/_middleware.js";
import { handleAuth } from "./api/auth.js";
import { handleApi } from "./api/index.js";

export default {
  async fetch(request, env) {
    const next = () => {
      if (env && env.ASSETS && typeof env.ASSETS.fetch === "function") {
        return env.ASSETS.fetch(request);
      }
      return new Response("Not found", { status: 404 });
    };

    const { pathname } = new URL(request.url);

    // Google sign-in and per-user reader state. These never touch the asset
    // router, so they work regardless of the static asset cache rules.
    if (pathname.startsWith("/auth/")) {
      return handleAuth(request, env);
    }
    if (pathname.startsWith("/api/")) {
      return handleApi(request, env);
    }

    return onBookRequest({ request, env, next });
  }
};
