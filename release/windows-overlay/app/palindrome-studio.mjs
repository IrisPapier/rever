// SPDX-License-Identifier: AGPL-3.0-only
var _a;
import { brand } from '../universe/brand.mjs';
import { palindromeRulePanels } from '../integration/constraint-controls.js';
import { loadTraditionalChinese } from '../universe/chinese-script.mjs';
import { palindromeSettings } from '../universe/palindrome-settings.mjs';
import { mirrorNotebook } from './palindrome-notebook.mjs';
const bridge = window.reverUniversePersonal;
const byId = id => document.getElementById(id);
const gap = '◇';
const editor = byId('editor');
const labels = [];
let locale = 'en', toTraditional, localeRevision = 0;
const t = ([en, zh]) => { var _a; return locale === 'en' ? en : (_a = toTraditional === null || toTraditional === void 0 ? void 0 : toTraditional(zh)) !== null && _a !== void 0 ? _a : zh; };
function element(tag, className) {
    const node = document.createElement(tag);
    if (className)
        node.className = className;
    return node;
}
function label(node, copy) {
    labels.push(() => { node.textContent = t(copy); });
    node.dataset.original = '';
    return node;
}
function action(copy, run, className) {
    const node = label(element('button', className), copy);
    node.type = 'button';
    node.onclick = run;
    return node;
}
function announce(copy) {
    message = copy;
    status.textContent = copy ? t(copy) : '';
}
function panel(copy, className) {
    const details = element('details', className);
    details.append(label(element('summary'), copy));
    return details;
}
function labelled(control, copy) {
    const field = element('label');
    field.append(label(element('span'), copy), control);
    return field;
}
function translate(next) {
    const revision = ++localeRevision;
    return (next === 'zh-Hant' ? loadTraditionalChinese().catch(() => null) : Promise.resolve(null)).then(convert => {
        if (revision !== localeRevision)
            return;
        locale = next === 'zh-Hans' || next === 'zh-Hant' ? next : 'en';
        document.title = (locale === 'en' ? brand.display : brand.bilingual) + ' · ' + t(['Palindrome Studio', '回文工作室']);
        toTraditional = convert;
        labels.forEach(refresh => refresh());
        const expanded = [rules.rules.open, rules.vocabulary.open];
        rules.render(settings);
        [rules.rules.open, rules.vocabulary.open] = expanded;
        updateMirrorState();
        renderResults();
        renderBranches();
        announce(message);
    });
}
const sheet = document.createElement('link');
sheet.rel = 'stylesheet';
sheet.href = './palindrome-studio.css';
document.head.append(sheet);
document.documentElement.classList.add('palindrome-studio');
const shelfRow = byId('shelf').closest('.row');
const editorLabel = document.querySelector('label[for="editor"]');
const gapNote = editor.nextElementSibling;
const legacyControls = byId('controls');
const legacyActions = byId('inspect').closest('.row');
const legacyDetails = [...document.querySelectorAll('body > details')];
const undoRow = byId('undo').closest('.row');
const top = element('section', 'mirror-sheet');
top.append(byId('title').closest('.row'), editorLabel);
const starter = panel(['Starting points', '选择起笔方式'], 'mirror-start');
const startingActions = element('div', 'mirror-row');
const fromEnds = action(['Start from the ends', '从两端开始'], startEnds);
const fromCenter = action(['Start from the center', '从中心开始'], startCenter);
const insertGap = action(['Insert Gap ◇', '插入缺口 ◇'], markGap, 'mirror-primary');
const gapTarget = label(element('small', 'mirror-gap-target'), [
    'Insert Gap adds ◇ before the selection and keeps the selected text.',
    '「插入缺口」会在选区开头插入 ◇，保留选中的文字。'
]);
gapTarget.id = 'mirror-gap-target';
insertGap.setAttribute('aria-describedby', gapTarget.id);
const toolbar = element('div', 'mirror-row mirror-editor-tools');
toolbar.append(insertGap, byId('undo'), byId('redo'), gapTarget);
top.append(toolbar, editor);
startingActions.append(fromEnds, fromCenter);
starter.append(startingActions);
const preview = element('output', 'mirror-status');
preview.setAttribute('aria-live', 'polite');
preview.dataset.original = '';
const verify = action(['Verify draft', '核验草稿'], verifyDraft);
const pair = action(['Select mismatched letter', '选中不匹配的字母'], () => {
    var _a;
    const position = (_a = bridge.inspect().fixed.conflict) === null || _a === void 0 ? void 0 : _a.left;
    if (!position)
        return;
    const fragments = draft.text.split(gap);
    const offset = fragments.slice(0, position.fragment).reduce((n, fragment) => n + fragment.length + 1, position.offset);
    bridge.select(offset, offset + position.character.length);
});
const hints = element('section', 'mirror-hints');
const hintsTitle = label(element('h2'), ['One Word Hints', '下一词提示']);
hintsTitle.id = 'mirror-hints-title';
hints.setAttribute('aria-labelledby', hintsTitle.id);
const hintSummary = element('p', 'mirror-hint-summary');
hintSummary.setAttribute('role', 'status');
const hintNotice = element('p', 'mirror-hint-notice');
const hintResults = element('div', 'mirror-hint-results');
hintResults.dataset.source = 'classic';
const mirrorAnalysis = element('div', 'mirror-notebook-analysis');
const mirrorResults = element('div', 'mirror-notebook-results');
const dataCredits = label(element('a'), ['Mirror Notebook data sources and licenses', '镜像探索词表来源与许可']);
dataCredits.href = new URL('../data/mirror-notebook/index.html', import.meta.url).href;
dataCredits.target = '_blank';
dataCredits.rel = 'noopener noreferrer';
const dataCreditsLine = element('small');
dataCreditsLine.append(dataCredits);
const joint = action(['Complete gaps together', '联合补全'], findCompletions);
hints.append(hintsTitle, mirrorAnalysis, hintSummary, pair, joint, hintNotice, hintResults, mirrorResults, dataCreditsLine);
top.append(hints);
const rules = palindromeRulePanels(t, saveSettings);
rules.rules.classList.add('mirror-constraints');
const style = element('select');
for (const [value, copy] of [
    ['', ['Automatic', '自动']],
    ['sentence', ['Sentence or phrase', '句子或短语']],
    ['poetry', ['Poetic wording', '诗意表达']],
    ['form', ['Form only', '仅查形式']]
]) {
    const option = label(element('option'), copy);
    option.value = value;
    style.append(option);
}
style.addEventListener('change', saveSettings);
const advanced = panel(['More options', '更多选项'], 'mirror-advanced');
const classicOptions = panel(['Writing hint options', '写作提示选项'], 'mirror-advanced');
classicOptions.append(legacyControls);
advanced.append(rules.vocabulary, labelled(style, ['Reading style', '表达风格']), classicOptions);
const localTools = panel(['Drafts, examples and other writing tools', '草稿、示例与其他写作工具'], 'mirror-advanced');
localTools.append(shelfRow, gapNote, legacyActions, ...legacyDetails);
const legacyFeedback = element('div');
legacyFeedback.append(byId('note'), byId('preview'));
localTools.append(legacyFeedback);
const actions = element('div', 'mirror-row mirror-actions');
const search = action(['Find full completions', '查找完整补全'], findCompletions);
const offline = action(['Explore one word at a time', '逐词探索'], () => exploreEnds(false));
const cancel = action(['Cancel', '取消'], () => invalidate());
actions.append(search, verify, cancel);
const status = element('p', 'mirror-message');
status.setAttribute('role', 'status');
status.dataset.original = '';
const matches = element('section', 'mirror-results');
matches.dataset.original = '';
matches.hidden = true;
const branchPanel = panel(['Session branches', '创作分支'], 'mirror-advanced');
const branchesList = element('div');
branchesList.dataset.original = '';
branchPanel.append(branchesList);
const completion = panel(['Full completion and verification', '完整补全与核验'], 'mirror-advanced');
completion.append(actions, preview);
document.body.prepend(top, status, matches, completion, starter, rules.rules, branchPanel, advanced, localTools);
undoRow.hidden = true;
let settings = {}, draft, validation, message, rows = [], request;
let verificationRevision = 0, notebookRevision = 0, showingFrames = false;
let liveTimer, liveQueued, liveBusy = false, liveInfo, liveNotice, composing = false;
let classic, classicContext, classicNotice, classicRequest;
let constraintsWereValid = true;
const savedBranches = new Map();
const visibleRows = new Map();
function updateSearchControls() {
    composeOptions.hidden = !mirrorNotebook;
    offline.hidden = !mirrorNotebook || draft.text.split(gap).length !== 2;
    search.disabled = Boolean(request);
    joint.disabled = Boolean(request);
    cancel.hidden = !request;
    updateGapTarget();
}
function startEnds() {
    if (!draft.text.includes(gap))
        markGap();
    announce(['Write the opening before ◇ and the ending after it. Then explore possible connections.',
        '在 ◇ 前写开头，在后面写结尾，然后探索如何连接。']);
}
function startCenter() {
    if (draft.text.includes(gap)) {
        announce(['Finish or remove the current gaps before setting a new center.', '设置新中心前，请先补全或移除现有空缺。']);
        return;
    }
    const { start, end } = bridge.current().selection;
    const from = end > start ? start : 0;
    const to = end > start ? end : draft.text.length;
    bridge.replaceDraft(draft.text.slice(0, from) + '◇ ' + draft.text.slice(from, to) + ' ◇' + draft.text.slice(to), from + 2);
    announce(['Keep the center and fill the gaps on both sides.', '保留中心，补写左右两处空缺。']);
}
function markGap() {
    const { start, end } = bridge.current().selection;
    if (draft.text.split(gap).length > 6) {
        editor.focus();
        announce(['The joint search supports up to six gaps.', '联合补全最多支持六处缺口。']);
        return;
    }
    const left = draft.text.slice(0, start), right = draft.text.slice(start);
    const before = /[\p{L}\p{M}\p{N}’'-]$/u.test(left) ? ' ' : '';
    const after = /^[\p{L}\p{M}\p{N}’'-]/u.test(right) ? ' ' : '';
    bridge.replaceDraft(left + before + gap + after + right, start + before.length + 1);
    if (end > start)
        announce(['The gap was inserted before the selection. The selected text is still in the draft.',
            '缺口已插入选区开头，选中的文字仍保留在草稿中。']);
}
function updateGapTarget() {
    gapTarget.hidden = editor.selectionStart === editor.selectionEnd;
}
for (const event of ['select', 'keyup', 'pointerup', 'input'])
    editor.addEventListener(event, updateGapTarget);
function saveSettings() {
    if (!draft)
        return;
    const read = rules.read();
    const validityChanged = constraintsWereValid !== read.ok;
    constraintsWereValid = read.ok;
    const candidate = palindromeSettings({ ...settings, ...read, mirrorMode: style.value });
    const moved = JSON.stringify(candidate) !== JSON.stringify(settings);
    settings = candidate;
    if (moved || validityChanged) {
        validation = null;
        verificationRevision++;
        invalidate();
        if (moved)
            bridge.saveMirror(settings);
        scheduleLive();
    }
    updateMirrorState();
}
function onDraft() {
    var _a, _b;
    const next = bridge.current();
    if (!draft || draft.id !== next.id) {
        settings = palindromeSettings((_a = next.options) === null || _a === void 0 ? void 0 : _a.mirror);
        style.value = (_b = settings.mirrorMode) !== null && _b !== void 0 ? _b : '';
        rules.render(settings);
        constraintsWereValid = rules.read().ok;
    }
    const changed = (draft === null || draft === void 0 ? void 0 : draft.id) !== next.id || (draft === null || draft === void 0 ? void 0 : draft.text) !== next.text;
    draft = next;
    if (changed) {
        validation = null;
        verificationRevision++;
        invalidate();
        renderBranches();
        scheduleLive();
    }
    updateMirrorState();
    updateSearchControls();
}
function invalidate(keepHints = false) {
    notebookRevision++;
    clearTimeout(liveTimer);
    liveQueued = null;
    if (!keepHints) {
        liveInfo = null;
        liveNotice = null;
        classic = null;
        classicNotice = null;
    }
    classicRequest === null || classicRequest === void 0 ? void 0 : classicRequest.abort();
    request === null || request === void 0 ? void 0 : request.abort();
    request = null;
    rows = [];
    showingFrames = false;
    visibleRows.clear();
    renderResults();
    announce(null);
    if (draft) {
        updateMirrorState();
        updateSearchControls();
    }
}
function scheduleLive() {
    clearTimeout(liveTimer);
    if (composing)
        return;
    const parts = draft.text.split(gap);
    if (parts.length < 2 || !/[A-Za-z]/u.test(draft.text) || bridge.inspect().fixed.conflict)
        return;
    if (parts.length > 7 || draft.text.length > 721 || parts.some(part => part.length > 360)) {
        classicNotice = ['Shorten the fixed text or use up to six gaps to see live writing hints.',
            '请缩短固定文字，或将缺口减至六处以内，再查看实时写作提示。'];
        renderHints();
        return;
    }
    const ticket = notebookRevision;
    liveTimer = setTimeout(() => refreshLive(ticket), 180);
}
async function refreshLive(ticket) {
    if (ticket !== notebookRevision)
        return;
    if (liveBusy) {
        liveQueued = ticket;
        return;
    }
    liveBusy = true;
    try {
        await Promise.all([refreshClassic(ticket), draft.text.split(gap).length === 2 && exploreEnds(false, true)]);
    }
    finally {
        liveBusy = false;
        const queued = liveQueued;
        liveQueued = null;
        if (queued === notebookRevision)
            void refreshLive(queued);
    }
}
async function refreshClassic(ticket) {
    const rulesState = rules.read();
    classicContext = JSON.stringify(bridge.wordHintContext());
    if (!rulesState.ok) {
        classicNotice = ['Review the highlighted conditions before looking for a word.', '请先检查标出的写作约束。'];
        renderHints();
        return;
    }
    const origin = draft, constraints = rulesState.constraints;
    const extra = Object.keys(constraints).some(key => key !== 'palindrome');
    const controller = new AbortController();
    classicRequest = controller;
    classicNotice = ['Looking for writing suggestions…', '正在查找写作提示…'];
    renderHints();
    try {
        const entries = bridge.wordHints();
        const verified = extra ? await Promise.all(entries.map(async (entry) => {
            var _a;
            if (!entry.complete)
                return null;
            const result = await send('verify', { studio: 'palindrome', text: entry.complete, constraints }, controller.signal);
            return ((_a = result.document) === null || _a === void 0 ? void 0 : _a.state) === 'pass' ? entry : null;
        })) : entries;
        if (ticket !== notebookRevision || draft.id !== origin.id || draft.text !== origin.text)
            return;
        classic = { items: verified.filter(Boolean), fingerprint: JSON.stringify(constraints) };
        classicNotice = classic.items.length ? null : extra ?
            ['No classic writing suggestion was verified for these constraints.', '经典写作提示暂无符合当前约束且已核验的候选。'] :
            ['The classic editor found no word at this edge. Try the other edge or revise the draft.',
                '经典编辑器在这一侧未找到下一词。可以换一侧或修改草稿。'];
        renderHints();
    }
    catch {
        if (ticket === notebookRevision) {
            classicNotice = ['Classic writing suggestions could not be checked.', '经典写作提示暂时无法核验。'];
            renderHints();
        }
    }
    finally {
        if (classicRequest === controller)
            classicRequest = null;
    }
}
function updateMirrorState() {
    const { fixed, canClose, letterCount } = bridge.inspect();
    const open = draft.text.split(gap).length - 1;
    const local = !letterCount ? ['Write on either side of ◇ to see mirror matches and word suggestions.', '在 ◇ 任一侧写下英文字母，即可查看镜像配对和候选。'] :
        fixed.conflict ? ['The fixed ends disagree at pair ' + (fixed.pairs.length + 1) + '.', '固定两端在第 ' + (fixed.pairs.length + 1) + ' 组镜像字母处不匹配。'] :
            open ? [open + ' open ' + (open === 1 ? 'gap' : 'gaps') + ' · ' + fixed.pairs.length + ' matching pairs',
                open + ' 处空缺 · ' + fixed.pairs.length + ' 组配对'] :
                canClose ? ['The letters read the same both ways.', '字母正读与倒读一致。'] : ['Keep writing to match the ends.', '继续写作，使两侧字母配对。'];
    preview.textContent = validation ? t(validation) : t(local);
    verify.disabled = !draft.text.trim() || draft.text.length > 8000;
    renderHints();
}
async function send(route, payload, signal) {
    const response = await fetch('/v1/' + route, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal
    });
    if (!response.ok)
        throw Object.assign(Error(), { status: response.status });
    return response.json();
}
const unavailable = ['Language tools are unavailable. Your draft is unchanged.', '语言工具暂不可用，草稿已保留。'];
const foundNothing = ['No candidate in this search. Try a different phrase or loosen a condition.', '本次没有找到候选。可以调整文字或放宽一项约束。'];
const gapPlacement = ['Place the cursor where you want to continue and click Insert Gap ◇.',
    '把光标放在想继续写的位置，点击「插入缺口 ◇」。'];
function markedDraft(left, right) {
    const opening = left && !/\s$/u.test(left) ? left + ' ' : left;
    const ending = right && !/^\s/u.test(right) ? ' ' + right : right;
    return { text: opening + gap + ending, caret: opening.length + 1 };
}
function hintSpacing(item, left, right) {
    // Remove only the separator generated by the Worker beside attached punctuation.
    const opening = value => /[([{“‘]$/u.test(left) && value.startsWith(left + ' ') ?
        left + value.slice(left.length + 1) : value;
    const ending = value => /^[\p{Pe}\p{Pf}.,;:!?…]/u.test(right) && value.endsWith(' ' + right) ?
        value.slice(0, -right.length - 1) + right : value;
    return { ...item, left: opening(item.left), right: ending(item.right),
        complete: item.complete && ending(opening(item.complete)) };
}
function rememberBranch(origin, text, complete, fingerprint, caret, source = 'mirror') {
    var _a;
    if (draft.id !== origin.id || draft.text !== origin.text)
        return;
    const items = (_a = savedBranches.get(origin.id)) !== null && _a !== void 0 ? _a : [];
    savedBranches.set(origin.id, [{ text, complete, fingerprint, source }, ...items.filter(item => item.text !== text)].slice(0, 20));
    use(text, origin.id, caret);
}
function renderHintCard(item, result, origin) {
    const card = element('div', 'mirror-hint-card');
    card.dataset.word = item.word;
    const word = element('strong', 'mirror-hint-word');
    word.textContent = item.word;
    const classification = element('span', 'mirror-hint-kind');
    classification.textContent = t(item.direct ? ['One word closes it', '一词可闭合'] : ['Keep exploring', '继续探索']);
    const heading = element('div', 'mirror-hint-word-line');
    heading.append(word, classification);
    const step = result.source === 'classic' ? { text: item.step, caret: item.caret } : markedDraft(item.left, item.right);
    const sample = element('p', 'mirror-hint-sample');
    const text = item.direct ? item.complete : step.text;
    const start = result.source === 'classic' ? item.start :
        result.side === 1 ? text.length - item.right.length : item.left.length - item.word.length;
    const mark = element('mark');
    mark.textContent = text.slice(start, start + item.word.length);
    sample.append(text.slice(0, start), mark, text.slice(start + item.word.length));
    const revision = notebookRevision;
    const adopt = () => {
        if (revision === notebookRevision && origin.text === draft.text)
            use(item.complete, origin.id);
    };
    const buttons = element('div', 'mirror-hint-buttons');
    buttons.append(rowButton(['Add word', '加一个词'], () => {
        if (revision === notebookRevision)
            rememberBranch(origin, step.text, item.complete, result.fingerprint, step.caret, result.source);
    }));
    card.append(heading, sample, buttons);
    if (item.direct) {
        buttons.append(rowButton(['Use complete line', '采用整句'], adopt));
    }
    else if (item.complete) {
        const route = element('details', 'mirror-hint-route');
        const summary = element('summary');
        summary.textContent = t(['View a path to completion', '查看闭合路线']);
        const line = element('p', 'mirror-hint-sample');
        line.textContent = item.complete;
        route.append(summary, line, rowButton(['Use complete line', '采用整句'], adopt));
        card.append(route);
    }
    return card;
}
function renderHints() {
    const gaps = draft.text.split(gap).length - 1;
    const { fixed, canClose, letterCount } = bridge.inspect();
    const conflict = gaps && fixed.conflict;
    const waiting = gaps === 1 && !conflict && letterCount && !liveInfo;
    hintResults.style.minHeight = waiting && hintResults.offsetHeight ?
        Math.min(hintResults.offsetHeight, 192) + 'px' : '';
    hints.dataset.single = String(gaps === 1 && !conflict);
    pair.hidden = !conflict;
    joint.hidden = gaps < 2 || Boolean(conflict);
    joint.disabled = Boolean(request);
    joint.textContent = t(['Complete ' + gaps + ' gaps together', '联合补全 ' + gaps + ' 处']);
    hintResults.replaceChildren();
    mirrorAnalysis.replaceChildren();
    mirrorResults.replaceChildren();
    hintNotice.replaceChildren();
    if (!gaps) {
        hintSummary.textContent = t(gapPlacement);
        if (validation)
            hintNotice.textContent = t(validation);
        else if (canClose)
            hintNotice.textContent = t(['The letters read the same both ways.', '字母正读与倒读一致。']);
        return;
    }
    if (conflict) {
        const n = fixed.pairs.length + 1;
        hintSummary.textContent = t(['Fixed mirror pair ' + n + ' conflicts', '固定两端在第 ' + n + ' 组镜像字母处冲突']) +
            ' · ' + conflict.left.character + ' ↔ ' + conflict.right.character;
        return;
    }
    if (gaps > 1) {
        hintSummary.textContent = t([gaps + ' gaps · Search for a completion that fills them together.',
            gaps + ' 处缺口 · 可以一次联合补全。']);
    }
    if (!letterCount) {
        hintSummary.textContent = t(['Write English text on either side of ◇ to begin.',
            '在 ◇ 任一侧输入英文，即可开始找下一词。']);
        return;
    }
    if (gaps === 1)
        hintSummary.textContent = t(['Classic editor suggestions', '经典写作提示']);
    if (classicNotice)
        hintNotice.textContent = t(classicNotice);
    if (classic === null || classic === void 0 ? void 0 : classic.items.length) {
        const active = { ...classic, source: 'classic' };
        const cards = classic.items.map(item => renderHintCard(item, active, draft));
        hintResults.append(...cards.slice(0, 3));
        if (cards.length > 3) {
            const more = element('details', 'mirror-hint-more');
            const summary = element('summary');
            summary.textContent = t(['More writing suggestions', '更多写作提示']);
            more.append(summary, ...cards.slice(3));
            hintResults.append(more);
        }
    }
    if (gaps === 1)
        renderMirrorHints(fixed);
}
function renderMirrorHints(fixed) {
    var _a;
    const reflection = element('p', 'mirror-hint-summary');
    reflection.setAttribute('role', 'status');
    const matched = (_a = liveInfo === null || liveInfo === void 0 ? void 0 : liveInfo.matched) !== null && _a !== void 0 ? _a : fixed.pairs.length;
    reflection.textContent = t(['Mirror analysis', '镜像分析']) + ' · ' + t([matched + ' matched pairs', '已匹配 ' + matched + ' 组字母']);
    mirrorAnalysis.append(reflection);
    const notice = element('p', 'mirror-hint-notice');
    if (liveNotice)
        notice.textContent = t(liveNotice);
    mirrorAnalysis.append(notice);
    if (!liveInfo || liveInfo.error)
        return;
    reflection.append(' · ' + t(liveInfo.side === 1 ? ['Add toward the ending', '补写结尾'] :
        ['Add toward the opening', '补写开头']));
    if (liveInfo.pending) {
        const letters = element('strong', 'mirror-hint-letters');
        letters.textContent = liveInfo.pending;
        reflection.append(' · ' + t(['Reflected letters “', '镜像字母「']), letters, t(['”', '」']));
    }
    else {
        reflection.append(' · ' + t(['Center open', '中心可继续补写']));
    }
    if (liveInfo.geometryOnly)
        return;
    const heading = element('h3');
    heading.textContent = t(['Mirror exploration', '镜像探索']);
    mirrorResults.append(heading);
    const direct = liveInfo.items.filter(item => item.direct);
    const paths = liveInfo.items.filter(item => !item.direct);
    const explorationStatus = element('p', 'mirror-hint-notice');
    mirrorResults.append(explorationStatus);
    if (!direct.length)
        explorationStatus.textContent = t(['No single word closed this draft in this search.',
            '本次搜索未找到能一词闭合的写法。']);
    if (liveInfo.closed) {
        const origin = draft, closed = liveInfo.closed, revision = notebookRevision;
        explorationStatus.textContent = t(['The fixed text can close without an added word.', '现有文字移除缺口即可闭合。']);
        mirrorResults.append(rowButton(['Use line without gap', '采用无缺口的整句'], () => {
            if (revision === notebookRevision && origin.text === draft.text)
                use(closed, origin.id);
        }));
    }
    const detailsFor = (label, items, open = false) => {
        if (!items.length)
            return;
        const details = element('details', 'mirror-hint-more');
        details.open = open;
        const summary = element('summary');
        summary.textContent = t(label) + ' · ' + items.length;
        details.append(summary);
        details.append(...items.map(item => renderHintCard(item, liveInfo, draft)));
        mirrorResults.append(details);
    };
    const obviousFinish = direct.length === 1 && !(classic === null || classic === void 0 ? void 0 : classic.items.some(item => item.direct));
    detailsFor(['One-word mirror finishes', '一词可闭合的镜像写法'], direct, obviousFinish);
    detailsFor(['Explore mirror branches', '探索镜像分支'], paths);
    if (!direct.length && !paths.length && scope.value === 'close') {
        mirrorResults.append(rowButton(['Explore mirror branches', '探索镜像分支'], () => {
            scope.value = 'all';
            invalidate();
            scheduleLive();
        }));
    }
}
function currentRules() {
    var _a;
    const state = rules.read();
    if (!state.ok) {
        const invalid = document.querySelector('[aria-invalid="true"]');
        const details = invalid === null || invalid === void 0 ? void 0 : invalid.closest('details');
        if (details)
            details.open = true;
        (_a = invalid === null || invalid === void 0 ? void 0 : invalid.querySelector('input,select,button')) === null || _a === void 0 ? void 0 : _a.focus();
        announce(['Review the highlighted conditions.', '请检查标出的约束。']);
        return null;
    }
    return state;
}
async function verifyDraft() {
    var _a, _b, _c, _d, _e;
    const config = currentRules();
    if (!config)
        return;
    const before = bridge.current();
    const source = JSON.stringify(config.constraints);
    const ticket = ++verificationRevision;
    verify.disabled = true;
    validation = ['Verifying the draft…', '正在核验草稿…'];
    preview.textContent = t(validation);
    renderHints();
    try {
        const data = await send('verify', { studio: 'palindrome', text: before.text, constraints: config.constraints });
        if (!stillCurrent())
            return;
        const states = {
            pass: ['Verified · all active conditions pass.', '已核验 · 满足当前所有约束。'],
            fail: ['Check the draft against its conditions.', '草稿与部分约束不符。'],
            pending: ['Draft is unfinished. Fill the gaps, then verify again.', '草稿尚有空缺。补全后可再次核验。'],
            unverified: ['Some conditions could not be verified.', '有些约束暂时无法核验。']
        };
        validation = (_b = states[(_a = data.document) === null || _a === void 0 ? void 0 : _a.state]) !== null && _b !== void 0 ? _b : unavailable;
        const notices = (_e = (_d = (_c = data.document) === null || _c === void 0 ? void 0 : _c.checks) === null || _d === void 0 ? void 0 : _d.filter(check => check.state === 'fail')) !== null && _e !== void 0 ? _e : [];
        const names = notices.flatMap(check => {
            const legend = rules.rules.querySelector('[data-constraint="' + CSS.escape(check.rule) + '"] legend');
            return legend ? [legend.textContent] : [];
        });
        preview.textContent = t(validation) + (names.length ? ' ' + names.join(' · ') : '');
    }
    catch {
        if (stillCurrent()) {
            validation = unavailable;
            preview.textContent = t(validation);
        }
    }
    finally {
        if (ticket === verificationRevision) {
            verify.disabled = !draft.text.trim();
            renderHints();
        }
    }
    function stillCurrent() {
        return ticket === verificationRevision && before.id === draft.id && before.text === draft.text &&
            source === JSON.stringify(rules.read().constraints);
    }
}
async function usableEdit(row, payload) {
    var _a, _b, _c;
    if (typeof (row === null || row === void 0 ? void 0 : row.completed) !== 'string' || !row.completed.trim() || ((_a = row.proof) === null || _a === void 0 ? void 0 : _a.state) !== 'pass')
        return false;
    const edits = (_b = row.edits) !== null && _b !== void 0 ? _b : (row.edit ? [row.edit] : []);
    if (!edits.length)
        return false;
    let boundary = payload.text.length;
    for (const edit of [...edits].sort((a, b) => { var _a, _b; return ((_a = b.span) === null || _a === void 0 ? void 0 : _a[0]) - ((_b = a.span) === null || _b === void 0 ? void 0 : _b[0]); })) {
        const [start, end] = (_c = edit.span) !== null && _c !== void 0 ? _c : [];
        if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > boundary ||
            typeof edit.insertText !== 'string' ||
            (payload.selection ? start !== payload.selection.start || end !== payload.selection.end : payload.text.slice(start, end) !== gap))
            return false;
        boundary = start;
    }
    try {
        const next = await mirrorNotebook.apply(payload.text, row);
        return !next.includes(gap);
    }
    catch {
        return false;
    }
}
async function findCompletions() {
    var _a, _b;
    const config = currentRules();
    if (!config)
        return;
    const current = bridge.current();
    const text = current.text;
    const gaps = text.split(gap).length - 1;
    const selection = !gaps && current.selection.end > current.selection.start ? current.selection : null;
    if (!gaps && !selection) {
        announce(['Mark a gap or select text to replace.', '请标记空缺，或选中想替换的文字。']);
        return;
    }
    if (!text.trim() || text.length > 1600) {
        announce(['Use a draft of up to 1,600 characters.', '请使用不超过 1,600 字符的草稿。']);
        return;
    }
    if (gaps > 6 || (gaps > 1 && /[\p{L}\p{M}\p{N}’'-]◇|◇[\p{L}\p{M}\p{N}’'-]|◇◇/u.test(text))) {
        announce(['Use up to six gaps. Put each gap between words.', '最多可用六处空缺。请将每处空缺放在词与词之间。']);
        return;
    }
    invalidate(true);
    const payload = { studio: 'palindrome', text, constraints: config.constraints, limit: 5,
        ...(selection && { selection }),
        ...(config.preferredWords.length && { preferredWords: config.preferredWords }),
        ...(settings.mirrorMode && { mirrorMode: settings.mirrorMode }),
        ...(settings.mirrorMode === 'form' && { mode: 'baseline' })
    };
    const controller = new AbortController();
    request = controller;
    updateSearchControls();
    announce(['Finding candidates…', '正在查找候选…']);
    try {
        const response = await send('recommend', payload, controller.signal);
        if (request !== controller)
            return;
        const available = Array.isArray(response.candidates) ? response.candidates : [];
        const attempted = await Promise.all(available.map(async (row) => await usableEdit(row, payload) ? row : null));
        if (request !== controller)
            return;
        rows = attempted.filter(Boolean).map(row => {
            var _a, _b;
            return ({
                text: row.completed,
                group: ((_a = row.mirrorEvidence) === null || _a === void 0 ? void 0 : _a.reading) === 'suggestion' ? 'recommended' :
                    ((_b = row.mirrorEvidence) === null || _b === void 0 ? void 0 : _b.reading) === 'structural draft' ? 'material' : 'verified',
                use: () => use(row.completed, current.id)
            });
        });
        renderResults();
        announce(((_a = response.feasibility) === null || _a === void 0 ? void 0 : _a.state) === 'conflict' ?
            ['Fixed text and conditions conflict. Review the wording or constraints.', '固定文字与当前约束冲突，请检查草稿或约束。'] :
            !rows.length ? foundNothing : ((_b = response.routing) === null || _b === void 0 ? void 0 : _b.degraded) ?
                ['Showing available candidates. Some language checks were unavailable.', '正在展示可用候选，部分语言检查暂不可用。'] : null);
    }
    catch (error) {
        if (request !== controller)
            return;
        announce(error.status === 429 ? ['Language tools are busy. Try again shortly.', '语言工具正忙，请稍后重试。'] :
            error.status === 400 ? ['Check the selected text and writing constraints.', '请检查选中的文字和写作约束。'] : unavailable);
    }
    finally {
        if (request === controller) {
            request = null;
            updateSearchControls();
            if (!liveInfo)
                scheduleLive();
        }
    }
}
function use(text, id, caret) {
    if (draft.id !== id)
        return;
    bridge.replaceDraft(text, caret);
    announce(['Draft updated. You can undo this change.', '草稿已更新，可以撤销此次修改。']);
    if (!text.includes(gap) && text.length <= 8000)
        verifyDraft();
}
function rowButton(copy, run) {
    const node = element('button');
    node.type = 'button';
    node.textContent = t(copy);
    node.onclick = run;
    return node;
}
const branchGroupNames = {
    recommended: ['Recommended', '推荐候选'],
    verified: ['Verified forms', '形式已核验'],
    material: ['Structural material · review the wording', '结构素材 · 请斟酌措辞']
};
function renderResults() {
    var _a, _b;
    const nodes = [];
    for (const [group, heading] of Object.entries(branchGroupNames)) {
        const items = rows.filter(row => row.group === group);
        if (!items.length)
            continue;
        const expanded = (_a = matches.querySelector('[data-group="' + group + '"]')) === null || _a === void 0 ? void 0 : _a.open;
        const collection = element(group === 'material' ? 'details' : 'section', 'mirror-result-group');
        collection.dataset.group = group;
        const header = element(collection.tagName === 'DETAILS' ? 'summary' : 'h2');
        header.textContent = t(heading) + ' · ' + items.length;
        if (collection.tagName === 'DETAILS') {
            collection.open = expanded !== null && expanded !== void 0 ? expanded : (!nodes.length && showingFrames);
        }
        collection.append(header);
        const visible = (_b = visibleRows.get(group)) !== null && _b !== void 0 ? _b : 8;
        for (const row of items.slice(0, visible)) {
            const card = element('div', 'mirror-candidate');
            const wording = element('p');
            wording.textContent = row.text;
            card.append(wording, rowButton(['Use in draft', '用到草稿中'], row.use));
            if (row.pin)
                card.append(rowButton(['Keep ends', '保留首尾'], row.pin));
            collection.append(card);
        }
        if (items.length > visible) {
            collection.append(rowButton(['Show more', '显示更多'], () => {
                var _a;
                visibleRows.set(group, visible + 8);
                renderResults();
                (_a = matches.querySelector('[data-group="' + group + '"] .mirror-candidate:nth-child(' + (visible + 2) + ') button')) === null || _a === void 0 ? void 0 : _a.focus();
            }));
        }
        nodes.push(collection);
    }
    matches.replaceChildren(...nodes);
    matches.hidden = !nodes.length;
}
function notebookOptions(quiet = false) {
    var _a, _b;
    const config = quiet ? rules.read() : currentRules();
    if (!(config === null || config === void 0 ? void 0 : config.ok))
        return null;
    const { maxWords, requiredWords, bannedWords, excludeLetters, palindrome, ...other } = config.constraints;
    if (Object.keys(other).length || maxWords > 48) {
        if (!quiet)
            announce(['This search supports required words, exclusions and up to 48 words. Use Find full completions for all active constraints.',
                '这项搜索支持必含词、排除条件和至多 48 个词。要同时应用其他约束，请使用「查找完整补全」。']);
        return null;
    }
    return { max: maxWords !== null && maxWords !== void 0 ? maxWords : 16, need: (_a = requiredWords === null || requiredWords === void 0 ? void 0 : requiredWords.join(', ')) !== null && _a !== void 0 ? _a : '', ban: (_b = bannedWords === null || bannedWords === void 0 ? void 0 : bannedWords.join(', ')) !== null && _b !== void 0 ? _b : '', avoid: excludeLetters !== null && excludeLetters !== void 0 ? excludeLetters : '' };
}
const composeOptions = panel(['Mirror search options', '镜像搜索选项'], 'mirror-advanced');
const side = element('select');
const scope = element('select');
for (const [select, options] of [
    [side, [['left', ['Extend the opening', '延伸开头']], ['right', ['Extend the ending', '延伸结尾']]]],
    [scope, [['all', ['Keep extending', '继续延伸']], ['close', ['Single-word finishes', '只看一词闭合']]]]
]) {
    for (const [value, copy] of options) {
        const option = label(element('option'), copy);
        option.value = value;
        select.append(option);
    }
}
const filter = element('input');
filter.maxLength = 30;
composeOptions.append(labelled(side, ['When both sides match', '当两侧已配对']), labelled(scope, ['Show', '显示']), labelled(filter, ['Filter by letters', '按字母筛选']), offline, action(['Find sentence frames', '找可续写的句型'], () => exploreEnds(true)));
for (const control of [side, scope, filter])
    control.addEventListener(control === filter ? 'input' : 'change', () => {
        invalidate();
        scheduleLive();
    });
advanced.append(composeOptions);
async function exploreEnds(frames, live = false) {
    var _a, _b;
    const options = notebookOptions(live);
    if ((!options && !live) || !mirrorNotebook)
        return;
    const current = bridge.current();
    const parts = current.text.split(gap);
    if (!frames && parts.length !== 2) {
        announce(['For word-by-word exploration, mark one gap between fixed ends.', '逐词探索时，请在固定的两端之间标记一处空缺。']);
        return;
    }
    if (frames && current.text.replaceAll(gap, '').trim()) {
        announce(['Start with an empty draft to find sentence frames. Use Find full completions to keep your words.',
            '请从空白草稿寻找句型。若要保留已有文字，请使用「查找完整补全」。']);
        return;
    }
    if (frames && (options.need.split(', ').filter(Boolean).length < 1 || options.need.split(', ').length > 5)) {
        announce(['Add one to five required words to search for sentence frames.', '请添加 1 至 5 个必含词，再搜索句型。']);
        return;
    }
    const [left, right] = !frames && parts.length === 2 ? parts : ['', ''];
    const fingerprint = JSON.stringify(options);
    if (!live)
        invalidate(!frames);
    if (frames) {
        announce(['Exploring sentence frames…', '正在查找可续写的句型…']);
    }
    else {
        liveNotice = ['Checking the mirror…', '正在核对镜像…'];
        renderHints();
    }
    const ticket = notebookRevision;
    try {
        const geometry = { left, right, side: side.value, scope: 'close' };
        const query = { ...options, ...geometry, scope: scope.value, filter: filter.value.trim() };
        let geometryOnly = !options;
        let result = frames ? await mirrorNotebook.frames(query) : await mirrorNotebook.solve(geometryOnly ? geometry : query);
        if (ticket !== notebookRevision || current.id !== draft.id || current.text !== draft.text ||
            fingerprint !== JSON.stringify(notebookOptions(true)))
            return;
        const invalid = ['Check the fixed text and active word or letter restrictions.',
            '请核对固定文字及当前词语、字母限制。'];
        if (!frames) {
            if (result.error && !geometryOnly) {
                result = await mirrorNotebook.solve(geometry);
                geometryOnly = true;
                if (ticket !== notebookRevision)
                    return;
            }
            const closed = result.closed && left.endsWith(' ') && right.startsWith(' ') ?
                left + right.slice(1) : result.closed;
            liveInfo = { ...result, closed, items: result.items.map(item => hintSpacing(item, left, right)), fingerprint, geometryOnly };
            liveNotice = result.error ? invalid : geometryOnly ?
                ['Mirror letters are shown. Use a verified writing suggestion or full completion to apply the current conditions.',
                    '这里显示镜像字母。要应用当前约束，请选择已核验的写作提示，或查找完整补全。'] : null;
            renderHints();
            return;
        }
        if (result.error)
            return announce(invalid);
        showingFrames = true;
        rows = ((_b = (_a = result.rows) !== null && _a !== void 0 ? _a : result.items) !== null && _b !== void 0 ? _b : []).map((row, index) => {
            if (typeof row.value !== 'string')
                return null;
            const candidate = { text: row.value, group: 'material', use: () => use(row.value, current.id) };
            if (/^\S+\s+[\s\S]+\s+\S+$/u.test(row.value))
                candidate.pin = async () => {
                    try {
                        const pin = await result.pin(index);
                        if (ticket === notebookRevision) {
                            rememberBranch(current, markedDraft(pin.input.left, pin.input.right).text, pin.pinned, fingerprint);
                        }
                    }
                    catch {
                        if (ticket === notebookRevision)
                            announce(['Search again to restore this frame.', '请重新搜索这个句型。']);
                    }
                };
            return candidate;
        }).filter(Boolean);
        renderResults();
        announce(rows.length ? null : foundNothing);
    }
    catch {
        if (ticket === notebookRevision) {
            const failed = ['Mirror exploration could not start. Your draft is unchanged.', '镜像探索暂时无法启动，草稿已保留。'];
            if (frames)
                announce(failed);
            else {
                liveNotice = failed;
                renderHints();
            }
        }
    }
}
function renderBranches() {
    var _a;
    const items = (_a = savedBranches.get(draft.id)) !== null && _a !== void 0 ? _a : [];
    branchPanel.hidden = !items.length;
    const nodes = items.map(({ text, complete, fingerprint, source }) => {
        const row = element('div', 'mirror-candidate');
        const label = element('p');
        label.textContent = text;
        row.append(label, rowButton(['Restore branch', '恢复分支'], () => use(text, draft.id)));
        if (complete)
            row.append(rowButton(['Restore verified finish', '恢复闭合写法'], () => {
                var _a;
                const active = source === 'classic' ? (_a = currentRules()) === null || _a === void 0 ? void 0 : _a.constraints : notebookOptions();
                if (fingerprint === JSON.stringify(active))
                    use(complete, draft.id);
                else
                    announce(['Constraints changed. Restore the branch and search again.', '约束已改动，请恢复分支后重新查找。']);
            }));
        return row;
    });
    branchesList.replaceChildren(...nodes);
}
window.addEventListener('rever-palindrome-draft', onDraft);
function refreshSelectedEdge() {
    if (!draft.text.includes(gap))
        return;
    const state = JSON.stringify(bridge.wordHintContext());
    if (state === classicContext)
        return;
    classicContext = state;
    invalidate();
    scheduleLive();
}
for (const id of ['which', 'edge', 'mode', 'literary'])
    byId(id).addEventListener('change', refreshSelectedEdge);
editor.addEventListener('click', refreshSelectedEdge);
editor.addEventListener('keyup', refreshSelectedEdge);
editor.addEventListener('compositionstart', () => {
    composing = true;
    invalidate();
});
editor.addEventListener('compositionend', () => {
    composing = false;
    scheduleLive();
});
window.addEventListener('rever-palindrome-applied', () => {
    announce(['Applied to your current draft. You can undo it.', '已直接采纳到当前草稿，可以撤销。']);
    if (!draft.text.includes(gap) && draft.text.length <= 8000)
        verifyDraft();
});
window.addEventListener('message', event => {
    var _a, _b;
    if (event.source === parent && event.origin === location.origin && [0, 1].includes((_a = event.data) === null || _a === void 0 ? void 0 : _a.reverLocale)) {
        translate((_b = event.data.reverScript) !== null && _b !== void 0 ? _b : (event.data.reverLocale ? 'zh-Hans' : 'en'));
    }
});
onDraft();
translate((_a = window.reverPalindromeLocale) !== null && _a !== void 0 ? _a : 'en');
