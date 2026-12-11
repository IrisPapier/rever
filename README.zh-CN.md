<p align="center"><a href="README.md">English</a> · <strong>简体中文</strong></p>
<p align="center"><img src="universe/assets/orbit-icon.png" alt="格外的行星图标" width="48" height="48"></p>

<h1 align="center">RÊVER · 格外</h1>

<p align="center"><strong>有界，亦自由</strong> · Freedom within Constraints</p>
<p align="center">地球珍藏已写下的世界，群星孕育待写下的文字。</p>

RÊVER · 格外是一款文学阅读与限制性写作工作室。你可以在地球浏览文学书目，在各个星系试写有规则的作品，再把自己的草稿保存进「我的星系」。

**让技术拓展可能，让创意自由生长。**

## 产品一览

[![RÊVER · 格外官方中文产品海报](docs/media/poster-zh-CN.webp)](docs/media/poster-zh-CN.pdf)

[查看高清中文 A3 海报原件（PDF）](docs/media/poster-zh-CN.pdf)

## 正式演示视频

![正式演示视频的标题画面，RÊVER · 格外字样悬于地球上方](docs/media/demo-cover.webp)

中英双语字幕 · 中文操作界面

[下载原版视频（MP4，378.7 MB）](https://github.com/IrisPapier/rever/releases/download/v0.1.0/REVER-Official-Demo-Bilingual.mp4) · [配乐及媒体署名](docs/media/CREDITS.md)

## 快速上手

安装 **Node.js 24**，在源码目录运行：

```sh
node scripts/start-local.mjs
```

打开终端打印的本机地址。三维场景无法加载时可切换到列表。在回文工作室输入 `Step on ◇ pets!`，从镜像笔记本找到 `no`，再核验完成后的句子。要退出，在终端按 Ctrl+C。

源码入口使用 Node.js 内置模块和随附的语言数据。Windows 源码覆盖层的装配方式及版本范围见[源码与平台说明](release/README.md)。

## 核心功能

以下动图展示参赛版操作。公开源码版所含馆藏范围见下文。[媒体署名](docs/media/CREDITS.md)

### 文学星海

浏览书目、访问原出处，并阅读 5 份 World English Bible 英译选段。[馆藏和影像署名](universe/THIRD_PARTY.md)

![旋转地球并按地区浏览文学书目](docs/media/literary-universe.gif)

[地球影像署名](docs/media/CREDITS.md#literary-universe-gif)

### 回文工作室

使用实时镜像分析、经典下一词提示和镜像笔记本探索续写方案，最后可核验全文。[回文工作室说明](integration/PALINDROME-RELEASE.md)

![在回文草稿中加入缺口，查看实时镜像分析和下一词推荐](docs/media/palindrome-studio.gif)

### 创作工作室

核对诗歌音节与韵式，或尝试藏头诗、缺字文、标语和文字游戏。

![核验诗歌，查看逐行音节及哪些行未达到设定的 ABAB 韵式](docs/media/poetry.gif)

音节和押韵核验使用 [CMUdict](docs/media/CREDITS.md#poetry) 发音数据。

### 全局语言工具

使用随附词典、形式核验和确定性检索。模型辅助生成及部分语言工具需要独立的原生运行时。

![按释义线索检索词汇并查看候选词义](docs/media/global-toolkit.gif)

释义来自 [Open English WordNet 团队](https://en-word.net/downloads)，底本为 [Princeton WordNet 3.1](https://wordnet.princeton.edu/license-and-commercial-use)，适用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。[完整署名](docs/media/CREDITS.md#global-toolkit)

### 我的星系

把草稿保存为恒星，随时打开重读或修改。作品和阅读收藏保存在本机。[本机存储说明](integration/PERSONAL-STORAGE.md)

![飞入「我的星系」，查看标有演示草稿标题的恒星](docs/media/my-galaxy.gif)

[M51 影像](https://esahubble.org/images/heic0506a/)署名为 NASA, ESA, S. Beckwith (STScI), and The Hubble Heritage Team (STScI/AURA)，适用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。应用对影像做了调色和遮罩处理。[地球和云层影像署名](docs/media/CREDITS.md#literary-universe-gif)

## LEuC 架构

**Language Evaluation under Constraints** 包含语言数据、约束核验、候选搜索与表达评价四项职责。回文工作室按任务使用镜像残差搜索、双向 Trie 搜索和多缺口联合搜索。形式核验与候选排序分别记录。

镜像笔记本在声明词表的 **180 个合成状态**上，得到的 **1,363 条单词闭合结果**与穷举一致。[技术说明与评估范围](docs/leuc.md)

## 源码版范围

源码版提供获准公开的馆藏和确定性运行入口。视频演示的是比赛版，包含更广的馆藏，并配有独立原生运行时及模型权重。macOS 和 Windows 公开安装包将另行发行。

Moby 补充发音和缩略语是可选数据。首发源码可使用随附词库。用户若具备使用官方底本的权利，可在本机生成所需补充包。[Moby 本机构建](docs/licensing/MOBY-LOCAL.md) · [镜像笔记本数据署名与许可](data/mirror-notebook/NOTICE.md)

Web Edition 处于研究阶段，将评估哪些能力可在浏览器中独立运行。

## 许可与贡献

项目自有代码在已明确的范围内适用 **GNU Affero General Public License v3.0 only**（`AGPL-3.0-only`）。海报、演示视频、界面录屏及品牌资产独立于代码许可。第三方组件、数据、文学作品及媒体各按适用条款处理。

[许可全文](LICENSE) · [逐文件许可范围](release/file-licenses.json) · [第三方声明](THIRD_PARTY_NOTICES.md) · [品牌说明](TRADEMARKS.md) · [参与贡献](CONTRIBUTING.zh-CN.md)
