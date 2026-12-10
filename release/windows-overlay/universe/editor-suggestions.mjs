// SPDX-License-Identifier: AGPL-3.0-only
import { inlineBriefLimit, inlineInsertion, matchesSuggestion, suggestionPlacement, suggestionTextLimit, verseConstraints } from './suggestions.mjs';
const stateLabel = { pass: 'evidencePass', fail: 'evidenceFail', pending: 'evidencePending', unverified: 'evidenceUnverified' };
const sourceLabel = { 'lexical-form': 'evidenceLexicalForm', baseline: 'evidenceLexicalBaseline',
    'lexical-baseline': 'evidenceLexicalBaseline', model: 'evidenceLocalModel', 'local-model': 'evidenceLocalModel' };
const methodLabel = { baseline: 'suggestBaseline', hybrid: 'suggestHybrid', guided: 'suggestGuided' };
function element(tag, value, className) {
    const node = document.createElement(tag);
    if (value)
        node.textContent = value;
    if (className)
        node.className = className;
    return node;
}
function action(value, listener) {
    const button = element('button', value);
    button.type = 'button';
    button.addEventListener('click', listener);
    return button;
}
function labelled(name, control) {
    const label = element('label', name);
    label.append(control);
    return label;
}
export function editorSuggestions(draft, { t, genre, target = () => '', verse = () => undefined, separateHeading = false }) {
    const root = element(separateHeading ? 'section' : 'details', '', 'editor-suggestions');
    root.hidden = true;
    root.append(element(separateHeading ? 'h3' : 'summary', t('suggestions')));
    const form = element('form');
    const task = element('select');
    const method = element('select');
    task.name = 'task';
    method.name = 'method';
    const taskControl = labelled(t('suggestTask'), task);
    const methodControl = labelled(t('suggestMethod'), method);
    const brief = element('textarea');
    brief.name = 'brief';
    brief.rows = 2;
    brief.maxLength = suggestionTextLimit;
    const briefControl = labelled(t('suggestBrief'), brief);
    const hint = element('p', t('suggestSlot'), 'help');
    const submit = element('button', t('suggestSend'));
    submit.type = 'submit';
    const output = element('output', '', 'help');
    const results = element('ol', '', 'suggestion-results');
    form.append(taskControl, methodControl, briefControl, hint, submit, output);
    root.append(form, results);
    let revision = 0, pending = false, jobs = [], modes = [];
    function invalidate() {
        revision++;
        if (results.childElementCount)
            output.textContent = t('suggestStale');
        results.replaceChildren();
    }
    function updateFields() {
        var _a;
        const words = task.value === 'best';
        const inline = task.value === 'inline';
        hint.hidden = !words && !inline;
        briefControl.hidden = words;
        briefControl.firstChild.textContent = t(inline ? 'suggestOptionalBrief' : 'suggestBrief');
        brief.maxLength = inline ? inlineBriefLimit : suggestionTextLimit;
        const currentMethod = method.value;
        const available = modes.filter(id => id !== 'guided' || words);
        method.replaceChildren(...available.map(id => new Option(t(methodLabel[id]), id)));
        method.value = available.includes(currentMethod) ? currentMethod : (_a = available[0]) !== null && _a !== void 0 ? _a : '';
        methodControl.hidden = available.length < 2;
        invalidate();
    }
    function display(candidate, original, slot, insertion, requestRevision, inline) {
        var _a, _b;
        const item = element('li');
        if (slot)
            item.append(element('strong', insertion));
        item.append(element('blockquote', candidate.completed));
        const proof = element('details');
        proof.append(element('summary', t('suggestEvidence')));
        if (typeof candidate.source === 'string') {
            const label = sourceLabel[candidate.source];
            proof.append(element('p', label ? t(label) : candidate.source, 'meta'));
        }
        const checks = (_a = candidate.proof) === null || _a === void 0 ? void 0 : _a.checks;
        if (Array.isArray(checks) && checks.length) {
            const list = element('ul');
            for (const check of checks) {
                const label = { syllablesPerLine: 'verseSyllables', rhymeScheme: 'verseScheme', acrostic: 'acrosticTarget', lineCount: 'verseDraftLines' }[check === null || check === void 0 ? void 0 : check.rule];
                const observation = check === null || check === void 0 ? void 0 : check.observed;
                const finding = observation && typeof observation === 'object' ? observation.source : observation;
                const status = stateLabel[check === null || check === void 0 ? void 0 : check.state];
                const row = element('li', [label ? t(label) : check === null || check === void 0 ? void 0 : check.rule, check === null || check === void 0 ? void 0 : check.expected, status ? t(status) : check === null || check === void 0 ? void 0 : check.state, finding]
                    .filter(value => value != null).join(' · '));
                list.append(row);
            }
            proof.append(list);
        }
        else
            proof.append(element('p', t('suggestProofEmpty'), 'help'));
        if (((_b = candidate.reviewEvidence) === null || _b === void 0 ? void 0 : _b.scope) === 'local insertion') {
            proof.append(element('p', t('evidenceGuided'), 'help'));
            const form = candidate.reviewEvidence.form;
            const labels = [(form === null || form === void 0 ? void 0 : form.participle) && 'evidenceParticiple', (form === null || form === void 0 ? void 0 : form.finite) && 'evidenceFinite',
                (form === null || form === void 0 ? void 0 : form.repeated) && 'evidenceRepeated'].filter(Boolean);
            if (labels.length)
                proof.append(element('p', labels.map(t).join(' · '), 'meta'));
        }
        const use = action(t(inline ? 'suggestInsert' : slot ? 'suggestUse' : 'suggestAppend'), () => {
            var _a, _b;
            if (revision !== requestRevision || draft.value !== original) {
                invalidate();
                output.textContent = t('suggestStale');
                return;
            }
            const addition = original.trim() ? '\n\n' + candidate.completed : candidate.completed;
            draft.setRangeText(slot ? insertion : addition, (_a = slot === null || slot === void 0 ? void 0 : slot.start) !== null && _a !== void 0 ? _a : original.length, (_b = slot === null || slot === void 0 ? void 0 : slot.end) !== null && _b !== void 0 ? _b : original.length, 'end');
            draft.dispatchEvent(new Event('input', { bubbles: true }));
            draft.focus();
            output.textContent = t('suggestApplied');
        });
        item.append(proof, use);
        results.append(item);
    }
    async function recommend(event) {
        event.preventDefault();
        if (pending || !jobs.includes(task.value))
            return;
        invalidate();
        const requestRevision = revision;
        const original = draft.value;
        const askingForWord = task.value === 'best';
        const inline = task.value === 'inline';
        const studio = inline ? genre : task.value;
        const selection = { start: draft.selectionStart, end: draft.selectionEnd };
        const slot = askingForWord || inline ? suggestionPlacement(original, selection) : null;
        const text = askingForWord || inline ? original : brief.value.trim();
        const initials = studio === 'acrostic' ? target().replace(/\s+/gu, '') : '';
        const versePlan = studio === 'poetry' ? verse() : undefined;
        if (!text.trim() || text.length > suggestionTextLimit) {
            output.textContent = t('suggestLimit');
            return;
        }
        if ((askingForWord || inline) && !slot) {
            output.textContent = t('suggestSlot');
            return;
        }
        if (studio === 'acrostic' && !/^[a-z]{1,20}$/i.test(initials)) {
            output.textContent = t('suggestAcrostic');
            return;
        }
        if (versePlan && !verseConstraints(versePlan)) {
            output.textContent = t('verseInput');
            return;
        }
        if (inline && brief.value.length > inlineBriefLimit) {
            output.textContent = t('suggestShortBrief');
            return;
        }
        let data;
        pending = submit.disabled = true;
        output.textContent = t('suggestProgress');
        try {
            const response = await fetch('../api/universe-recommend', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    studio, text, selection, target: initials, mode: method.value, verse: versePlan,
                    ...(inline && { placement: 'inline', brief: brief.value.trim() })
                })
            });
            data = response.ok ? await response.json() : { busy: response.status === 429 };
        }
        catch {
            data = {};
        }
        finally {
            pending = submit.disabled = false;
        }
        if (revision !== requestRevision || original !== draft.value) {
            output.textContent = t('suggestStale');
        }
        else if (data === null || data === void 0 ? void 0 : data.busy) {
            output.textContent = t('suggestBusy');
        }
        else if (!Array.isArray(data === null || data === void 0 ? void 0 : data.candidates)) {
            output.textContent = t('suggestUnavailable');
        }
        else {
            const candidates = data.candidates.flatMap(candidate => {
                if (!slot)
                    return [{ candidate }];
                const insertion = inline ? inlineInsertion(original, slot, candidate)
                    : matchesSuggestion(original, slot, candidate) ? candidate.value : null;
                return insertion === null ? [] : [{ candidate, insertion }];
            });
            const result = candidates.length ? (data.modelUsed ? 'suggestLocalModel' : data.state === 'fallback' ? 'suggestFallback' : '') :
                data.invalidEdit || data.candidates.length ? 'suggestInvalid' : 'suggestEmpty';
            output.textContent = result ? t(result) : '';
            for (const { candidate, insertion } of candidates)
                display(candidate, original, slot, insertion, requestRevision, inline);
        }
    }
    form.addEventListener('submit', recommend);
    task.addEventListener('change', updateFields);
    method.addEventListener('change', invalidate);
    brief.addEventListener('input', invalidate);
    draft.addEventListener('input', invalidate);
    return {
        root, invalidate,
        update(capabilities) {
            var _a, _b, _c;
            const available = (_a = capabilities === null || capabilities === void 0 ? void 0 : capabilities.suggestions) !== null && _a !== void 0 ? _a : [];
            modes = ((_b = capabilities === null || capabilities === void 0 ? void 0 : capabilities.suggestionModes) !== null && _b !== void 0 ? _b : []).filter(id => Object.hasOwn(methodLabel, id));
            jobs = ['best', genre].filter(id => available.includes(id) && (id === 'best' || modes.some(mode => mode !== 'guided')));
            if (jobs.includes(genre) && ((_c = capabilities === null || capabilities === void 0 ? void 0 : capabilities.inlineSuggestions) === null || _c === void 0 ? void 0 : _c.includes(genre)))
                jobs.splice(jobs.indexOf(genre), 0, 'inline');
            root.hidden = !jobs.length || !modes.length;
            if (root.hidden)
                return;
            const currentTask = task.value;
            const titles = { best: 'suggestWord', inline: 'suggestInline' };
            task.replaceChildren(...jobs.map(id => { var _a; return new Option(t((_a = titles[id]) !== null && _a !== void 0 ? _a : 'suggestIdea'), id); }));
            if (jobs.includes(currentTask))
                task.value = currentTask;
            taskControl.hidden = jobs.length < 2;
            updateFields();
        }
    };
}
