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
The [supplementary data packs](data/lexical-tools/) include official U.S. SSA/Census aggregate names, ESDB/SPECIALIST/WordNet/CMUdict-derived review and pronunciation evidence. See [NOTICE](data/lexical-tools/NOTICE.md) and accompanying license texts. No wordfreq data copied. Historical diagnostics using Stanford University’s UD English Web Treebank were tracked in the research archive under CC BY-SA 4.0.

## Prototype evaluation and optional runtime

- **BLiMP** (CC BY 4.0), by Alex Warstadt and co-authors. The locally imported fixed sample and analysis are attributed to [the pinned source revision](https://github.com/alexwarstadt/blimp/tree/3e56b06fcabca9b30822fc66435fca6b1aa40bb1). The sampled material and analysis remain in the research archive.
- **harper.js 3.2.0** (Apache-2.0) and **fflate 0.8.2** (MIT) are optional npm runtime dependencies for local grammar checking. The repository does not contain either package. Installation sources are [Harper](https://registry.npmjs.org/harper.js/-/harper.js-3.2.0.tgz) and [fflate](https://registry.npmjs.org/fflate/-/fflate-0.8.2.tgz).

See the [repository-wide component notes](../THIRD_PARTY_NOTICES.md) for mixed browser assets and the scope of optional dependencies.

The browser Mirror Notebook uses the separate [Notebook data directory](../data/mirror-notebook/NOTICE.md). The classic editor HTML uses separately scoped [SCOWL material](../docs/licensing/SCOWL-MIXED.md).
