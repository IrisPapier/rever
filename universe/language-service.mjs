// SPDX-License-Identifier: AGPL-3.0-only
import {
  formSuggestionStudios, inlineBriefLimit, inlineInsertion, isEnglishWord, selectedEnglishWord,
  suggestionModes, suggestionPlacement, suggestionSpanUnit, suggestionStudios, suggestionTextLimit, verseConstraints
} from './suggestions.mjs';
import {isVerseDraft} from './verse.mjs';

const states = ['pass', 'fail', 'pending', 'unverified'];
const verificationLimit = 8000;
const rhymeLimit = 12;
const meaningLimit = 8;

function phonemes(readings) {
  return Array.isArray(readings) ? readings.filter(row => row && typeof row.phonemes === 'string' && row.phonemes).map(row => row.phonemes) : [];
}

function recommendationInput(input) {
  const {studio, text, target, mode, placement, brief, verse} = input;
  const inline = placement === 'inline';
  if (!suggestionStudios.includes(studio) || !suggestionModes.includes(mode) ||
      typeof text !== 'string' || !text.trim() || text.length > suggestionTextLimit ||
      (inline && !formSuggestionStudios.includes(studio)) || (mode === 'guided' && studio !== 'best')) return null;
  const payload = {studio, text, mode, limit: 5};
  const slot = studio === 'best' || inline ? suggestionPlacement(text, input.selection ?? {}) : null;
  if (studio === 'best' || inline) {
    if (!slot) return null;
    if (!slot.gap) payload.selection = {start: slot.start, end: slot.end};
  }
  if (studio === 'acrostic') {
    if (typeof target !== 'string' || !/^[a-z]{1,20}$/i.test(target)) return null;
    payload.constraints = {acrostic: target, lineCount: target.length};
  }
  if (inline && brief !== undefined) {
    if (typeof brief !== 'string' || brief.length > inlineBriefLimit) return null;
    if (brief.trim()) payload.brief = brief.trim();
  }
  if (studio === 'poetry' && verse) {
    const constraints = verseConstraints(verse);
    if (!constraints) return null;
    if (Object.keys(constraints).length) payload.constraints = constraints;
  }
  return {payload, inlineSlot: inline ? slot : null};
}

export function openLanguageService(origin) {
  if (!origin) return null;
  const endpoint = new URL(origin);
  if (endpoint.protocol !== 'http:' || endpoint.hostname !== '127.0.0.1' || !endpoint.port ||
      endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) {
    throw new Error('REVER_LANGUAGE_SERVICE must be an HTTP origin on 127.0.0.1 with an explicit port');
  }

  async function request(route, body, timeout = 2500) {
    try {
      const response = await fetch(new URL('/v1/' + route, endpoint), {
        ...(body && {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}),
        redirect: 'error', signal: AbortSignal.timeout(timeout)
      });
      if (response.status === 429) return {error: 'busy'};
      if ([400, 413, 415].includes(response.status)) return {error: 'input'};
      if (!response.ok) return {error: 'unavailable'};
      return {data: await response.json()};
    } catch {
      return {error: 'unavailable'};
    }
  }

  return {
    async capabilities() {
      const {data} = await request('capabilities');
      if (!/^1\./.test(data?.version) || !Array.isArray(data.routes)) return {};
      const recommend = data.routes.includes('recommend');
      const studios = Array.isArray(data.studios) ? data.studios : [];
      const available = recommend ? suggestionStudios.filter(studio => studios.includes(studio)) : [];
      const inline = Number(data.version.split('.')[1]) >= 1 && data.span === suggestionSpanUnit;
      return {
        build: data.build,
        releaseProfile: data.releaseProfile,
        apiVersion: data.version,
        verify: data.routes.includes('verify'),
        verifyPalindrome: data.routes.includes('verify') && studios.includes('palindrome'),
        verifyVerse: data.routes.includes('verify') && Array.isArray(data.textFields) &&
          ['syllablesPerLine', 'rhymeScheme'].every(field => data.textFields.includes(field)),
        interpretation: data.routes.includes('interpret'),
        meaning: recommend && studios.includes('words') && studios.includes('phrase') &&
          Array.isArray(data.modes) && data.modes.includes('baseline') && Boolean(data.meaning?.status && data.meaning.status !== 'disabled'),
        rhyme: recommend && studios.includes('words') &&
          Array.isArray(data.wordFields) && data.wordFields.includes('rhymeWith') && Array.isArray(data.modes) && data.modes.includes('baseline'),
        suggestions: available,
        inlineSuggestions: inline ? available.filter(studio => formSuggestionStudios.includes(studio)) : [],
        suggestionModes: Array.isArray(data.modes) ? suggestionModes.filter(mode => data.modes.includes(mode)) : []
      };
    },
    async verify(input) {
      const {studio, text, target, verse} = input;
      if (studio === 'palindrome') {
        if (typeof text !== 'string' || !text.trim() || text.length > verificationLimit) return {error:'input'};
        const {data, error} = await request('verify', {studio, text});
        if (error) return {error};
        const check = Array.isArray(data?.document?.checks) && data.document.checks.find(row => row?.rule === 'palindrome');
        if (!states.includes(check?.state)) return {error:'unavailable'};
        const locations = check.locations;
        const spans = locations?.unit === suggestionSpanUnit && Array.isArray(locations.spans)
          ? locations.spans.filter(span => Array.isArray(span) && span.length === 2 &&
            span.every(Number.isInteger) && span[0] >= 0 && span[1] > span[0] && span[1] <= text.length).slice(0, 20)
          : [];
        const conflicts = data.feasibility?.conflicts;
        return {state:check.state, spans, conflict:data.feasibility?.state === 'conflict' && Array.isArray(conflicts) &&
          conflicts.some(row => Array.isArray(row?.rules) && row.rules.includes('palindrome') &&
            row.reason === 'fixed outer letters disagree')};
      }
      if (studio === 'poetry') {
        const constraints = verseConstraints(verse ?? {});
        if (!isVerseDraft(text) || !constraints || !Object.keys(constraints).length) return {error: 'input'};
        const {data, error} = await request('verify', {studio, text, constraints});
        if (error) return {error};
        const document = data?.document;
        if (!states.includes(document?.state) || !Array.isArray(document.checks)) return {error: 'unavailable'};
        const checks = document.checks.filter(check => check && Object.hasOwn(constraints, check.rule) &&
          states.includes(check.state) && Array.isArray(check.observed?.lines));
        if (checks.length !== Object.keys(constraints).length) return {error: 'unavailable'};
        return {state: document.state, checks};
      }
      if (!['acrostic', 'lipogram'].includes(studio) || typeof text !== 'string' || text.length > verificationLimit ||
          typeof target !== 'string' || !/^[a-z]{1,80}$/i.test(target)) return {error: 'input'};
      const constraints = studio === 'acrostic' ? {acrostic: target} : {excludeLetters: target};
      const {data, error} = await request('verify', {studio: studio === 'lipogram' ? 'writing' : studio, text, constraints});
      if (error) return {error};
      if (!states.includes(data?.document?.state)) return {error: 'unavailable'};
      return {state: data.document.state};
    },
    async interpret({text, selection}) {
      const word = typeof text === 'string' && text.length <= suggestionTextLimit && selection && selectedEnglishWord(text, selection);
      if (!word) return {error: 'input'};
      const {start, end} = selection;
      const {data, error} = await request('interpret', {text, selection: {start, end}}, 38000);
      if (error) return {error};
      if (!['pending', 'no-record', 'single-listed', 'ambiguous', 'tentative', 'fallback'].includes(data?.state) ||
          !Array.isArray(data.readings)) return {error: 'unavailable'};
      const readings = data.readings.filter(row => row && row.quote === word && row.span?.[0] === start && row.span?.[1] === end &&
        typeof row.senseId === 'string' && typeof row.reading === 'string');
      const preferredSenseId = data.state === 'tentative' && readings.some(row => row.senseId === data.preferredSenseId)
        ? data.preferredSenseId : null;
      return {readings, preferredSenseId, state: data.state};
    },
    async rhyme({word, syllables}) {
      const counted = syllables !== undefined;
      if (!isEnglishWord(word) || word.length > 80 || (counted && (!Number.isInteger(syllables) || syllables < 1 || syllables > 32))) {
        return {error: 'input'};
      }
      const filters = {rhymeWith: word, ...(counted && {syllables})};
      const {data, error} = await request('recommend', {studio: 'words', mode: 'baseline', filters, limit: rhymeLimit}, 12000);
      if (error) return {error};
      if (!Array.isArray(data?.candidates)) return {error: 'unavailable'};
      const candidates = [];
      for (const row of data.candidates.slice(0, rhymeLimit)) {
        if (!isEnglishWord(row?.value) || row.sound?.state !== 'pass' || row.sound.source !== 'CMUdict') continue;
        const anchor = phonemes(row.sound.anchorReadings);
        const matches = Array.isArray(row.sound.matches) ? row.sound.matches : [];
        const matched = phonemes(matches.filter(match => !counted || match?.syllables === syllables));
        if (anchor.length && matched.length) candidates.push({word: row.value, phonemes: matched, anchor});
      }
      if (data.candidates.length && !candidates.length) return {error: 'unavailable'};
      return {candidates, total: Number.isSafeInteger(data.total) && data.total >= candidates.length ? data.total : candidates.length};
    },
    async meaning({query, kind}) {
      if (typeof query !== 'string' || !query.trim() || query.length > 480 || !['words', 'phrase'].includes(kind)) {
        return {error: 'input'};
      }
      const {data, error} = await request('recommend', {studio: kind, meaning: query.trim(), mode: 'baseline', limit: meaningLimit}, 8000);
      if (error) return {error};
      if (!Array.isArray(data?.candidates) || data.state === 'fallback' || data.model?.used === true) return {error:'unavailable'};
      const candidates = data.candidates.slice(0, meaningLimit).flatMap(row => {
        const {senseId, pos, definition} = row?.sense ?? {};
        if (typeof row?.value !== 'string' || !row.value || row.source !== 'wordnet-gloss:lexical' ||
            typeof senseId !== 'string' || !senseId || typeof definition !== 'string' || !definition) return [];
        return [{value:row.value, senseId, pos, definition}];
      });
      if (data.candidates.length && !candidates.length) return {error:'unavailable'};
      return {candidates, total: Number.isSafeInteger(data.total) && data.total >= candidates.length ? data.total : candidates.length};
    },
    async recommend(input) {
      const recommendation = recommendationInput(input);
      if (!recommendation) return {error: 'input'};
      const {payload, inlineSlot} = recommendation;
      const {data, error} = await request('recommend', payload, payload.mode === 'baseline' ? 12000 : 75000);
      if (error) return {error};
      if (!Array.isArray(data?.candidates)) return {error: 'unavailable'};
      const offered = data.candidates.slice(0, payload.limit).filter(row => row &&
        typeof row.id === 'string' && typeof row.value === 'string' && typeof row.completed === 'string');
      const candidates = inlineSlot ? offered.filter(row => inlineInsertion(payload.text, inlineSlot, row) !== null) : offered;
      return {
        candidates, state: data.state, modelUsed: data.model?.used === true || data.model?.reranked === true,
        ...(inlineSlot && offered.length && !candidates.length && {invalidEdit: true})
      };
    }
  };
}
