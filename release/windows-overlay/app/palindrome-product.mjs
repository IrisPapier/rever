// SPDX-License-Identifier: AGPL-3.0-only
import { createPalindromeSearchAdapter } from '../src/engine/search/palindrome-adapter.mjs';
import { searchPalindromeTrie } from '../src/engine/search/search-results.mjs';
if (new URLSearchParams(location.search).get('embed') === 'universe') {
    const style = document.createElement('style');
    style.textContent = `
    :root{color-scheme:dark;background:#101624}
    body{color:#edf0f7;background:#101624;max-width:62rem;padding:clamp(.85rem,2.5vw,1.7rem)}
    :is(button,select,input){color:#edf0f7;background:#18212f;border-color:#3d4a5e}
    :is(button,select):hover:not(:disabled){background:#273244;border-color:#8195aa}
    :is(button,select,input,textarea,summary):focus-visible{outline:2px solid #b1cbe6;outline-offset:2px}
    textarea{background:#171e2a;color:#edf0f7;border-color:#465568;line-height:1.6;min-height:7.5rem}
    :is(fieldset,details,#preview>section){border-color:#384557}
    summary{cursor:pointer;color:#ecd2a5}
    #state,#note,small{color:#bdc8d9}
    mark,.pair.active{background:#314b61;color:#f1f7ff}
    .pair{border-bottom-color:#819ab3}
    @media(max-width:600px){button,select{min-height:2.25rem}.row{gap:.35rem}}
  `;
    document.head.append(style);
}
const labels = new Map(Object.entries({
    'Drafts': '草稿', 'New draft': '新建草稿', 'Try an example': '试用示例', 'Choose…': '选择…',
    'Title': '标题', 'Writing area': '写作区',
    '◇ marks an open gap. Spaces, line breaks and typed ellipses are ordinary writing.': '◇ 标记空缺。空格、换行和省略号是普通文本。',
    'Start from sides': '从两侧开始', 'Start from middle': '从中间开始', 'Insert gap': '插入空缺',
    'Undo': '撤销', 'Redo': '重做', 'Inspect pairs': '检查镜像配对', 'Word hints': '单词提示', 'Find completions': '查找补全',
    'Mirror preview': '预览镜像', 'Hide feedback': '隐藏反馈', 'Explore mirror branches': '探索镜像分支',
    'Literary vocabulary': '文学词汇', 'Gap': '空缺', 'Add word': '添加单词', 'before gap': '在空缺前', 'after gap': '在空缺后', 'Hints': '提示模式',
    'Sentence': '句子', 'Poetry': '诗歌', 'Sentence-like': '近似句子', 'Poem / phrase': '诗歌／短语',
    'Find a place for my word': '查找可插入单词的位置', 'Word': '单词',
    'At the end': '在末尾',
    'Any open gap or word boundary': '任意空缺或词边界', 'Selected gap only': '仅选中空缺', 'Selected gap': '选中的空缺',
    'Writing practice': '写作练习', 'Exercise': '练习', 'Mirror a word': '镜像单词',
    'Find a center': '寻找中心', 'Match a phrase': '匹配短语', 'Your word': '你的单词',
    'Check pairing': '检查配对', 'Give me a clue': '给我提示', 'Show one answer': '显示一个答案',
    'Draft backup and word list': '草稿备份与词表', 'Drafts save in this browser when storage is available. Export a backup to move them between browsers.': '存储可用时，草稿会保存在此浏览器。可导出备份以迁移草稿。',
    'Export drafts': '导出草稿', 'Import drafts': '导入草稿', 'Add a local word list': '添加本地词表',
    'Run checks': '运行检查', 'Download offline app and source': '下载离线应用和源码',
    'Try as draft': '另存为草稿', 'Apply to this draft': '直接采纳', 'One clue': '一条提示', 'See the insertion': '查看插入内容',
    'Your word fits on its own.': '可以直接插入该词。', 'Try repeating your word.': '试试重复该词。',
    'Verified placements · choose how much to reveal.': '已验证的插入位置，可按需查看提示。',
    'No placement found with up to two connecting words.': '使用至多两个连接词，未找到插入位置。',
    'Place one gap at a mirrored center, or place two around its single center letter.': '请在镜像中心放一个空缺，或在中心字母两侧各放一个空缺。',
    'No additional verified expansion found in this search.': '本次搜索未找到其他已验证扩展。',
    'Verified alternatives': '已验证的替代项', 'No completion found.': '未找到补全。',
    'Start writing, or choose a starting point below.': '开始写作，或选择下方的起点。',
    'Untitled': '未命名', 'Search budget reached': '达到搜索预算', 'Search states visited': '已访问搜索状态',
    'Place a word · cat question': '插入单词 · 关于猫的问句', 'Longer hint · unfinished question': '较长提示 · 未完成的问句',
    'Iris · find a useful hint': 'Iris · 查找提示', 'Sun in … in us': 'Sun in … in us', 'Multiple gaps': '多个空缺',
    'Middle seed · Ada': '从中间开始 · Ada', 'Find a short completion': '查找简短补全',
    'Compare hint styles': '比较提示风格', 'Live …': 'Live …',
    'Syncing draft…': '正在同步草稿…', 'Draft saved on this device': '草稿已保存在本机',
    'Application save unconfirmed · export a backup': '应用保存尚未确认 · 请导出备份',
    'Saved in this browser': '已保存在此浏览器', 'Saved as a separate copy after another edit': '检测到另一处修改，已另存为副本',
    'Session only · export a backup': '仅在当前会话保留 · 请导出备份',
    'One word or phrase per line. Imported spellings can appear in hints. Grammatical labels are supplied for the built-in vocabulary.': '每行一个单词或短语。导入的词语可能出现在提示中。内置词表提供语法标记。',
    'Write a few English letters to inspect their pairs.': '请输入几个英文字母，再检查配对。',
    'Close the gaps': '闭合空缺', 'Preserves your typed spacing': '保留你输入的空格', 'Pair across a new center': '围绕新中心配对',
    'See verified finish': '查看已验证的完整写法',
    'Inspect the outer pair first. Filling this gap cannot change those two letters.': '请先检查外侧配对。填补这个空缺无法改变那两个字母。',
    'No short word route found at this edge.': '在空缺这一侧未找到简短的单词补全。',
    'A different place to add a word': '在别处添加一个词',
    'Each preview keeps the written words and tries one new gap inside the line.': '每条预览均保留已写的词，并在行内尝试一个新的空缺。',
    'Explore grammar-only ideas': '仅按语法探索', 'Explore a one-word cut': '尝试删去一个词',
    'One-word cut · verified when gaps close': '删去一词 · 闭合空缺后已验证', 'No single-word cut closed this draft.': '删去任一单词都未能闭合这篇草稿。',
    'Verified completions': '已验证的补全', 'No completion found in this limited search.': '本次有限搜索未找到补全。',
    'Enter one English word.': '请输入一个英语单词。', 'Choose a passage up to 8,000 characters for this search.': '用于搜索的文本最多为 8,000 个字符。',
    'Looking for a place…': '正在查找可插入位置…', 'Inspect the outer pair before extending this gap.': '扩展该空缺前，请先检查外侧配对。',
    'Both sides already have equal mirror letters.': '两侧的镜像字母已相等。',
    'Letter mirror; choose spacing as you write': '按字母镜像，空格可自行调整',
    'Enter some letters to try a completion.': '请输入字母，再尝试补全。',
    'Add one word after “Live” to make a palindrome.': '在 “Live” 后加一个单词，组成回文。',
    'Fill the gap with an animal to make a question. Other exact completions are welcome.': '用动物名称补全问句。也可以尝试其他准确的补全。',
    'Keep both names. Find a word or abbreviation that mirrors “and”.': '保留两个名字，找一个与 “and” 镜像配对的单词或缩写。',
    'Read the letters of live backwards. Can you give that sequence a word boundary?': '倒着读 live 的字母。这串字母能单独成词吗？',
    'Close the outer pairs. The remaining letters on the left are ta. What short word ends in at?': '先配对外侧字母。左侧剩下 ta。想想哪个短词以 at 结尾？',
    'Iris matches Siri, and pat matches tap. Read and from the end.': 'Iris 与 Siri 配对，pat 与 tap 配对。试着倒读 and。',
    'Choose a text file under 5 MB.': '请选择小于 5 MB 的文本文件。', 'Choose a RÊVER backup.': '请选择有效的 RÊVER 备份文件。',
    'Could not read the word list.': '无法读取词表。',
    'Alternative gap placement · exact letter match': '在其他位置留空 · 字母完全匹配',
    'Verified with gaps closed': '空缺闭合后已验证', 'Verified with the gap closed': '空缺闭合后已验证',
    'Verified mirror expansion': '已验证的镜像扩展', 'complete with gaps closed': '闭合空缺即可完成', 'continuation': '续写方案',
    'Closes this draft': '可闭合这篇草稿', 'A verified finish is available': '已有可验证的完整写法',
    'Grammar exploration': '语法探索', 'Continues a noun sequence': '延续名词序列',
    'Can describe the following noun': '可修饰后面的名词', 'Open poetic phrasing': '可按诗歌语序组织',
    'Starts a new sentence': '开启新句子', 'Can complete the noun phrase': '可补全名词短语',
    'Possible object of a preposition': '可作介词的宾语', 'Possible singular predicate': '可作单数谓语',
    'Possible past-tense predicate': '可作过去时谓语', 'Possible object or complement': '可作宾语或补语',
    'Can follow an adjective': '可接在形容词之后', 'Fits the available letters': '符合可用字母',
    'Requested is pairs with sin': '指定的 is 可与 sin 配对',
    'Subject and object favor a finite verb': '主语和宾语之间优先考虑限定动词',
    'Sentence prefers the coordinated insertion': '句子优先考虑并列结构的插入方式',
    'Preserve text, spacing and punctuation': '保留原有文字、空格和标点',
    'Only the selected gap is used': '仅填补选中的空缺',
    'Arbitrary submitted words need no dictionary entry': '用户指定的词可以不在词表中',
    'A conflict remains unresolved': '保留尚未解决的字母冲突',
    'Four-word witness for the next move': '下一步可用四词方案验证',
    'Right-edge index handles exact and extended words': '右侧索引处理完全匹配及可延伸的词',
    'Short words can consume part of a mirror': '短词可配对一部分镜像字母',
    'Find a three-word question repair': '找到三个词修补问句的方案',
    'Every completed phrase verifies': '已补全的短语均通过回文核验',
    'Sentence gives a possible plural predicate': '句子提示可用的复数谓语',
    'Poetry permits a noun sequence': '诗歌可使用连续名词',
    'A fixed conflict stops hint generation': '已有字母冲突时不生成提示',
    'A multi-gap insertion targets exactly one edge': '多个空缺时仅在指定的一侧插入',
    'Custom phrases retain spacing': '保留自定义短语的空格',
    'Literary register is recorded': '词表记录文学语体',
    'Punctuation remains distinct from gap notation': '区分标点和空缺标记',
    'Unconstrained edge never yields arbitrary words': '没有字母约束的一侧也不随意给词',
    'Discover interior DNA / and bridge': '在内部找到 DNA 与 and 的配对',
    'Direct mirror closes first': '优先考虑可直接闭合的镜像',
    'Word hint has a verifiable next step': '单词提示提供可验证的下一步'
}));
const editable = document.querySelector('#editor');
const preview = document.querySelector('#preview');
const dynamic = new WeakMap();
let lang = 0;
let searchReport = null;
const report = document.createElement('small');
report.setAttribute('aria-live', 'polite');
document.querySelector('#note').after(report);
const patterns = [
    [/^Verified alternatives · showing (\d+) of (\d+)$/, ([, shown, total]) => '已验证的替代项 · 显示 ' + shown + ' / ' + total],
    [/^(\d+) fixed pairs?\.\s*(Can close now\.)?$/, ([, count, close]) => '已固定 ' + count + ' 对字母。' + (close ? '现在可以闭合。' : '')],
    [/^Outside the open gaps, “(.+)” faces “(.+)”\.$/, ([, left, right]) => '在空缺之外，“' + left + '” 与 “' + right + '” 相对。'],
    [/^Center if closed: (.+)$/, ([, value]) => '闭合后的中心字母 · ' + value],
    [/^Outside the A–Z comparison: (.+)$/, ([, value]) => '不参与 A–Z 字母比较 · ' + value],
    [/^Added mirror letters: (.+)$/, ([, value]) => '新增的镜像字母 · ' + value],
    [/^Palindrome hints for gap (\d+) · (sentence|poetry)$/, ([, gap, mode]) => '空缺 ' + gap + ' 的回文提示 · ' + (mode === 'sentence' ? '句子' : '诗歌')],
    [/^If you close the gaps now, (\d+) outer pairs agree\. The remaining middle reads “(.+)”\.$/, ([, count, middle]) => '立即闭合空缺时，外侧有 ' + count + ' 对字母一致。剩余中间部分为 “' + middle + '”。'],
    [/^Try without “(.+)”$/, ([, word]) => '尝试去掉 “' + word + '”'],
    [/^Mirror “(.+)”$/, ([, word]) => '镜像 “' + word + '”'],
    [/^Before “(.+)”$/, ([, word]) => '在 “' + word + '” 之前'],
    [/^Gap (\d+)$/, ([, gap]) => '空缺 ' + gap],
    [/^Insert “(.+)” before “(.+)”$/, ([, word, before]) => '在 “' + before + '” 之前插入 “' + word + '”'],
    [/^Then add “(.+)” at gap (\d+) and close$/, ([, word, gap]) => '接着在空缺 ' + gap + ' 插入 “' + word + '” 并闭合'],
    [/^Pairs (\d+) existing outer letters?$/, ([, count]) => '可配对 ' + count + ' 个已有的外侧字母'],
    [/^Base verb after “(.+)”$/, ([, word]) => '可在 “' + word + '” 后使用动词原形'],
    [/^Possible predicate after “(.+)”$/, ([, word]) => '可作 “' + word + '” 后的谓语'],
    [/^A connecting word is “(.+)”\.$/, ([, word]) => '可以用 “' + word + '” 连接。'],
    [/^(\d+) word entries$/, ([, count]) => count + ' 个词条'],
    [/^(\d+) \/ (\d+) checks passed$/, ([, passed, total]) => '已通过 ' + passed + ' / ' + total + ' 项检查'],
    [/^(\d+) word-list lines loaded\.( Export a backup to retain these words\.)?$/, ([, count, backup]) => '已加载 ' + count + ' 行词语。' + (backup ? '请导出备份以保留这些词语。' : '')],
    [/^Imported (\d+) drafts as separate copies\.( Available for this session\.)?$/, ([, count, session]) => '已将 ' + count + ' 份草稿导入为独立副本。' + (session ? '仅在当前会话保留。' : '')],
    [/^Exact palindrome · (.+) · (\d+) mirror pairs(?:, center “(.+)”)?\.$/, ([, text, pairs, center]) => '完全回文 · ' + text + ' · ' + pairs + ' 对镜像字母' + (center ? '，中心为 “' + center + '”。' : '。')],
    [/^(\d+) outer pairs line up\. Next, “(.+)” faces “(.+)”\.$/, ([, count, left, right]) => '外侧 ' + count + ' 对字母一致。下一对为 “' + left + '” 和 “' + right + '”。']
];
function translatedLabel(value) {
    var _a, _b, _c;
    if (labels.has(value))
        return labels.get(value);
    const lesson = value.indexOf('   ');
    if (lesson > 0 && labels.has(value.slice(0, lesson)))
        return labels.get(value.slice(0, lesson)) + value.slice(lesson);
    for (const [pattern, format] of patterns) {
        const match = pattern.exec(value);
        if (match)
            return format(match);
    }
    const suffix = /^(.+) · (complete with gaps closed|continuation)$/.exec(value);
    if (suffix)
        return ((_a = translatedLabel(suffix[1])) !== null && _a !== void 0 ? _a : suffix[1]) + ' · ' + labels.get(suffix[2]);
    const check = /^(Pass|Check) · (.+)$/.exec(value);
    if (check)
        return (check[1] === 'Pass' ? '通过' : '待检查') + ' · ' + ((_b = labels.get(check[2])) !== null && _b !== void 0 ? _b : check[2]);
    if (value.startsWith('Grammar exploration · ')) {
        const reason = value.slice('Grammar exploration · '.length);
        return labels.get('Grammar exploration') + ' · ' + ((_c = translatedLabel(reason)) !== null && _c !== void 0 ? _c : reason);
    }
    if (value.endsWith('.')) {
        const sentences = value.slice(0, -1).split('. ');
        const translated = sentences.map(part => translatedLabel(part));
        if (translated.every(Boolean))
            return translated.join('。') + '。';
    }
}
let traditionalLabel;
let localeRevision = 0;
const scriptOf = value => traditionalLabel ? traditionalLabel(value) : value;
function translateText(value) {
    const stripped = value.trim();
    const translated = translatedLabel(stripped);
    return translated ? value.replace(stripped, scriptOf(translated)) : value;
}
function translate() {
    observer.disconnect();
    document.documentElement.lang = lang ? (traditionalLabel ? 'zh-Hant' : 'zh-Hans') : 'en';
    editable.placeholder = lang ? scriptOf(labels.get('Start writing, or choose a starting point below.')) : 'Start writing, or choose a starting point below.';
    document.querySelector('#site').setAttribute('aria-label', lang ? scriptOf('查找位置') : 'Where to search');
    document.querySelector('#wanted').placeholder = lang ? scriptOf('例如 car') : 'e.g. car';
    document.querySelector('#title').placeholder = lang ? scriptOf('未命名') : 'Untitled';
    for (const pair of preview.querySelectorAll('.pair')) {
        const index = Number(pair.dataset.pair) + 1;
        pair.setAttribute('aria-label', lang ? scriptOf('第 ' + index + ' 对字母中的 ') + pair.textContent : pair.textContent + ' in pair ' + index);
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        if (text.parentElement.closest('script,style,textarea,.reading,mark,#shelf option:not([data-untitled]),[data-original],#note + small'))
            continue;
        const prior = dynamic.get(text);
        const source = (prior === null || prior === void 0 ? void 0 : prior.last) === text.data ? prior.source : text.data;
        const translated = lang ? translateText(source) : source;
        dynamic.set(text, { source, last: translated });
        if (text.data !== translated)
            text.data = translated;
    }
    if (searchReport) {
        report.textContent = ' · ' + (lang ? scriptOf(labels.get('Search states visited')) : 'Search states visited') + ' ' + searchReport.visited
            + ' / ' + searchReport.budget + (searchReport.coverage === 'truncated' ? ' · ' + (lang ? scriptOf(labels.get('Search budget reached')) : 'Search budget reached') : '');
    }
    else
        report.textContent = '';
    observer.observe(document.body, { childList: true, characterData: true, subtree: true });
}
const observer = new MutationObserver(translate);
window.addEventListener('message', async (event) => {
    var _a;
    if (event.origin === location.origin && event.source === parent && [0, 1].includes((_a = event.data) === null || _a === void 0 ? void 0 : _a.reverLocale)) {
        const revision = ++localeRevision;
        const converter = event.data.reverScript === 'zh-Hant' ? await import('../universe/chinese-script.mjs')
            .then(module => module.loadTraditionalChinese()).catch(() => null) : null;
        if (revision !== localeRevision)
            return;
        lang = event.data.reverLocale;
        traditionalLabel = converter;
        translate();
    }
});
if (parent !== window)
    parent.postMessage({ reverLocaleReady: true }, location.origin);
const engine = window.reverPalindromeSearch;
if (engine) {
    let raw;
    const adapter = createPalindromeSearchAdapter({ ...engine, exploreTrie(...args) {
            raw = engine.exploreTrie(...args);
            return raw;
        } });
    // The classic editor receives its original rows. The shared facade exposes search coverage.
    window.exploreTrie = (parts, dictionary, literary, mode, existing) => {
        searchReport = searchPalindromeTrie({ adapter, parts, dictionary, literary, mode, existing });
        return raw;
    };
    document.body.addEventListener('click', () => { searchReport = null; }, true);
    editable.addEventListener('input', () => { searchReport = null; });
}
translate();
