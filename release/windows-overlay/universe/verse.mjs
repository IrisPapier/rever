// SPDX-License-Identifier: AGPL-3.0-only
import { verseConstraints } from './suggestions.mjs';
const verseTextLimit = 8000;
export function isVerseDraft(text) {
    return typeof text === 'string' && text.length <= verseTextLimit && Boolean(text.trim());
}
const statusKeys = {
    pass: 'verifyPassed', fail: 'verifyFailed', pending: 'verifyPending', unverified: 'verifyUnverified', busy: 'verseBusy'
};
const fitKeys = { true: 'verseFit', false: 'verseMismatch', null: 'verseUnknown' };
export function createVersePanel(draft, { t, node, settings, onChange, available }) {
    const root = node('details', undefined, 'verse-check');
    root.open = Boolean(settings.syllables || settings.scheme);
    const form = node('form');
    const status = node('output', '', 'help');
    status.setAttribute('role', 'status');
    const proof = node('div', undefined, 'verse-proof');
    const fields = {};
    for (const [key, labelKey, example, limit] of [
        ['syllables', 'verseSyllables', '8, 6, 8, 6', 160], ['scheme', 'verseScheme', 'ABAB', 32]
    ]) {
        const label = node('label', t(labelKey));
        const input = node('input');
        input.id = 'verse-' + key;
        input.dir = 'ltr';
        input.maxLength = limit;
        input.placeholder = example;
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.value = settings[key];
        input.addEventListener('input', () => {
            onChange(key, input.value);
            update();
        });
        label.append(input);
        form.append(label);
        fields[key] = input;
    }
    const submit = node('button', t('verifyLanguage'));
    submit.type = 'submit';
    const count = node('p', '', 'help');
    form.append(submit, node('p', t('verseScope'), 'help'), count);
    root.append(node('summary', t('verseCheck')), form, status, proof);
    let revision = 0, checking = false;
    const constraintsNow = () => verseConstraints({ syllables: fields.syllables.value, scheme: fields.scheme.value });
    function update(reset = true) {
        const constraints = constraintsNow();
        const typed = fields.syllables.value.trim() || fields.scheme.value.trim();
        const lineCount = draft.value ? draft.value.split(/\r\n?|\n/u).length : 0;
        count.textContent = t('verseDraftLines') + ' ' + lineCount;
        for (const field of Object.values(fields))
            field.setAttribute('aria-invalid', String(Boolean(typed && !constraints)));
        submit.disabled = checking || !available() || !constraints || !Object.keys(constraints).length || !isVerseDraft(draft.value);
        if (!reset)
            return;
        revision++;
        proof.replaceChildren();
        status.textContent = !constraints ? t('verseInput') : !available() ? t('verifyUnavailable')
            : draft.value.length > verseTextLimit ? t('verseLength') : '';
    }
    function showProof(checks) {
        var _a, _b, _c, _d, _e, _f;
        for (const { rule, observed, state } of checks) {
            const syllables = rule === 'syllablesPerLine';
            const label = t(syllables ? 'verseSyllables' : 'verseScheme');
            const lines = node('ul');
            for (const [index, line] of ((_a = observed.lines) !== null && _a !== void 0 ? _a : []).entries()) {
                const details = syllables
                    ? [t('verseTarget') + ' ' + line.target, t((_b = fitKeys[String(line.fits)]) !== null && _b !== void 0 ? _b : 'verseUnknown'),
                        ((_c = line.terms) !== null && _c !== void 0 ? _c : []).map(term => term.word + ' ' + term.counts.join('/')).join(' · '),
                        ((_d = line.unknown) === null || _d === void 0 ? void 0 : _d.length) ? t('verseUnlisted') + ' ' + line.unknown.join(', ') : '']
                    : [line.letter, line.word, ...((_e = line.keys) !== null && _e !== void 0 ? _e : []), line.unresolved ? t('verseUnknown') : ''];
                const row = node('li', t('verseLine').replace('{line}', 1 + ((_f = line.line) !== null && _f !== void 0 ? _f : index)) + ' · ' + details.filter(Boolean).join(' · '));
                row.dir = 'auto';
                lines.append(row);
            }
            proof.append(node('p', [label, t(statusKeys[state]), observed.source].filter(Boolean).join(' · '), 'help'), lines);
        }
    }
    form.addEventListener('submit', async (event) => {
        var _a, _b;
        event.preventDefault();
        if (submit.disabled)
            return;
        const requested = revision;
        checking = submit.disabled = true;
        proof.replaceChildren();
        status.textContent = t('verifyWorking');
        let result;
        try {
            const response = await fetch('../api/universe-verify', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ studio: 'poetry', text: draft.value, verse: { syllables: fields.syllables.value, scheme: fields.scheme.value } })
            });
            if (response.ok || response.status === 429)
                result = await response.json();
        }
        catch {
            // Keep both the draft and its rule fields available for offline editing.
        }
        if (requested === revision) {
            status.textContent = t((_b = statusKeys[(_a = result === null || result === void 0 ? void 0 : result.state) !== null && _a !== void 0 ? _a : result === null || result === void 0 ? void 0 : result.error]) !== null && _b !== void 0 ? _b : 'verifyUnavailable');
            if (Array.isArray(result === null || result === void 0 ? void 0 : result.checks))
                showProof(result.checks);
        }
        checking = false;
        update(false);
    });
    draft.addEventListener('input', () => update());
    update();
    return { root, update };
}
