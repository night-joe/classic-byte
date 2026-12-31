# Content Sources, Editions & Public-Domain Status

*Last verified: 31 December 2026*

This file records where each Classic Byte text came from, which edition/scan was used, and why it is considered public domain. The same information is stored machine-readably in each `site/data/{slug}.json` under `pd`.

## Per-piece provenance

| Piece | Text source | Edition / locator | Lines | Quotes | PD status |
|---|---|---|---|---|---|
| **The Raven** — Poe | Project Gutenberg **#1065** | First published 1845 | 108 (18 stanzas) | 12 | Worldwide (Poe d. 1849) |
| **Stopping by Woods on a Snowy Evening** — Frost | Wikisource | [Page:New Hampshire (Frost, 1923).djvu/101](https://en.wikisource.org/wiki/Page:New_Hampshire_(Frost,_1923).djvu/101), printed p. 87 | 16 (4 stanzas) | 9 | US + India |
| **The Road Not Taken** — Frost | Project Gutenberg **#29345** | *Mountain Interval* (1916), p. 9 | 20 (4 stanzas) | 10 | US + India |
| **Sonnet 18** — Shakespeare | Project Gutenberg **#1041** | *Shake-speares Sonnets* (1609) | 14 | 10 | Worldwide |
| **Death Be Not Proud** — Donne | Wikisource | [Holy Sonnets/Holy Sonnet 10](https://en.wikisource.org/wiki/Holy_Sonnets/Holy_Sonnet_10), first printed 1633 | 14 | 8 | Worldwide |
| **Sonnet 27** — Shakespeare | Project Gutenberg **#1041** | *Shake-speares Sonnets* (1609); line 2 `'respose'` corrected to `'repose'` | 14 | 7 | Worldwide |
| **Sonnet 116** — Shakespeare | Project Gutenberg **#1041** | *Shake-speares Sonnets* (1609) | 14 | 7 | Worldwide |
| **Sonnet 127** — Shakespeare | Project Gutenberg **#1041** | *Shake-speares Sonnets* (1609) | 14 | 7 | Worldwide |
| **Sonnet 130** — Shakespeare | Project Gutenberg **#1041** | *Shake-speares Sonnets* (1609) | 14 | 7 | Worldwide |
| **I Wandered Lonely as a Cloud** — Wordsworth | Wikisource | [Poems (Wordsworth, 1815) Vol. 1](https://en.wikisource.org/wiki/Poems_(Wordsworth,_1815)/Volume_1/I_wandered_lonely), pp. 328–329 (first pub. 1807) | 24 (4 stanzas) | 10 | Worldwide (Wordsworth d. 1850) |
| **The Good Morrow** — Donne | Wikisource | [Poems of John Donne, Vol. 1](https://en.wikisource.org/wiki/Poems_of_John_Donne/Volume_1/The_Good-Morrow), first printed 1633 | 21 (3 stanzas) | 9 | Worldwide |
| **The Solitary Reaper** — Wordsworth | Wikisource | [Poems, in Two Volumes (1807), Vol. 2](https://en.wikisource.org/wiki/Poems,_in_Two_Volumes_(Wordsworth,_1807)/Volume_2/The_solitary_Reaper), first-edition scan pp. 11–13 | 32 (4 stanzas) | 12 | Worldwide (Wordsworth d. 1850) |
| **Ode to a Nightingale** — Keats | Wikisource | [Keats; poems published in 1820](https://en.wikisource.org/wiki/Keats;_poems_published_in_1820/Ode_to_a_Nightingale), 1909 Robertson reprint pp. 107–112 (first pub. 1819) | 80 (8 stanzas) | 12 | Worldwide (Keats d. 1821) |

### Fetch notes

- Project Gutenberg's main host was returning **503** during extraction; the pipeline automatically falls back to `gutenberg.pglaf.org`.
- Older Gutenberg files are **CP1252**, not UTF-8. The pipeline detects this and decodes without mojibake.
- Gutenberg #1041 prints `The dear respose` in Sonnet 27 line 2; normalized to `The dear repose` via `replacements` in `scripts/extract.py`.
- Wikisource's first-edition scan for *New Hampshire* uses a drop-cap template (`{{uc|{{li|W}}hose}}`); the extractor resolves it to “Whose”, not “WHOSE”.
- Wikisource's 1815 *Poems* scan for Wordsworth's *I Wandered Lonely as a Cloud* spans two `Page:` scans (`388`–`389`) inside `{{block center/s}}...{{block center/e}}` with `<br />` line breaks and an inline `<ref>` footnote; the extractor merges both pages cleanly and strips the editorial footnote while preserving authentic 1815 spelling (`shew`, capitalized nouns).
- Donne's 1633 text for *Death Be Not Proud* uses forms such as `callèd`, `bee`, `doe goe`, `poore death`, and `soules deliverie`. Spelling is lightly modernized (`called`, `be`, `do go`, `poor Death`, `soul's delivery`); punctuation is minimally normalized. *The Good Morrow* only normalizes the opening drop cap (`I WONDER` → `I wonder`). Both replacement tables live in `scripts/extract.py`.
- The 1807 first edition of *The Solitary Reaper* transcludes three validated `Page:` scans (PDF 23–25, printed pp. 11–13) whose poem bodies use `{{ppoem|...}}` with named layout parameters (`start=open|end=stanza`). The extractor strips those parameters, merges the three pages, and preserves first-edition spelling and punctuation (`chaunt`, `reposing bands`, `Maiden sung`, `listen'd`, `today`). This is Wordsworth's original 1807 text; the later 1815 revision (familiar lines such as "weary bands" and "I listened till I had my fill") is not used, and the 1807 spelling `sung` is kept in quote 11.
- *Ode to a Nightingale* transcludes six proofread `Page:` scans (`135`–`140`, printed pp. 107–112) from *Keats, Poems Published in 1820* (ed. M. Robertson, 1909). Stanzas 3 and 6 straddle page breaks, so `extract.py` joins the pages with `"\n"` instead of `"\n\n"`, strips `{{c|I.}}` / `{{c|2.}}`–`{{c|8.}}` stanza labels via `strip_stanza_labels`, and drops `{{gap}}`, `{{pline}}`, and `{{anchor}}` layout templates while preserving 1820 spelling and punctuation (`deep-delved`, `Dryad of the trees,`, `happiness,—`, `music:—Do`).

## Quote policy

- Quotes are **curated lines**, not automatically generated filler.
- Sources for the selections: the Notion Poetry Database “Favorite Lines” for Frost ×2, Shakespeare Sonnets 18/27/116/130, Wordsworth's *I Wandered Lonely as a Cloud*, and Donne (*The Good Morrow*), plus well-known lines from each poem. *The Raven*, Sonnet 127, Donne (*Death Be Not Proud*), and *The Solitary Reaper* selections are editorial (the Notion database has no row for them; Joe confirmed *The Solitary Reaper* is absent).
- Line numbers are computed by exact **whole-line sequence** matching against the extracted text and count non-empty lines, matching the reading room's numbering. This avoids false positives such as `"pictures be"` matching inside `"pictures bee"`.
- No quotation, date, or attribution is invented. Where a source is not available, the field is left out rather than guessed.
- Metadata (form, meter, era, themes, first line, remark) for Frost ×2, Shakespeare Sonnets 18/27/116/130, Wordsworth's *I Wandered Lonely as a Cloud*, and *The Good Morrow* comes from the Notion Poetry Database; *The Raven*, Sonnet 127, *Death Be Not Proud*, and *The Solitary Reaper* remarks are editorial notes. Interpretation text is Notion-backed for those eight Notion pieces and editorial for the other four.

## Public-domain reasoning

### Worldwide

- **Poe** died in 1849; **Shakespeare** in 1616; **Donne** in 1631; **Wordsworth** in 1850; **Keats** in 1821. Their works are long out of copyright in every major jurisdiction.
- *Shakespeare's Sonnets* were first published in 1609; Donne's *Holy Sonnet 10* and *The Good Morrow* in 1633; Wordsworth's *I Wandered Lonely as a Cloud* in 1807 (revised 1815) and *The Solitary Reaper* in 1807 (first edition); Keats's *Ode to a Nightingale* in *Annals of the Fine Arts* (July 1819) and collected in 1820.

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

`--check` now passes with **0 problems and 0 warnings** across all 13 pieces.
