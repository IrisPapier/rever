// SPDX-License-Identifier: AGPL-3.0-only
import { introductions } from './catalog/introductions.mjs';
const chineseReadings = ['zh-Hans', 'zh-Hant'];
const chinese = language => language === 'zh' || chineseReadings.includes(language);
const originalKey = 'original';
export function guideReadings(work) {
    var _a;
    const entry = introductions[(_a = work.excerptOf) !== null && _a !== void 0 ? _a : work.id];
    if (!entry)
        return [];
    const languages = new Set([work.language, 'zh', 'zhHant', 'en']);
    return Array.from(languages, key => ({
        language: key === 'zh' ? 'zh-Hans' : key === 'zhHant' ? 'zh-Hant' : key,
        text: entry[key]
    })).filter(reading => Boolean(reading.text));
}
export function selectGuide(readings, original, mode) {
    var _a;
    const requested = mode === 'multilingual' ? chinese(original) ? 'zh-Hans' : original : mode;
    const preferred = readings.find(reading => reading.language === requested);
    const native = readings.find(reading => reading.language === original || (chinese(original) && chinese(reading.language)));
    return { reading: (_a = preferred !== null && preferred !== void 0 ? preferred : native) !== null && _a !== void 0 ? _a : readings[0], missing: !preferred };
}
function chineseVersions(text, textHant, info, suffix = '') {
    return chineseReadings.map(language => ({
        ...info, key: language + suffix, language,
        text: language === 'zh-Hant' && textHant ? textHant : text,
        script: language === 'zh-Hant' && textHant ? undefined : language
    }));
}
const sourceLanguage = work => { var _a; return (_a = work.textLanguage) !== null && _a !== void 0 ? _a : work.language; };
const originalAvailable = work => !work.translation && sourceLanguage(work) === work.language;
export function editionsFor(work, language) {
    var _a, _b;
    const primary = (_a = work.translations) === null || _a === void 0 ? void 0 : _a[language];
    const legacy = !originalAvailable(work) && sourceLanguage(work) === language && work.text ?
        { text: work.text, legacy: true } : null;
    const additional = (_b = work.additionalTranslations) === null || _b === void 0 ? void 0 : _b[language];
    return [(primary === null || primary === void 0 ? void 0 : primary.text) ? primary : legacy, ...(Array.isArray(additional) ? additional : [])]
        .map((edition, index) => { var _a; return ({ edition, suffix: index ? ':' + ((_a = edition === null || edition === void 0 ? void 0 : edition.id) !== null && _a !== void 0 ? _a : index) : '' }); })
        .filter(({ edition }) => Boolean(edition === null || edition === void 0 ? void 0 : edition.text));
}
export function passageReadings(work) {
    const readings = [];
    if (work.text && originalAvailable(work)) {
        readings.push({ key: originalKey, language: work.language, text: work.text });
        if (chinese(work.language))
            readings.push(...chineseVersions(work.text, null, { sourceVariant: true }));
    }
    for (const language of ['en', 'zh']) {
        for (const { edition, suffix } of editionsFor(work, language)) {
            const alternate = Boolean(suffix);
            if (language === 'zh' && !chinese(work.language)) {
                readings.push(...chineseVersions(edition.text, edition.textHant, { edition, alternate }, suffix));
            }
            if (language === 'en' && work.language !== 'en') {
                readings.push({ key: language + suffix, language, text: edition.text, edition, alternate });
            }
        }
    }
    return readings;
}
export function selectPassage(readings, mode) {
    var _a, _b;
    const original = readings.find(reading => reading.key === originalKey);
    const preferred = mode === 'multilingual' ? original :
        (_a = readings.find(reading => reading.key === mode)) !== null && _a !== void 0 ? _a : readings.find(reading => reading.language === mode);
    return { reading: (_b = preferred !== null && preferred !== void 0 ? preferred : original) !== null && _b !== void 0 ? _b : readings[0], missing: !preferred };
}
function localizedText(values, language) {
    var _a;
    if (!values)
        return undefined;
    if (language === 'zh-Hant')
        return (_a = values.zhHant) !== null && _a !== void 0 ? _a : values.zh;
    if (language === 'zh-Hans')
        return values.zh;
    return values[language];
}
export function solutionFor(work, reading, interfaceLanguage) {
    var _a, _b;
    const language = (reading === null || reading === void 0 ? void 0 : reading.key) === originalKey ? work.language : (_a = reading === null || reading === void 0 ? void 0 : reading.language) !== null && _a !== void 0 ? _a : work.language;
    const translated = (reading === null || reading === void 0 ? void 0 : reading.key) !== originalKey && localizedText(work.answerTranslations, language);
    const source = (_b = work.answerLanguage) !== null && _b !== void 0 ? _b : work.language;
    const note = localizedText(work.answerNotes, language);
    return {
        text: translated || work.answer,
        lang: translated || chineseReadings.includes(language) && chinese(source) ? language : source,
        note: note !== null && note !== void 0 ? note : localizedText(work.answerNotes, interfaceLanguage),
        noteLanguage: note ? language : interfaceLanguage
    };
}
