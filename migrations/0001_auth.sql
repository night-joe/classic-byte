-- Classic Byte — Google sign-in schema
--
-- Apply locally:  npx wrangler d1 execute classic-byte-auth --local  --file=./migrations/0001_auth.sql
-- Apply remote:   npx wrangler d1 execute classic-byte-auth --remote --file=./migrations/0001_auth.sql
--
-- Design notes:
--   * `users` is keyed by an internal UUID. Google's `sub` is a unique
--     alternate key, so a user's history survives an email/name change.
--   * `user_state` keeps reader state as one validated JSON document rather
--     than one row per read or quote. At this catalog size (5 pieces) the
--     blob is far simpler than a relational graph, and the merge rules live
--     in functions/_shared/reader-state.js where they are easy to test.
--     Revisit if state grows to per-passage annotations.

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  google_sub    TEXT NOT NULL UNIQUE,
  email         TEXT,
  name          TEXT,
  picture       TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_state (
  user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data       TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub);
