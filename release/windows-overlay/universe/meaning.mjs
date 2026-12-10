// SPDX-License-Identifier: AGPL-3.0-only
import { localizeWordClasses } from './copy.mjs';
export function createMeaningTool({ t, node, link }) {
    const root = node('section', undefined, 'toolkit-local meaning-tool');
    root.hidden = true;
    const form = node('form');
    const description = node('textarea');
    description.rows = 2;
    description.required = true;
    description.maxLength = 480;
    description.lang = 'en';
    const kind = node('select');
    kind.append(new Option('', 'words'), new Option('', 'phrase'));
    const search = node('button');
    search.type = 'submit';
    const inputTitle = node('span');
    const kindTitle = node('span');
    for (const [title, input] of [[inputTitle, description], [kindTitle, kind]]) {
        const label = node('label');
        label.append(title, input);
        form.append(label);
    }
    form.append(search);
    const help = node('p', '', 'help');
    const source = link('Open English WordNet', 'https://en-word.net/downloads');
    const status = node('p', '', 'help');
    status.setAttribute('role', 'status');
    const list = node('ul', undefined, 'word-senses');
    root.append(form, help, status, list);
    let activeRequest, outcome = '', count = '';
    function update() {
        inputTitle.textContent = t('meaningDescription');
        kindTitle.textContent = t('meaningType');
        search.textContent = t('meaningSearch');
        kind.options[0].textContent = t('meaningSingle');
        kind.options[1].textContent = t('meaningPhrase');
        help.replaceChildren(t('meaningScope') + ' ', source);
        search.disabled = Boolean(activeRequest);
        status.textContent = outcome ? t(outcome) : count ? count + ' · ' + t('resultCount') : '';
        for (const label of list.querySelectorAll('[data-pos]'))
            label.textContent = localizeWordClasses(label.dataset.pos, t);
    }
    form.addEventListener('input', () => {
        activeRequest === null || activeRequest === void 0 ? void 0 : activeRequest.abort();
        activeRequest = undefined;
        outcome = count = '';
        list.replaceChildren();
        update();
    });
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (activeRequest || !description.value.trim())
            return;
        const request = activeRequest = new AbortController();
        outcome = 'meaningSearching';
        count = '';
        list.replaceChildren();
        update();
        let result, issue;
        try {
            const response = await fetch('../api/universe-meaning', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: request.signal,
                body: JSON.stringify({ query: description.value, kind: kind.value })
            });
            if (response.ok)
                result = await response.json();
            else
                issue = response.status === 429 ? 'suggestBusy' : 'meaningUnavailable';
        }
        catch {
            issue = 'meaningUnavailable';
        }
        if (activeRequest !== request)
            return;
        activeRequest = undefined;
        if (Array.isArray(result === null || result === void 0 ? void 0 : result.candidates) && result.candidates.length) {
            outcome = '';
            count = result.candidates.length + ' / ' + result.total;
            for (const { value, definition, pos, senseId } of result.candidates) {
                const row = node('li');
                const word = node('strong', value), gloss = node('p', definition);
                word.lang = gloss.lang = 'en';
                const metadata = node('small');
                if (pos) {
                    const label = node('span');
                    label.dataset.pos = pos;
                    metadata.append(label, ' · ');
                }
                metadata.append(senseId);
                row.append(word, gloss, metadata);
                list.append(row);
            }
        }
        else
            outcome = issue !== null && issue !== void 0 ? issue : 'meaningEmpty';
        update();
    });
    update();
    return { root, update };
}
