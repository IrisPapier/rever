// SPDX-License-Identifier: AGPL-3.0-only
import { isEnglishWord } from './suggestions.mjs';
export function createRhymeTool({ t, node }) {
    const root = node('section', undefined, 'toolkit-local rhyme-tool');
    root.hidden = true;
    const form = node('form');
    const wordLabel = node('span');
    const word = node('input');
    word.type = 'search';
    word.required = true;
    word.maxLength = 80;
    word.autocomplete = 'off';
    word.spellcheck = false;
    word.lang = 'en';
    const syllableLabel = node('span');
    const syllables = node('input');
    syllables.type = 'number';
    syllables.min = '1';
    syllables.max = '32';
    const search = node('button');
    search.type = 'submit';
    for (const [title, input] of [[wordLabel, word], [syllableLabel, syllables]]) {
        const label = node('label');
        label.append(title, input);
        form.append(label);
    }
    form.append(search);
    const help = node('p', undefined, 'help');
    const status = node('p', undefined, 'help');
    status.setAttribute('role', 'status');
    const anchor = node('p', undefined, 'help rhyme-anchor');
    const list = node('ul', undefined, 'word-senses');
    list.lang = 'en';
    root.append(form, help, status, anchor, list);
    let running, outcome, countText = '';
    function update() {
        wordLabel.textContent = t('rhymeWord');
        syllableLabel.textContent = t('rhymeSyllables');
        search.textContent = t('rhymeSearch');
        help.textContent = t('rhymeSource');
        search.disabled = Boolean(running);
        status.textContent = outcome ? t(outcome) : countText ? countText + ' · ' + t('resultCount') : '';
    }
    function clear() {
        running === null || running === void 0 ? void 0 : running.abort();
        running = null;
        countText = '';
        outcome = null;
        list.replaceChildren();
        anchor.textContent = '';
        word.removeAttribute('aria-invalid');
        update();
    }
    async function find(event) {
        event.preventDefault();
        if (running)
            return;
        clear();
        const query = word.value.trim();
        if (!isEnglishWord(query)) {
            word.setAttribute('aria-invalid', 'true');
            outcome = 'contextInvalid';
            update();
            return;
        }
        const request = running = new AbortController();
        outcome = 'rhymeSearching';
        update();
        let data, failure;
        try {
            const response = await fetch('../api/universe-rhyme', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: request.signal,
                body: JSON.stringify({ word: query, ...(syllables.value && { syllables: Number(syllables.value) }) })
            });
            if (response.ok)
                data = await response.json();
            else
                failure = response.status === 429 ? 'suggestBusy' : 'rhymeUnavailable';
        }
        catch {
            failure = 'rhymeUnavailable';
        }
        if (running !== request)
            return;
        running = null;
        const matches = data === null || data === void 0 ? void 0 : data.candidates;
        if (matches === null || matches === void 0 ? void 0 : matches.length) {
            outcome = null;
            countText = `${matches.length} / ${data.total}`;
            anchor.textContent = query + ' · ' + [...new Set(matches.flatMap(row => row.anchor))].join(' / ');
            for (const candidate of matches) {
                const entry = node('li');
                entry.append(node('p', candidate.word), node('small', candidate.phonemes.join(' / ')));
                list.append(entry);
            }
        }
        else
            outcome = failure !== null && failure !== void 0 ? failure : 'rhymeEmpty';
        update();
    }
    form.addEventListener('submit', find);
    form.addEventListener('input', clear);
    update();
    return { root, update };
}
