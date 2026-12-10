// SPDX-License-Identifier: AGPL-3.0-only
import {introductions} from './catalog/introductions.mjs';

const chineseReadings = ['zh-Hans', 'zh-Hant'];
const chinese = language => language === 'zh' || chineseReadings.includes(language);
const originalKey = 'original';

export function guideReadings(work) {
  const entry = introductions[work.excerptOf ?? work.id];
  if (!entry) return [];
  const languages = new Set([work.language, 'zh', 'zhHant', 'en']);
  return Array.from(languages, key => ({
    language: key === 'zh' ? 'zh-Hans' : key === 'zhHant' ? 'zh-Hant' : key,
    text: entry[key]
  })).filter(reading => Boolean(reading.text));
}

export function selectGuide(readings, original, mode) {
  const requested = mode === 'multilingual' ? chinese(original) ? 'zh-Hans' : original : mode;
  const preferred = readings.find(reading => reading.language === requested);
  const native = readings.find(reading => reading.language === original || (chinese(original) && chinese(reading.language)));
  return {reading: preferred ?? native ?? readings[0], missing: !preferred};
}

function chineseVersions(text, textHant, info, suffix = '') {
  return chineseReadings.map(language => ({
    ...info, key:language + suffix, language,
    text: language === 'zh-Hant' && textHant ? textHant : text,
    script: language === 'zh-Hant' && textHant ? undefined : language
  }));
}

const sourceLanguage = work => work.textLanguage ?? work.language;
const originalAvailable = work => !work.translation && sourceLanguage(work) === work.language;

export function editionsFor(work, language) {
  const primary = work.translations?.[language];
  const legacy = !originalAvailable(work) && sourceLanguage(work) === language && work.text ?
    {text:work.text, legacy:true} : null;
  const additional = work.additionalTranslations?.[language];
  return [primary?.text ? primary : legacy, ...(Array.isArray(additional) ? additional : [])]
    .map((edition, index) => ({edition, suffix:index ? ':' + (edition?.id ?? index) : ''}))
    .filter(({edition}) => Boolean(edition?.text));
}

export function passageReadings(work) {
  const readings = [];
  if (work.text && originalAvailable(work)) {
    readings.push({key:originalKey, language:work.language, text:work.text});
    if (chinese(work.language)) readings.push(...chineseVersions(work.text, null, {sourceVariant:true}));
  }
  for (const language of ['en', 'zh']) {
    for (const {edition, suffix} of editionsFor(work, language)) {
      const alternate = Boolean(suffix);
      if (language === 'zh' && !chinese(work.language)) {
        readings.push(...chineseVersions(edition.text, edition.textHant, {edition, alternate}, suffix));
      }
      if (language === 'en' && work.language !== 'en') {
        readings.push({key:language + suffix, language, text:edition.text, edition, alternate});
      }
    }
  }
  return readings;
}

export function selectPassage(readings, mode) {
  const original = readings.find(reading => reading.key === originalKey);
  const preferred = mode === 'multilingual' ? original :
    readings.find(reading => reading.key === mode) ?? readings.find(reading => reading.language === mode);
  return {reading: preferred ?? original ?? readings[0], missing: !preferred};
}

function localizedText(values, language) {
  if (!values) return undefined;
  if (language === 'zh-Hant') return values.zhHant ?? values.zh;
  if (language === 'zh-Hans') return values.zh;
  return values[language];
}

export function solutionFor(work, reading, interfaceLanguage) {
  const language = reading?.key === originalKey ? work.language : reading?.language ?? work.language;
  const translated = reading?.key !== originalKey && localizedText(work.answerTranslations, language);
  const source = work.answerLanguage ?? work.language;
  const note = localizedText(work.answerNotes, language);
  return {
    text: translated || work.answer,
    lang: translated || chineseReadings.includes(language) && chinese(source) ? language : source,
    note: note ?? localizedText(work.answerNotes, interfaceLanguage),
    noteLanguage: note ? language : interfaceLanguage
  };
}
