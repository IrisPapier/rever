# RÊVER source edition · 源码版本

Start either source layout with Node.js 24 and `node scripts/start-local.mjs`. The checked-in root is the macOS-oriented source layout. For the Windows source layout, copy [windows-overlay/](windows-overlay/) onto an independent copy of the root and remove exactly the paths in `windowsOverlay.removeForWindows` in [source-lock.json](source-lock.json). Start from that independent copy. The native launchers depend on the platform runtimes and package manifests.

根目录以 macOS 源码为基准。若要装配 Windows 源码，请将 [windows-overlay/](windows-overlay/) 按相对路径覆盖到独立副本，并按 [版本锁](source-lock.json) 中的 `windowsOverlay.removeForWindows` 删除该副本内专用文件。两个源码布局均使用 Node.js 24，执行 `node scripts/start-local.mjs`。

| Component | Source edition |
| --- | --- |
| Product and engine · 产品和引擎 | UI baseline `274cfca`, language engine `8dfa077`, API 1.2. |
| Notebook data · 镜像笔记本数据 | Shared data version `20261210.1`. The companion attribution and source files ship together. |
| Literary Universe · 文学星海 | Public bibliography and five World English Bible excerpts. 参赛版完整馆藏有独立授权范围。 |
| Moby · 补充发音和缩略语 | Optional local build. The default source release uses its other bundled dictionaries. 默认版可用其余词库。 [Local recipe](../docs/licensing/MOBY-LOCAL.md) |
| Native runtimes · 原生运行时 | Runtime configuration references are included. Weights, Python and Java runtimes, native installers, and the competition video are separate distribution assets. |
| Web Edition | Research direction. The source launcher serves a local browser interface. |

[File-level licence scope](file-licenses.json) · [Third-party terms](../THIRD_PARTY_NOTICES.md)
