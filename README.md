<p align="center"><strong>English</strong> · <a href="README.zh-CN.md">简体中文</a></p>
<p align="center"><img src="universe/assets/orbit-icon.png" alt="RÊVER orbit icon" width="48" height="48"></p>

<h1 align="center">RÊVER · 格外</h1>

<p align="center"><strong>Freedom within Constraints</strong> · 有界，亦自由</p>
<p align="center">Read world literature on Earth. Explore new ways to write among the stars.<br>地球珍藏已写下的世界，群星孕育待写下的文字。</p>

RÊVER is a desktop studio for literary reading and writing under constraints. Explore a bibliography on Earth, try a writing form among the stars, and save your own works in My Galaxy.

**Technology opens possibilities. Creativity takes flight.**

## Product overview

[![Official English product poster for RÊVER](docs/media/poster-en.webp)](docs/media/poster-en.pdf)

[View the original English A3 poster (PDF)](docs/media/poster-en.pdf)

## Official Product Demo

![Title frame from the official RÊVER product demo, with the brand above Earth](docs/media/demo-cover.webp)

Chinese & English subtitles · Chinese interface

[Download Original Video (MP4, 378.7 MB)](https://github.com/IrisPapier/rever/releases/download/v0.1.0/REVER-Official-Demo-Bilingual.mp4) · [Music and media credits](docs/media/CREDITS.md)

## Getting started

Install **Node.js 24**, then run this command from the source directory:

```sh
node scripts/start-local.mjs
```

Open the local address printed by the terminal. Use list view if the 3D scene is unavailable. In Palindrome Studio, try `Step on ◇ pets!`, find `no` in Mirror Notebook, and verify the completed sentence. Press Ctrl+C in the terminal to stop the app.

The source entry point uses built-in Node.js modules and bundled language data. See the [source version and platform notes](release/README.md) to assemble the Windows source overlay and for the scope of this edition.

## Explore the studio

These clips show the competition build. The public source edition uses the catalogue described below. [Media credits](docs/media/CREDITS.md)

### Literary Universe

Browse work records, follow links to their sources, and read five World English Bible excerpts. [Catalogue and imagery credits](universe/THIRD_PARTY.md)

![The globe rotates as the reader browses literary records by region](docs/media/literary-universe.gif)

[Earth imagery credits](docs/media/CREDITS.md#literary-universe-gif)

### Palindrome Studio

Use live mirror analysis, classic Word Hint, and Mirror Notebook to compare different continuations. Verify the whole draft when you are ready. [Palindrome Studio notes](integration/PALINDROME-RELEASE.md)

![Adding a gap to a palindrome draft updates the mirror analysis and next-word suggestions](docs/media/palindrome-studio.gif)

### Writing studios

Check syllables and rhyme in Poetry, explore acrostics and lipograms, or draft slogans and word games.

![The Poetry studio shows syllable counts and which lines miss the requested ABAB rhyme scheme](docs/media/poetry.gif)

Syllable and rhyme evidence uses [CMUdict](docs/media/CREDITS.md#poetry).

### Global Toolkit

Use the included dictionaries, form checks, and deterministic search. Model-assisted generation and some linguistic providers require a separate native runtime.

![Looking up a meaning returns candidate words and their definitions in the Global Toolkit](docs/media/global-toolkit.gif)

Glosses from the [Open English WordNet team](https://en-word.net/downloads), based on [Princeton WordNet 3.1](https://wordnet.princeton.edu/license-and-commercial-use), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Full attribution](docs/media/CREDITS.md#global-toolkit)

### My Galaxy

Save drafts as stars, then open them to read or revise. Works and reading favourites are stored locally. [Local storage details](integration/PERSONAL-STORAGE.md)

![A flight into My Galaxy reveals demonstration drafts as labelled stars](docs/media/my-galaxy.gif)

[M51 image](https://esahubble.org/images/heic0506a/) by NASA, ESA, S. Beckwith (STScI), and The Hubble Heritage Team (STScI/AURA). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app adjusts its colour and applies a mask. [Earth and cloud credits](docs/media/CREDITS.md#literary-universe-gif)

## LEuC

**Language Evaluation under Constraints** combines the Linguistic Data System, Constraint System, Searching System, and Evaluation System. Mirror Residual Search, Bidirectional Trie Search, and Joint Gap Search support different palindrome editing tasks. Formal checks and candidate ranking are reported separately.

In a scoped Mirror Notebook experiment, indexed search and exhaustive enumeration found the same **1,363 single-word closures** over **180 synthetic states**. [Architecture and evaluation](docs/leuc.md)

## Source edition

This edition contains the public catalogue and deterministic source runtime. The demo shows the competition edition, which included a wider collection and separate native runtimes and model weights. Public installers for macOS and Windows will be released separately.

Moby pronunciation and acronym evidence is optional. The source works with the bundled dictionaries. Users with authorized access to the official inputs may build the supplementary packs locally. [Optional Moby data](docs/licensing/MOBY-LOCAL.md) · [Mirror Notebook data sources and licences](data/mirror-notebook/NOTICE.md)

The project is researching a Web Edition, including which features can run entirely in a browser.

## License and contributing

Project-owned code within the documented scope is licensed under **GNU Affero General Public License v3.0 only** (`AGPL-3.0-only`). The posters, demo video, screen recordings, and brand assets are outside that code licence. Third-party components, data, literary texts and media retain their applicable terms.

[Licence](LICENSE) · [File-level licence scope](release/file-licenses.json) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Brand policy](TRADEMARKS.md) · [Contributing](CONTRIBUTING.md)
