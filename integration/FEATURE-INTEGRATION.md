# 正式产品功能接入矩阵

Mac 使用 Language Intelligence 1.0 RC，提交 8dfa077，v1.2，配置 mlx-context-directed。表中「模型」指真实本机推理，查找、证据按来源明确列出。稳定基础来自 8858b85，正式 Mac 回文与标语应用冻结清单选定的 5498b84 策略。实验人物补写、二次文案审阅及 8B 模型均未启用。

| 产品入口 | 实际输入、接口和执行路线 | 失败时行为 |
| --- | --- | --- |
| Best Word Finder | Toolkit。原稿及 ◇ 或 UTF-16 选区、拼写词性与正文约束，POST /v1/recommend。默认 guided，RoBERTa CPU 加 Qwen MLX；应用前核对候选编辑范围。 | 服务不可用时可使用已有本地词汇工具；未得到核验候选时说明搜索结果。 |
| Word Finder | Toolkit。条件、范围、排序和分页，POST /v1/recommend，普通拼写按语言数据确定性查找；按释义查找使用 WordNet、MiniLM 和所需语义协助。 | 普通词汇工具保留本地筛选。语义来源不足时提示。 |
| Dictionary | Toolkit。词或短语，POST /v1/dictionary，WordNet、词法及短语索引。保留义项与来源。 | 局部词典仍可查询已有收录。 |
| Phrase Finder | Toolkit。按意义查询，或向草稿选区/空缺提供文字和方向，POST /v1/recommend。缺口为 context，释义可使用术语索引和本机模型。 | 可明确显示无合适候选或工具不可用。 |
| Creative Writing | Toolkit，以及文字游戏和缺字文原生工作室的选区辅助。POST /v1/recommend。上下文模式使用 Qwen。缺字文强制转入原有禁止字母规则。 | 条件与固定文字冲突时保留原稿；本次未找到候选时说明。 |
| Palindrome | 回文工作室共用正文与约束。生成通过 POST /v1/recommend 使用冻结 Mac 读法，单处与多处按编辑范围联合应用。POST /v1/verify 核对正文。Mirror Notebook 的逐词、句型、固定首尾与可恢复分支在 Worker 内纯确定性执行。 | 保留草稿、撤销及离线镜像检查。候选分为推荐、核验形式、结构素材及未完成分支。 |
| Slogan | 标语工作室同一编辑器。新写和局部补全分别显式选择。请求包含创作方向、可视化硬约束及整稿场景。POST /v1/recommend，Mac 使用冻结的 context 文案策略。 | 按合法候选和实际依赖状态展示反馈。 |
| Poetry | 诗歌工作室同一编辑器。整稿从方向输入走自动 hybrid；局部补全才传选区或含 ◇ 正文。可组合必含词、禁用词、篇幅和音律。POST /v1/recommend 与 POST /v1/verify，整稿用 MLX verse。 | 标明空结果、冲突、忙碌、加载或降级。 |
| Acrostic | 藏头工作室将行首字母和行数送至同一 v1 接口。整稿由 MLX verse 生成，经确定性硬约束验证。 | 缺少行首字母会就地提示；保留本地首字母观察。 |
| Checker | Toolkit 的 POST /v1/evaluate，profile=checker。RÊVER 局部规则、Harper、spaCy、LanguageTool。 | 按提供器区分已有诊断和暂不可用项，冷启动状态可见。 |
| Writing Evaluator | Toolkit 的 POST /v1/evaluate，profile=writing。词形、语法、频率、重复与规则证据。 | 支持已有确定性本地评价，不将部分证据描述为完整评价。 |
| 词义、语境与押韵 | 全局附属工具。释义查找与词义消歧走 /api/universe-meaning、/api/universe-interpret，再转发正式服务。押韵走 /api/universe-rhyme 及语言数据。选区保留 UTF-16 原始偏移。 | 使用已收录读法、确定性证据或可见的不可用状态。 |
| 地球、阅读、搜索、收藏 | 与语言服务独立。2e56ff1 中国受控馆藏，保留 ID、历史译本、来源、书目和收藏。 | 列表模式可继续阅读；部分自译、导读和解谜注释暂缓发放。 |
| 我的星系与草稿 | 同源本机 JSON。写入确认后提示保存，已有作品保持 ID 与恒星关系。启动器的状态目录复用原浏览器地址。 | 本地写入失败时保留浏览器副本，给出备份入口。见 [本机存储](PERSONAL-STORAGE.md)。 |

Toolkit 沿用旧调用面板以维持已验收的词库与候选操作，并使用统一深色样式。普通视图收起模型名称与候选轨迹。创作工作室直接在当前正文中应用结果，正式入口无需在两个草稿间往返。
