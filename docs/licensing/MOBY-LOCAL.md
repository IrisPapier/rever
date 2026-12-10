# Optional Moby pronunciation and acronym data

The licensing candidate's default source assembly omits the two Moby overlays. CMUdict still supplies pronunciation and rhyme evidence. SPECIALIST and ESDB still supply abbreviation evidence. Queries supported only by Moby may return fewer results or lack evidence. The three data loaders report `mobyStatus: "missing"` when an expected overlay is absent and report an integrity error for a damaged overlay.

To enable the overlays locally where their use is authorized, supply the unmodified `mpron.txt` from [Project Gutenberg #3205](https://www.gutenberg.org/ebooks/3205) and `acronyms.txt` from [Project Gutenberg #3201](https://www.gutenberg.org/ebooks/3201). Run both commands from the root of your assembled source tree, then restart the local service.

```sh
python3 scripts/build-local-moby.py /path/to/mpron.txt /path/to/acronyms.txt data
python3 scripts/build-local-moby.py /path/to/mpron.txt /path/to/acronyms.txt frozen-engine/data
```

The builder checks the normalized source digests and verifies both output digests against the target manifests. It uses only the local input files. Keep the overlays in your local installation unless their redistribution is authorized. The source notices record attribution and the exact input versions. [Pronunciation notice](../../data/phonetic-resolver/NOTICE.md) · [Abbreviation notice](../../data/special-lexicon/NOTICE.md)
