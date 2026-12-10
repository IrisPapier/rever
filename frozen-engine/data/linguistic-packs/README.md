# Linguistic resource packs (v0.2)
Each directory is a separately attributed data package. Include this README, manifest.json and all accompanying license/attribution files when distributing the packs; keep the data license rights intact. The manifest pins each binary to its SHA-256, size, source and row count.

- core: compact ESDB/SPECIALIST/legacy search projection; does not include wordfreq data.
- esdb: every entry from the pinned ESDB build, with raw labels and variant metadata.
- specialist: selected morphology records intersecting all ESDB/legacy vocabulary plus lexical frame records by EUI. For the complete research dataset, use the source acquisition script and --specialist-all with a separate output directory.
- wordnet: 2025 lexical entry and synset graph, split into independently loadable resources.
- cmudict: extracted, deduplicated ARPABET pronunciations from the pinned CMUdict.
- wordfreq: **unchanged original English cBpack**, with copyright, CC BY-SA 4.0 text, full upstream NOTICE and README (including citations/credits), and the original software notice. Do not export as an unattributed CSV or remove the license; do not restrict redistribution of this data under its license. It remains separate from RÊVER-proprietary data.

Use the data API in src/engine/data/federated-lexicon.mjs. The loader performs the resource decompression only when requested. The browser build and UI integration are intentionally separate work.

For role-specific lexical morphology use `await lex.prepareMorphology()` and `lex.morphology(surface)`. See [the v0.3 public contract and acceptance commands](../../docs/morphology-acceptance.md).

Morphology schema 0.4 loads specialist/pronouns-v0.4.json from the selected release manifest. The source-tree v0.3 JSON is a reviewed build inventory only. Release verification, source audits and fault results are documented in [round two acceptance](../../docs/morphology-round2.md).
