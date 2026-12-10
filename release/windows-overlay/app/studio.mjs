// SPDX-License-Identifier: AGPL-3.0-only
const copy = {
    'missing-nominal': ['The determiner needs a noun phrase here.', '这里的限定词需要接名词短语。'],
    'determiner-number': ['Check number agreement between the determiner and noun.', '请检查限定词与名词的单复数是否一致。'],
    'article-sound': ['Choose a or an according to the following sound.', '请按下一词的起始音选择 a 或 an。'],
    'preposition-case': ['Use the object pronoun after this preposition.', '该介词后应使用宾格代词。'],
    'subject-agreement': ['Check agreement with the subject pronoun.', '请检查动词与主语代词是否一致。'],
    'missing-finite-verb': ['This clause appears to be missing a finite verb.', '这个分句可能缺少限定动词。'],
    'finite-verb-form': ['Check the finite verb form after the subject.', '请检查主语后的限定动词形式。'],
    'noun-subject-agreement': ['Check agreement with the noun subject.', '请检查动词与名词主语是否一致。'],
    'perfect-participle': ['The perfect construction uses a past participle.', '完成体需要用过去分词。'],
    'indirect-object-case': ['Use the object form for the recipient.', '表示接受者时请使用宾格。'],
    'modal-base-form': ['Use the base form after this modal.', '该情态动词后应使用动词原形。'],
    'infinitive-complement': ['This verb needs an infinitive here. Check the phrase after to.', '此处动词需要不定式，请检查 to 后的短语。'],
    'auxiliary-before-to-phrase': ['Check whether the auxiliary fits the following to phrase.', '请检查该助动词能否与后面的 to 短语搭配。'],
    'subject-fragment': ['This finite phrase may need a subject in the draft.', '该限定谓语放入草稿后可能缺少主语。'],
    scopedGrammar: ['No issue found by the supported local rules.', '现有局部规则未检出问题。'],
    grammarSkipped: ['Candidates excluded by grammar or context checks', '因语法或上下文检查排除的候选'],
    extendedContext: ['Additional context counts (two words left / two words right / start / end)', '扩展上下文计数（左两词／右两词／开头／结尾）'],
    role: ['Grammatical role', '句法功能'], lemma: ['Base entry', '词典原形'], person: ['Person', '人称'], number: ['Number', '数'],
    dictionaryUsage: ['Usage', '用法'],
    dictionaryReadings: ['Source-attested readings', '词库收录读法'],
    dictionaryLexical: ['Spelling, pronunciation or word-class evidence is available. No sourced definition is available.', '有拼写、发音或词性证据，暂无来源释义。'],
    dictionaryUsageOnly: ['Usage evidence is available. No WordNet definition is available.', '有用法证据，暂无 WordNet 释义。'],
    dictionaryCore: ['Core spelling inventory', '核心拼写词表'],
    dictionaryLemma: ['Definition indexed under the base form', '归在原形下的释义'],
    subordinator: ['Subordinating conjunction', '从属连词'],
    PART: ['Particle', '小品词'], ABBR: ['Abbreviation', '缩写'], UNCLASSIFIED: ['Unclassified form', '未分类词形'],
    pronoun: ['Pronoun', '代词'], reflexive: ['Reflexive pronoun', '反身代词'],
    demonstrative: ['Demonstrative pronoun', '指示代词'], indefinite: ['Indefinite pronoun', '不定代词'],
    interrogative: ['Interrogative pronoun', '疑问代词'], relative: ['Relative pronoun', '关系代词'],
    reciprocal: ['Reciprocal pronoun', '相互代词'],
    relatedPronouns: ['Related forms', '同组词形'],
    reflexiveUse: ['Refers back to the same participant, or adds emphasis.', '回指同一参与者，也可用来强调。'],
    demonstrativeUse: ['Points to people or things in the situation or text.', '指向情境或文中提到的人或事物。'],
    indefiniteUse: ['Refers to people or things without naming them individually.', '指代未逐一说明身份的人或事物。'],
    interrogativeUse: ['Asks about a person, thing, choice, or possession.', '用于询问人物、事物、选择或归属。'],
    relativeUse: ['Introduces a relative clause.', '引导关系从句。'],
    reciprocalUse: ['Describes a relationship or action between participants.', '表示参与者之间相互的动作或关系。'],
    'singular-they': ['This family also refers to one person.', '这一组也可指单个人。'],
    'singular-or-plural': ['Can refer to one person or several people.', '可指一人或多人。'],
    subject: ['Subject pronoun', '主格代词'], object: ['Object pronoun', '宾格代词'],
    'possessive-determiner': ['Possessive determiner', '物主限定词'], 'possessive-pronoun': ['Possessive pronoun', '物主代词'],
    singular: ['Singular', '单数'], plural: ['Plural', '复数'],
    tagline: ['Freedom within constraints', '在限制中自由创作'],
    level2: ['Extreme constraints', '极限约束'], level0: ['Language utilities', '语言工具'], level1: ['Constrained writing', '约束创作'],
    palindrome: ['Palindrome Studio', '回文工作室'], words: ['Word Finder', '单词检索'], best: ['Best Word Finder', '上下文选词'],
    crossword: ['Crossword Solver', '填字辅助'], dictionary: ['Dictionary', '词典'], writing: ['Writing Evaluator', '写作评价'],
    check: ['Spelling & Grammar Check', '拼写与语法检查'], phrase: ['Phrase Finder', '短语检索'], creative: ['Creative Writing Studio', '创意写作工作室'],
    palindromeIntro: ['Write a letter palindrome, explore mirror branches, and try a result in a separate draft.', '创作字母回文、探索镜像分支，并将候选存为独立草稿。'],
    wordsIntro: ['Combine English spelling and word-class filters. ? matches one character and * matches any number.', '组合英语拼写和词性条件。? 匹配一个字符，* 匹配任意数量。'],
    bestIntro: ['Place ◇ in a sentence or select one word to explore replacements. Ranking uses WordNet examples and optional word-frequency preferences. Review the meaning in context before using a candidate.', '在句中放置 ◇，或选中一个词查找替换项。排序参考 WordNet 用例和词频偏好。采用前请判断上下文含义。'],
    crosswordIntro: ['Enter crossing letters and use ? for unknown squares. The search uses the letter pattern.', '输入已知交叉字母，用 ? 表示未知格。搜索依据字母模式。'],
    dictionaryIntro: ['Look up English senses, examples, forms and available ARPABET pronunciations.', '查询英语释义、例句、词形及可用的 ARPABET 发音。'],
    writingIntro: ['Inspect evidence for English word forms, local grammar, frequency and repetition. ◇ marks an unfinished part.', '查看英语词形、局部语法、词频和重复情况。◇ 表示未完成部分。'],
    checkIntro: ['Review possible spelling and grammar issues. Your draft stays editable.', '查看可能的拼写和语法问题，草稿可随时编辑。'],
    phraseIntro: ['Search attested WordNet phrases, or place ◇ in a draft for a two- or three-word fill from WordNet examples.', '查找 WordNet 收录的短语，或在草稿中放置 ◇，根据 WordNet 用例检索二至三词补全。'],
    creativeIntro: ['Start a line and add ◇ to try word or phrase fills from WordNet examples. The preset provides a starting point. The keyword, word counts and fill pattern are checked on each result.', '写下一行并添加 ◇，从 WordNet 用例中尝试词语或短语补全。预设提供起点，候选逐项核验关键词、词数与补全模式。'],
    prefix: ['Starts with', '开头'], suffix: ['Ends with', '结尾'], contains: ['Contains', '包含'], excludes: ['Excludes', '排除'],
    pattern: ['Letter pattern', '字母模式'], min: ['Minimum characters', '最少字符'], max: ['Maximum characters', '最多字符'],
    pos: ['Part of speech', '词性'], any: ['Any', '不限'], anagram: ['Exact anagram', '全部字母重组'], letters: ['Available letters', '可用字母'],
    NOUN: ['Noun', '名词'], VERB: ['Verb', '动词'], ADJ: ['Adjective', '形容词'], ADV: ['Adverb', '副词'], PROPN: ['Proper noun', '专有名词'],
    PRON: ['Pronoun', '代词'], AUX: ['Auxiliary', '助动词'], DET: ['Determiner', '限定词'], ADP: ['Adposition', '介词'],
    CONJ: ['Conjunction', '连词'], COMPL: ['Complementizer', '补语标记'], INTJ: ['Interjection', '感叹词'],
    search: ['Search', '搜索'], evaluate: ['Evaluate', '评价'], review: ['Check draft', '检查草稿'], look: ['Look up', '查询'],
    fill: ['Find fills', '查找补全'], replace: ['Find replacements for selection', '查找选中文字的替换项'],
    addGap: ['Insert ◇', '插入 ◇'], draft: ['English draft', '英语草稿'], word: ['Word', '单词'],
    phrasePrompt: ['Phrase or English draft', '短语或英语草稿'], preference: ['Frequency preference', '词频偏好'],
    familiar: ['Favor familiar words', '偏好常见词'], neutral: ['Ignore frequency', '忽略词频'], uncommon: ['Favor less frequent words', '偏好低频词'],
    preset: ['Preset', '预设'], custom: ['Custom', '自定义'], slogan: ['Slogan', '标语'], ads: ['Advertisement', '广告'], poetry: ['Poetry', '诗歌'],
    keyword: ['Required word', '指定单词'], minWords: ['Minimum words', '最少词数'], maxWords: ['Maximum words', '最多词数'],
    fillPattern: ['Fill pattern', '补全模式'], loading: ['Working…', '处理中…'], empty: ['No matching results in this search.', '本次搜索没有匹配结果。'],
    showing: ['Shown', '显示'], candidates: ['Candidates considered', '参与排序的候选'], preview: ['Use in draft', '用于草稿'],
    used: ['Draft updated.', '草稿已更新。'], evidence: ['Evidence', '依据'], model: ['DistilBERT MLM and PLL unavailable.', 'DistilBERT MLM 和 PLL 不可用。'],
    corescope: ['Representative forms in the core dictionary', '核心词库代表词形'], more: ['Results are limited to the first 150 entries.', '结果最多显示前 150 条。'],
    unverified: ['Lexical evidence incomplete', '词汇证据不足'], unknownRule: ['Outside the local agreement rule', '超出局部一致性规则范围'],
    count: ['Keys scanned', '已扫描词条'], corrections: ['Possible dictionary spelling misses', '可能的词库拼写疑点'],
    noSpelling: ['No spelling flags within the supported scope.', '在支持的范围内未发现拼写疑点。'],
    noHarper: ['Harper is unavailable. The local agreement check is still available.', 'Harper 不可用，仍可使用局部一致性检查。'],
    harperFail: ['Harper encountered an error.', 'Harper 运行出错。'],
    harperPending: ['Harper runs when the gaps are filled.', '填完空缺后可使用 Harper。'],
    'embedded-subject-agreement': ['Check the verb against the earlier subject head', '请核对谓语与前面主语中心词的数'],
    'participle-without-auxiliary': ['Check whether the participle has a finite predicate', '请核对分词所在从句的限定谓语'],
    'modal-perfect-participle': ['Check the participle after modal + have', '请核对情态动词加 have 后的分词'],
    'gerund-complement': ['Check the complement of this verb', '请核对该动词的补语'],
    'harperPartial': ['Harper processed the indicated sentence spans', 'Harper 按所列句子范围处理'],
    'scopeReview': ['Review', '待复核'],
    harperEmpty: ['Harper returned no flags.', 'Harper 没有返回提示。'], phonetics: ['Pronunciations', '发音'],
    forms: ['Recorded forms', '收录词形'], wordnet: ['WordNet example counts (left / right / both)', 'WordNet 用例计数（左／右／两侧）'],
    frequency: ['Word frequency', '词频'], diversity: ['Repetition', '重复情况'], contextual: ['Context model', '上下文模型'],
    semantic: ['Semantics', '语义'], stylistic: ['Style', '文体'], personalPreference: ['Personal preference', '个人偏好'],
    completionPotential: ['Completion potential', '补全潜力'], structural: ['Local grammar', '局部语法'], morphological: ['Word forms', '词形'],
    eligible: ['Verified hard constraints', '硬约束已通过'], rejected: ['Hard constraint failed', '硬约束未通过'],
    available: ['Available', '有可用证据'], unknown: ['Unknown', '未知'], pending: ['Pending', '待补全'], ambiguous: ['Ambiguous', '未能确定'],
    satisfied: ['Satisfied', '满足'], violated: ['Violated', '违反'], error: ['Error', '错误'], partial: ['Unfinished draft', '未完成草稿'],
    pass: ['Pass', '通过'], fail: ['Fail', '未通过'], mirror: ['Letter palindrome', '字母回文'],
    openStandalone: ['Open standalone editor', '打开独立编辑器'], grade: ['Inspect this draft', '评价当前草稿'],
    json: ['Could not read the request.', '无法读取请求。'], server: ['The local engine could not finish. Try again and check the terminal for details.', '本地引擎未能完成。请重试，详情见终端。'],
    filter: ['Use valid filter values.', '请输入有效筛选值。'], filterRequired: ['Enter at least one filter.', '请至少输入一个条件。'],
    constraint: ['Check for a conflicting or invalid constraint.', '请检查是否有冲突或无效的约束。'],
    text: ['Enter text within the field’s length limit.', '请在长度限制内输入文字。'],
    lettersError: ['Enter only A–Z for letter pools or anagrams.', '字母池和重组条件仅接受 A–Z。'],
    length: ['Enter a valid minimum and maximum length.', '请输入有效的最小和最大长度。'],
    selection: ['Select one whole English word in a draft without a gap.', '请在无空缺的草稿中选中一个完整的英语单词。'],
    gap: ['Enter exactly one standalone ◇.', '请输入一个独立的 ◇。']
};
const groups = { level2: ['palindrome'], level0: ['words', 'check', 'dictionary', 'writing'], level1: ['best', 'crossword', 'creative', 'phrase'] };
const select = (name, options) => [name, 'select', options];
const spellFields = [['prefix'], ['suffix'], ['contains'], ['excludes'], ['pattern'], ['min', 'number'], ['max', 'number'],
    select('pos', ['any', 'NOUN', 'VERB', 'ADJ', 'ADV', 'PROPN', 'PRON', 'AUX', 'DET', 'ADP', 'CONJ', 'COMPL', 'INTJ']), ['anagram'], ['letters']];
const presets = { slogan: 'Make ◇ possible.', ads: 'Discover ◇ today.', poetry: 'Under the ◇ sky.', custom: '' };
const tools = document.querySelector('#tools');
const workspace = document.querySelector('#workspace');
const views = new Map();
let current;
let lang = 0;
try {
    lang = localStorage.getItem('rever-prototype-language') === 'zh' ? 1 : 0;
}
catch { }
let traditionalLabel;
let localeRevision = 0;
const scriptOf = value => lang && traditionalLabel ? traditionalLabel(value) : value;
const t = key => { var _a, _b; return scriptOf((_b = (_a = copy[key]) === null || _a === void 0 ? void 0 : _a[lang]) !== null && _b !== void 0 ? _b : key); };
const localeMessage = () => ({ reverLocale: lang, reverScript: lang ? (traditionalLabel ? 'zh-Hant' : 'zh-Hans') : 'en' });
function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (cls)
        el.className = cls;
    if (text !== undefined)
        el.textContent = text;
    return el;
}
function translated(tag, key, cls) {
    const el = node(tag, t(key), cls);
    el.dataset.copy = key;
    return el;
}
function action(label, handler, primary = false) {
    const button = translated('button', label, primary ? 'primary' : '');
    button.type = 'button';
    if (handler)
        button.addEventListener('click', handler);
    return button;
}
function field(name, type = 'text', options = [], placeholder = '') {
    const label = node('label');
    const control = node(['textarea', 'select'].includes(type) ? type : 'input');
    control.name = name;
    if (type === 'select') {
        for (const key of options) {
            const option = translated('option', key);
            option.value = key === 'any' ? '' : key;
            control.append(option);
        }
    }
    else if (type !== 'textarea') {
        control.type = type;
        control.maxLength = 80;
        if (type === 'number') {
            control.min = 0;
            control.max = 80;
        }
    }
    if (placeholder)
        control.placeholder = placeholder;
    label.append(translated('span', name), control);
    return [label, control];
}
function trace(data) {
    const detail = node('details');
    detail.append(translated('summary', 'evidence'), node('pre', JSON.stringify(data, null, 2)));
    return detail;
}
function displayDiagnostics(result, target) {
    if (result.stage === 'partial')
        target.append(translated('p', 'partial', 'quiet'));
    for (const rule of result.constraints.results) {
        target.append(node('p', t('mirror') + ' · ' + t(rule.status)));
    }
    target.append(translated('p', 'model', 'quiet'));
    for (const [id, report] of Object.entries(result.modules)) {
        const card = node('article');
        card.append(node('h3', t(id) + ' · ' + t(report.status)));
        if (id === 'structural') {
            const [rule, ...other] = report.evidence;
            if ((rule === null || rule === void 0 ? void 0 : rule.state) === 'pending')
                card.append(translated('p', 'pending', 'quiet'));
            for (const issue of other) {
                if (issue.observation)
                    card.append(trace(issue));
                else
                    card.append(issueSummary(issue));
            }
            if (!other.length && (rule === null || rule === void 0 ? void 0 : rule.state) !== 'pending')
                card.append(translated('p', 'scopedGrammar', 'quiet'));
        }
        const metric = report.rawMetrics.at(0);
        if (metric)
            card.append(node('p', metric.id + ' · ' + Number(metric.value.toFixed(3))));
        card.append(trace(report));
        target.append(card);
    }
}
function updateLanguage() {
    var _a, _b;
    document.documentElement.lang = localeMessage().reverScript;
    tools.setAttribute('aria-label', lang ? scriptOf('工作室工具') : 'Studio tools');
    for (const el of document.querySelectorAll('[data-copy]'))
        el.textContent = t(el.dataset.copy);
    const button = document.querySelector('#language');
    button.textContent = lang ? 'English' : '中文';
    button.lang = lang ? 'en' : 'zh-CN';
    for (const view of views.values()) {
        view.status.textContent = view.statusKey ? t(view.statusKey) : '';
        if (view.result)
            render(view);
    }
    (_b = (_a = document.querySelector('iframe')) === null || _a === void 0 ? void 0 : _a.contentWindow) === null || _b === void 0 ? void 0 : _b.postMessage(localeMessage(), location.origin);
}
document.querySelector('#language').onclick = () => {
    lang = 1 - lang;
    try {
        localStorage.setItem('rever-prototype-language', lang ? 'zh' : 'en');
    }
    catch { }
    updateLanguage();
};
for (const [group, ids] of Object.entries(groups)) {
    tools.append(translated('div', group, 'nav-group'));
    for (const id of ids) {
        const link = translated('a', id, 'tool');
        link.href = '#' + id;
        link.dataset.tool = id;
        tools.append(link);
    }
}
const setStatus = (view, key, error = false) => {
    view.statusKey = key;
    view.status.textContent = key ? t(key) : '';
    view.status.classList.toggle('error', error);
};
function insertGap(text) {
    text.setRangeText('◇', text.selectionStart, text.selectionEnd, 'end');
    text.dispatchEvent(new Event('input', { bubbles: true }));
    text.focus();
}
function newView(id) {
    var _a;
    const pane = node('section');
    const form = node('form');
    const status = node('output', undefined, 'status');
    status.setAttribute('aria-live', 'polite');
    const results = node('div', undefined, 'results');
    pane.append(translated('h1', id), translated('p', id + 'Intro', 'intro'));
    const view = { id, pane, form, status, results, result: null };
    if (id === 'palindrome') {
        const iframe = node('iframe');
        iframe.src = '/palindrome';
        iframe.title = 'Palindrome Studio';
        iframe.addEventListener('load', () => iframe.contentWindow.postMessage(localeMessage(), location.origin));
        const link = translated('a', 'openStandalone');
        link.href = '/app/rever.html';
        link.target = '_blank';
        link.rel = 'noopener';
        const toolbar = node('div', undefined, 'actions');
        view.readDraft = () => { var _a, _b; return (_b = (_a = iframe.contentDocument) === null || _a === void 0 ? void 0 : _a.querySelector('#editor')) === null || _b === void 0 ? void 0 : _b.value; };
        const grade = action('grade', () => {
            const value = view.readDraft();
            if (value !== undefined)
                run(view, 'palindrome', { text: value });
        }, true);
        toolbar.append(grade, link);
        pane.append(iframe, toolbar, status, results);
        view.actions = [grade];
        return view;
    }
    const filterFields = id === 'crossword' ? [['pattern']] : id === 'words' || id === 'best' ? spellFields : [];
    const filters = node('div', undefined, 'inputs');
    const buttons = node('div', undefined, 'actions');
    const needsText = !['words', 'crossword'].includes(id);
    let draft;
    if (needsText) {
        const name = id === 'dictionary' ? 'word' : id === 'phrase' ? 'phrasePrompt' : 'draft';
        const [label, input] = field(name, id === 'dictionary' ? 'text' : 'textarea', [], ({ best: 'She ◇ ready.', check: 'This is teh answer.', writing: 'She ◇ ready.', phrase: 'take a', dictionary: 'apple' })[id]);
        draft = input;
        draft.maxLength = (_a = ({ check: 8000, dictionary: 80 })[id]) !== null && _a !== void 0 ? _a : 1600;
        view.draft = draft;
        form.append(label);
    }
    for (const spec of filterFields) {
        const [label, input] = field(...spec);
        if (id === 'crossword') {
            input.placeholder = 'a??le';
            input.required = true;
        }
        input.dataset.filter = '';
        filters.append(label);
    }
    if (id === 'best')
        filters.append(field('preference', 'select', ['familiar', 'neutral', 'uncommon'])[0]);
    if (id === 'creative') {
        const [label, preset] = field('preset', 'select', ['custom', 'slogan', 'ads', 'poetry']);
        preset.onchange = () => {
            if (!draft.value || Object.values(presets).includes(draft.value)) {
                draft.value = presets[preset.value];
                draft.dispatchEvent(new Event('input', { bubbles: true }));
            }
        };
        filters.append(label, ...[['keyword'], ['minWords', 'number'], ['maxWords', 'number'], ['fillPattern']].map(spec => field(...spec)[0]));
    }
    if (filters.children.length)
        form.append(filters);
    const submitKey = ({ words: 'search', best: 'fill', crossword: 'search', writing: 'evaluate', check: 'review', dictionary: 'look', creative: 'fill', phrase: 'search' })[id];
    const submit = action(submitKey, null, true);
    submit.type = 'submit';
    buttons.append(submit);
    view.actions = [submit];
    if (['best', 'creative', 'phrase'].includes(id))
        buttons.append(action('addGap', () => insertGap(draft)));
    if (id === 'best') {
        const replace = action('replace', () => {
            const { selectionStart: start, selectionEnd: end } = draft;
            run(view, id, body({ start, end }));
        });
        buttons.append(replace);
        view.actions.push(replace);
    }
    function body(selection) {
        const values = Object.fromEntries(new FormData(form));
        const constraintValues = Object.fromEntries([...form.querySelectorAll('[data-filter]')].map(el => [el.name, el.value]));
        return { ...values, text: draft === null || draft === void 0 ? void 0 : draft.value, filters: constraintValues, selection };
    }
    form.onsubmit = e => { e.preventDefault(); run(view, id, body()); };
    form.addEventListener('input', () => {
        if (!view.result)
            return;
        view.result = null;
        results.replaceChildren();
        setStatus(view, '');
    });
    form.append(buttons);
    pane.append(form, status, results);
    return view;
}
function navigate() {
    const id = location.hash.slice(1);
    const next = Object.values(groups).flat().includes(id) ? id : 'palindrome';
    if (current === next)
        return;
    current = next;
    if (!views.has(next)) {
        const view = newView(next);
        views.set(next, view);
        workspace.append(view.pane);
    }
    for (const [key, view] of views)
        view.pane.hidden = key !== next;
    for (const anchor of tools.querySelectorAll('a')) {
        if (anchor.dataset.tool === next)
            anchor.setAttribute('aria-current', 'page');
        else
            anchor.removeAttribute('aria-current');
    }
    updateLanguage();
}
if (window.parent !== window && new URLSearchParams(location.search).get('embed') === 'universe') {
    document.documentElement.classList.add('universe-embed');
    window.addEventListener('message', async (event) => {
        var _a;
        if (event.origin !== location.origin || event.source !== parent || ![0, 1].includes((_a = event.data) === null || _a === void 0 ? void 0 : _a.reverLocale))
            return;
        const revision = ++localeRevision;
        const converter = event.data.reverScript === 'zh-Hant' ? await import('/universe/chinese-script.mjs')
            .then(module => module.loadTraditionalChinese()).catch(() => null) : null;
        if (revision !== localeRevision)
            return;
        lang = event.data.reverLocale;
        traditionalLabel = converter;
        updateLanguage();
    });
}
window.addEventListener('hashchange', navigate);
navigate();
async function run(view, id, body) {
    if (view.busy)
        return;
    view.busy = true;
    const controls = [...view.form.elements, ...view.actions].filter(control => !control.disabled);
    for (const control of controls)
        control.disabled = true;
    view.results.replaceChildren();
    view.result = null;
    setStatus(view, 'loading');
    try {
        const response = await fetch('/api/' + id, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const result = await response.json();
        if (!response.ok) {
            setStatus(view, result.error === 'letters' ? 'lettersError' : result.error, true);
            return;
        }
        if (view.readDraft && body.text !== view.readDraft()) {
            setStatus(view, '');
            return;
        }
        view.result = result;
        setStatus(view, '');
        render(view);
    }
    catch {
        setStatus(view, 'server', true);
    }
    finally {
        view.busy = false;
        for (const control of controls)
            control.disabled = false;
    }
}
function render(view) {
    var _a, _b, _c, _d;
    const { id, result: r, results } = view;
    results.replaceChildren();
    if (['writing', 'palindrome'].includes(id)) {
        displayDiagnostics(r, results);
        return;
    }
    if (id === 'dictionary') {
        if (r.coverage === 'unlisted')
            results.append(translated('p', 'empty', 'quiet'));
        else if (r.coverage === 'lexical')
            results.append(translated('p', 'dictionaryLexical', 'quiet'));
        else if (r.coverage === 'usage')
            results.append(translated('p', 'dictionaryUsageOnly', 'quiet'));
        if (r.spelling)
            results.append(node('p', t('dictionaryCore') + ' · ' + r.spelling, 'quiet'));
        if (r.phonetics.length)
            results.append(node('p', t('phonetics') + ' · ' + r.phonetics.map(p => Array.isArray(p) ? p.join(' ') : p).join(' / ')));
        if (r.forms.length)
            results.append(node('p', t('forms') + ' · ' + r.forms.join(', ')));
        if (r.usage.length) {
            results.append(translated('h2', 'dictionaryUsage'));
            for (const reading of r.usage) {
                const card = node('article');
                card.append(node('h3', t(reading.pos === 'COMPL' ? 'subordinator' : reading.pos)), node('p', reading.description[lang]));
                if (reading.lemma !== r.key.toLowerCase())
                    card.append(node('p', t('lemma') + ' · ' + reading.lemma, 'quiet'));
                if (reading.example)
                    card.append(node('p', reading.example, 'quiet'));
                card.append(trace({ lemma: reading.lemma, source: reading.source }));
                results.append(card);
            }
        }
        if (r.readings.length) {
            const detail = node('details');
            const labels = [...new Set(r.readings.map(reading => t(reading.pos)))];
            detail.append(node('summary', t('dictionaryReadings') + ' · ' + labels.join(' / ')));
            const list = node('ul');
            for (const { pos, surface, lemma, sources, notes, usage } of r.readings) {
                const info = [surface, t(pos), lemma !== surface ? t('lemma') + ' ' + lemma : null, sources.join(' / '), ...notes, ...usage];
                list.append(node('li', info.filter(Boolean).join(' · ')));
            }
            detail.append(list, trace(r.readings));
            results.append(detail);
        }
        if (r.related.length) {
            const choices = node('div', undefined, 'actions');
            for (const form of r.related) {
                const button = node('button', form);
                button.type = 'button';
                button.onclick = () => {
                    view.draft.value = form;
                    run(view, 'dictionary', { text: form });
                };
                choices.append(button);
            }
            results.append(translated('h2', 'relatedPronouns'), choices);
        }
        const broadCategories = new Set(['relative', 'reciprocal', 'interrogative']);
        for (const reading of r.grammar) {
            const { category, role, person, number, lemma } = reading;
            const card = node('article');
            const title = category === 'personal' ? role !== null && role !== void 0 ? role : 'pronoun' : category;
            const usage = copy[category + 'Use'] ? category + 'Use' : null;
            const roles = category !== 'personal' && role && role !== category ? [t(role)] : [];
            const details = [...roles, t('lemma') + ' ' + lemma];
            if (person !== null && !broadCategories.has(category))
                details.push(t('person') + ' ' + person);
            if (number !== null && !broadCategories.has(category))
                details.push(t(number));
            card.append(node('h3', t(title)), node('p', details.join(' · ')));
            if (usage)
                card.append(translated('p', usage));
            if (lemma === 'they')
                card.append(translated('p', 'singular-they', 'quiet'));
            if (lemma === 'you' && number === null)
                card.append(translated('p', 'singular-or-plural', 'quiet'));
            card.append(trace(reading));
            results.append(card);
        }
        for (const sense of r.senses) {
            const card = node('article');
            card.append(node('h3', sense.surface + ' · ' + sense.pos.map(t).join(', ')));
            if (sense.viaLemma)
                card.append(node('p', t('dictionaryLemma') + ' · ' + sense.viaLemma, 'quiet'));
            for (const definition of (_a = sense.definition) !== null && _a !== void 0 ? _a : [])
                card.append(node('p', definition));
            for (const example of (_b = sense.example) !== null && _b !== void 0 ? _b : [])
                card.append(node('p', '“' + (typeof example === 'string' ? example : example.text) + '”', 'quiet'));
            card.append(trace(sense));
            results.append(card);
        }
        return;
    }
    if (id === 'check') {
        renderCheck(view);
        return;
    }
    if (id === 'best') {
        results.append(node('p', t('candidates') + ' · ' + r.considered, 'quiet'), translated('p', 'model', 'quiet'));
    }
    if (['words', 'crossword'].includes(id)) {
        results.append(node('p', t('corescope') + ' · ' + t('count') + ' ' + r.visited.toLocaleString(), 'quiet'));
        if (r.outputLimited)
            results.append(translated('p', 'more', 'quiet'));
    }
    if (r.blocked)
        results.append(node('p', t('grammarSkipped') + ' · ' + r.blocked, 'quiet'));
    if (!r.candidates.length)
        results.append(translated('p', 'empty', 'quiet'));
    if (r.candidates.length && !r.candidates.some(c => c.text)) {
        const box = node('div', undefined, 'result-list chips');
        for (const candidate of r.candidates) {
            const item = node('span', candidate.word + (candidate.verified === false ? ' · ' + t('unverified') : ''), 'candidate');
            box.append(item);
        }
        results.append(box);
        return;
    }
    for (const candidate of r.candidates) {
        const card = node('article');
        card.append(node('h3', candidate.word), node('p', candidate.text));
        const { before, after, across } = candidate.context;
        card.append(node('p', t('wordnet') + ' · ' + [before, after, across].join(' / '), 'steps'));
        const { widerLeft, widerRight, start, end } = candidate.context;
        card.append(node('p', t('extendedContext') + ' · ' + [widerLeft, widerRight, start, end].join(' / '), 'steps'));
        if ('zipf' in candidate)
            card.append(node('p', t('frequency') + ' · ' + ((_c = candidate.zipf) !== null && _c !== void 0 ? _c : t('unknown')), 'steps'));
        if ((_d = candidate.syntax) === null || _d === void 0 ? void 0 : _d.issues.length) {
            for (const issue of candidate.syntax.issues)
                card.append(issueSummary(issue));
        }
        else
            card.append(translated('p', 'scopedGrammar', 'steps'));
        card.append(action('preview', () => {
            view.draft.value = candidate.text;
            view.result = null;
            results.replaceChildren();
            setStatus(view, 'used');
            view.draft.focus();
        }), trace(candidate));
        results.append(card);
    }
}
function issueSummary(issue) {
    var _a, _b;
    const sources = (_b = (_a = issue.sources) === null || _a === void 0 ? void 0 : _a.map(s => s.engine).filter((s, i, all) => all.indexOf(s) === i).join(' + ')) !== null && _b !== void 0 ? _b : issue.engine;
    return node('p', (issue.severity === 'review' ? t('scopeReview') + ' · ' : '') + sources + ' · ' + (issue.id ? t(issue.id) : issue.message) + ' · “' + issue.source + '”');
}
function renderCheck(view) {
    const { result: r, results, draft } = view;
    if (r.agreement.state === 'pending')
        results.append(translated('p', 'pending', 'quiet'));
    if (r.issues.length) {
        for (const issue of r.issues) {
            const card = node('article');
            card.append(issueSummary(issue));
            if (issue.sources)
                card.append(trace(issue.sources));
            if (issue.suggestions.length)
                card.append(node('p', issue.suggestions.join(' / '), 'quiet'));
            results.append(card);
        }
    }
    if (r.harperRuns)
        results.append(trace(r.harperRuns));
    if (!r.issues.length || r.harperRuns && r.harper !== 'available') {
        const key = ({ partial: 'harperPartial', available: 'harperEmpty', unavailable: 'noHarper', error: 'harperFail', pending: 'harperPending' })[r.harper];
        results.append(translated('p', key, 'quiet'));
    }
    results.append(translated('h2', 'corrections'));
    if (!r.spelling.length)
        results.append(translated('p', 'noSpelling', 'quiet'));
    for (const flag of r.spelling) {
        const card = node('article');
        card.append(node('h3', flag.surface));
        const choices = node('div', undefined, 'chips');
        for (const word of flag.suggestions) {
            const button = node('button', word);
            button.type = 'button';
            button.onclick = () => {
                draft.setRangeText(word, flag.start, flag.end, 'end');
                draft.dispatchEvent(new Event('input', { bubbles: true }));
                setStatus(view, 'used');
                draft.focus();
            };
            choices.append(button);
        }
        card.append(choices);
        results.append(card);
    }
}
export {};
