# 第三方资源与作品权利

## 代码和视觉资源

| 文件 | 来源和版本 | 交付条件 |
| --- | --- | --- |
| `three.core.min.js`、`three.module.min.js`、`OrbitControls.js` | Three.js 0.180.0 / r180。逐字节与已有发布包比对。 | MIT。可修改和再分发，保留版权和许可。[上游许可证](https://github.com/mrdoob/three.js/blob/r180/LICENSE) · [随附文件](licenses/three-LICENSE.txt) |
| `globe-atmosphere.js`、`globe-coordinates.js` | Three Globe 2.41.12 发布包的氛围网格与地理坐标例程。地理半径适配为单位球，大气层增加随太阳方向变化的光晕。随附 MIT 文本与发布包一致。 | MIT。可修改和再分发，保留版权和许可。交付包含适配过的组件。[Three Globe 上游](https://github.com/vasturiano/three-globe) · [随附文件](licenses/three-globe-LICENSE.txt) |
| `earth.png` | NASA SVS #2915，`bluemarble-2048.png`，2048 × 1024。NASA/Goddard Space Flight Center Scientific Visualization Studio；Blue Marble 数据由 Reto Stöckli (NASA/GSFC) 提供。 | 可按 NASA 媒体规则重用该数据纹理。保留出处，授权范围以该影像与规则为准。[数据页](https://svs.gsfc.nasa.gov/2915/) · [NASA 媒体规则](https://www.nasa.gov/nasa-brand-center/images-and-media/) |
| `earth-clouds.jpg` | NASA Earth Observatory《The Blue Marble (2002)》的 MODIS 与极区红外云层合成。NASA 图像服务缩至 1024 × 512。Reto Stöckli 制图，Robert Simmon 增强。 | 应用按 NASA 媒体规则使用亮度遮罩绘制云层。云层是历史合成画面，首页的缓慢变化用于表现旋转。界面来源菜单署名。[数据页](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/) · [NASA 媒体规则](https://www.nasa.gov/nasa-brand-center/images-and-media/) |
| `m51.jpg` | ESA/Hubble `heic0506a`，2005-04-25，1280 × 888。原始署名为 NASA, ESA, S. Beckwith (STScI), and The Hubble Heritage Team (STScI/AURA)。 | CC BY 4.0。界面底部以可见链接完整署名并标注调色和遮罩。静态部署、比赛截图和演示均应维持这组署名及已作修改说明。[影像页](https://esahubble.org/images/heic0506a/) · [使用规则](https://esahubble.org/copyright/) · [许可](https://creativecommons.org/licenses/by/4.0/) |
| `ngc602.jpg` | ESA/Hubble `heic0702a`，2007-01-08，NASA 官方图像服务提供的无比例尺版 512 × 500 JPEG。原始署名为 NASA, ESA and the Hubble Heritage Team (STScI/AURA)-ESA/Hubble Collaboration。 | CC BY 4.0。创生星云中按需显示此星形成区的调色及遮罩版本，界面底部保留完整署名和出处。发布、截图和演示应保留完整署名、许可及修改记录。[ESA/Hubble 影像](https://esahubble.org/images/heic0702a/) · [NASA 数据档案](https://science.nasa.gov/asset/hubble/hubble-observes-infant-stars-in-nearby-galaxy/) · [使用规则](https://esahubble.org/copyright/) |
| `regions.json` | Natural Earth 1:110m Admin 0 Map Units 5.1.1，共 183 个官方地图单元。只保留地图单元名称、所属大洲和六位小数坐标，重排环方向并逐要素核对边。法属圭亚那与欧洲法国为独立地图单元。 | Natural Earth 将矢量地理数据放入公共领域，允许修改与再分发。界面提供数据署名。[发布页](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-admin-0-details/) · [官方压缩包](https://naturalearth.s3.amazonaws.com/110m_cultural/ne_110m_admin_0_map_units.zip) · [使用条款](https://www.naturalearthdata.com/about/terms-of-use/) |

## 文学书目与英译

目录保留事实性书目与来源超链接。正文可通过对应出处阅读。此仓库附有 World English Bible 英译的 5 份选段，作品页保留章节、译者和来源。发行方声明英译文本为公版并允许复制分发。“World English Bible”为 eBible.org 的商标，标识原译文或忠实摘录。项目代码许可与该译本权利分别适用。

- [World English Bible 发行方权利说明](https://ebible.org/bible/details.php?id=engwebp)
- [英译版本使用与商标说明](https://www.ebible.org/eng-web/webfaq.htm)

## OpenCC Chinese reading script

The public reader uses adapted `TSCharacters.txt` and `TSPhrases.txt` data from
[OpenCC 1.1.9](https://github.com/BYVoid/OpenCC/tree/ver.1.1.9), copyright
the [OpenCC contributors](https://github.com/BYVoid/OpenCC/blob/ver.1.1.9/AUTHORS), under the [Apache License, Version 2.0](licenses/opencc-LICENSE.txt).
The browser tables retain the first target per entry and apply the longest
matching phrase before single-character substitutions. This is a display
transformation. Bundled English excerpts retain their source spelling.

Traditional display also uses the same release's
[STCharacters.txt](https://github.com/BYVoid/OpenCC/blob/ver.1.1.9/data/dictionary/STCharacters.txt)
and [STPhrases.txt](https://github.com/BYVoid/OpenCC/blob/ver.1.1.9/data/dictionary/STPhrases.txt)
dictionaries. These files are loaded on demand. Both sets are attribution-preserving display transforms.

## 项目图标

`assets/orbit-icon.png` 由 RÊVER 项目内的 Python 程序绘制，编程使用 Codex 辅助，无第三方图像输入。品牌使用范围见[品牌说明](../TRADEMARKS.md)。
