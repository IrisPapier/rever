# Third-party notices

| Component | Source and treatment |
| --- | --- |
| Bundled spelling inventory | SCOWL (Spell Checker Oriented Word Lists). The notice present in both HTML files is retained verbatim and copied to [third_party/SCOWL-COPYRIGHT.txt](third_party/SCOWL-COPYRIGHT.txt). Its terms apply to that material. |
| Public palindrome examples used in the benchmark | [List of English palindromic phrases, revision 1388054450](https://en.wikipedia.org/w/index.php?oldid=1388054450) and the sources cited by that revision. Benchmark corpora and historical result files are part of the research archive. |
| Historical and controlled benchmark cases | Historical benchmarks used public-source and project-authored cases. The benchmark collections remain in the research archive. |

The maintainer has selected AGPL-3.0-only for project code with confirmed rights. Third-party components and data retain their own notices and terms.

## Linguistic Data System v0.2

The independently attributed source packs in [data/linguistic-packs](data/linguistic-packs/) contain ESDB, SPECIALIST Lexicon, Open English WordNet, CMUdict and wordfreq. Their notices accompany the respective data packs; do not strip them when packaging the application. The wordfreq original English cBpack is stored independently under CC BY-SA 4.0 with the upstream attribution and license; no wordfreq-derived table is merged into the compact search index. The SPECIALIST-derived index and morphology/syntax overlays include full government terms and a modification description. Full license originals used by the reproducible build are in [third_party/linguistic](third_party/linguistic/). RÊVER's own code license is separate from these third-party data licenses, subject to any applicable obligations for distribution of adapted data. The manifests and notices in the data packs identify their versions and scope.

## Lexical Tools v0.3
The [supplementary data packs](data/lexical-tools/) include official U.S. SSA/Census aggregate names, ESDB/SPECIALIST/WordNet/CMUdict-derived review and pronunciation evidence. See [NOTICE](data/lexical-tools/NOTICE.md) and accompanying license texts. This supplementary pack contains no wordfreq data. Historical diagnostics using Stanford University’s UD English Web Treebank were tracked in the research archive under CC BY-SA 4.0.

## Prototype evaluation and optional runtime

- **BLiMP** (CC BY 4.0), by Alex Warstadt and co-authors. The locally imported fixed sample and analysis are attributed to [the pinned source revision](https://github.com/alexwarstadt/blimp/tree/3e56b06fcabca9b30822fc66435fca6b1aa40bb1). The sampled material and analysis remain in the research archive.
- **harper.js 3.2.0** (Apache-2.0) and **fflate 0.8.2** (MIT) are optional npm runtime dependencies for local grammar checking. The repository does not contain either package. Installation sources are [Harper](https://registry.npmjs.org/harper.js/-/harper.js-3.2.0.tgz) and [fflate](https://registry.npmjs.org/fflate/-/fflate-0.8.2.tgz).

## Browser code, mixed files and visual resources

| Files | Components and licence boundary |
| --- | --- |
| `universe/vendor/three.*`, OrbitControls and their Windows copies | Three.js r180, MIT. Keep the [Three.js text](universe/licenses/three-LICENSE.txt), upstream copyright and release source for the minified files. The corresponding upstream JavaScript and build inputs are available in the [pinned Three.js r180 source tree](https://github.com/mrdoob/three.js/tree/r180). |
| `universe/vendor/globe-*.js` and applicable Windows copies | Adapted Three Globe 2.41.12, MIT. Keep the [Three Globe notice](universe/licenses/three-globe-LICENSE.txt) and the modifications listed in the [visual resource notices](universe/THIRD_PARTY.md). |
| `universe/catalog/selected-readings.mjs`, `universe/vendor/opencc-ST*.txt` | OpenCC 1.1.9 character and phrase mappings, Apache-2.0. The browser transformation is documented with the [OpenCC notice and licence](universe/THIRD_PARTY.md#opencc-chinese-reading-script). |
| Mirror Notebook implementation and `data/mirror-notebook/` | The shared 17,219 scored records and 17,107 ordered words are packaged as separate data. Wordfreq-derived frequencies, filtering and ordering follow CC BY-SA 4.0 as applicable. The spelling and grammatical components keep their SCOWL, ESDB and SPECIALIST terms. [Data notice](data/mirror-notebook/NOTICE.md) · [Browser licence entry](data/mirror-notebook/index.html) |
| `app/rever.html`, `app/palindrome-editor.html`, and copies | Project program and role lists use AGPL-3.0-only within the project scope. The 77,520 entries in `extraSpellings` are drawn from Debian `hunspell-en-us` 2020.12.07-2 (SCOWL). SCOWL © 2000–2011 Kevin Atkinson and contributors, with the UK Advanced Cryptics Dictionary notice for J Ross Beresford, 1993–1999, retained in full. [Source, exact transformation and component terms](docs/licensing/SCOWL-MIXED.md). |
| `universe/assets/`, `universe/catalog/works.mjs` | Imagery, map data, bibliographic records and five English translation excerpts are documented in the [literary and visual notices](universe/THIRD_PARTY.md). The project code licence does not apply to these resources. |

The optional Moby pronunciation and acronym overlays are supplied via a [local build recipe](docs/licensing/MOBY-LOCAL.md). The official Project Gutenberg inputs match the recorded data after line-ending normalization. Their global redistribution status is reviewed separately. The [G2P model notice](data/g2p/NOTICE.md) describes the distinct CMUdict data. The [abbreviation pack](data/abbreviation-profile/NOTICE.md) also identifies Wikidata CC0 data.

## Optional native runtime and models

The tracked tree contains adapters, runtime requirements and model identifiers. It contains no Full Edition archive, Qwen or ONNX weights, packaged Python or Java runtime, or third-party shared library. The source entry point operates in deterministic mode with optional external providers disabled.

- The optional browser host import of Harper.js uses Apache-2.0 and its fflate dependency uses MIT. Keep their original licence and any applicable distribution notices.
- MLX, mlx-lm, spaCy, en_core_web_sm and ONNX Runtime declare MIT in the inspected runtime metadata. Their Python packages, bundled extensions, model resources and transitive licences must be checked against the specific binary distribution before shipping it.
- The Windows Python worker calls a native bridge linked to llama.cpp through ctypes. llama.cpp carries MIT. The bridge, upstream sources and build scripts should be traced against the exact binary. The LanguageTool adapter uses a separate Java process, whose Java worker imports the LGPL core directly. LanguageTool and its separately licensed dictionaries and Java dependencies retain their own terms.
- Upstream models declare Apache-2.0 for Qwen3-4B-Instruct-2507, all-MiniLM-L6-v2, the DeBERTa NLI fine-tune and T5-small. FacebookAI RoBERTa-base carries MIT. Model cards or packages for the exact MLX, GGUF and ONNX conversions must be retained and checked separately for any distribution of weights. The project code licence does not relicense weights or tokenizer data.

[LanguageTool core](https://github.com/languagetool-org/languagetool) · [Qwen upstream](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) · [RoBERTa-base](https://huggingface.co/FacebookAI/roberta-base) · [MiniLM upstream](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) · [DeBERTa NLI upstream](https://huggingface.co/cross-encoder/nli-deberta-v3-small) · [T5-small](https://huggingface.co/google-t5/t5-small)
