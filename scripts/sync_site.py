#!/usr/bin/env python3
"""Sync static canonical and Open Graph / Twitter metadata from site/data/site.json.

Reads ``site/data/site.json`` (the single source of truth for ``baseUrl``,
``siteName``, and ``defaultImage``) and updates static head metadata in:
  * ``site/index.html``
  * ``site/book/piece.html``
  * ``site/book/raven.html``

Usage:
    python scripts/sync_site.py           # apply site.json to static HTML
    python scripts/sync_site.py --check   # verify static HTML matches site.json

No third-party packages required.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
SITE_DIR = BASE / "site"
SITE_CONFIG_PATH = SITE_DIR / "data" / "site.json"

META_BLOCK_RE = re.compile(
    r"<!-- site-meta:start -->.*?<!-- site-meta:end -->",
    re.DOTALL,
)
CANONICAL_LINK_RE = re.compile(r'<link\s+rel="canonical"\s+href="[^"]*">')
TITLE_RE = re.compile(r"<title>(.*?)</title>", re.DOTALL)
META_DESC_RE = re.compile(r'<meta\s+name="description"\s+content="([^"]*)">')


def normalize_base_url(base_url: str) -> str:
    return str(base_url or "").strip().rstrip("/")


def resolve_site_url(base_url: str, path_or_url: str = "/") -> str:
    raw = str(path_or_url or "/").strip()
    if raw.startswith(("http://", "https://")):
        return raw
    base = normalize_base_url(base_url)
    if not base:
        return raw
    if not raw or raw == "/":
        return f"{base}/"
    if raw.startswith("?"):
        return f"{base}/{raw}"
    clean = raw if raw.startswith("/") else f"/{raw}"
    return f"{base}{clean}"


def load_site_config() -> dict:
    if not SITE_CONFIG_PATH.is_file():
        raise RuntimeError(f"site config not found: {SITE_CONFIG_PATH}")
    cfg = json.loads(SITE_CONFIG_PATH.read_text(encoding="utf-8"))
    base_url = normalize_base_url(cfg.get("baseUrl", ""))
    if not re.match(r"^https?://[^/\s]+", base_url):
        raise RuntimeError(f"invalid baseUrl in site.json: {cfg.get('baseUrl')!r}")
    if not str(cfg.get("siteName", "")).strip():
        raise RuntimeError("missing siteName in site.json")
    default_image = str(cfg.get("defaultImage", "")).strip()
    if not default_image:
        raise RuntimeError("missing defaultImage in site.json")
    img_path = SITE_DIR / default_image.lstrip("/")
    if not img_path.is_file():
        raise RuntimeError(f"defaultImage does not exist: {img_path}")
    cfg["baseUrl"] = base_url
    return cfg


def render_meta_block(
    cfg: dict,
    *,
    path: str,
    title: str,
    description: str,
    og_type: str = "website",
) -> str:
    base_url = cfg["baseUrl"]
    canonical = resolve_site_url(base_url, path)
    image = resolve_site_url(base_url, cfg["defaultImage"])
    image_alt = cfg.get("defaultImageAlt", "")
    site_name = cfg["siteName"]
    locale = cfg.get("locale", "en_US")
    twitter_card = cfg.get("twitterCard", "summary_large_image")

    e = lambda value: html.escape(str(value), quote=True)
    lines = [
        "<!-- site-meta:start -->",
        f'<link rel="canonical" href="{e(canonical)}">',
        f'<meta property="og:type" content="{e(og_type)}">',
        f'<meta property="og:site_name" content="{e(site_name)}">',
        f'<meta property="og:locale" content="{e(locale)}">',
        f'<meta property="og:url" content="{e(canonical)}">',
        f'<meta property="og:title" content="{e(title)}">',
        f'<meta property="og:description" content="{e(description)}">',
        f'<meta property="og:image" content="{e(image)}">',
    ]
    if image_alt:
        lines.append(f'<meta property="og:image:alt" content="{e(image_alt)}">')
    lines.extend(
        [
            f'<meta name="twitter:card" content="{e(twitter_card)}">',
            f'<meta name="twitter:title" content="{e(title)}">',
            f'<meta name="twitter:description" content="{e(description)}">',
            f'<meta name="twitter:image" content="{e(image)}">',
        ]
    )
    if image_alt:
        lines.append(f'<meta name="twitter:image:alt" content="{e(image_alt)}">')
    lines.append("<!-- site-meta:end -->")
    return "\n".join(lines)


def build_expected_html(cfg: dict, target: Path, raw: str) -> str:
    rel = target.relative_to(SITE_DIR).as_posix()

    if rel == "book/raven.html":
        canonical = resolve_site_url(cfg["baseUrl"], "/book/piece.html?slug=raven")
        replacement = f'<link rel="canonical" href="{html.escape(canonical, quote=True)}">'
        updated, count = CANONICAL_LINK_RE.subn(replacement, raw, count=1)
        if count != 1:
            raise RuntimeError(f"canonical <link> not found in {rel}")
        return updated

    if rel == "index.html":
        title_match = TITLE_RE.search(raw)
        desc_match = META_DESC_RE.search(raw)
        title = html.unescape(title_match.group(1).strip()) if title_match else cfg["siteName"]
        desc = html.unescape(desc_match.group(1).strip()) if desc_match else cfg.get("description", "")
        block = render_meta_block(cfg, path="/", title=title, description=desc)
    elif rel == "book/piece.html":
        desc_match = META_DESC_RE.search(raw)
        desc = html.unescape(desc_match.group(1).strip()) if desc_match else cfg.get("description", "")
        title = f"{cfg['siteName']} — Interactive Reading Room"
        block = render_meta_block(cfg, path="/book/piece.html", title=title, description=desc)
    else:
        raise RuntimeError(f"unsupported HTML target: {rel}")

    updated, count = META_BLOCK_RE.subn(block, raw, count=1)
    if count != 1:
        raise RuntimeError(f"site-meta markers not found in {rel}")
    return updated


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Sync static canonical/OG/Twitter tags from site/data/site.json."
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verify static HTML files match site/data/site.json without modifying them.",
    )
    args = parser.parse_args()

    try:
        cfg = load_site_config()
    except Exception as exc:
        print(f"FAIL site.json: {exc}")
        return 1

    targets = [
        SITE_DIR / "index.html",
        SITE_DIR / "book" / "piece.html",
        SITE_DIR / "book" / "raven.html",
    ]

    drifted = 0
    for path in targets:
        raw = path.read_text(encoding="utf-8")
        expected = build_expected_html(cfg, path, raw)
        rel = path.relative_to(BASE).as_posix()
        if raw == expected:
            print(f"OK   {rel}")
        elif args.check:
            print(f"FAIL {rel}: out of sync with site/data/site.json (run python scripts/sync_site.py)")
            drifted += 1
        else:
            path.write_text(expected, encoding="utf-8")
            print(f"SYNC {rel}")

    script_dir = str(Path(__file__).resolve().parent)
    if script_dir not in sys.path:
        sys.path.insert(0, script_dir)
    from generate_sitemap import sync_sitemap_and_robots

    sitemap_ok, _ = sync_sitemap_and_robots(cfg, check_only=args.check)
    if not sitemap_ok:
        drifted += 1

    return 1 if drifted else 0


if __name__ == "__main__":
    sys.exit(main())
