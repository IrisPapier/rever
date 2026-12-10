// SPDX-License-Identifier: AGPL-3.0-only
// Draft-local overrides never enter the shared CMU index or enlarge the lexicon.
import {features} from '../src/engine/data/phonetic-resolver.mjs';
import {InputError} from '../src/product/studio.mjs';

export const soundKey = word => word.normalize('NFC').toLowerCase().replaceAll('’',"'");

export function normalizeReadings(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length > 32) {
    throw new InputError('pronunciations must map up to 32 words to ARPAbet readings');
  }
  const entries = Object.create(null);
  for (const [word, value] of Object.entries(input)) {
    const key = soundKey(word);
    if (key.length > 80 || !/^\p{L}+(?:['-]\p{L}+)*$/u.test(key) || Object.hasOwn(entries,key)) {
      throw new InputError('invalid or duplicate pronunciation key');
    }
    if (typeof value !== 'string' || value.length > 256 || value.includes('?') || !features(value)) {
      throw new InputError('use one ARPAbet reading with vowel stress digits per word');
    }
    entries[key] = value;
  }
  return entries;
}

export function draftPhones(entries,lookup) {
  if (!entries) return lookup;
  return word => {
    const key = soundKey(word);
    return Object.hasOwn(entries,key) ? [entries[key]] : lookup?.(key) ?? [];
  };
}

export function attribution(entries,words) {
  const used = [...new Set(words.map(soundKey))].filter(key => entries && Object.hasOwn(entries,key));
  return used.length ? {source:'draft override + CMUdict fallback',
    declared:Object.fromEntries(used.map(key=>[key,entries[key]]))} : {source:'CMUdict'};
}
