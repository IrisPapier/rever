// SPDX-License-Identifier: AGPL-3.0-only
const byId = id => document.getElementById(id);
function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text)
        element.textContent = text;
    if (className)
        element.className = className;
    return element;
}
export function organizeWorkbench(t) {
    const advanced = node('details', undefined, 'workbench-advanced');
    advanced.id = 'workbench-advanced';
    const summary = node('summary');
    const method = byId('mode').closest('label');
    const controls = node('div', undefined, 'workbench-advanced-fields');
    controls.append(method, byId('prose-control'), byId('product-batch'), byId('connection'));
    advanced.append(summary, controls);
    const run = byId('run');
    run.before(advanced);
    const actions = node('div', undefined, 'workbench-actions');
    run.before(actions);
    actions.append(run, byId('check-form'), byId('explore'));
    const results = byId('results');
    const title = node('h2', undefined, 'workbench-results-title');
    title.id = 'workbench-results-title';
    results.before(title);
    results.setAttribute('aria-labelledby', title.id);
    const updateHeading = () => { title.hidden = !results.childElementCount; };
    new MutationObserver(updateHeading).observe(results, { childList: true });
    updateHeading();
    return () => {
        summary.textContent = t(['Advanced settings', '高级设置']);
        title.textContent = t(['Results', '结果']);
    };
}
export function candidatePresentation(t) {
    const placementLabels = {
        standalone: ['Standalone poster', '独立海报'],
        onsite: ['On-site sign', '现场提示'],
        brand: ['Brand line', '品牌文案']
    };
    const neutral = (label, value) => value ? t(label) + ' · ' + value : '';
    function copyNotes(evidence) {
        var _a, _b, _c, _d, _e;
        const form = evidence.form;
        const placement = placementLabels[(_a = evidence.poster) === null || _a === void 0 ? void 0 : _a.placement];
        const flags = new Set(evidence.review);
        const claims = (_b = evidence.claims) !== null && _b !== void 0 ? _b : [];
        const spelling = (_c = evidence.wordsWithoutCoreEntry) !== null && _c !== void 0 ? _c : [];
        return {
            warnings: [
                flags.has('weak subject evidence') && t(['May need more context', '可能需要更多语境']),
                ((_d = evidence.poster) === null || _d === void 0 ? void 0 : _d.clarity) < 0 && t(['Check whether this works in context', '请核对在此场景中是否合适']),
                claims.length && neutral(['Check this claim', '核对这项说法'], claims.join(', ')),
                flags.has('open-ending') && t(['Review the ending', '检查收尾是否完整']),
                flags.has('forced-decoding') && t(['Check constrained wording', '检查约束是否造成用词生硬']),
                spelling.length && neutral(['Check spelling', '检查拼写'], spelling.join(', '))
            ].filter(Boolean),
            detail: [
                placement && neutral(['Placement', '使用场景'], t(placement)),
                Number.isFinite(form === null || form === void 0 ? void 0 : form.wordCount) && neutral(['Word count', '单词数'], form.wordCount),
                ((_e = form === null || form === void 0 ? void 0 : form.segmentLengths) === null || _e === void 0 ? void 0 : _e.length) > 1 && neutral(['Phrase lengths', '短语长度'], form.segmentLengths.join(' + ')),
                (form === null || form === void 0 ? void 0 : form.repeatedOpening) && t(['Repeated opening', '开头重复']),
                (form === null || form === void 0 ? void 0 : form.repeatedInitial) && t(['Repeated initial', '首字母重复']),
                flags.has('isolated-word') && t(['Single-word final beat', '结尾独立成词'])
            ].filter(Boolean)
        };
    }
    return (item, row) => {
        var _a;
        const action = item.querySelector('.candidate > button[aria-label]');
        if (action) {
            const label = action.textContent === 'Use as draft' ?
                t(['Use as draft', '用作草稿']) : t(['Insert', '插入']);
            action.textContent = label;
            action.setAttribute('aria-label', label + ' ' + row.value);
        }
        const detail = node('details', undefined, 'candidate-evidence');
        const summary = node('summary', t(['Details', '详细依据']));
        detail.append(summary);
        const original = [...item.children].filter(child => child.tagName === 'SMALL');
        if (row.copyEvidence) {
            for (const existing of original)
                existing.remove();
            const { warnings, detail: observations } = copyNotes(row.copyEvidence);
            if (warnings.length) {
                const group = node('ul', undefined, 'candidate-warnings');
                for (const warning of warnings)
                    group.append(node('li', warning));
                item.append(group);
            }
            for (const observation of observations)
                detail.append(node('p', observation));
        }
        else {
            if (((_a = row.mirrorEvidence) === null || _a === void 0 ? void 0 : _a.reading) === 'structural draft') {
                item.append(node('p', t(['Form verified. Review the meaning before use.', '形式已核对，请确认语义后采用。']), 'candidate-caution'));
            }
            for (const [index, note] of original.entries()) {
                if (row.sense && index === original.length - 1) {
                    note.classList.add('candidate-definition');
                }
                else if (/^Mixed evidence|^Check for a change|^Generated suggestion/u.test(note.textContent)) {
                    note.classList.add('candidate-caution');
                }
                else
                    detail.append(note);
            }
        }
        if (detail.childElementCount > 1)
            item.append(detail);
    };
}
