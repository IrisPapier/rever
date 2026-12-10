// SPDX-License-Identifier: AGPL-3.0-only
import { archived, catalogFallbackId, references, works } from './catalog/works.mjs';
import { simplifyChinese } from './chinese-script.mjs';
import { editionsFor } from './literary-reading.mjs';
import { storageKey, personalStorageKey } from './personal-keys.mjs';
import { palindromeSettings } from './palindrome-settings.mjs';
export { works };
export const batchSize = 6;
export const worksPerPage = 24;
const byId = new Map([...references, ...archived, ...works].map(work => [work.id, work]));
export const findWork = id => byId.get(id) ||
    (typeof id === 'string' ? byId.get(catalogFallbackId(id)) : undefined);
const canonicalFavorite = id => {
    const work = findWork(id);
    return work && work.id;
};
export const filtersFor = (state, shelf) => { var _a; return (_a = state.filters[shelf]) !== null && _a !== void 0 ? _a : {}; };
export const regionWorks = work => work.regions.length > 0;
export function atDestination(work, id) {
    if (id === 'earth')
        return regionWorks(work);
    if (!work.galaxies.includes(id))
        return false;
    if (id !== 'wordplay')
        return true;
    return work.galaxies.every(galaxy => galaxy === 'wordplay' || galaxy === 'earth') &&
        !/^palindrome(?:-|$)/u.test(work.form) && !work.constraints.includes('mirror');
}
export { simplifyChinese };
const normalize = value => value.normalize('NFC').toLowerCase().replace(/’/g, "'");
const segmenters = new Map();
function tokens(text, language) {
    var _a;
    if (typeof Intl.Segmenter !== 'function') {
        return (_a = text.match(/[\p{L}\p{M}\p{N}]+(?:'[\p{L}\p{M}\p{N}]+)*/gu)) !== null && _a !== void 0 ? _a : [];
    }
    if (!segmenters.has(language))
        segmenters.set(language, new Intl.Segmenter(language, { granularity: 'word' }));
    return Array.from(segmenters.get(language).segment(text), token => token.isWordLike ? token.segment : '').filter(Boolean);
}
export const validQuery = query => !query || /^[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*$/u.test(query);
export const parallelLanguages = ['en', 'zh'];
export const needsParallelEditions = work => !parallelLanguages.includes(work.language);
export const hasEdition = (work, language) => editionsFor(work, language).length > 0;
export const hasParallelEditions = work => needsParallelEditions(work) && parallelLanguages.every(language => hasEdition(work, language));
function matchesEditions(work, filter) {
    if (!filter)
        return true;
    if (!needsParallelEditions(work))
        return false;
    if (parallelLanguages.includes(filter))
        return hasEdition(work, filter);
    return hasParallelEditions(work);
}
const wordIndex = new WeakMap();
function searchableWords(work) {
    var _a;
    if (wordIndex.has(work))
        return wordIndex.get(work);
    const words = new Set();
    const add = (value, language, title = false) => {
        if (!value)
            return;
        const original = normalize(value);
        const simplified = language === 'zh' ? simplifyChinese(original) : original;
        const readings = original === simplified ? [original] : [original, simplified];
        for (const reading of readings) {
            if (title)
                words.add(reading);
            for (const word of tokens(reading, language))
                words.add(word);
        }
    };
    add(work.title, work.language, true);
    add(work.text, (_a = work.textLanguage) !== null && _a !== void 0 ? _a : work.language);
    add(work.titleZh, 'zh', true);
    add(work.titleEn, 'en', true);
    for (const language of parallelLanguages) {
        for (const { edition } of editionsFor(work, language)) {
            if (edition.legacy)
                continue;
            add(edition.text, language);
            if (language === 'zh')
                add(edition.textHant, language);
        }
    }
    wordIndex.set(work, words);
    return words;
}
export function periodsOf(work) {
    var _a;
    const [first, last] = (_a = work.periodRange) !== null && _a !== void 0 ? _a : [work.year, work.year];
    if (!Number.isInteger(first) || !Number.isInteger(last))
        return [];
    const starts = [];
    for (let year = Math.floor((first - 1) / 100) * 100 + 1; year <= last; year += 100)
        starts.push(year);
    return starts;
}
export function filterWorks(pool, filters = {}) {
    var _a, _b;
    const query = normalize(((_a = filters.word) !== null && _a !== void 0 ? _a : '').trim());
    const author = normalize(((_b = filters.author) !== null && _b !== void 0 ? _b : '').trim());
    if (!validQuery(query))
        return [];
    const simplifiedQuery = simplifyChinese(query);
    const simplifiedAuthor = simplifyChinese(author);
    return pool.filter(work => (!query || searchableWords(work).has(query) || searchableWords(work).has(simplifiedQuery)) &&
        (!author || [work.author, work.authorZh, work.authorEn].some(name => name && normalize(name).includes(author)) ||
            [work.authorZh, work.language === 'zh' ? work.author : ''].some(name => name && simplifyChinese(normalize(name)).includes(simplifiedAuthor))) &&
        (!filters.form || filters.form === work.form) &&
        (!filters.theme || work.themes.includes(filters.theme)) &&
        (!filters.region || work.regions.includes(filters.region)) &&
        (!filters.language || filters.language === work.language) &&
        matchesEditions(work, filters.editions) &&
        (!filters.period || periodsOf(work).includes(Number(filters.period))));
}
export function pageOf(pool, requested = 1) {
    const pages = Math.max(1, Math.ceil(pool.length / worksPerPage));
    const page = Math.min(pages, Math.max(1, Number.isInteger(requested) ? requested : 1));
    const offset = (page - 1) * worksPerPage;
    const entries = pool.slice(offset, offset + worksPerPage);
    return { page, pages, start: entries.length ? offset + 1 : 0, end: offset + entries.length, entries };
}
function shuffled(items, random) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}
function interleave(items, groupBy) {
    if (!groupBy)
        return items;
    const groups = new Map();
    for (const item of items) {
        const key = groupBy(item);
        if (!groups.has(key))
            groups.set(key, []);
        groups.get(key).push(item);
    }
    const ordered = [];
    for (let offset = 0; ordered.length < items.length; offset++) {
        for (const group of groups.values()) {
            if (offset < group.length)
                ordered.push(group[offset]);
        }
    }
    return ordered;
}
export function sampleWorks(pool, previous = [], random = Math.random, limit = batchSize, groupBy) {
    var _a;
    const ids = new Set(previous.map(work => work.id));
    const fresh = interleave(shuffled(pool.filter(work => !ids.has(work.id)), random), groupBy);
    const used = interleave(shuffled(pool.filter(work => ids.has(work.id)), random), groupBy);
    const count = Math.min(limit, Math.ceil(pool.length * .68), Math.max(1, pool.length - 1));
    const seenWorks = new Set();
    const result = [];
    for (const candidates of [fresh, used]) {
        const alternateReadings = [];
        for (const work of candidates) {
            const sourceId = (_a = work.excerptOf) !== null && _a !== void 0 ? _a : work.id;
            if (seenWorks.has(sourceId))
                alternateReadings.push(work);
            else {
                seenWorks.add(sourceId);
                result.push(work);
                if (result.length === count)
                    break;
            }
        }
        result.push(...alternateReadings.slice(0, count - result.length));
        if (result.length === count)
            break;
    }
    if (result.length > 1 && result.every((work, index) => { var _a; return ((_a = previous[index]) === null || _a === void 0 ? void 0 : _a.id) === work.id; }))
        result.push(result.shift());
    return result;
}
export function structureOf(work) {
    if (!work.text)
        return null;
    if (work.omit)
        return [...work.omit.toUpperCase()].join(' · ');
    if (work.display === 'quote')
        return null;
    if (work.constraints.includes('mirror'))
        return work.text.toLowerCase().replace(/[^\p{L}]/gu, '').toUpperCase();
    if (work.constraints.includes('initials')) {
        return work.text.split('\n').map(line => { var _a, _b; return (_b = (_a = line.match(/\p{L}/u)) === null || _a === void 0 ? void 0 : _a[0]) !== null && _b !== void 0 ? _b : ''; }).join('');
    }
    return null;
}
export function observeDraft(id, text, { target = '', pattern = 'alphabet', language = 'en' } = {}) {
    const lines = text.split(/\r?\n/u).filter(line => line.trim());
    const letters = value => { var _a; return (_a = normalize(value).match(/\p{L}\p{M}*/gu)) !== null && _a !== void 0 ? _a : []; };
    if (id === 'acrostic') {
        const initials = lines.map(line => { var _a, _b; return (_b = (_a = line.match(/\p{L}\p{M}*/u)) === null || _a === void 0 ? void 0 : _a[0]) !== null && _b !== void 0 ? _b : '·'; }).join('');
        const expected = letters(target).join('');
        return { initials, matches: expected ? normalize(initials) === expected : null };
    }
    if (id === 'lipogram') {
        const omission = letters(target);
        return { occurrences: omission.length === 1 ? letters(text).filter(letter => letter === omission[0]).length : null };
    }
    if (id === 'wordplay') {
        const sequence = letters(text);
        if (pattern === 'mirror')
            return { mirror: sequence.length > 0 && sequence.every((letter, i) => letter === sequence.at(-1 - i)) };
        const present = new Set(sequence);
        return { missing: [...'abcdefghijklmnopqrstuvwxyz'].filter(letter => !present.has(letter)).join(' ') };
    }
    if (id === 'poetry')
        return { lines: lines.length, stanzas: text.trim() ? text.trim().split(/\r?\n[^\S\r\n]*\r?\n/u).filter(stanza => stanza.trim()).length : 0 };
    return { words: tokens(text, language).length };
}
export { storageKey, personalStorageKey };
const archiveType = 'rever.literary-universe.personal';
const studioSlot = /^(poetry|acrostic|lipogram|wordplay|motto)\/[a-z0-9][a-z0-9-]*$/;
const record = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const personalStudios = /^(palindrome|poetry|acrostic|lipogram|wordplay|motto)$/;
const personalId = /^[a-f0-9-]{36}$/;
export const personalTextLimit = 100000;
function optionsOf(value) {
    var _a;
    const options = {};
    if (typeof (value === null || value === void 0 ? void 0 : value.target) === 'string')
        options.target = value.target.slice(0, 80);
    if (['alphabet', 'mirror'].includes(value === null || value === void 0 ? void 0 : value.pattern))
        options.pattern = value.pattern;
    for (const key of ['syllables', 'scheme']) {
        if (typeof (value === null || value === void 0 ? void 0 : value[key]) === 'string' && value[key])
            options[key] = value[key].slice(0, 160);
    }
    if (value === null || value === void 0 ? void 0 : value.mirror)
        options.mirror = palindromeSettings(value.mirror);
    if (value === null || value === void 0 ? void 0 : value.writing)
        options.writing = {
            constraints: (_a = palindromeSettings(value.writing).constraints) !== null && _a !== void 0 ? _a : {},
            direction: typeof value.writing.direction === 'string' ? value.writing.direction.slice(0, 640) : '',
            intent: value.writing.intent === 'edit' ? 'edit' : 'whole',
            placement: ['onsite', 'brand'].includes(value.writing.placement) ? value.writing.placement : 'standalone'
        };
    return options;
}
function validPersonalWork(work) {
    return typeof (work === null || work === void 0 ? void 0 : work.id) === 'string' && personalId.test(work.id) &&
        typeof work.studio === 'string' && personalStudios.test(work.studio) &&
        typeof work.title === 'string' && work.title.trim() && work.title.length <= 90 &&
        typeof work.text === 'string' && work.text.trim() && work.text.length <= personalTextLimit &&
        Number.isFinite(work.created) && Number.isFinite(work.updated);
}
function personalRecord(work) {
    const { id, title, text, studio, created, updated } = work;
    const revisions = Array.isArray(work.revisions) ? work.revisions.filter(revision => validPersonalWork({ ...work, title: revision === null || revision === void 0 ? void 0 : revision.title, text: revision === null || revision === void 0 ? void 0 : revision.text })).map(({ title, text, options }) => ({ title, text, options: optionsOf(options) })) : [];
    return { id, title, text, studio, created, updated, options: optionsOf(work.options), revisions,
        archived: work.archived === true };
}
function normalizePersonal(value) {
    const entries = Array.isArray(value === null || value === void 0 ? void 0 : value.entries) ? value.entries : [];
    const works = new Map(entries.filter(validPersonalWork).map(work => [work.id, personalRecord(work)]));
    const bindings = Object.fromEntries(Object.entries(record(value === null || value === void 0 ? void 0 : value.bindings)).filter(([slot, id]) => slot.length <= 160 && (studioSlot.test(slot) || /^palindrome\/[a-zA-Z0-9-]+$/.test(slot)) && works.has(id)));
    return { name: typeof (value === null || value === void 0 ? void 0 : value.name) === 'string' ? value.name.trim().slice(0, 48) : '', entries: [...works.values()], bindings };
}
export function writePersonalWork(personal, { id, slot, studio, title, text, options, expectedUpdated }, now = Date.now()) {
    var _a, _b;
    const existing = personal.entries.find(work => work.id === (id || personal.bindings[slot]));
    const work = personalRecord({ id: (_a = existing === null || existing === void 0 ? void 0 : existing.id) !== null && _a !== void 0 ? _a : globalThis.crypto.randomUUID(),
        studio, title: title.trim(), text, options, created: (_b = existing === null || existing === void 0 ? void 0 : existing.created) !== null && _b !== void 0 ? _b : now,
        updated: existing ? Math.max(now, existing.updated + 1) : now,
        revisions: existing === null || existing === void 0 ? void 0 : existing.revisions, archived: existing === null || existing === void 0 ? void 0 : existing.archived });
    if (!validPersonalWork(work))
        return null;
    if (existing && existing.title === work.title && existing.text === work.text &&
        JSON.stringify(existing.options) === JSON.stringify(work.options)) {
        if (slot)
            personal.bindings[slot] = existing.id;
        return existing;
    }
    if (existing && expectedUpdated !== undefined && existing.updated !== expectedUpdated) {
        const prior = { title: existing.title, text: existing.text, options: existing.options };
        if (!work.revisions.some(item => sameValue(item, prior)))
            work.revisions.push(prior);
    }
    if (existing)
        personal.entries[personal.entries.indexOf(existing)] = work;
    else
        personal.entries.push(work);
    if (slot)
        personal.bindings[slot] = work.id;
    return work;
}
export function makePersonalArchive(state) {
    var _a, _b;
    const slots = new Set([...Object.keys(state.drafts), ...Object.keys(state.draftOptions), ...Object.keys(state.draftCopies),
        ...Object.keys((_a = state.draftTitles) !== null && _a !== void 0 ? _a : {})]);
    const drafts = [];
    for (const slot of slots) {
        if (!studioSlot.test(slot))
            continue;
        const title = (_b = state.draftTitles) === null || _b === void 0 ? void 0 : _b[slot];
        drafts.push({ slot, text: typeof state.drafts[slot] === 'string' ? state.drafts[slot] : '', options: optionsOf(state.draftOptions[slot]),
            ...(typeof title === 'string' && title.trim() && { title: title.slice(0, 90) }) });
        const copies = state.draftCopies[slot];
        if (Array.isArray(copies)) {
            for (const draft of copies) {
                if (typeof (draft === null || draft === void 0 ? void 0 : draft.text) === 'string')
                    drafts.push({ slot, text: draft.text, options: optionsOf(draft.options),
                        ...(typeof draft.title === 'string' && draft.title.trim() && { title: draft.title.slice(0, 90) }) });
            }
        }
    }
    const personal = normalizePersonal(state.personal);
    const archive = { type: archiveType, version: 1, favorites: [...state.saved], drafts };
    if (personal.name || personal.entries.length)
        archive.personal = personal;
    return archive;
}
export function mergePersonalArchive(state, archive) {
    var _a, _b;
    if ((archive === null || archive === void 0 ? void 0 : archive.type) !== archiveType || archive.version !== 1 || !Array.isArray(archive.favorites) ||
        !archive.favorites.every(id => typeof id === 'string') || !Array.isArray(archive.drafts) ||
        !archive.drafts.every(draft => typeof (draft === null || draft === void 0 ? void 0 : draft.slot) === 'string' && studioSlot.test(draft.slot) && typeof draft.text === 'string') ||
        (archive.personal !== undefined && (!Array.isArray((_a = archive.personal) === null || _a === void 0 ? void 0 : _a.entries) ||
            !archive.personal.entries.every(validPersonalWork)))) {
        throw Error('Invalid literary universe archive');
    }
    const favorites = new Set(state.saved), known = archive.favorites.map(canonicalFavorite).filter(Boolean);
    for (const id of known)
        favorites.add(id);
    const drafts = { ...state.drafts }, draftOptions = { ...state.draftOptions }, draftCopies = { ...state.draftCopies };
    const draftTitles = { ...state.draftTitles };
    let restored = 0;
    for (const { slot, text, title, options: settings } of archive.drafts) {
        const options = optionsOf(settings);
        const cleanTitle = typeof title === 'string' ? title.slice(0, 90) : '';
        if (!Object.hasOwn(drafts, slot) && !Object.hasOwn(draftOptions, slot) && !Object.hasOwn(draftTitles, slot)) {
            drafts[slot] = text;
            draftOptions[slot] = options;
            if (cleanTitle)
                draftTitles[slot] = cleanTitle;
            restored++;
            continue;
        }
        const copies = Array.isArray(draftCopies[slot]) ? draftCopies[slot] : [];
        const existing = [{ text: (_b = drafts[slot]) !== null && _b !== void 0 ? _b : '', options: draftOptions[slot], title: draftTitles[slot] }, ...copies];
        const incoming = JSON.stringify(options);
        if (existing.some(current => {
            var _a;
            return (current === null || current === void 0 ? void 0 : current.text) === text && JSON.stringify(optionsOf(current.options)) === incoming &&
                (!cleanTitle || ((_a = current.title) !== null && _a !== void 0 ? _a : '') === cleanTitle);
        }))
            continue;
        draftCopies[slot] = [...copies, { text, options, ...(cleanTitle && { title: cleanTitle }) }];
        restored++;
    }
    const result = { favorites: favorites.size - state.saved.length, drafts: restored, unavailable: archive.favorites.length - known.length };
    const personal = normalizePersonal(state.personal);
    if (archive.personal) {
        const incoming = normalizePersonal(archive.personal);
        const byId = new Map(personal.entries.map(work => [work.id, work]));
        result.works = result.revisions = 0;
        for (const work of incoming.entries) {
            const local = byId.get(work.id);
            if (!local) {
                personal.entries.push(work);
                result.works++;
            }
            else {
                for (const revision of [work, ...work.revisions]) {
                    if ([local, ...local.revisions].some(item => item.title === revision.title && item.text === revision.text &&
                        JSON.stringify(item.options) === JSON.stringify(revision.options)))
                        continue;
                    const { title, text, options } = revision;
                    local.revisions.push({ title, text, options });
                    result.revisions++;
                }
            }
        }
        personal.name || (personal.name = incoming.name);
        personal.bindings = { ...incoming.bindings, ...personal.bindings };
    }
    Object.assign(state, { saved: [...favorites], drafts, draftOptions, draftCopies, draftTitles, personal });
    return result;
}
const sameValue = (left, right) => JSON.stringify(left) === JSON.stringify(right);
export const languageModes = Object.freeze(['multilingual', 'zh-Hans', 'zh-Hant', 'en']);
const localKeys = ['locale', 'languageMode', 'location', 'low', 'reduced', 'chineseScript'];
const groupedKeys = ['filters', 'drafts', 'draftOptions', 'draftCopies', 'draftTitles', 'draftSelection', 'batches'];
const editableKeys = ['drafts', 'draftOptions', 'draftTitles'];
const keysOf = (...values) => new Set(values.flatMap(value => Object.keys(record(value))));
function mergeRecord(local, before, disk, mergeEntry = value => value) {
    const result = { ...disk };
    for (const key of keysOf(local, before)) {
        if (sameValue(local === null || local === void 0 ? void 0 : local[key], before === null || before === void 0 ? void 0 : before[key]))
            continue;
        if (Object.hasOwn(record(local), key)) {
            const value = mergeEntry(local[key], before === null || before === void 0 ? void 0 : before[key], Object.hasOwn(record(disk), key) ? disk[key] : undefined);
            Object.defineProperty(result, key, { value, configurable: true, enumerable: true, writable: true });
        }
        else if (Object.hasOwn(result, key))
            delete result[key];
    }
    return result;
}
function combineCopies(local, before, disk) {
    if (!Array.isArray(local) || !Array.isArray(disk) || sameValue(before, disk))
        return local;
    const combined = [...local];
    for (const draft of disk) {
        if (!combined.some(item => sameValue(item, draft)))
            combined.push(draft);
    }
    return combined;
}
function mergeDraftState(local, before, disk) {
    var _a;
    const merged = { ...disk };
    for (const key of localKeys) {
        if (!(key in disk) || !sameValue(local[key], before[key]))
            merged[key] = local[key];
    }
    const added = local.saved.filter(id => !before.saved.includes(id));
    const removed = new Set(before.saved.filter(id => !local.saved.includes(id)));
    const stored = Array.isArray(disk.saved) ? disk.saved.map(canonicalFavorite).filter(Boolean) : before.saved;
    merged.saved = [...new Set([...stored.filter(id => !removed.has(id)), ...added])];
    for (const key of groupedKeys) {
        const latest = Object.hasOwn(disk, key) ? record(disk[key]) : before[key];
        const mergeEntry = key === 'filters' ? mergeRecord : key === 'draftCopies' ? combineCopies : undefined;
        merged[key] = mergeRecord(local[key], before[key], latest, mergeEntry);
    }
    for (const slot of keysOf(...editableKeys.map(key => local[key]))) {
        if (!studioSlot.test(slot))
            continue;
        const oldValues = editableKeys.map(key => { var _a; return (_a = before[key]) === null || _a === void 0 ? void 0 : _a[slot]; });
        const localValues = editableKeys.map(key => { var _a; return (_a = local[key]) === null || _a === void 0 ? void 0 : _a[slot]; });
        const diskValues = editableKeys.map((key, index) => { var _a; return Object.hasOwn(disk, key) ? (_a = disk[key]) === null || _a === void 0 ? void 0 : _a[slot] : oldValues[index]; });
        if (sameValue(oldValues, localValues) || sameValue(oldValues, diskValues) || sameValue(localValues, diskValues) ||
            !diskValues.some(value => value !== undefined))
            continue;
        for (const [index, key] of editableKeys.entries()) {
            if (localValues[index] === undefined)
                delete merged[key][slot];
            else
                merged[key][slot] = localValues[index];
        }
        const [text, settings, title] = diskValues;
        const revision = { text: typeof text === 'string' ? text : '', options: optionsOf(settings),
            ...(typeof title === 'string' && title && { title }) };
        merged.draftCopies[slot] = combineCopies((_a = merged.draftCopies[slot]) !== null && _a !== void 0 ? _a : [], null, [revision]);
    }
    return merged;
}
function mergeUnsavedPersonal(local, before, latest) {
    const previous = new Map(before.entries.map(work => [work.id, work]));
    const entries = new Map(latest.entries.map(work => [work.id, work]));
    for (const work of local.entries) {
        const baseline = previous.get(work.id);
        if (sameValue(work, baseline))
            continue;
        const remote = entries.get(work.id);
        if (!remote || sameValue(remote, baseline)) {
            entries.set(work.id, work);
            continue;
        }
        const merged = personalRecord(work);
        const revisionOf = ({ title, text, options }) => ({ title, text, options });
        for (const revision of [...remote.revisions, revisionOf(remote)]) {
            if (![revisionOf(merged), ...merged.revisions].some(item => sameValue(item, revision))) {
                merged.revisions.push(revision);
            }
        }
        if (work.archived === (baseline === null || baseline === void 0 ? void 0 : baseline.archived))
            merged.archived = remote.archived;
        merged.updated = Math.max(work.updated, remote.updated) + 1;
        entries.set(work.id, merged);
    }
    return { name: local.name === before.name ? latest.name : local.name, entries: [...entries.values()],
        bindings: mergeRecord(local.bindings, before.bindings, latest.bindings) };
}
export function rebasePersonalStorage(key, before, local, remote) {
    if (remote == null || remote === before || local === remote)
        return local;
    const read = value => JSON.parse(value !== null && value !== void 0 ? value : '{}');
    if (key === personalStorageKey)
        return JSON.stringify(mergeUnsavedPersonal(normalizePersonal(read(local)), normalizePersonal(read(before)), normalizePersonal(read(remote))));
    if (key === storageKey) {
        const empty = value => ({ saved: [], ...record(read(value)) });
        return JSON.stringify(mergeDraftState(empty(local), empty(before), empty(remote)));
    }
    return local;
}
export function openState(storage) {
    let raw;
    let durable = true;
    try {
        raw = JSON.parse(storage.getItem(storageKey));
    }
    catch {
        durable = false;
    }
    let personalRaw = null;
    let personalDurable = true;
    try {
        personalRaw = storage.getItem(personalStorageKey);
    }
    catch {
        personalDurable = false;
    }
    const readPersonal = value => {
        try {
            return normalizePersonal(value ? JSON.parse(value) : raw === null || raw === void 0 ? void 0 : raw.personal);
        }
        catch {
            personalDurable = false;
            return normalizePersonal(raw === null || raw === void 0 ? void 0 : raw.personal);
        }
    };
    const state = {
        languageMode: languageModes.includes(raw === null || raw === void 0 ? void 0 : raw.languageMode) ? raw.languageMode :
            (raw === null || raw === void 0 ? void 0 : raw.locale) === 'zh' ? 'zh-Hans' : (raw === null || raw === void 0 ? void 0 : raw.locale) === 'en' ? 'en' : 'multilingual',
        get locale() { return this.languageMode.startsWith('zh') ? 'zh' : 'en'; },
        set locale(value) { this.languageMode = value === 'zh' ? 'zh-Hans' : 'en'; },
        location: typeof (raw === null || raw === void 0 ? void 0 : raw.location) === 'string' ? raw.location : 'home',
        low: (raw === null || raw === void 0 ? void 0 : raw.low) === true,
        chineseScript: (raw === null || raw === void 0 ? void 0 : raw.chineseScript) === 'source' ? 'source' : 'simplified',
        reduced: (raw === null || raw === void 0 ? void 0 : raw.reduced) === true,
        saved: Array.isArray(raw === null || raw === void 0 ? void 0 : raw.saved) ? [...new Set(raw.saved.map(canonicalFavorite).filter(Boolean))] : [],
        filters: record(raw === null || raw === void 0 ? void 0 : raw.filters),
        drafts: record(raw === null || raw === void 0 ? void 0 : raw.drafts),
        draftOptions: record(raw === null || raw === void 0 ? void 0 : raw.draftOptions),
        draftTitles: record(raw === null || raw === void 0 ? void 0 : raw.draftTitles),
        draftCopies: record(raw === null || raw === void 0 ? void 0 : raw.draftCopies),
        draftSelection: record(raw === null || raw === void 0 ? void 0 : raw.draftSelection),
        batches: record(raw === null || raw === void 0 ? void 0 : raw.batches),
        personal: readPersonal(personalRaw)
    };
    const editableState = () => {
        const { personal, ...draftState } = state;
        return draftState;
    };
    let lastLocal = JSON.parse(JSON.stringify(editableState()));
    let lastPersonal = normalizePersonal(state.personal);
    function refreshPersonal() {
        try {
            const latest = storage.getItem(personalStorageKey);
            if (latest === personalRaw)
                return false;
            const remote = readPersonal(latest);
            state.personal = personalDurable ? remote : mergeUnsavedPersonal(state.personal, lastPersonal, remote);
            personalRaw = latest;
            lastPersonal = normalizePersonal(remote);
            return true;
        }
        catch {
            personalDurable = false;
            return false;
        }
    }
    return {
        state, refreshPersonal, get durable() { return durable; },
        get personalDurable() { return personalDurable; },
        updatePersonal(change) {
            refreshPersonal();
            const result = change(state.personal);
            const value = JSON.stringify(state.personal);
            try {
                storage.setItem(personalStorageKey, value);
                personalRaw = value;
                lastPersonal = normalizePersonal(state.personal);
                personalDurable = true;
            }
            catch {
                personalDurable = false;
            }
            return result;
        },
        save() {
            var _a;
            try {
                const local = editableState();
                const latest = record(JSON.parse((_a = storage.getItem(storageKey)) !== null && _a !== void 0 ? _a : 'null'));
                const merged = mergeDraftState(local, lastLocal, latest);
                storage.setItem(storageKey, JSON.stringify(merged));
                state.saved = merged.saved;
                lastLocal = JSON.parse(JSON.stringify(editableState()));
                durable = true;
            }
            catch {
                durable = false;
            }
            return durable;
        }
    };
}
