# Mirror Notebook vocabulary data · 2026-12-10

The two ordered arrays in lexicon.mjs are a data distribution. The module contains literal arrays, with a zero-argument accessor so frame records are allocated only for frame search. Applications can import the arrays independently. Preserve this directory together. The release code consumes the arrays; its project license does not relicense their contents.

Word frequencies, frequency-based selection and ordering are adapted from wordfreq by Robyn Speer. The frequency-derived material is distributed under CC BY-SA 4.0. Upstream contributors, corpus-specific attribution and licenses, the full CC terms, and the upstream software license are in licenses/. See licenses/NOTICE.md and UPSTREAM-README.md. Source https://github.com/rspeer/wordfreq .

Spellings and morphological evidence come from the RÊVER compact index (including legacy SCOWL), ESDB and SPECIALIST Lexicon 2026. See licenses/core-ATTRIBUTION.md, core-LEGACY-SCOWL-COPYRIGHT.txt, esdb-Copyright.txt, specialist-ATTRIBUTION.md and specialist-TERMS.txt. Their component terms and notices continue to apply.

readRecords() returns [spelling, frequency, grammatical evidence mask]. Bits 0–6 represent noun, adjective, plural, singular, base/infinitive verb, third-person present and finite past. vocabulary retains the filtered core inventory, ranked by descending frequency, shorter length, then original enumeration order. Case, letter, length and frequency thresholds differ between the arrays; see tools/build-mirror-data.mjs. No new word judgments are added. The data lock records the input packs and their byte digests.
