#!/usr/bin/env python3
"""Classic Byte extraction pipeline (v0.2).

Builds standardized piece files in ``site/data/{slug}.json`` and keeps
``site/data/manifest.json`` in sync.

Sources
-------
* Project Gutenberg plain text, tried against multiple mirrors
  (``www.gutenberg.org`` is frequently in maintenance; the pglaf mirror is the
  fallback). Older Gutenberg files are CP1252, not UTF-8, so decoding falls
  back cleanly.
* Wikisource's API, for texts that are not on a reachable Gutenberg mirror.
  The Page: namespace is used where a first-edition scan exists.

Design notes
------------
* One registry (``PIECES``) holds the editorial metadata and the exact source
  locator for every piece. Curated quotes come from the Notion Poetry Database
  (favorite lines) plus well-known lines; the script locates each one in the
  extracted poem and records its line number.
* Extracted text is normalized: curly quotes to ASCII, Gutenberg ``_italics_``
  removed, ``--`` to em dash, stanza breaks preserved as blank lines.
* The script does not invent metadata. Where a fact is not sourced, it is left
  out rather than guessed.

Usage
-----
    python scripts/extract.py --all
    python scripts/extract.py --slug road-not-taken sonnet-18
    python scripts/extract.py --list
    python scripts/extract.py --check
    python scripts/extract.py --search "raven poe"     # Gutendex candidates only

No third-party packages required.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

try:  # Windows consoles are not always UTF-8; never crash on a fancy dash.
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:  # pragma: no cover
    pass

BASE = Path(__file__).resolve().parent.parent
SITE_DIR = BASE / "site"
DATA_DIR = SITE_DIR / "data"
MANIFEST_PATH = DATA_DIR / "manifest.json"
SITE_CONFIG_PATH = DATA_DIR / "site.json"

GUTENDEX = "https://gutendex.com"
GUTENBERG_MIRRORS = (
    "https://gutenberg.pglaf.org",
    "https://www.gutenberg.org",
)
WIKISOURCE_API = "https://en.wikisource.org/w/api.php"
UA = {"User-Agent": "classic-byte/0.2 (+https://classicbyte.dev)"}


# --------------------------------------------------------------------------- #
# HTTP + text hygiene
# --------------------------------------------------------------------------- #

def fetch_bytes(url: str, timeout: int = 45, retries: int = 2) -> bytes:
    """Fetch a URL with a small retry budget and a descriptive final error."""
    last_error: Exception | None = None
    for attempt in range(retries + 1):
        try:
            request = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read()
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_error = exc
            if attempt < retries:
                time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"fetch failed: {url} ({last_error})")


def decode_text(raw: bytes) -> str:
    """Decode Gutenberg/Wikisource bytes without guessing wrong."""
    for encoding in ("utf-8-sig", "utf-8", "cp1252"):
        try:
            return raw.decode(encoding)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")


CHAR_MAP = str.maketrans(
    {
        "\u00a0": " ",   # non-breaking space
        "\u2018": "'",   # left single quote
        "\u2019": "'",   # right single quote / apostrophe
        "\u201a": "'",
        "\u201b": "'",
        "\u201c": '"',   # left double quote
        "\u201d": '"',   # right double quote
        "\u201e": '"',
        "\u2026": "...",  # ellipsis
        "\u00ad": "",    # soft hyphen
        "\ufeff": "",    # BOM
    }
)

START_RE = re.compile(
    r"\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*", re.I
)
END_RE = re.compile(
    r"\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*", re.I
)


def strip_license(text: str) -> str:
    """Remove the Project Gutenberg header and license footer."""
    start = START_RE.search(text)
    if start:
        text = text[start.end():]
    end = END_RE.search(text)
    if end:
        text = text[: end.start()]
    return text


def clean_text(text: str) -> str:
    """Normalize line endings, quotes, Gutenberg italics, and blank runs."""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = text.translate(CHAR_MAP)
    text = text.replace("_", "")       # Gutenberg italics markers
    text = text.replace("--", "—")     # typewriter em dashes
    text = "\n".join(line.strip() for line in text.split("\n"))
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def stanza_stats(text: str) -> tuple[int, int]:
    """Return (non-empty line count, stanza count)."""
    stanzas = [s for s in re.split(r"\n{2,}", text.strip()) if s.strip()]
    lines = sum(1 for line in text.split("\n") if line.strip())
    return lines, len(stanzas)


# --------------------------------------------------------------------------- #
# Gutenberg extraction
# --------------------------------------------------------------------------- #

def fetch_gutenberg(gid: int) -> tuple[str, str]:
    """Fetch and clean a Gutenberg book. Returns (text, source_url)."""
    failures: list[str] = []
    for mirror in GUTENBERG_MIRRORS:
        url = f"{mirror}/cache/epub/{gid}/pg{gid}.txt"
        try:
            raw = fetch_bytes(url, timeout=60, retries=1)
            text = clean_text(strip_license(decode_text(raw)))
            if len(text) < 500:
                raise RuntimeError("text suspiciously short after license strip")
            return text, url
        except Exception as exc:  # try the next mirror
            failures.append(f"{url}: {exc}")
    raise RuntimeError("all Gutenberg mirrors failed:\n  " + "\n  ".join(failures))


def slice_from_anchor(
    text: str,
    anchor: str,
    max_lines: int,
    end_marker: str | None = None,
) -> str:
    """Slice a poem starting at ``anchor``, keeping blank lines between stanzas.

    ``max_lines`` bounds the number of non-empty lines so a missing end marker
    cannot swallow the rest of the book.
    """
    index = text.find(anchor)
    if index < 0:
        raise RuntimeError(f"anchor not found: {anchor!r}")

    segment = text[index:]
    if end_marker:
        end = segment.find(end_marker, len(anchor))
        if end > 0:
            segment = segment[:end]

    out: list[str] = []
    count = 0
    for line in segment.split("\n"):
        if line.strip():
            if count >= max_lines:
                break
            out.append(line.strip())
            count += 1
        elif out and out[-1] != "":
            out.append("")

    while out and out[-1] == "":
        out.pop()

    if count < max_lines:
        print(f"  warning: expected {max_lines} lines, found {count}")
    return "\n".join(out)


# --------------------------------------------------------------------------- #
# Wikisource extraction
# --------------------------------------------------------------------------- #

def fetch_wikisource_wikitext(page: str) -> str:
    params = {
        "action": "parse",
        "prop": "wikitext",
        "format": "json",
        "formatversion": "2",
        "page": page,
    }
    url = WIKISOURCE_API + "?" + urllib.parse.urlencode(params)
    payload = json.loads(decode_text(fetch_bytes(url)))
    if "error" in payload:
        raise RuntimeError(payload["error"].get("info", "unknown Wikisource error"))
    return payload["parse"]["wikitext"]


TEMPLATE_RE = re.compile(r"\{\{([^{}]*)\}\}")


def resolve_templates(text: str) -> str:
    """Resolve the small set of Wikisource formatting templates used by poems.

    Innermost templates are expanded first, so ``{{uc|{{li|W}}hose}}`` becomes
    ``Whose``. Unknown templates fall back to their final argument, which is
    the visible text in every case we use.
    """
    while True:
        match = TEMPLATE_RE.search(text)
        if not match:
            return text
        parts = match.group(1).split("|")
        name = parts[0].strip().lower()
        args = [part.strip() for part in parts[1:]]
        if name in {"uc", "uppercase"}:
            # Wikisource uses {{uc|{{li|W}}hose}} for a drop cap: only the
            # initial should be uppercased, not the rest of the word.
            value = args[-1] if args else ""
            value = value[:1].upper() + value[1:]
        elif name in {"lc", "lowercase"}:
            value = args[-1].lower() if args else ""
        elif name in {"sp"}:
            value = "".join(args)
        elif name in {"nop", "dhr", "rule", "block center/s", "block center/e", "gap", "pline", "anchor"}:
            value = ""
        else:  # li, sc, c, center, block center, and harmless unknowns
            value = args[-1] if args else ""
        text = text[: match.start()] + value + text[match.end():]


def poem_from_ppoem(wikitext: str) -> str:
    """Extract a ``{{ppoem|...}}`` poem body (used on validated Page: scans).

    Named layout parameters (``start=``, ``end=``, ``align=``, ...) are dropped
    and the remaining poem text is kept verbatim, including blank lines between
    stanzas.
    """
    match = re.search(r"\{\{ppoem\s*\|(.*?)\}\}", wikitext, flags=re.S | re.I)
    if not match:
        raise RuntimeError("no {{ppoem}} body found on Wikisource page")
    body = match.group(1)
    body = re.sub(r"<noinclude>.*?</noinclude>", "", body, flags=re.S | re.I)
    body = re.sub(r"<ref\b[^>]*>.*?</ref>", "", body, flags=re.S | re.I)
    chunks = [
        chunk
        for chunk in body.split("|")
        if not re.match(r"^\s*[A-Za-z_][\w-]*\s*=", chunk)
    ]
    body = "|".join(chunks)
    body = resolve_templates(body)
    body = re.sub(r"<br\s*/?>[ \t]*\r?\n", "\n", body, flags=re.I)
    body = re.sub(r"<br\s*/?>", "\n", body, flags=re.I)
    body = re.sub(r"<[^>]+>", "", body)
    return clean_text(html.unescape(body))


def poem_from_wikitext(
    wikitext: str,
    *,
    strip_stanza_labels: bool = False,
    trim: bool = True,
) -> str:
    match = re.search(r"<poem>(.*?)</poem>", wikitext, flags=re.S | re.I)
    if not match:
        match = re.search(
            r"\{\{block center/s\}\}(.*?)\{\{block center/e\}\}",
            wikitext,
            flags=re.S | re.I,
        )
    if not match:
        if re.search(r"\{\{ppoem\s*\|", wikitext, flags=re.I):
            return poem_from_ppoem(wikitext)
        raise RuntimeError("no <poem> or block-center body found on Wikisource page")
    body = match.group(1)
    body = re.sub(r"<noinclude>.*?</noinclude>", "", body, flags=re.S | re.I)
    body = re.sub(r"<ref\b[^>]*>.*?</ref>", "", body, flags=re.S | re.I)
    has_leading_label = False
    if strip_stanza_labels:
        has_leading_label = bool(re.match(r"^\s*\{\{c\|(?:[IVX]+|\d+)\.\}\}", body))
        body = re.sub(r"\{\{c\|(?:[IVX]+|\d+)\.\}\}", "\n\n", body)
    body = resolve_templates(body)
    body = re.sub(r"<br\s*/?>[ \t]*\r?\n", "\n", body, flags=re.I)
    body = re.sub(r"<br\s*/?>", "\n", body, flags=re.I)
    body = re.sub(r"<[^>]+>", "", body)
    cleaned = clean_text(html.unescape(body))
    if not trim and has_leading_label:
        return "\n" + cleaned
    return cleaned


def apply_pairs(text: str, pairs: list[tuple[str, str]]) -> str:
    for old, new in pairs:
        text = text.replace(old, new)
    return text


# --------------------------------------------------------------------------- #
# Quotes
# --------------------------------------------------------------------------- #

def norm_for_match(value: str) -> str:
    value = value.lower().replace("\u2019", "'")
    value = re.sub(r"[^a-z0-9'\n ]+", " ", value)
    value = re.sub(r"[ \t]+", " ", value)
    value = re.sub(r" *\n *", "\n", value)
    return value.strip()


def norm_line(value: str) -> str:
    value = value.lower().replace("\u2019", "'")
    value = re.sub(r"[^a-z0-9' ]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def find_line_number(poem: str, display: str) -> int | None:
    """Locate a curated quote (``/`` separates lines) by whole-line sequence.

    Line numbers count non-empty lines only, matching the reading room's
    numbering. Comparing whole lines (not substrings) avoids false positives
    such as ``"pictures be"`` matching inside ``"pictures bee"``.
    """
    lines = [norm_line(line) for line in poem.split("\n") if line.strip()]
    quote_lines = [norm_line(part) for part in display.split(" / ")]
    if not quote_lines or any(not part for part in quote_lines):
        return None
    for index in range(len(lines) - len(quote_lines) + 1):
        if lines[index:index + len(quote_lines)] == quote_lines:
            return index + 1
    return None


def build_quotes(config: dict, poem: str) -> list[dict]:
    quotes: list[dict] = []
    seen: set[str] = set()
    for display in config["quotes"]:
        key = norm_for_match(display)
        if key in seen:
            continue
        seen.add(key)
        line = find_line_number(poem, display)
        if line is None:
            print(f"  warning: quote not found in text: {display[:70]!r}")
        quotes.append(
            {
                "text": display,
                "line": line,
                "author": config["author"],
                "title": config["title"],
            }
        )
    return quotes


# --------------------------------------------------------------------------- #
# Piece registry
# --------------------------------------------------------------------------- #

PIECES: dict[str, dict] = {
    "raven": {
        "title": "The Raven",
        "author": "Edgar Allan Poe",
        "year": 1845,
        "type": "poem",
        "tags": ["poem", "1845", "poe", "gothic", "nevermore", "melancholy", "raven"],
        "manifest_tags": ["poem", "poe", "gothic", "nevermore"],
        "form": "Narrative poem",
        "meter": "Trochaic octameter",
        "era": "Romanticism / Gothic",
        "themes": ["Grief", "Loss", "The Supernatural", "Memory"],
        "first_line": "Once upon a midnight dreary, while I pondered, weak and weary,",
        "remark": (
            "A Gothic narrative of grief and obsession: a grieving scholar is visited by "
            "a raven whose single word, “Nevermore,” turns every question into a verdict. "
            "Famous for its musical trochaic rhythm, its refrain, and its descent from "
            "melancholy into despair."
        ),
        "remark_source": "Classic Byte editorial note",
        "jurisdiction": "Worldwide",
        "pd_note": (
            "First published in the New-York Evening Mirror (29 January 1845) and in "
            "The Raven and Other Poems (1845). Public domain worldwide (Poe died 1849). "
            "Text from Project Gutenberg #1065."
        ),
        "source": {
            "kind": "gutenberg",
            "gid": 1065,
            "anchor": "Once upon a midnight dreary,",
            "max_lines": 108,
        },
        "quotes": [
            "Once upon a midnight dreary, while I pondered, weak and weary,",
            "While I nodded, nearly napping, suddenly there came a tapping,",
            "\"'Tis some visiter,\" I muttered, \"tapping at my chamber door— / Only this and nothing more.\"",
            "Deep into that darkness peering, long I stood there wondering, fearing,",
            "But the silence was unbroken, and the stillness gave no token,",
            "Open here I flung the shutter, when, with many a flirt and flutter,",
            "In there stepped a stately Raven of the saintly days of yore.",
            "Ghastly grim and ancient Raven wandering from the Nightly shore—",
            "Quoth the Raven, \"Nevermore.\"",
            "Take thy beak from out my heart, and take thy form from off my door!",
            "And the Raven, never flitting, still is sitting, still is sitting",
            "And my soul from out that shadow that lies floating on the floor / Shall be lifted—nevermore!",
        ],
    },
    "road-not-taken": {
        "title": "The Road Not Taken",
        "author": "Robert Frost",
        "year": 1916,
        "type": "poem",
        "tags": ["poem", "1916", "frost", "choice", "narrative", "modernism", "journey"],
        "manifest_tags": ["poem", "frost", "choice", "narrative", "modernism"],
        "form": "Lyric",
        "meter": "Iambic tetrameter",
        "era": "Modernism",
        "themes": ["Choice", "Narrative"],
        "first_line": "Two roads diverged in a yellow wood,",
        "remark": (
            "Examines choice and the stories people tell afterward. Suggests paths often "
            "look different yet are truly alike, so meaning is constructed later. "
            "Encourages reflection on narrative rather than heroism. Known for ironic "
            "misreadings that celebrate nonconformity."
        ),
        "remark_source": "Notion — Poetry Database",
        "jurisdiction": "US, India",
        "pd_note": (
            "Published in Mountain Interval (1916). Public domain in the US "
            "(pre-1929) and India (Frost died 1963; life + 60). Still protected in "
            "life + 70 jurisdictions until 2034."
        ),
        "source": {
            "kind": "gutenberg",
            "gid": 29345,
            "anchor": "Two roads diverged in a yellow wood,",
            "end": "CHRISTMAS TREES",
            "max_lines": 20,
        },
        "quotes": [
            "Two roads diverged in a yellow wood,",
            "And sorry I could not travel both",
            "And be one traveler, long I stood",
            "Then took the other, as just as fair,",
            "Because it was grassy and wanted wear;",
            "And both that morning equally lay / In leaves no step had trodden black.",
            "Oh, I kept the first for another day!",
            "Yet knowing how way leads on to way,",
            "I shall be telling this with a sigh",
            "I took the one less traveled by, / And that has made all the difference.",
        ],
    },
    "stopping-by-woods": {
        "title": "Stopping by Woods on a Snowy Evening",
        "author": "Robert Frost",
        "year": 1923,
        "type": "poem",
        "tags": ["poem", "1923", "frost", "nature", "duty", "winter", "modernism"],
        "manifest_tags": ["poem", "frost", "nature", "duty", "modernism"],
        "form": "Lyric",
        "meter": "Iambic tetrameter",
        "era": "Modernism",
        "themes": ["Life's Journey", "Nature", "Memory"],
        "first_line": "Whose woods these are I think I know.",
        "remark": (
            "Explores the pull between rest and responsibility during a winter pause. "
            "Presents duty as the anchor that keeps life moving forward. Hints at "
            "mortality through the allure of dark, peaceful woods. Famous for the "
            "repeating final line and meditative cadence."
        ),
        "remark_source": "Notion — Poetry Database",
        "jurisdiction": "US, India",
        "pd_note": (
            "First published in New Hampshire (1923); transcribed from the first-edition "
            "scan on Wikisource (printed p. 87). Public domain in the US and India; "
            "still protected in life + 70 jurisdictions until 2034."
        ),
        "source": {
            "kind": "wikisource",
            "page": "Page:New Hampshire (Frost, 1923).djvu/101",
            "url": "https://en.wikisource.org/wiki/Page:New_Hampshire_(Frost,_1923).djvu/101",
        },
        "quotes": [
            "Whose woods these are I think I know.",
            "His house is in the village though;",
            "He will not see me stopping here / To watch his woods fill up with snow.",
            "My little horse must think it queer / To stop without a farmhouse near",
            "Between the woods and frozen lake / The darkest evening of the year.",
            "He gives his harness bells a shake / To ask if there is some mistake.",
            "The only other sound's the sweep / Of easy wind and downy flake.",
            "The woods are lovely, dark and deep.",
            "But I have promises to keep, / And miles to go before I sleep.",
        ],
    },
    "sonnet-18": {
        "title": "Sonnet 18",
        "author": "William Shakespeare",
        "year": 1609,
        "type": "poem",
        "tags": ["poem", "1609", "shakespeare", "sonnet", "love", "time", "art", "renaissance"],
        "manifest_tags": ["poem", "shakespeare", "sonnet", "love", "time", "renaissance"],
        "form": "Shakespearean sonnet",
        "meter": "Iambic pentameter",
        "era": "Renaissance",
        "themes": ["Love", "Beauty", "Time", "Immortality", "Art"],
        "first_line": "Shall I compare thee to a summer's day?",
        "remark": (
            "Contrasts fleeting natural beauty with a steadier human ideal. Claims poetry "
            "preserves the beloved beyond time and decay. Frames art as a vessel of memory "
            "and value. Among the best-known sonnets, noted for its confident closing couplet."
        ),
        "remark_source": "Notion — Poetry Database",
        "jurisdiction": "Worldwide",
        "pd_note": "First published in Shake-speares Sonnets (1609). Public domain worldwide.",
        "source": {
            "kind": "gutenberg",
            "gid": 1041,
            "anchor": "Shall I compare thee to a summer's day?",
            "max_lines": 14,
        },
        "quotes": [
            "Shall I compare thee to a summer's day?",
            "Thou art more lovely and more temperate:",
            "Rough winds do shake the darling buds of May,",
            "And summer's lease hath all too short a date:",
            "Sometime too hot the eye of heaven shines,",
            "And often is his gold complexion dimm'd,",
            "But thy eternal summer shall not fade,",
            "Nor shall death brag thou wander'st in his shade,",
            "So long as men can breathe, or eyes can see,",
            "So long lives this, and this gives life to thee.",
        ],
    },
    "death-be-not-proud": {
        "title": "Death Be Not Proud",
        "author": "John Donne",
        "year": 1633,
        "type": "poem",
        "tags": ["poem", "1633", "donne", "sonnet", "death", "faith", "metaphysical"],
        "manifest_tags": ["poem", "donne", "sonnet", "death", "faith", "metaphysical"],
        "form": "Holy Sonnet",
        "meter": "Iambic pentameter",
        "era": "Metaphysical",
        "themes": ["Death", "Faith", "Immortality"],
        "first_line": "Death, be not proud, though some have called thee",
        "remark": (
            "A direct apostrophe to Death that strips it of its terror: death is a slave "
            "to fate, chance, kings, and desperate men, and will itself die when the soul "
            "wakes eternally. One of the Holy Sonnets (Holy Sonnet X), first printed in 1633."
        ),
        "remark_source": "Classic Byte editorial note",
        "jurisdiction": "Worldwide",
        "pd_note": (
            "Holy Sonnet X, first printed in Songs and Sonnets (1633), posthumously. "
            "Spelling lightly modernized from the Wikisource transcription of the 1633 "
            "text; punctuation minimally normalized. Public domain worldwide."
        ),
        "source": {
            "kind": "wikisource",
            "page": "Holy Sonnets/Holy Sonnet 10",
            "url": "https://en.wikisource.org/wiki/Holy_Sonnets/Holy_Sonnet_10",
            "replacements": [
                ("callèd", "called"),
                ("dreadfull", "dreadful"),
                ("poore death", "poor Death"),
                ("For, those, whom thou think'st, thou dost overthrow,",
                 "For those whom thou think'st thou dost overthrow,"),
                ("soules deliverie", "soul's delivery"),
                ("pictures bee,", "pictures be,"),
                ("doe goe", "do go"),
                ("poyson, warre, and sicknesse", "poison, war, and sickness"),
                ("poppie, or charmes", "poppy, or charms"),
                ("sleepe", "sleep"),
                ("stroake", "stroke"),
                ("wee wake", "we wake"),
                ("Death be not proud,", "Death, be not proud,"),
                ("for, thou art not so,", "for thou art not so;"),
                ("no more, death, thou", "no more; Death, thou"),
            ],
        },
        "quotes": [
            "Death, be not proud, though some have called thee / Mighty and dreadful, for thou art not so;",
            "For those whom thou think'st thou dost overthrow / Die not, poor Death, nor yet canst thou kill me.",
            "From rest and sleep, which but thy pictures be, / Much pleasure; then from thee much more must flow,",
            "And soonest our best men with thee do go, / Rest of their bones, and soul's delivery.",
            "Thou art slave to Fate, Chance, kings, and desperate men,",
            "And dost with poison, war, and sickness dwell,",
            "And poppy, or charms can make us sleep as well, / And better than thy stroke; why swell'st thou then;",
            "One short sleep past, we wake eternally / And death shall be no more; Death, thou shalt die.",
        ],
    },
    "sonnet-27": {
        "title": "Sonnet 27",
        "author": "William Shakespeare",
        "year": 1609,
        "type": "poem",
        "tags": ["poem", "1609", "shakespeare", "sonnet", "love", "solitude", "time", "renaissance"],
        "manifest_tags": ["poem", "shakespeare", "sonnet", "love", "solitude", "renaissance"],
        "form": "Shakespearean sonnet",
        "meter": "Iambic pentameter",
        "era": "Renaissance",
        "themes": ["Love", "Solitude", "Time"],
        "first_line": "Weary with toil, I haste me to my bed,",
        "remark": (
            "A meditation on restless love and sleepless nights. Explores the physical "
            "exhaustion of day versus the mental journeying of night. The beloved's "
            "image transforms darkness into beauty, like a jewel in night."
        ),
        "remark_source": "Notion — Poetry Database",
        "jurisdiction": "Worldwide",
        "pd_note": (
            "First published in Shake-speares Sonnets (1609). Text from Project "
            "Gutenberg #1041 (line 2 'respose' corrected to 'repose'). Public domain worldwide."
        ),
        "source": {
            "kind": "gutenberg",
            "gid": 1041,
            "anchor": "Weary with toil, I haste me to my bed,",
            "max_lines": 14,
            "replacements": [("The dear respose", "The dear repose")],
        },
        "quotes": [
            "Weary with toil, I haste me to my bed, / The dear repose for limbs with travel tir'd;",
            "But then begins a journey in my head / To work my mind, when body's work's expired:",
            "For then my thoughts, from far where I abide, / Intend a zealous pilgrimage to thee,",
            "And keep my drooping eyelids open wide, / Looking on darkness which the blind do see:",
            "Save that my soul's imaginary sight / Presents thy shadow to my sightless view,",
            "Which, like a jewel hung in ghastly night, / Makes black night beauteous, and her old face new.",
            "Lo! thus, by day my limbs, by night my mind, / For thee, and for myself, no quiet find.",
        ],
    },
    "sonnet-116": {
        "title": "Sonnet 116",
        "author": "William Shakespeare",
        "year": 1609,
        "type": "poem",
        "tags": ["poem", "1609", "shakespeare", "sonnet", "love", "time", "mortality", "renaissance"],
        "manifest_tags": ["poem", "shakespeare", "sonnet", "love", "time", "renaissance"],
        "form": "Shakespearean sonnet",
        "meter": "Iambic pentameter",
        "era": "Renaissance",
        "themes": ["Love", "Time", "Mortality"],
        "first_line": "Let me not to the marriage of true minds",
        "remark": (
            "A concise definition of ideal love as constant, unfaltering union. It holds "
            "that true love guides beyond circumstance and time, fixed like a lighthouse "
            "and the North Star. First printed in the 1609 Quarto, likely written in the 1590s."
        ),
        "remark_source": "Notion — Poetry Database",
        "jurisdiction": "Worldwide",
        "pd_note": "First published in Shake-speares Sonnets (1609). Text from Project Gutenberg #1041. Public domain worldwide.",
        "source": {
            "kind": "gutenberg",
            "gid": 1041,
            "anchor": "Let me not to the marriage of true minds",
            "max_lines": 14,
        },
        "quotes": [
            "Let me not to the marriage of true minds / Admit impediments. Love is not love",
            "Which alters when it alteration finds, / Or bends with the remover to remove:",
            "O, no! it is an ever-fixed mark, / That looks on tempests and is never shaken;",
            "It is the star to every wandering bark, / Whose worth's unknown, although his height be taken.",
            "Love's not Time's fool, though rosy lips and cheeks / Within his bending sickle's compass come;",
            "Love alters not with his brief hours and weeks, / But bears it out even to the edge of doom.",
            "If this be error and upon me prov'd, / I never writ, nor no man ever lov'd.",
        ],
    },
    "sonnet-127": {
        "title": "Sonnet 127",
        "author": "William Shakespeare",
        "year": 1609,
        "type": "poem",
        "tags": ["poem", "1609", "shakespeare", "sonnet", "beauty", "nature", "art", "renaissance"],
        "manifest_tags": ["poem", "shakespeare", "sonnet", "beauty", "renaissance"],
        "form": "Shakespearean sonnet",
        "meter": "Iambic pentameter",
        "era": "Renaissance",
        "themes": ["Beauty", "Nature", "Art"],
        "first_line": "In the old age black was not counted fair,",
        "remark": (
            "Opens the Dark Lady sequence by inverting Renaissance ideals of beauty: "
            "in an age when artifice imitates nature, natural dark beauty becomes "
            "beauty's rightful heir and mourns false ornament."
        ),
        "remark_source": "Classic Byte editorial note",
        "jurisdiction": "Worldwide",
        "pd_note": "First published in Shake-speares Sonnets (1609). Text from Project Gutenberg #1041. Public domain worldwide.",
        "source": {
            "kind": "gutenberg",
            "gid": 1041,
            "anchor": "In the old age black was not counted fair,",
            "max_lines": 14,
        },
        "quotes": [
            "In the old age black was not counted fair, / Or if it were, it bore not beauty's name;",
            "But now is black beauty's successive heir, / And beauty slander'd with a bastard shame:",
            "For since each hand hath put on Nature's power, / Fairing the foul with Art's false borrowed face,",
            "Sweet beauty hath no name, no holy bower, / But is profan'd, if not lives in disgrace.",
            "Therefore my mistress' eyes are raven black, / Her eyes so suited, and they mourners seem",
            "At such who, not born fair, no beauty lack, / Sland'ring creation with a false esteem:",
            "Yet so they mourn becoming of their woe, / That every tongue says beauty should look so.",
        ],
    },
    "sonnet-130": {
        "title": "Sonnet 130",
        "author": "William Shakespeare",
        "year": 1609,
        "type": "poem",
        "tags": ["poem", "1609", "shakespeare", "sonnet", "love", "beauty", "honesty", "renaissance"],
        "manifest_tags": ["poem", "shakespeare", "sonnet", "love", "beauty", "renaissance"],
        "form": "Shakespearean sonnet",
        "meter": "Iambic pentameter",
        "era": "Renaissance",
        "themes": ["Love", "Beauty", "Honesty"],
        "first_line": "My mistress' eyes are nothing like the sun;",
        "remark": (
            "Honest love mocks flowery praise and ideal beauty. The poem prizes truth "
            "over flattery, grounding affection in the real. It flips the sonnet "
            "tradition to affirm a steady, human bond."
        ),
        "remark_source": "Notion — Poetry Database",
        "jurisdiction": "Worldwide",
        "pd_note": "First published in Shake-speares Sonnets (1609). Text from Project Gutenberg #1041. Public domain worldwide.",
        "source": {
            "kind": "gutenberg",
            "gid": 1041,
            "anchor": "My mistress' eyes are nothing like the sun;",
            "max_lines": 14,
        },
        "quotes": [
            "My mistress' eyes are nothing like the sun; / Coral is far more red, than her lips red:",
            "If snow be white, why then her breasts are dun; / If hairs be wires, black wires grow on her head.",
            "I have seen roses damask'd, red and white, / But no such roses see I in her cheeks;",
            "And in some perfumes is there more delight / Than in the breath that from my mistress reeks.",
            "I love to hear her speak, yet well I know / That music hath a far more pleasing sound:",
            "I grant I never saw a goddess go; / My mistress, when she walks, treads on the ground:",
            "And yet by heaven, I think my love as rare, / As any she belied with false compare.",
        ],
    },
    "i-wandered-lonely-as-a-cloud": {
        "title": "I Wandered Lonely as a Cloud",
        "author": "William Wordsworth",
        "year": 1807,
        "type": "poem",
        "tags": ["poem", "1807", "wordsworth", "nature", "memory", "solitude", "romanticism"],
        "manifest_tags": ["poem", "wordsworth", "nature", "memory", "romanticism"],
        "form": "Lyric",
        "meter": "Iambic tetrameter",
        "era": "Romanticism",
        "themes": ["Nature", "Memory", "Solitude", "Happiness"],
        "first_line": "I wandered lonely as a cloud",
        "remark": (
            "Celebrates nature's restorative power through remembered vision. Shows how "
            "recollection turns loneliness into calm joy. Affirms Romantic faith in "
            "imagination as an inner store of happiness. Noted for musical cadence and "
            "iconic daffodils."
        ),
        "remark_source": "Notion — Poetry Database",
        "jurisdiction": "Worldwide",
        "pd_note": (
            "First published in Poems, in Two Volumes (1807); definitive four-stanza "
            "text transcribed from the Wikisource scan of Poems (1815), Vol. 1, "
            "pp. 328–329. Public domain worldwide (Wordsworth died 1850)."
        ),
        "source": {
            "kind": "wikisource",
            "pages": [
                "Page:Poems by William Wordsworth (1815) Volume 1.djvu/388",
                "Page:Poems by William Wordsworth (1815) Volume 1.djvu/389",
            ],
            "url": "https://en.wikisource.org/wiki/Poems_(Wordsworth,_1815)/Volume_1/I_wandered_lonely",
        },
        "quotes": [
            "I wandered lonely as a Cloud / That floats on high o'er Vales and Hills,",
            "When all at once I saw a crowd, / A host of golden Daffodils;",
            "Beside the Lake, beneath the trees, / Fluttering and dancing in the breeze.",
            "Continuous as the stars that shine / And twinkle on the milky way,",
            "Ten thousand saw I at a glance, / Tossing their heads in sprightly dance.",
            "A Poet could not but be gay / In such a jocund company:",
            "I gazed—and gazed—but little thought / What wealth the shew to me had brought:",
            "For oft when on my couch I lie / In vacant or in pensive mood,",
            "They flash upon that inward eye / Which is the bliss of solitude,",
            "And then my heart with pleasure fills, / And dances with the Daffodils.",
        ],
    },
    "the-solitary-reaper": {
        "title": "The Solitary Reaper",
        "author": "William Wordsworth",
        "year": 1807,
        "type": "poem",
        "tags": ["poem", "1807", "wordsworth", "nature", "music", "solitude", "romanticism"],
        "manifest_tags": ["poem", "wordsworth", "nature", "music", "solitude", "romanticism"],
        "form": "Lyric",
        "meter": "Iambic tetrameter",
        "era": "Romanticism",
        "themes": ["Music", "Solitude", "Nature", "Memory"],
        "first_line": "Behold her, single in the field,",
        "remark": (
            "An encounter with a solitary Highland girl reaping and singing in a field. "
            "Her voice, compared to a nightingale and a cuckoo, moves the speaker as much "
            "for its mystery as its beauty. Whether her song tells of old sorrows or "
            "familiar pain, he carries its music long after it falls silent. A central "
            "Romantic lyric on nature, music, solitude, and the enduring power of song."
        ),
        "remark_source": "Classic Byte editorial note",
        "jurisdiction": "Worldwide",
        "pd_note": (
            "First published in Poems, in Two Volumes (1807). Text transcribed from the "
            "first-edition scan on Wikisource (Vol. 2, printed pp. 11-13), preserving "
            "original spelling and punctuation. Public domain worldwide (Wordsworth died 1850)."
        ),
        "source": {
            "kind": "wikisource",
            "pages": [
                "Page:Poems, in two volumes (IA poemsintwovolume00word).pdf/23",
                "Page:Poems, in two volumes (IA poemsintwovolume00word).pdf/24",
                "Page:Poems, in two volumes (IA poemsintwovolume00word).pdf/25",
            ],
            "url": "https://en.wikisource.org/wiki/Poems,_in_Two_Volumes_(Wordsworth,_1807)/Volume_2/The_solitary_Reaper",
        },
        "quotes": [
            "Behold her, single in the field, / Yon solitary Highland Lass!",
            "Reaping and singing by herself; / Stop here, or gently pass!",
            "Alone she cuts, and binds the grain, / And sings a melancholy strain;",
            "O listen! for the Vale profound / Is overflowing with the sound.",
            "No Nightingale did ever chaunt / So sweetly to reposing bands",
            "No sweeter voice was ever heard / In spring-time from the Cuckoo-bird,",
            "Breaking the silence of the seas / Among the farthest Hebrides.",
            "Will no one tell me what she sings? / Perhaps the plaintive numbers flow",
            "For old, unhappy, far-off things, / And battles long ago:",
            "Some natural sorrow, loss, or pain, / That has been, and may be again!",
            "Whate'er the theme, the Maiden sung / As if her song could have no ending;",
            "The music in my heart I bore, / Long after it was heard no more.",
        ],
    },
    "the-good-morrow": {
        "title": "The Good Morrow",
        "author": "John Donne",
        "year": 1633,
        "type": "poem",
        "tags": ["poem", "1633", "donne", "love", "awakening", "metaphysical"],
        "manifest_tags": ["poem", "donne", "love", "metaphysical"],
        "form": "Lyric",
        "meter": "Mixed",
        "era": "Metaphysical / Renaissance",
        "themes": ["Love", "Spiritual Love", "Awakening", "Discovery"],
        "first_line": "I wonder by my troth, what thou and I",
        "remark": (
            "Metaphysical love lyric that moves from childish pleasures to a fearless, "
            "unified world through conceits of discovery, mapping, and equal \"mixing\"."
        ),
        "remark_source": "Notion — Poetry Database",
        "jurisdiction": "Worldwide",
        "pd_note": (
            "First printed posthumously in Songs and Sonets (1633). Text from "
            "Wikisource (Poems of John Donne, Vol. 1). Public domain worldwide."
        ),
        "source": {
            "kind": "wikisource",
            "page": "Poems of John Donne/Volume 1/The Good-Morrow",
            "url": "https://en.wikisource.org/wiki/Poems_of_John_Donne/Volume_1/The_Good-Morrow",
            "replacements": [("I WONDER", "I wonder")],
        },
        "quotes": [
            "I wonder by my troth, what thou and I / Did, till we loved? were we not wean'd till then?",
            "'Twas so; but this, all pleasures fancies be; / If ever any beauty I did see,",
            "And now good-morrow to our waking souls, / Which watch not one another out of fear;",
            "For love all love of other sights controls, / And makes one little room an everywhere.",
            "Let sea-discoverers to new worlds have gone; / Let maps to other, worlds on worlds have shown;",
            "Let us possess one world; each hath one, and is one.",
            "My face in thine eye, thine in mine appears, / And true plain hearts do in the faces rest;",
            "Where can we find two better hemispheres / Without sharp north, without declining west?",
            "Whatever dies, was not mix'd equally; / If our two loves be one, or thou and I / Love so alike that none can slacken, none can die.",
        ],
    },
    "ode-to-a-nightingale": {
        "title": "Ode to a Nightingale",
        "author": "John Keats",
        "year": 1819,
        "type": "poem",
        "tags": ["poem", "1819", "keats", "ode", "nature", "mortality", "immortality", "beauty", "art", "romanticism", "time"],
        "manifest_tags": ["poem", "keats", "ode", "mortality", "beauty", "romanticism"],
        "form": "Ode",
        "meter": "Mixed",
        "era": "Romanticism",
        "themes": ["Art", "Beauty", "Immortality", "Mortality", "Nature", "Poetry", "Romanticism", "Time"],
        "first_line": "My heart aches, and a drowsy numbness pains",
        "remark": (
            "A meditation on beauty, mortality, and the longing to escape human "
            "suffering through art — the nightingale's song becomes a brief, aching "
            "glimpse of something that doesn't have to die."
        ),
        "remark_source": "Notion — Poetry Database",
        "jurisdiction": "Worldwide",
        "pd_note": (
            "First published in Annals of the Fine Arts (July 1819) and collected in "
            "Lamia, Isabella, The Eve of St. Agnes, and Other Poems (1820). Text "
            "transcribed from the Wikisource page scans of Keats, Poems Published in "
            "1820 (ed. M. Robertson, 1909, pp. 107–112). Public domain worldwide "
            "(Keats died 1821)."
        ),
        "source": {
            "kind": "wikisource",
            "pages": [
                "Page:Keats, poems published in 1820 (Robertson, 1909).djvu/135",
                "Page:Keats, poems published in 1820 (Robertson, 1909).djvu/136",
                "Page:Keats, poems published in 1820 (Robertson, 1909).djvu/137",
                "Page:Keats, poems published in 1820 (Robertson, 1909).djvu/138",
                "Page:Keats, poems published in 1820 (Robertson, 1909).djvu/139",
                "Page:Keats, poems published in 1820 (Robertson, 1909).djvu/140",
            ],
            "url": "https://en.wikisource.org/wiki/Keats;_poems_published_in_1820/Ode_to_a_Nightingale",
            "join": "\n",
            "strip_stanza_labels": True,
        },
        "quotes": [
            "My heart aches, and a drowsy numbness pains / My sense, as though of hemlock I had drunk,",
            "Singest of summer in full-throated ease.",
            "O for a beaker full of the warm South, / Full of the true, the blushful Hippocrene,",
            "The weariness, the fever, and the fret / Here, where men sit and hear each other groan;",
            "Where Beauty cannot keep her lustrous eyes, / Or new Love pine at them beyond to-morrow.",
            "Not charioted by Bacchus and his pards, / But on the viewless wings of Poesy,",
            "I cannot see what flowers are at my feet, / Nor what soft incense hangs upon the boughs,",
            "Darkling I listen; and, for many a time / I have been half in love with easeful Death,",
            "Now more than ever seems it rich to die, / To cease upon the midnight with no pain,",
            "Thou wast not born for death, immortal Bird! / No hungry generations tread thee down;",
            "Charm'd magic casements, opening on the foam / Of perilous seas, in faery lands forlorn.",
            "Was it a vision, or a waking dream? / Fled is that music:—Do I wake or sleep?",
        ],
    },
}


# --------------------------------------------------------------------------- #
# Build + write
# --------------------------------------------------------------------------- #

def load_existing_piece(slug: str) -> dict:
    """Load an existing piece JSON so editorial fields survive re-extraction."""
    path = DATA_DIR / f"{slug}.json"
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        raise RuntimeError(f"cannot read existing piece JSON {path}: {exc}") from exc
    return data if isinstance(data, dict) else {}


def merge_themes(base_themes: list[str], existing_themes: list[str]) -> list[str]:
    """Keep config themes first, then append unseen existing themes (case-insensitive)."""
    merged: list[str] = []
    seen: set[str] = set()
    for theme in (*base_themes, *existing_themes):
        if not isinstance(theme, str):
            continue
        cleaned = theme.strip()
        key = cleaned.casefold()
        if not cleaned or key in seen:
            continue
        seen.add(key)
        merged.append(cleaned)
    return merged


def preserve_editorial_fields(piece_record: dict, existing: dict) -> dict:
    """Preserve author_note, merged themes, and interpretation from an existing piece."""
    if not existing:
        return piece_record
    existing_themes = existing.get("themes")
    if isinstance(existing_themes, list):
        piece_record["themes"] = merge_themes(piece_record.get("themes", []), existing_themes)
    author_note = existing.get("author_note")
    if isinstance(author_note, str) and author_note.strip():
        rebuilt: dict = {}
        for key, value in piece_record.items():
            rebuilt[key] = value
            if key == "author":
                rebuilt["author_note"] = author_note
        piece_record = rebuilt
    interpretation = existing.get("interpretation")
    if isinstance(interpretation, dict) and interpretation:
        piece_record["interpretation"] = interpretation
    return piece_record


def build_piece(slug: str) -> dict:
    config = PIECES[slug]
    source = config["source"]

    if source["kind"] == "gutenberg":
        book, source_url = fetch_gutenberg(source["gid"])
        poem = slice_from_anchor(
            book,
            source["anchor"],
            source["max_lines"],
            source.get("end"),
        )
        if source.get("replacements"):
            poem = clean_text(apply_pairs(poem, source["replacements"]))
        pd = {
            "gutenberg_id": source["gid"],
            "source": "Project Gutenberg",
            "source_url": source_url,
            "copyright": False,
            "jurisdiction": config["jurisdiction"],
            "note": config["pd_note"],
        }
    elif source["kind"] == "wikisource":
        pages = source.get("pages") or [source["page"]]
        joiner = source.get("join", "\n\n")
        strip_labels = bool(source.get("strip_stanza_labels"))
        parts = [
            poem_from_wikitext(
                fetch_wikisource_wikitext(p),
                strip_stanza_labels=strip_labels,
                trim=(joiner != "\n"),
            )
            for p in pages
        ]
        poem = clean_text(joiner.join(parts))
        if source.get("replacements"):
            poem = clean_text(apply_pairs(poem, source["replacements"]))
        pd = {
            "gutenberg_id": None,
            "source": "Wikisource",
            "source_url": source["url"],
            "copyright": False,
            "jurisdiction": config["jurisdiction"],
            "note": config["pd_note"],
        }
    else:
        raise RuntimeError(f"unknown source kind: {source['kind']!r}")

    lines, stanzas = stanza_stats(poem)
    if lines < 4:
        raise RuntimeError(f"extracted poem looks too short ({lines} lines)")

    quotes = build_quotes(config, poem)
    found = sum(1 for quote in quotes if quote["line"] is not None)
    print(
        f"[{slug}] {config['title']} — {lines} lines, {stanzas} stanzas, "
        f"{len(quotes)} quotes ({found} located), source: {pd['source']}"
    )

    piece_record = {
        "slug": slug,
        "title": config["title"],
        "author": config["author"],
        "year": config["year"],
        "type": config["type"],
        "tags": config["tags"],
        "form": config["form"],
        "meter": config["meter"],
        "era": config["era"],
        "themes": config["themes"],
        "first_line": config["first_line"],
        "remark": config["remark"],
        "remark_source": config["remark_source"],
        "text": poem,
        "quotes": quotes,
        "pd": pd,
    }
    og_path = SITE_DIR / "assets" / "og" / f"{slug}.png"
    if og_path.is_file():
        piece_record["ogImage"] = f"/assets/og/{slug}.png"
    return preserve_editorial_fields(piece_record, load_existing_piece(slug))


def write_piece(piece: dict) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    path = DATA_DIR / f"{piece['slug']}.json"
    path.write_text(
        json.dumps(piece, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"  wrote {path.relative_to(BASE)}")


def update_manifest(pieces: list[dict]) -> None:
    if not MANIFEST_PATH.exists():
        raise RuntimeError(f"manifest not found: {MANIFEST_PATH}")
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    by_slug = {entry["slug"]: entry for entry in manifest}

    for piece in pieces:
        entry = by_slug.get(piece["slug"])
        if entry is None:
            entry = {"slug": piece["slug"]}
            manifest.append(entry)
            by_slug[piece["slug"]] = entry
        entry.update(
            {
                "title": piece["title"],
                "author": piece["author"],
                "year": piece["year"],
                "type": piece["type"],
                "tags": PIECES[piece["slug"]]["manifest_tags"],
                "status": "ready",
            }
        )

    MANIFEST_PATH.write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"  updated {MANIFEST_PATH.relative_to(BASE)} ({len(pieces)} entries)")


# --------------------------------------------------------------------------- #
# Commands
# --------------------------------------------------------------------------- #

def cmd_list() -> None:
    print(f"{'slug':<22} {'title':<46} {'source':<14} quotes")
    print("-" * 92)
    for slug, config in PIECES.items():
        source = config["source"]
        locator = (
            f"Gutenberg #{source['gid']}"
            if source["kind"] == "gutenberg"
            else "Wikisource"
        )
        print(f"{slug:<22} {config['title']:<46} {locator:<14} {len(config['quotes'])}")


def cmd_search(query: str) -> None:
    url = f"{GUTENDEX}/books?search={urllib.parse.quote_plus(query)}"
    try:
        payload = json.loads(decode_text(fetch_bytes(url, timeout=30, retries=1)))
    except Exception as exc:
        print(f"Gutendex search failed: {exc}")
        print("The extraction pipeline no longer depends on Gutendex; use --list / --slug.")
        return
    for book in payload.get("results", [])[:10]:
        authors = ", ".join(author["name"] for author in book.get("authors", []))
        print(
            f"id={book['id']:<8} copyright={str(book.get('copyright')):<5} "
            f"lang={','.join(book.get('languages', [])):<4} "
            f"{book['title'][:62]!r} — {authors[:45]}"
        )


def cmd_check() -> int:
    problems = 0
    warnings = 0
    data_slugs: set[str] = set()

    for path in sorted(DATA_DIR.glob("*.json")):
        if path.name in {"manifest.json", "site.json"}:
            continue
        try:
            piece = json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:
            print(f"FAIL {path.name}: invalid JSON ({exc})")
            problems += 1
            continue

        slug = piece.get("slug", path.stem)
        data_slugs.add(slug)
        missing = [
            key
            for key in ("slug", "title", "author", "year", "type", "text", "quotes", "pd")
            if key not in piece
        ]
        if missing:
            print(f"FAIL {slug}: missing keys {', '.join(missing)}")
            problems += 1
            continue

        quotes = piece["quotes"]
        unlocated = [quote for quote in quotes if not quote.get("line")]
        if len(quotes) < 5:
            print(f"WARN {slug}: only {len(quotes)} quotes")
            warnings += 1
        if unlocated:
            print(f"WARN {slug}: {len(unlocated)} quote(s) without a line number")
            warnings += 1
        og_image = piece.get("ogImage")
        if og_image:
            og_file = SITE_DIR / str(og_image).lstrip("/")
            if not og_file.is_file():
                print(f"FAIL {slug}: ogImage not found on disk ({og_file.relative_to(BASE)})")
                problems += 1
        if "author_note" in piece and (
            not isinstance(piece["author_note"], str) or not piece["author_note"].strip()
        ):
            print(f"FAIL {slug}: author_note must be a non-empty string")
            problems += 1
        if "interpretation" in piece:
            interp = piece["interpretation"]
            sections = interp.get("sections") if isinstance(interp, dict) else None
            if not isinstance(interp, dict) or not isinstance(sections, list) or not sections:
                print(f"FAIL {slug}: interpretation must be an object with non-empty sections")
                problems += 1
            elif any(
                not isinstance(s, dict)
                or not s.get("heading")
                or not (s.get("paragraphs") or s.get("bullets"))
                for s in sections
            ):
                print(f"FAIL {slug}: interpretation section missing heading or content")
                problems += 1

        lines, stanzas = stanza_stats(piece["text"])
        pd = piece["pd"]
        print(
            f"OK   {slug:<22} {lines:>3} lines / {stanzas} stanzas / "
            f"{len(quotes)} quotes / {pd.get('source', '?')}"
        )

    if MANIFEST_PATH.exists():
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        ready = {entry["slug"] for entry in manifest if entry.get("status") == "ready"}
        missing_files = ready - data_slugs
        if missing_files:
            print(f"FAIL manifest: ready entries without data: {', '.join(sorted(missing_files))}")
            problems += 1
        unlisted = data_slugs - {entry["slug"] for entry in manifest}
        if unlisted:
            print(f"WARN manifest: data files not listed: {', '.join(sorted(unlisted))}")
            warnings += 1

    if SITE_CONFIG_PATH.exists():
        try:
            site_cfg = json.loads(SITE_CONFIG_PATH.read_text(encoding="utf-8"))
        except Exception as exc:
            print(f"FAIL site.json: invalid JSON ({exc})")
            problems += 1
        else:
            base_url = str(site_cfg.get("baseUrl", "")).strip()
            site_name = str(site_cfg.get("siteName", "")).strip()
            default_image = str(site_cfg.get("defaultImage", "")).strip()
            if not re.match(r"^https?://[^/\s]+", base_url) or base_url.endswith("/"):
                print(f"FAIL site.json: invalid baseUrl {base_url!r} (expected scheme + host, no trailing slash)")
                problems += 1
            if not site_name:
                print("FAIL site.json: missing siteName")
                problems += 1
            if not default_image:
                print("FAIL site.json: missing defaultImage")
                problems += 1
            else:
                img_path = SITE_DIR / default_image.lstrip("/")
                if not img_path.is_file():
                    print(f"FAIL site.json: defaultImage not found on disk ({img_path.relative_to(BASE)})")
                    problems += 1
            if problems == 0:
                print(f"OK   site.json              baseUrl={base_url}")

    print(f"\n{problems} problem(s), {warnings} warning(s)")
    return 1 if problems else 0


# --------------------------------------------------------------------------- #
# Entry point
# --------------------------------------------------------------------------- #

def main() -> int:
    parser = argparse.ArgumentParser(
        description="Build Classic Byte piece data from public-domain sources."
    )
    parser.add_argument("--all", action="store_true", help="build every configured piece")
    parser.add_argument("--slug", nargs="+", metavar="SLUG", help="build specific pieces")
    parser.add_argument("--list", action="store_true", help="list configured pieces")
    parser.add_argument("--check", action="store_true", help="validate site/data/*.json")
    parser.add_argument("--search", metavar="QUERY", help="search Gutendex for candidates")
    args = parser.parse_args()

    if args.list:
        cmd_list()
        return 0
    if args.check:
        return cmd_check()
    if args.search:
        cmd_search(args.search)
        return 0

    targets = list(PIECES) if args.all else (args.slug or [])
    if not targets:
        parser.print_help()
        return 0

    unknown = [slug for slug in targets if slug not in PIECES]
    if unknown:
        print(f"unknown slug(s): {', '.join(unknown)}")
        print(f"known: {', '.join(PIECES)}")
        return 2

    built: list[dict] = []
    failed = False
    for slug in targets:
        print(f"\n== {slug} ==")
        try:
            piece = build_piece(slug)
            write_piece(piece)
            built.append(piece)
        except Exception as exc:
            print(f"  FAILED: {exc}")
            failed = True

    if built:
        update_manifest(built)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
