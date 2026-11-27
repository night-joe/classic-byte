-- Classic Byte — Anonymous 7-day readership counter
--
-- Apply locally:  npx wrangler d1 execute classic-byte-auth --local  --file=./migrations/0002_readership.sql
-- Apply remote:   npx wrangler d1 execute classic-byte-auth --remote --file=./migrations/0002_readership.sql
--
-- Stores aggregate daily read counts per piece slug (UTC YYYY-MM-DD) without
-- cookies, IP addresses, or user identifiers.

CREATE TABLE IF NOT EXISTS piece_reads_daily (
  slug  TEXT NOT NULL,
  day   TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (slug, day)
);

CREATE INDEX IF NOT EXISTS idx_piece_reads_day ON piece_reads_daily(day);
