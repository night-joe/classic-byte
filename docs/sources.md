# Content Sources, Editions & Public-Domain Status

*Last verified: 24 November 2026*

This file records where each Classic Byte text came from, which edition/scan was used, and why it is considered public domain. The same information is stored machine-readably in each `site/data/{slug}.json` under `pd`.

## Per-piece provenance

| Piece | Text source | Edition / locator | Lines | Quotes | PD status |
|---|---|---|---|---|---|
| **The Raven** — Poe | Project Gutenberg **#1065** | First published 1845 | 108 (18 stanzas) | 12 | Worldwide (Poe d. 1849) |
| **Stopping by Woods on a Snowy Evening** — Frost | Wikisource | [Page:New Hampshire (Frost, 1923).djvu/101](https://en.wikisource.org/wiki/Page:New_Hampshire_(Frost,_1923).djvu/101), printed p. 87 | 16 (4 stanzas) | 9 | US + India |
| **The Road Not Taken** — Frost | Project Gutenberg **#29345** | *Mountain Interval* (1916), p. 9 | 20 (4 stanzas) | 10 | US + India |
| **Sonnet 18** — Shakespeare | Project Gutenberg **#1041** | *Shake-speares Sonnets* (1609) | 14 | 10 | Worldwide |
| **Death Be Not Proud** — Donne | Wikisource | [Holy Sonnets/Holy Sonnet 10](https://en.wikisource.org/wiki/Holy_Sonnets/Holy_Sonnet_10), first printed 1633 | 14 | 8 | Worldwide |

### Fetch notes

- Project Gutenberg's main host was returning **503** during extraction; the pipeline automatically falls back to `gutenberg.pglaf.org`.
- Older Gutenberg files are **CP1252**, not UTF-8. The pipeline detects this and decodes without mojibake.
- Wikisource's first-edition scan for *New Hampshire* uses a drop-cap template (`{{uc|{{li|W}}hose}}`); the extractor resolves it to “Whose”, not “WHOSE”.
- Donne's 1633 text uses forms such as `callèd`, `bee`, `doe goe`, `poore death`, and `soules deliverie`. Spelling is lightly modernized (`called`, `be`, `do go`, `poor Death`, `soul's delivery`); punctuation is minimally normalized. The modernization table lives in `scripts/extract.py` under the `death-be-not-proud` source config.

## Quote policy

- Quotes are **curated lines**, not automatically generated filler.
- Sources for the selections: the Notion Poetry Database “Favorite Lines” for Frost ×2 and Sonnet 18, plus well-known lines from each poem. The Raven and Donne selections are editorial (the Notion database has no row for either).
- Line numbers are computed by exact **whole-line sequence** matching against the extracted text and count non-empty lines, matching the reading room's numbering. This avoids false positives such as `"pictures be"` matching inside `"pictures bee"`.
- No quotation, date, or attribution is invented. Where a source is not available, the field is left out rather than guessed.
- Metadata (form, meter, era, themes, first line, remark) for the Frost poems and Sonnet 18 comes from the Notion Poetry Database; Donne's remark is an editorial note.

## Public-domain reasoning

### Worldwide

- **Poe** died in 1849; **Shakespeare** in 1616; **Donne** in 1631. Their works are long out of copyright in every major jurisdiction.
- *Sonnet 18* was first published in 1609; *Holy Sonnet 10* in 1633.

### United States + India only (Frost)

- **US:** works published before 1929 are in the public domain. *The Road Not Taken* (1916) and *Stopping by Woods* (1923) qualify.
- **India:** copyright term is life + 60 years. Frost died in 1963, so both poems entered the Indian public domain on **1 January 2024**.
- **EU/UK and other life + 70 jurisdictions:** protected until **2034**. The site therefore labels these pieces **“Public domain (US, India)”**, not “worldwide”.

> **Open consideration:** if Classic Byte is promoted in life + 70 jurisdictions before 2034, add a jurisdiction notice for the Frost pieces or restrict them there. No geoblocking is implemented in v1. This is a product/legal decision, not a technical one.

## Refreshing or verifying

```bash
python scripts/extract.py --all       # rebuild all configured pieces + manifest
python scripts/extract.py --check     # audit JSON shape, quote placement, manifest consistency
```

`--check` now passes with **0 problems and 0 warnings** across all five pieces.
