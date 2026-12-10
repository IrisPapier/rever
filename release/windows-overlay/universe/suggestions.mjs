// SPDX-License-Identifier: AGPL-3.0-only
export const suggestionStudios = ['best', 'poetry', 'acrostic', 'slogan'];
export const formSuggestionStudios = suggestionStudios.slice(1);
export const suggestionModes = ['baseline', 'hybrid', 'guided'];
export const suggestionTextLimit = 1600;
export const inlineBriefLimit = 640;
export const suggestionSpanUnit = 'UTF-16 [start,end)';
const word = /^[A-Za-z]+(?:['’\x2d][A-Za-z]+)*$/u;
const wordEnd = /[\p{L}\p{M}\p{N}_'’\x2d]$/u;
const wordStart = /^[\p{L}\p{M}\p{N}_'’\x2d]/u;
export const isEnglishWord = value => typeof value === 'string' && word.test(value);
export function selectedEnglishWord(text, { start, end } = {}) {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > text.length)
        return null;
    const selected = text.slice(start, end);
    return isEnglishWord(selected) && !wordEnd.test(text.slice(0, start)) && !wordStart.test(text.slice(end)) ? selected : null;
}
export function suggestionPlacement(text, selection = {}) {
    const gap = text.indexOf('◇');
    if (gap !== -1 && gap !== text.lastIndexOf('◇'))
        return null;
    const start = gap === -1 ? selection.start : gap;
    const end = gap === -1 ? selection.end : gap + 1;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > text.length)
        return null;
    if (wordEnd.test(text.slice(0, start)) || wordStart.test(text.slice(end)))
        return null;
    if (gap === -1 && !isEnglishWord(text.slice(start, end)))
        return null;
    return { start, end, gap: gap !== -1 };
}
export function matchesSuggestion(text, slot, result) {
    return !!slot && typeof result.value === 'string' &&
        text.slice(0, slot.start) + result.value + text.slice(slot.end) === result.completed;
}
export function inlineInsertion(text, slot, candidate) {
    const edit = candidate === null || candidate === void 0 ? void 0 : candidate.edit;
    if (!slot || (edit === null || edit === void 0 ? void 0 : edit.spanUnit) !== suggestionSpanUnit || !Array.isArray(edit.span) || edit.span.length !== 2 ||
        edit.span[0] !== slot.start || edit.span[1] !== slot.end ||
        typeof edit.insertText !== 'string' || !edit.insertText.trim() || edit.insertText.includes('◇'))
        return null;
    return text.slice(0, slot.start) + edit.insertText + text.slice(slot.end) === candidate.completed ? edit.insertText : null;
}
export function verseConstraints({ syllables = '', scheme = '' } = {}) {
    const lineLimit = 32;
    if (typeof syllables !== 'string' || typeof scheme !== 'string')
        return null;
    const counts = syllables.trim();
    const pattern = scheme.trim();
    if (counts && !/^\d{1,2}(?:(?:\s*[,，]\s*|\s+)\d{1,2})*$/u.test(counts))
        return null;
    if (pattern && (!/^[A-Za-z.]+$/.test(pattern) || !/[A-Za-z]/.test(pattern) || pattern.length > lineLimit))
        return null;
    const targets = counts ? counts.split(/[\s,，]+/u).map(Number) : [];
    if (targets.length > lineLimit || targets.some(n => n < 1 || n > 64) ||
        (pattern && targets.length && pattern.length !== targets.length))
        return null;
    return { ...(targets.length && { syllablesPerLine: targets }), ...(pattern && { rhymeScheme: pattern.toUpperCase() }) };
}
