/*
 * Classic Byte — functions/_shared/readership.js
 *
 * Pure helpers to aggregate 14 days of UTC daily read counts into
 * 7-day live readership shares and week-over-week trends.
 */

import { isValidSlug } from "./reader-state.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Format a Date (or timestamp) as UTC YYYY-MM-DD. */
export function utcDayString(input = new Date()) {
  const d = input instanceof Date ? input : new Date(input);
  return d.toISOString().slice(0, 10);
}

/** Shift a YYYY-MM-DD UTC date string by `deltaDays` days. */
export function shiftUtcDays(dayStr, deltaDays) {
  const [y, m, d] = dayStr.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d) + deltaDays * DAY_MS;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Aggregate daily rows (`{ slug, day, count }`) into 7-day readership metrics.
 *
 * @param {Array<{slug: string, day: string, count: number}>} rows
 * @param {Date} [nowDate]
 * @returns {{total7d: number, windowDays: number, pieces: Array<object>}}
 */
export function computeReadership(rows = [], nowDate = new Date()) {
  const today = utcDayString(nowDate);
  const curStart = shiftUtcDays(today, -6);
  const prevStart = shiftUtcDays(today, -13);

  const buckets = new Map();
  if (Array.isArray(rows)) {
    for (const row of rows) {
      if (!row || !isValidSlug(row.slug) || !DAY_RE.test(String(row.day || ""))) continue;
      if (row.day < prevStart || row.day > today) continue;
      const count = Math.floor(Number(row.count));
      if (!Number.isFinite(count) || count <= 0) continue;

      let entry = buckets.get(row.slug);
      if (!entry) {
        entry = { slug: row.slug, reads7d: 0, prev7d: 0 };
        buckets.set(row.slug, entry);
      }
      if (row.day >= curStart) entry.reads7d += count;
      else entry.prev7d += count;
    }
  }

  let total7d = 0;
  for (const entry of buckets.values()) {
    total7d += entry.reads7d;
  }

  const pieces = [];
  for (const entry of buckets.values()) {
    const shareNum = total7d > 0 ? (entry.reads7d / total7d) * 100 : 0;
    const share = `${shareNum.toFixed(1)}%`;

    let trend;
    let direction;
    if (entry.prev7d > 0) {
      const deltaPct = ((entry.reads7d - entry.prev7d) / entry.prev7d) * 100;
      const rounded = Number(deltaPct.toFixed(1));
      if (rounded > 0) {
        trend = `+${rounded.toFixed(1)}%`;
        direction = "up";
      } else if (rounded < 0) {
        trend = `${rounded.toFixed(1)}%`;
        direction = "down";
      } else {
        trend = "0.0%";
        direction = "flat";
      }
    } else if (entry.reads7d > 0) {
      trend = "New";
      direction = "up";
    } else {
      trend = "0.0%";
      direction = "flat";
    }

    pieces.push({
      slug: entry.slug,
      reads7d: entry.reads7d,
      prev7d: entry.prev7d,
      share,
      trend,
      direction
    });
  }

  pieces.sort((a, b) =>
    (b.reads7d - a.reads7d) ||
    (b.prev7d - a.prev7d) ||
    a.slug.localeCompare(b.slug)
  );

  return {
    total7d,
    windowDays: 7,
    pieces
  };
}
