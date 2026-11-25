#!/usr/bin/env python3
"""Generate per-piece 1200x630 Open Graph / Twitter share cards.

Creates ``site/assets/og/{slug}.png`` for every ``ready`` entry in
``site/data/manifest.json`` and records ``"ogImage": "/assets/og/{slug}.png"``
in each ``site/data/{slug}.json`` so edge middleware and client hydration
resolve the piece-specific image automatically.

Usage:
    python scripts/generate_og_images.py           # render cards + update piece JSONs
    python scripts/generate_og_images.py --check   # verify all ready pieces have cards

Requires Pillow (PIL).
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

BASE = Path(__file__).resolve().parent.parent
SITE_DIR = BASE / "site"
DATA_DIR = SITE_DIR / "data"
MANIFEST_PATH = DATA_DIR / "manifest.json"
OG_DIR = SITE_DIR / "assets" / "og"

W, H = 1200, 630

# Classic Byte palette (Broadsheet by day + Midnight Library by night)
NEWSPRINT = "#fbf9f5"
PARCHMENT = "#f5f0e5"
SALMON = "#fae3d9"
CRIMSON = "#df2029"
INK = "#12100e"
INK_LIGHT = "#5a4232"
TERRACOTTA = "#9a3b2a"
DUST = "#d4c7b5"
MAHOGANY = "#1a1612"
GOLD = "#d4a64a"
CREAM = "#e8dcc8"

FONTS = Path(r"C:\Windows\Fonts")


def load_font(name: str, size: int) -> ImageFont.FreeTypeFont:
    path = FONTS / name
    if not path.is_file():
        return ImageFont.load_default()
    return ImageFont.truetype(str(path), size)


def wrap_lines(
    draw: ImageDraw.ImageDraw,
    text: str,
    font: ImageFont.FreeTypeFont,
    max_width: int,
    max_lines: int = 2,
) -> list[str]:
    words = text.split()
    if not words:
        return []
    lines: list[str] = []
    current = words[0]
    for word in words[1:]:
        candidate = f"{current} {word}"
        if draw.textlength(candidate, font=font) <= max_width:
            current = candidate
        else:
            lines.append(current)
            current = word
            if len(lines) == max_lines - 1:
                break
    lines.append(current)

    # Append remaining words into last line if truncated
    used = sum(len(line.split()) for line in lines)
    if used < len(words):
        tail = " ".join(words[used:])
        last = f"{lines[-1]} {tail}".strip()
        while draw.textlength(last + "…", font=font) > max_width and " " in last:
            last = last.rsplit(" ", 1)[0]
        lines[-1] = last.rstrip(" ,;:-") + "…"
    return lines


def format_pd_label(pd: dict | None) -> str:
    jurisdiction = str((pd or {}).get("jurisdiction", "")).strip()
    if not jurisdiction or jurisdiction.lower() == "worldwide":
        return "Public domain"
    return f"Public domain ({jurisdiction})"


def pick_excerpt(piece: dict) -> str:
    first_line = str(piece.get("first_line", "")).strip()
    if first_line:
        return first_line
    quotes = piece.get("quotes") or []
    if quotes:
        return str(quotes[0].get("text", "")).strip()
    return ""


def render_piece_card(piece: dict, out_path: Path) -> None:
    img = Image.new("RGB", (W, H), NEWSPRINT)
    draw = ImageDraw.Draw(img)

    font_header = load_font("segoeuib.ttf", 17)
    font_badge = load_font("georgiab.ttf", 22)
    font_sub = load_font("georgiai.ttf", 28)
    font_quote = load_font("georgiai.ttf", 27)
    font_footer = load_font("georgia.ttf", 21)
    font_footer_gold = load_font("segoeuib.ttf", 16)

    # Outer double-rule broadsheet border
    draw.rectangle([20, 20, W - 20, H - 20], outline=DUST, width=2)
    draw.rectangle([28, 28, W - 28, H - 28], outline="#e7dfd2", width=1)

    # Top salmon broadsheet ribbon
    draw.rectangle([29, 29, W - 29, 92], fill=SALMON)
    draw.line([(29, 92), (W - 29, 92)], fill=CRIMSON, width=3)

    # Mini [CB] badge + masthead label on top-left
    bx, by, bsize = 56, 40, 40
    draw.rounded_rectangle([bx, by, bx + bsize, by + bsize], radius=4, fill=CRIMSON)
    cb_box = draw.textbbox((0, 0), "CB", font=font_badge)
    draw.text(
        (
            bx + (bsize - (cb_box[2] - cb_box[0])) / 2 - cb_box[0],
            by + (bsize - (cb_box[3] - cb_box[1])) / 2 - cb_box[1],
        ),
        "CB",
        fill="#ffffff",
        font=font_badge,
    )
    draw.text((bx + bsize + 14, 50), "THE CLASSIC BYTE", fill=INK, font=font_header)

    # Form / era / year tag on top-right
    form = str(piece.get("form") or piece.get("type") or "Classic").upper()
    year = str(piece.get("year") or "").strip()
    meta_top = f"{form}   •   {year}" if year else form
    mw = draw.textlength(meta_top, font=font_header)
    draw.text((W - 56 - mw, 50), meta_top, fill=INK_LIGHT, font=font_header)

    # Title (auto-scale so long titles fit cleanly in 1-2 lines)
    title = str(piece.get("title", "")).strip()
    title_size = 62
    title_font = load_font("georgiab.ttf", title_size)
    title_lines = wrap_lines(draw, title, title_font, max_width=W - 140, max_lines=2)
    if len(title_lines) > 1:
        title_size = 50
        title_font = load_font("georgiab.ttf", title_size)
        title_lines = wrap_lines(draw, title, title_font, max_width=W - 140, max_lines=2)

    y = 128 if len(title_lines) == 1 else 118
    for line in title_lines:
        draw.text((64, y), line, fill=INK, font=title_font)
        y += int(title_size * 1.18)

    # Author + Era subtitle
    author = str(piece.get("author", "")).strip()
    era = str(piece.get("era", "")).strip()
    sub_text = f"by {author}  ·  {era}" if era else f"by {author}"
    y += 6
    draw.text((64, y), sub_text, fill=TERRACOTTA, font=font_sub)

    # Pull-quote card
    quote_text = pick_excerpt(piece)
    box_top = max(y + 54, 290)
    box_bottom = 492
    draw.rounded_rectangle(
        [64, box_top, W - 64, box_bottom],
        radius=8,
        fill=PARCHMENT,
        outline=DUST,
        width=1,
    )
    draw.rectangle([64, box_top, 71, box_bottom], fill=CRIMSON)

    if quote_text:
        q_lines = wrap_lines(draw, f"“{quote_text}”", font_quote, max_width=W - 190, max_lines=3)
        line_h = 38
        block_h = len(q_lines) * line_h
        qy = box_top + max(24, (box_bottom - box_top - block_h) // 2)
        for q_line in q_lines:
            draw.text((96, qy), q_line, fill=INK_LIGHT, font=font_quote)
            qy += line_h

    # Midnight Library mahogany footer band
    band_top = 524
    draw.rectangle([29, band_top, W - 29, H - 29], fill=MAHOGANY)
    draw.line([(29, band_top), (W - 29, band_top)], fill=GOLD, width=3)

    pd_label = format_pd_label(piece.get("pd"))
    right_label = "QUOTE VAULT  ·  READING ROOM  ·  WORD CLOUD"

    draw.text((64, band_top + 25), pd_label, fill=CREAM, font=font_footer)
    rw = draw.textlength(right_label, font=font_footer_gold)
    draw.text((W - 64 - rw, band_top + 28), right_label, fill=GOLD, font=font_footer_gold)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path, format="PNG", optimize=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate per-piece OG/Twitter PNG cards.")
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verify every ready piece has an OG card and ogImage field without writing.",
    )
    args = parser.parse_args()

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    problems = 0

    for item in manifest:
        if item.get("status") != "ready":
            continue
        slug = item["slug"]
        json_path = DATA_DIR / f"{slug}.json"
        piece = json.loads(json_path.read_text(encoding="utf-8"))
        og_rel = f"/assets/og/{slug}.png"
        og_path = OG_DIR / f"{slug}.png"

        if args.check:
            if not og_path.is_file():
                print(f"FAIL {slug}: missing OG image ({og_path.relative_to(BASE)})")
                problems += 1
            elif piece.get("ogImage") != og_rel:
                print(f"FAIL {slug}: ogImage={piece.get('ogImage')!r}, expected {og_rel!r}")
                problems += 1
            else:
                print(f"OK   {slug:<22} {og_rel}")
            continue

        render_piece_card(piece, og_path)
        if piece.get("ogImage") != og_rel:
            piece["ogImage"] = og_rel
            json_path.write_text(
                json.dumps(piece, indent=2, ensure_ascii=False) + "\n",
                encoding="utf-8",
            )
        print(f"GEN  {slug:<22} {og_path.relative_to(BASE)} ({og_path.stat().st_size} bytes)")

    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
