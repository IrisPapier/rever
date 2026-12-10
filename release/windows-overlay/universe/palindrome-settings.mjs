// SPDX-License-Identifier: AGPL-3.0-only
const text = (value, max) => typeof value === 'string' ? value.slice(0, max) : undefined;
const quantity = (value, max) => Number.isInteger(value) && value >= 1 && value <= max ? value : undefined;
const stringList = (value, max) => Array.isArray(value) ? value.slice(0, 32).flatMap(entry => {
    const item = text(entry, max);
    return item ? [item] : [];
}) : undefined;
// Personal archives are user files. Ignore unknown fields and malformed values
// before handing saved constraints to browser controls.
export function palindromeSettings(value) {
    var _a, _b, _c;
    if (!value || typeof value !== 'object' || Array.isArray(value))
        return {};
    const source = (_a = value.constraints) !== null && _a !== void 0 ? _a : {};
    const constraints = {};
    const set = (key, item) => {
        if (item !== undefined && item !== '' && (!Array.isArray(item) || item.length))
            constraints[key] = item;
    };
    for (const key of ['minWords', 'maxWords', 'maxChars', 'lineCount']) {
        set(key, quantity(source[key], key === 'lineCount' ? 32 : 8000));
    }
    for (const key of ['excludeLetters', 'acrostic', 'rhymeScheme'])
        set(key, text(source[key], 80));
    for (const key of ['requiredWords', 'bannedWords'])
        set(key, stringList(source[key], 80));
    if (Array.isArray(source.positions))
        set('positions', source.positions.slice(0, 32).flatMap(entry => Number.isInteger(entry === null || entry === void 0 ? void 0 : entry.index) && entry.index >= 0 && entry.index < 8000 && text(entry.char, 12)
            ? [{ index: entry.index, char: entry.char.slice(0, 12) }] : []));
    if (Array.isArray(source.syllablesPerLine))
        set('syllablesPerLine', source.syllablesPerLine.slice(0, 32).map(item => { var _a; return item === null ? null : (_a = quantity(item, 64)) !== null && _a !== void 0 ? _a : null; }));
    if (source.pronunciations && typeof source.pronunciations === 'object' && !Array.isArray(source.pronunciations)) {
        set('pronunciations', Object.fromEntries(Object.entries(source.pronunciations).slice(0, 32)
            .filter(([word, sounds]) => /^\p{L}+(?:['-]\p{L}+)*$/u.test(word) && word.length <= 80 && typeof sounds === 'string')
            .map(([word, sounds]) => [word, sounds.slice(0, 256)])));
    }
    return {
        constraints,
        preferredWords: ((_b = stringList(value.preferredWords, 48)) !== null && _b !== void 0 ? _b : []).filter(word => /^[a-z]{1,48}$/iu.test(word)).slice(0, 16),
        brief: (_c = text(value.brief, 640)) !== null && _c !== void 0 ? _c : '',
        mode: value.mode === 'generate' ? 'generate' : 'compose',
        ...(['sentence', 'poetry', 'form'].includes(value.mirrorMode) ? { mirrorMode: value.mirrorMode } : {})
    };
}
