# Legacy editor spelling data

**SCOWL spelling data © 2000–2011 Kevin Atkinson and the contributors listed in the [complete upstream copyright and permission notice](../../third_party/SCOWL-COPYRIGHT.txt). The UK Advanced Cryptics Dictionary notice credits J Ross Beresford, 1993–1999, as reproduced in that document.**

## Source and transformation

The embedded `extraSpellings` data was reproduced from the US English spelling dictionary in Debian's `hunspell-en-us` package `1:2020.12.07-2`, part of the SCOWL 2020.12.07 source release. The archived file is `usr/share/hunspell/en_US.dic`. Take the part before the first slash on each line, retain only complete matches of `[A-Z]?[a-z]+`, deduplicate, and sort by ASCII order. Join the resulting **77,520** words with single spaces and serialize as a JSON string. This reproduces the embedded literal exactly. No Hunspell affix rules are embedded in this block.

| Evidence | SHA-256 |
| --- | --- |
| Debian distribution package | `04fdf8f6d3171d72980e8ebe4cb1a00c8100e609025cabb65dfb8f7170e65e07` |
| Original dictionary | `829a043cf078d1e80e886289a13823454977f442a239a859d2133ea61944aa60` |
| Original package copyright text | `1d7c0128f6c72d2270bf1b271b37a3a21267f759161b68c4dc6c501574c0892e` |
| JSON string as embedded | `9ee5707cd51285bd4ab1933f6e9c32f3367735a07a8b54476a893ad14c0a97a9` |

[Debian package](https://packages.debian.org/bookworm/hunspell-en-us) · [Debian source](https://sources.debian.org/src/scowl/2020.12.07-2/) · [SCOWLv1 source documentation](https://wordlist.aspell.net/scowl_v1-readme/)

## Files and obligations

- `app/rever.html`, `app/palindrome-editor.html`, `frozen-engine/app/rever.html` and `release/windows-overlay/app/palindrome-editor.html` all contain the identical spelling block and upstream notice.
- The attribution and permissions supplied with SCOWL apply to the spelling-data component. Retain the complete text, its contributor attribution and component terms, including any applicable WordNet and UK Advanced Cryptics Dictionary notices. The distribution's copyright file is preserved byte-for-byte.
- Project application logic and project-maintained role lists (`wordGroups`) are separately designated AGPL-3.0-only within the project scope. The mixed HTML files use a component statement, with no whole-file SPDX license identifier.
- The separately distributed compact index and Mirror Notebook vocabulary can include legacy spellings. The compact index also uses ESDB and SPECIALIST. Notebook frequencies, filtering and ordering additionally use wordfreq. Retain the separate [compact index notice](../../data/linguistic-packs/core/core-ATTRIBUTION.md) and [Notebook data notice](../../data/mirror-notebook/NOTICE.md) when distributing those assets.
