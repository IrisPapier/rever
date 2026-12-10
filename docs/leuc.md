# LEuC · Language Evaluation under Constraints

[English README](../README.md) · [简体中文](../README.zh-CN.md)

LEuC combines linguistic data, formal constraints, candidate search, and evaluation. The four branches are responsibilities that can be used together. For example, a pronunciation entry supports a rhyme check, while task-specific evidence helps an author compare phrasing.

| System | Examples |
| --- | --- |
| **Linguistic Data System** | Word forms, senses, pronunciation variants, and source attribution |
| **Constraint System** | Required and prohibited letters or words, rhyme, syllable counts, and other explicit rules |
| **Searching System** | Index lookup, mirror search, and local-model proposals where available |
| **Evaluation System** | Contextual or stylistic evidence for comparing candidates, with formal checks reported separately |

## Three palindrome search mechanisms

| Mechanism | Use in the product | Implementation |
| --- | --- | --- |
| **Mirror Residual Search** | Mirror Notebook first cancels letters that already mirror one another. It uses sorted forward and reversed word lists to find a word that closes the residual or continues a viable branch. | [Notebook search](../app/palindrome-notebook.mjs) |
| **Bidirectional Trie Search** | The classic editor can search mirrored continuations from both directions when the fixed outer letters align. It can advance past a word boundary on either side. | [Product adapter](../app/palindrome-product.mjs) · [Search results](../src/engine/search/search-results.mjs) |
| **Joint Gap Search** | The service transfers the mirror requirements from a filled gap to the remaining gaps, prunes fixed-letter conflicts, and validates the reconstructed draft. | [Joint search](../frozen-engine/intelligence/joint-mirror.mjs) |

For `Step on ◇ pets!`, the outer letters match and leave `on`. Finding `no` completes the residual. Verifying the result compares the normalized sequence `steponnopets` with its reverse. The author can accept the suggestion, undo it, or keep exploring.

## Evaluation

The Mirror Notebook experiment compared indexed single-word closure with exhaustive enumeration on **180 synthetic states** from a declared lexicon. Both returned the same **1,363 single-word closures**. The experiment measures formal closure coverage in those states. It does not measure literary quality or full search coverage for other inputs.

The [product integration matrix](../integration/FEATURE-INTEGRATION.md) records feature entry points and how they use language evidence, formal checks, and local model inference. It documents the competition integration, including the competition catalogue. For the public candidate's narrower catalogue and platform variations, use the [source version notes](../release/README.md). The [source start command](../README.md#getting-started) runs deterministic features without model weights.

## 中文技术索引

回文补全有三种机制。镜像残差搜索保留未配对的字母，双向 Trie 搜索沿两端前缀树探索，多缺口联合搜索将一处填词带来的镜像要求传到另一端。形式核验与表达评价各自报告，由作者决定如何使用候选。

镜像笔记本在声明词表的 180 个合成状态上，与穷举得到的 1,363 条单词闭合结果一致。该结果只覆盖这一实验范围。另见 [回文工作室接入说明](../integration/PALINDROME-RELEASE.md)和[语言版本锁](../integration/language-lock.json)。
