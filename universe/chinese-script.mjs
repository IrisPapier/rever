// SPDX-License-Identifier: AGPL-3.0-only
import {simplifiedCharacters, simplifiedPhrases} from './catalog/selected-readings.mjs';

export function createChineseConverter(characters, phrases) {
  const phraseLengths = new Map();
  for (const phrase of Object.keys(phrases)) {
    const first = String.fromCodePoint(phrase.codePointAt(0));
    phraseLengths.set(first, Math.max(phraseLengths.get(first) ?? first.length, phrase.length));
  }
  return value => {
    if (!/\p{Script=Han}/u.test(value)) return value;
    let result = '';
    for (let offset = 0; offset < value.length;) {
      const char = String.fromCodePoint(value.codePointAt(offset));
      let length = Math.min(phraseLengths.get(char) ?? char.length, value.length - offset);
      while (length > char.length && !Object.hasOwn(phrases, value.slice(offset, offset + length))) length--;
      if (length > char.length) {
        result += phrases[value.slice(offset, offset + length)];
        offset += length;
      } else {
        result += characters[char] ?? char;
        offset += char.length;
      }
    }
    return result;
  };
}

export const simplifyChinese = createChineseConverter(simplifiedCharacters, simplifiedPhrases);
async function openDictionary(file) {
  const response = await fetch(new URL('./vendor/opencc-' + file + '.txt', import.meta.url));
  if (!response.ok) throw new Error('Could not load the Chinese display dictionary.');
  return Object.fromEntries((await response.text()).trimEnd().split('\n').map(line => {
    const [key, targets] = line.split('\t');
    return [key, targets.split(' ')[0]];
  }));
}
let traditional;
export function loadTraditionalChinese() {
  return traditional ??= Promise.all([openDictionary('STCharacters'), openDictionary('STPhrases')])
    .then(([characters, phrases]) => createChineseConverter(characters, phrases))
    .catch(error => {
      traditional = undefined;
      throw error;
    });
}
