// SPDX-License-Identifier: AGPL-3.0-only
export const storageKey = 'rever.literary-universe.v1';
export const personalStorageKey = 'rever.literary-universe.works.v1';
export const palindromeDraftPrefix = 'palindromeStudio.trieExperiment.v1.draft.';
export const palindromeLastKey = 'palindromeStudio.trieExperiment.v1.last';
export function personalKey(key) {
    return typeof key === 'string' && (key === storageKey || key === personalStorageKey ||
        key === palindromeLastKey || key.startsWith(palindromeDraftPrefix) &&
        /^[a-z0-9-]{1,100}$/iu.test(key.slice(palindromeDraftPrefix.length)));
}
