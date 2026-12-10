// SPDX-License-Identifier: AGPL-3.0-only
import { isEnglishWord, selectedEnglishWord } from './suggestions.mjs';
import { localizeWordClasses } from './copy.mjs';
const wordLimit = 80;
function excerpt(text, selection) {
    var _a, _b;
    const word = selectedEnglishWord(text, selection);
    if (!word || word.length > wordLimit)
        return null;
    const from = Math.max(0, selection.start - 640);
    const to = Math.min(text.length, selection.end + 640);
    const start = /[\uDC00-\uDFFF]/u.test((_a = text[from]) !== null && _a !== void 0 ? _a : '') ? from - 1 : from;
    const end = /[\uDC00-\uDFFF]/u.test((_b = text[to]) !== null && _b !== void 0 ? _b : '') ? to + 1 : to;
    return { word, text: text.slice(start, end), selection: { start: selection.start - start, end: selection.end - start } };
}
export function readWordSelection(body, selection = window.getSelection(), selector = 'blockquote[lang="en"]') {
    var _a;
    if (!selection || selection.rangeCount !== 1 || selection.isCollapsed)
        return null;
    const range = selection.getRangeAt(0);
    const origin = (_a = range.startContainer.parentElement) === null || _a === void 0 ? void 0 : _a.closest(selector);
    if (!origin || !body.contains(origin) || !origin.contains(range.endContainer))
        return null;
    const prefix = document.createRange();
    prefix.selectNodeContents(origin);
    prefix.setEnd(range.startContainer, range.startOffset);
    const start = prefix.toString().length;
    return excerpt(origin.textContent, { start, end: start + range.toString().length });
}
export function draftWordSelection(draft) {
    return excerpt(draft.value, { start: draft.selectionStart, end: draft.selectionEnd });
}
export function createWordContext({ t, node, button, interpretation }) {
    const root = node('section', undefined, 'toolkit-local word-context');
    root.hidden = true;
    const form = node('form');
    const title = node('span');
    const label = node('label');
    const query = node('input');
    query.type = 'search';
    query.maxLength = wordLimit;
    query.autocomplete = 'off';
    query.spellcheck = false;
    query.lang = 'en';
    query.required = true;
    label.append(title, query);
    const search = node('button');
    search.type = 'submit';
    const compare = button('', () => void lookup(true));
    const help = node('p', undefined, 'help');
    const status = node('p', undefined, 'help');
    status.setAttribute('role', 'status');
    const context = node('blockquote', undefined, 'context-passage');
    context.lang = 'en';
    const results = node('ol', undefined, 'word-senses');
    form.append(label, search, compare);
    root.append(form, help, context, status, results);
    let reading, current, outcome, dictionary = [];
    function update() {
        title.textContent = t('contextQuery');
        search.textContent = t('contextLookup');
        compare.textContent = t('contextCompare');
        help.textContent = t('contextHelp');
        compare.hidden = !interpretation || !reading;
        compare.disabled = search.disabled = Boolean(current);
        context.hidden = !reading;
        status.textContent = outcome ? t(outcome) : '';
        for (const badge of results.querySelectorAll('.context-preferred'))
            badge.textContent = t('contextPreferred');
        for (const label of results.querySelectorAll('[data-pos]'))
            label.textContent = localizeWordClasses(label.dataset.pos, t);
    }
    function clear() {
        current === null || current === void 0 ? void 0 : current.abort();
        current = null;
        outcome = '';
        dictionary = [];
        results.replaceChildren();
        context.replaceChildren();
        query.removeAttribute('aria-invalid');
    }
    function present(readings, preferredSenseId) {
        results.replaceChildren();
        for (const item of readings) {
            const row = node('li');
            const gloss = node('p', item.reading);
            gloss.lang = 'en';
            row.append(gloss);
            if (preferredSenseId === item.senseId)
                row.append(node('span', '', 'context-preferred'));
            const pos = Array.isArray(item.pos) ? item.pos.join(', ') : item.pos;
            const metadata = node('small');
            if (typeof pos === 'string' && pos) {
                const label = node('span');
                label.dataset.pos = pos;
                metadata.append(label, ' · ');
            }
            metadata.append([item.source, item.senseId].filter(text => typeof text === 'string' && text).join(' · '));
            row.append(metadata);
            results.append(row);
        }
    }
    async function lookup(useContext) {
        if (current || (useContext && !reading))
            return;
        const word = query.value.trim();
        if (!isEnglishWord(word)) {
            query.setAttribute('aria-invalid', 'true');
            outcome = 'contextInvalid';
            update();
            return;
        }
        const controller = current = new AbortController();
        outcome = useContext ? 'contextComparing' : 'contextSearching';
        if (useContext)
            present(dictionary);
        update();
        let data, failed;
        try {
            const { text, selection } = reading !== null && reading !== void 0 ? reading : {};
            const response = await fetch(useContext ? '../api/universe-interpret' : '../api/dictionary', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(useContext ? { text, selection } : { text: word }), signal: controller.signal
            });
            if (response.status === 429)
                failed = 'suggestBusy';
            else if (response.ok)
                data = await response.json();
        }
        catch {
            // A dismissed or superseded query has no result to show.
        }
        if (current !== controller)
            return;
        current = null;
        if (useContext && Array.isArray(data === null || data === void 0 ? void 0 : data.readings)) {
            present(data.readings, data.preferredSenseId);
            outcome = ({ tentative: 'contextTentative', ambiguous: 'contextAmbiguous', fallback: 'contextFallback',
                'single-listed': 'contextSingle', pending: 'contextPending', 'no-record': 'contextEmpty' })[data.state];
        }
        else if (Array.isArray(data === null || data === void 0 ? void 0 : data.senses)) {
            const senses = data.senses.filter(item => Array.isArray(item === null || item === void 0 ? void 0 : item.definition) && item.definition.length > 0);
            dictionary = senses.map(item => ({ reading: item.definition.join(' / '), senseId: item.id, pos: item.pos, source: item.source }));
            present(dictionary);
            outcome = senses.length ? 'contextDefinitions' : 'contextEmpty';
        }
        else {
            outcome = failed !== null && failed !== void 0 ? failed : (useContext ? 'contextFallback' : 'contextUnavailable');
        }
        update();
    }
    form.addEventListener('submit', event => { event.preventDefault(); void lookup(false); });
    query.addEventListener('input', () => { reading = null; clear(); update(); });
    update();
    return {
        root,
        update,
        focus() { query.focus(); },
        prepare(next) {
            reading = next;
            clear();
            if (next) {
                query.value = next.word;
                context.append(next.text.slice(0, next.selection.start), node('mark', next.word), next.text.slice(next.selection.end));
                void lookup(false);
            }
            else {
                query.value = '';
                update();
            }
        }
    };
}
