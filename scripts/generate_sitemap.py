#!/usr/bin/env python3
"""Generate site/sitemap.xml and site/robots.txt from site.json and manifest.json.

Rules
-----
* Uses ``baseUrl`` from ``site/data/site.json`` as the single source of truth.
* Maps ``site/index.html`` to ``{baseUrl}/``.
* Expands ``site/book/piece.html`` into ``{baseUrl}/book/piece.html?slug={slug}``
  for every ``ready`` entry in ``site/data/manifest.json`` that has a matching
  ``site/data/{slug}.json`` file.
* Excludes any HTML page marked ``noindex`` (notably ``site/book/raven.html``,
  which is a ``noindex, follow`` redirect stub).
* Writes ``site/robots.txt`` with ``Allow: /`` and ``Sitemap: {baseUrl}/sitemap.xml``.

Usage:
    python scripts/generate_sitemap.py           # write site/sitemap.xml and site/robots.txt
    python scripts/generate_sitemap.py --check   # verify files are up-to-date and valid

No third-party packages required.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path
from xml.sax.saxutils import escape as xml_escape

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from sync_site import BASE, SITE_DIR, load_site_config, resolve_site_url  # noqa: E402

DATA_DIR = SITE_DIR / "data"
MANIFEST_PATH = DATA_DIR / "manifest.json"
SITEMAP_PATH = SITE_DIR / "sitemap.xml"
ROBOTS_PATH = SITE_DIR / "robots.txt"

NOINDEX_RE = re.compile(
    r'<meta\s+[^>]*name=["\']robots["\'][^>]*content=["\'][^"\']*noindex',
    re.IGNORECASE,
)


def iso_date_for(path: Path) -> str:
    """Return UTC YYYY-MM-DD modification date for a file."""
    ts = path.stat().st_mtime
    return datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d")


def is_noindex_html(path: Path) -> bool:
    """Return True when an HTML file declares robots noindex."""
    return bool(NOINDEX_RE.search(path.read_text(encoding="utf-8")))


def collect_sitemap_entries(cfg: dict) -> tuple[list[dict], list[str]]:
    """Collect canonical sitemap URL records and skipped-page notes."""
    base_url = cfg["baseUrl"]
    entries: list[dict] = []
    skipped: list[str] = []

    piece_template = SITE_DIR / "book" / "piece.html"
    piece_template_mtime = piece_template.stat().st_mtime if piece_template.is_file() else 0.0

    # Walk all static HTML files so no page is silently forgotten or mistakenly indexed.
    for html_path in sorted(SITE_DIR.rglob("*.html")):
        rel = html_path.relative_to(SITE_DIR).as_posix()
        if is_noindex_html(html_path):
            skipped.append(f"{rel} (noindex)")
            continue
        if rel == "book/piece.html":
            skipped.append(f"{rel} (template; expanded from manifest.json)")
            continue

        url_path = "/" if rel == "index.html" else f"/{rel}"
        entries.append(
            {
                "loc": resolve_site_url(base_url, url_path),
                "lastmod": iso_date_for(html_path),
                "changefreq": "weekly" if rel == "index.html" else "monthly",
                "priority": "1.0" if rel == "index.html" else "0.7",
            }
        )

    if not MANIFEST_PATH.is_file():
        raise RuntimeError(f"manifest not found: {MANIFEST_PATH}")
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))

    for item in manifest:
        slug = str(item.get("slug", "")).strip()
        if not slug:
            continue
        if item.get("status") != "ready":
            skipped.append(f"piece:{slug} (status={item.get('status')!r})")
            continue
        data_file = DATA_DIR / f"{slug}.json"
        if not data_file.is_file():
            raise RuntimeError(f"ready piece {slug!r} missing data file: {data_file}")

        latest_ts = max(data_file.stat().st_mtime, piece_template_mtime)
        lastmod = datetime.fromtimestamp(latest_ts, tz=timezone.utc).strftime("%Y-%m-%d")
        loc = resolve_site_url(
            base_url,
            f"/book/piece.html?slug={urllib.parse.quote(slug, safe='')}",
        )
        entries.append(
            {
                "loc": loc,
                "lastmod": lastmod,
                "changefreq": "monthly",
                "priority": "0.8",
            }
        )

    return entries, skipped


def render_sitemap_xml(entries: list[dict]) -> str:
    """Serialize sitemap entries into UTF-8 XML matching sitemaps.org 0.9."""
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    for entry in entries:
        lines.extend(
            [
                "  <url>",
                f"    <loc>{xml_escape(entry['loc'])}</loc>",
                f"    <lastmod>{xml_escape(entry['lastmod'])}</lastmod>",
                f"    <changefreq>{xml_escape(entry['changefreq'])}</changefreq>",
                f"    <priority>{xml_escape(entry['priority'])}</priority>",
                "  </url>",
            ]
        )
    lines.append("</urlset>")
    return "\n".join(lines) + "\n"


def render_robots_txt(cfg: dict) -> str:
    """Render site/robots.txt pointing crawlers to the canonical sitemap URL."""
    sitemap_url = resolve_site_url(cfg["baseUrl"], "/sitemap.xml")
    return f"User-agent: *\nAllow: /\n\nSitemap: {sitemap_url}\n"


def sync_sitemap_and_robots(cfg: dict | None = None, *, check_only: bool = False) -> tuple[bool, list[str]]:
    """Build or verify site/sitemap.xml and site/robots.txt.

    Returns ``(ok, notes)`` where ``ok`` is False only when ``check_only=True``
    detects missing or drifted files.
    """
    resolved_cfg = cfg or load_site_config()
    entries, skipped = collect_sitemap_entries(resolved_cfg)
    expected_xml = render_sitemap_xml(entries)
    expected_robots = render_robots_txt(resolved_cfg)

    drifted = False
    outputs = [
        (SITEMAP_PATH, expected_xml),
        (ROBOTS_PATH, expected_robots),
    ]
    for path, expected in outputs:
        rel = path.relative_to(BASE).as_posix()
        current = path.read_text(encoding="utf-8") if path.is_file() else None
        if current == expected:
            print(f"OK   {rel}")
        elif check_only:
            print(f"FAIL {rel}: missing or out of sync (run python scripts/generate_sitemap.py)")
            drifted = True
        else:
            path.write_text(expected, encoding="utf-8")
            action = "SYNC" if current is not None else "NEW "
            print(f"{action} {rel}")

    return (not drifted), skipped


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Generate site/sitemap.xml and site/robots.txt from site.json and manifest.json."
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verify site/sitemap.xml and site/robots.txt are up-to-date without modifying files.",
    )
    args = parser.parse_args()

    try:
        cfg = load_site_config()
        ok, skipped = sync_sitemap_and_robots(cfg, check_only=args.check)
    except Exception as exc:
        print(f"FAIL sitemap: {exc}")
        return 1

    for note in skipped:
        print(f"SKIP {note}")

    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
