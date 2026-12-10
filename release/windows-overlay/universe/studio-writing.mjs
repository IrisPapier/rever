// SPDX-License-Identifier: AGPL-3.0-only
import { studioDocumentPanel } from '../integration/constraint-controls.js';
import { suggestionSpanUnit } from './suggestions.mjs';
const copy = {
    title: ['Writing assistance', '创作辅助'], whole: ['Generate a draft', '生成一稿'], edit: ['Fill or replace text', '补全或替换文字'],
    intent: ['I want to', '创作目标'], direction: ['Creative direction', '创作方向'], optional: ['Creative direction (optional)', '创作方向（可选）'],
    prompt: ['Describe the piece to write. Word and form constraints apply to the resulting text.', '描述想写的作品。选词与形式约束将应用于生成的文字。'],
    spot: ['Select a passage or mark an empty spot with ◇. Existing words around it stay in place.', '选中文字，或用 ◇ 标记一处空缺。补全时会保留其余文字。'],
    replacementTip: ['Select a whole word or phrase to find a replacement that preserves the meaning. Mark a ◇ to fill an empty spot.',
        '选中完整的单词或短语，查找保留原意的替换。用 ◇ 标记空缺，则按上下文补写。'],
    gapDirection: ['Creative direction (for filling gaps only)', '创作方向（仅用于补写空缺）'],
    wholeSelection: ['Select the whole word or phrase, including any word endings.', '请选中完整的单词或短语，词尾也要一并选中。'],
    noEquivalent: ['No replacement passed the checks for meaning and constraints. Try a larger selection or keep the original.',
        '本次没有找到兼顾原意和约束的替换。可以选中更完整的短语，或先保留原文。'],
    fixedLetter: ['The text outside the selection contains a letter to omit. Select that word as well, or revise the fixed text.',
        '选区之外还有要避开的字母。请把相应单词选入，或先修改选区外的正文。'],
    placement: ['Where the copy will appear', '使用场景'], standalone: ['Standalone poster', '独立海报'], onsite: ['On-site sign', '现场提示'], brand: ['Brand line', '品牌文案'],
    send: ['Find candidates', '查找候选'], more: ['Explore more', '探索更多'],
    exploring: ['Looking for a new batch…', '正在查找下一批候选…'],
    emptyBatch: ['This batch had no new verified candidates. You can try again or change the conditions.', '这批没有新的合格候选。可以再探索一批，或调整约束。'],
    busy: ['The language service is busy. Try again in a moment.', '语言服务正忙，请稍后重试。'],
    verify: ['Verify this draft', '核验草稿'], cancel: ['Cancel', '取消'], cancelled: ['Cancelled. Your draft is unchanged.', '已取消，草稿已保留。'], mark: ['Mark a gap ◇', '标记空缺 ◇'],
    working: ['Finding candidates. The first request may load a local model…', '正在查找候选。首次可能需要加载本机模型…'],
    checking: ['Checking the draft…', '正在核验草稿…'],
    stale: ['The draft or conditions changed. Search again for this revision.', '草稿或条件已变更，请重新查找。'],
    empty: ['This search found no candidate that meets your constraints. Try changing the wording or loosening one constraint.', '本次未找到满足约束的候选。可以调整创作方向或放宽一项约束。'],
    degraded: ['Some language checks were unavailable. Available verified options are shown.', '部分语言检查暂不可用。仅显示已经核验的候选。'],
    generationTimeout: ['The poem took longer than the time available. Your draft is saved.', '本次诗歌生成超过等待时间。你可以继续编辑当前草稿。'],
    noModel: ['A language dependency was unavailable, and no candidate could be verified. Try again shortly.', '语言依赖暂不可用，本次没有可核验的候选。请稍后重试。'],
    offline: ['The local language service is unavailable. Your draft is unchanged.', '本机语言服务暂不可用，草稿已保留。'],
    input: ['Check the draft or selected text and its active constraints.', '请检查草稿、选区和当前约束。'],
    verifyInput: ['Enter a draft of up to 8,000 characters to verify.', '请输入不超过 8,000 字符的草稿再核验。'],
    conflict: ['Some conditions conflict with each other or with the fixed wording.', '部分约束互相冲突，或与固定正文冲突。'],
    acrostic: ['Enter the acrostic initials above.', '请先在上方设置藏头字母。'],
    passed: ['Verified · the draft meets the active constraints.', '已核验 · 草稿满足当前约束。'],
    failed: ['Some active constraints are unmet.', '草稿尚未满足部分约束。'],
    pending: ['Fill the remaining gaps before the complete draft can be verified.', '还有空缺待补全，暂无法核验全文。'],
    unverified: ['Some active constraints could not be verified.', '当前有些约束无法核验。'],
    use: ['Apply to draft', '直接采纳'], replace: ['Use as current draft', '用作当前草稿'], undo: ['Undo application', '撤销采纳'], redo: ['Redo application', '重做采纳'],
    used: ['Applied. You can undo this change.', '已采纳，可以撤销。'], verified: ['Form verified', '形式已核验'],
    ready: ['Choose a candidate to continue writing.', '可选一个候选继续写作。'],
    note: ['Evidence', '核验依据'], trace: ['Candidate trace', '候选轨迹']
};
const rulesNames = {
    minWords: ['Minimum words', '最少词数'], maxWords: ['Maximum words', '最多词数'], maxChars: ['Maximum characters', '最多字符数'],
    requiredWords: ['Required words', '必含词'], bannedWords: ['Banned words', '禁用词'], excludeLetters: ['Excluded letters', '排除字母'],
    positions: ['Fixed positions', '固定位置'], acrostic: ['Acrostic initials', '藏头字母'], palindrome: ['Palindrome', '回文'],
    lineCount: ['Line count', '行数'], syllablesPerLine: ['Syllables per line', '每行音节数'], rhymeScheme: ['Rhyme scheme', '押韵'],
    pronunciations: ['Pronunciation', '发音']
};
function make(tag, content) {
    const el = document.createElement(tag);
    if (content)
        el.textContent = content;
    return el;
}
function button(label, run) {
    const el = make('button', label);
    el.type = 'button';
    el.onclick = run;
    return el;
}
function field(text, input) {
    const el = make('label', text);
    el.append(input);
    return el;
}
function localEdit(row, original, expected) {
    const edit = row.edit;
    if ((edit === null || edit === void 0 ? void 0 : edit.spanUnit) !== suggestionSpanUnit || !Array.isArray(edit.span) ||
        edit.span[0] !== expected.start || edit.span[1] !== expected.end ||
        typeof edit.insertText !== 'string' || !edit.insertText.trim())
        return false;
    return original.slice(0, expected.start) + edit.insertText + original.slice(expected.end) === row.completed;
}
function candidateKey(value) {
    return value.normalize('NFC').trim().toLowerCase().replace(/\s+/gu, ' ').replace(/[.!?]+$/u, '');
}
function isWholeSelection(text, { start, end }) {
    var _a, _b;
    const selection = text.slice(start, end);
    const from = start + selection.length - selection.trimStart().length;
    const to = end - (selection.length - selection.trimEnd().length);
    const wordPart = /^[\p{L}\p{M}\p{N}'’-]$/u;
    return selection.length <= 240 && from < to && !/[\r\n\u2028\u2029]/u.test(selection) &&
        !wordPart.test((_a = text[from - 1]) !== null && _a !== void 0 ? _a : '') && !wordPart.test((_b = text[to]) !== null && _b !== void 0 ? _b : '');
}
function reviewedEquivalent(row) {
    const evidence = row.fitEvidence;
    return Number.isFinite(evidence === null || evidence === void 0 ? void 0 : evidence.grammarMargin) && evidence.grammarMargin >= 0 &&
        Number.isFinite(evidence.meaningMargin) && evidence.meaningMargin > 0;
}
function findSlot(text, draft) {
    const gap = text.indexOf('◇');
    if (gap >= 0)
        return gap === text.lastIndexOf('◇') ? { start: gap, end: gap + 1, marked: true } : null;
    const start = draft.selectionStart;
    const end = draft.selectionEnd;
    return start < end && text.slice(start, end).trim() ? { start, end } : null;
}
export function mountStudioWriting(draft, { studio, t, stored = {}, onChange, baseRules, preserveSelectedMeaning = false }) {
    var _a, _b, _c;
    const root = make('section');
    root.className = 'studio-writing';
    const tr = key => t(copy[key]);
    const header = make('h2', tr('title'));
    const intent = make('select');
    intent.id = 'writer-intent';
    const short = studio === 'creative';
    const canExplore = ['poetry', 'acrostic', 'slogan'].includes(studio);
    intent.append(...(short ? [] : [new Option(tr('whole'), 'whole')]), new Option(tr('edit'), 'edit'));
    intent.value = short || stored.intent === 'edit' || (!stored.intent && draft.value.includes('◇')) ? 'edit' : 'whole';
    const direction = make('textarea');
    direction.id = 'writer-direction';
    direction.rows = 2;
    direction.maxLength = 640;
    direction.value = (_a = stored.direction) !== null && _a !== void 0 ? _a : '';
    const prompt = make('p');
    prompt.className = 'help';
    const placement = make('select');
    for (const value of ['standalone', 'onsite', 'brand'])
        placement.add(new Option(tr(value), value));
    placement.value = (_b = stored.placement) !== null && _b !== void 0 ? _b : 'standalone';
    const placementControl = field(tr('placement'), placement);
    const directionControl = field('', direction);
    directionControl.prepend(document.createTextNode(''));
    const options = studioDocumentPanel(t, changed, [
        ...(studio === 'poetry' ? ['syllablesPerLine', 'rhymeScheme'] : []),
        ...(studio === 'acrostic' ? ['acrostic', 'lineCount'] : [])
    ]);
    options.render((_c = stored.constraints) !== null && _c !== void 0 ? _c : {});
    const run = button(tr('send'), () => submit(false));
    const more = canExplore && button(tr('more'), () => submit(false, true));
    const verify = button(tr('verify'), () => submit(true));
    const mark = button(tr('mark'), () => {
        const begin = draft.selectionStart;
        const end = draft.selectionEnd;
        // An explicit gap can replace a selection; undo restores it.
        changeDraft(draft.value.slice(0, begin) + '◇' + draft.value.slice(end), begin + 1);
    });
    mark.onpointerdown = event => event.preventDefault();
    const cancel = button(tr('cancel'), () => {
        invalidate('cancelled');
    });
    const undo = button(tr('undo'), () => moveHistory(false));
    const redo = button(tr('redo'), () => moveHistory(true));
    const actions = make('div');
    actions.className = 'actions';
    actions.append(run);
    if (more)
        actions.append(more);
    actions.append(mark, verify, cancel, undo, redo);
    const status = make('p');
    status.className = 'help';
    status.setAttribute('role', 'status');
    const results = make('ol');
    results.className = 'suggestion-results';
    const verification = make('div');
    let abort, exploration, rev = 0, applying = false;
    const back = [], forward = [];
    root.append(header, field(tr('intent'), intent), prompt, directionControl, placementControl, options.root, actions, status);
    if (canExplore)
        root.append(verification);
    root.append(results);
    draft.addEventListener('input', () => {
        if (!applying) {
            back.length = forward.length = 0;
            invalidate('');
        }
        controls();
    });
    if (canExplore)
        draft.addEventListener('select', () => {
            if (exploration && !sameSelection(exploration.selection))
                invalidate('');
        });
    for (const control of [intent, direction, placement])
        control.addEventListener('input', changed);
    controls();
    function controls() {
        prompt.textContent = tr(preserveSelectedMeaning ? 'replacementTip' : intent.value === 'edit' ? 'spot' : 'prompt');
        directionControl.firstChild.textContent = tr(preserveSelectedMeaning ? 'gapDirection' : intent.value === 'edit' ? 'optional' : 'direction');
        placementControl.hidden = studio !== 'slogan' || intent.value !== 'whole';
        mark.hidden = intent.value !== 'edit';
        cancel.hidden = !abort;
        run.disabled = Boolean(abort);
        if (more) {
            more.hidden = !((exploration === null || exploration === void 0 ? void 0 : exploration.next) > 0 && exploration.next <= 10000);
            more.disabled = Boolean(abort);
        }
        undo.hidden = !back.length;
        redo.hidden = !forward.length;
    }
    function changed() {
        onChange({ constraints: options.read().constraints, direction: direction.value, intent: intent.value, placement: placement.value });
        invalidate('');
    }
    function invalidate(key) {
        rev++;
        abort === null || abort === void 0 ? void 0 : abort.abort();
        abort = null;
        if (key !== 'cancelled' || !(exploration === null || exploration === void 0 ? void 0 : exploration.next)) {
            exploration = undefined;
            results.replaceChildren();
        }
        verification.replaceChildren();
        status.textContent = key ? tr(key) : '';
        controls();
    }
    function snapshot() { return { text: draft.value, start: draft.selectionStart, end: draft.selectionEnd }; }
    function restore({ text, start, end }) {
        applying = true;
        draft.value = text;
        draft.dispatchEvent(new Event('input', { bubbles: true }));
        draft.focus();
        draft.setSelectionRange(start, end);
        applying = false;
        invalidate('used');
    }
    function changeDraft(text, caret) {
        back.push(snapshot());
        forward.length = 0;
        restore({ text, start: caret, end: caret });
    }
    function moveHistory(again) {
        const [from, to] = again ? [forward, back] : [back, forward];
        if (!from.length)
            return;
        to.push(snapshot());
        restore(from.pop());
    }
    function details(proof, trace) {
        var _a;
        const detail = make('details');
        detail.append(make('summary', tr('note')));
        for (const check of (_a = proof === null || proof === void 0 ? void 0 : proof.checks) !== null && _a !== void 0 ? _a : []) {
            if (!rulesNames[check.rule])
                continue;
            const state = { pass: 'verified', pending: 'pending', fail: 'failed', unverified: 'unverified' }[check.state];
            detail.append(make('p', [t(rulesNames[check.rule]), state && tr(state)].filter(Boolean).join(' · ')));
        }
        if (trace && new URLSearchParams(location.search).get('debug') === '1')
            detail.append(make('pre', JSON.stringify(trace, null, 2)));
        return detail;
    }
    function sameSelection(selection) {
        return !selection || (draft.selectionStart === selection.start && draft.selectionEnd === selection.end);
    }
    async function submit(check, continuing = false) {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l;
        const ticket = ++rev;
        abort === null || abort === void 0 ? void 0 : abort.abort();
        abort = null;
        verification.replaceChildren();
        if (!continuing && !(check && canExplore)) {
            exploration = undefined;
            results.replaceChildren();
        }
        const original = draft.value;
        const requested = baseRules();
        if (requested == null) {
            status.textContent = tr(studio === 'acrostic' ? 'acrostic' : 'input');
            controls();
            return;
        }
        const conditions = options.read(requested);
        if (!conditions.ok) {
            options.root.open = true;
            status.textContent = tr('conflict');
            controls();
            return;
        }
        const edit = !check && intent.value === 'edit';
        const slot = edit ? findSlot(original, draft) : null;
        const text = check || edit ? original : direction.value.trim();
        if (!text.trim() || text.length > (check ? 8000 : 1600) || edit && !slot) {
            status.textContent = tr(check ? 'verifyInput' : edit ? 'spot' : 'prompt');
            controls();
            return;
        }
        const preserveMeaning = preserveSelectedMeaning && slot && !slot.marked;
        if (preserveMeaning && !isWholeSelection(original, slot)) {
            status.textContent = tr('wholeSelection');
            controls();
            return;
        }
        const withTrace = new URLSearchParams(location.search).get('debug') === '1';
        const payload = { studio, text, constraints: conditions.constraints,
            ...(!check && { trace: withTrace, limit: 5 }),
            ...(slot && !slot.marked && { selection: { start: slot.start, end: slot.end } }),
            ...(preserveMeaning ? { creativePolicy: 'sentence' } : edit && direction.value.trim() && { brief: direction.value.trim() }),
            ...(!check && !edit && studio === 'slogan' && { placement: placement.value }) };
        let search;
        if (canExplore && !check) {
            const signature = JSON.stringify([original, payload]);
            if (continuing) {
                if (!(exploration === null || exploration === void 0 ? void 0 : exploration.next) || exploration.signature !== signature) {
                    invalidate('stale');
                    return;
                }
                search = exploration;
                const exclude = [...search.seen.values()].filter(value => value.length <= 8000).slice(-100);
                while (exclude.join('').length > 32000)
                    exclude.shift();
                payload.explore = { batch: search.next, exclude };
            }
            else {
                search = { signature, selection: payload.selection, seen: new Map(), next: 0 };
                exploration = search;
            }
        }
        const current = () => { var _a; return original === draft.value && sameSelection((_a = search === null || search === void 0 ? void 0 : search.selection) !== null && _a !== void 0 ? _a : (preserveMeaning ? payload.selection : undefined)); };
        abort = new AbortController();
        controls();
        status.textContent = tr(check ? 'checking' : continuing ? 'exploring' : 'working');
        try {
            const response = await fetch('../v1/' + (check ? 'verify' : 'recommend'), { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload), signal: abort.signal });
            if (ticket !== rev || !current())
                return;
            if (!response.ok) {
                status.textContent = tr(response.status === 429 ? 'busy' : response.status === 400 ? preserveMeaning ? 'wholeSelection' : 'input' : 'offline');
                return;
            }
            const data = await response.json();
            if (ticket !== rev || !current())
                return;
            if (check) {
                status.textContent = tr((_b = { pass: 'passed', fail: 'failed', pending: 'pending', unverified: 'unverified' }[(_a = data.document) === null || _a === void 0 ? void 0 : _a.state]) !== null && _b !== void 0 ? _b : 'offline');
                const evidence = details(data.document, data.trace);
                if (canExplore)
                    verification.append(evidence);
                else {
                    const explanation = make('li');
                    explanation.append(evidence);
                    results.append(explanation);
                }
                return;
            }
            const eligible = ((_c = data.candidates) !== null && _c !== void 0 ? _c : []).filter(row => {
                var _a;
                return ((_a = row.proof) === null || _a === void 0 ? void 0 : _a.state) === 'pass' &&
                    typeof row.completed === 'string' && (!edit || localEdit(row, original, slot)) &&
                    (!preserveMeaning || reviewedEquivalent(row));
            }).filter(row => {
                if (!search)
                    return true;
                if (typeof row.value !== 'string')
                    return false;
                const key = candidateKey(row.value);
                if (search.seen.has(key))
                    return false;
                search.seen.set(key, row.value);
                return true;
            });
            const healthy = ['ok', 'empty'].includes(data.state) && !((_d = data.routing) === null || _d === void 0 ? void 0 : _d.degraded);
            if (search && ['hybrid', 'context'].includes(data.mode) && ((_e = data.feasibility) === null || _e === void 0 ? void 0 : _e.state) !== 'conflict' &&
                (healthy || eligible.length)) {
                search.next = ((_g = (_f = payload.explore) === null || _f === void 0 ? void 0 : _f.batch) !== null && _g !== void 0 ? _g : 0) + 1;
            }
            const fixedLetter = preserveMeaning && ((_j = (_h = data.feasibility) === null || _h === void 0 ? void 0 : _h.conflicts) === null || _j === void 0 ? void 0 : _j.some(issue => { var _a; return (_a = issue.rules) === null || _a === void 0 ? void 0 : _a.includes('excludeLetters'); }));
            status.textContent = tr(fixedLetter ? 'fixedLetter' : ((_k = data.feasibility) === null || _k === void 0 ? void 0 : _k.state) === 'conflict' ? 'conflict' :
                ((_l = data.routing) === null || _l === void 0 ? void 0 : _l.degraded) || data.state === 'fallback' ? eligible.length ? 'degraded' :
                    payload.studio === 'poetry' && (data.warnings || []).some(w => w.message === 'model timeout') ? 'generationTimeout' : 'noModel' :
                    eligible.length ? 'ready' : data.state === 'unverified' ? 'unverified' : preserveMeaning ? 'noEquivalent' : continuing ? 'emptyBatch' : 'empty');
            for (const row of eligible) {
                const item = make('li');
                item.append(make('blockquote', row.completed), details(row.proof, data.trace), button(tr(edit ? 'use' : 'replace'), () => {
                    if ((search ? exploration === search : rev === ticket) && current())
                        changeDraft(row.completed, edit ? slot.start + row.edit.insertText.length : row.completed.length);
                    else
                        invalidate('stale');
                }));
                results.append(item);
            }
        }
        catch {
            if (ticket === rev)
                status.textContent = tr('offline');
        }
        finally {
            if (ticket === rev) {
                abort = null;
                controls();
            }
        }
    }
    return { root, invalidate: () => invalidate('') };
}
