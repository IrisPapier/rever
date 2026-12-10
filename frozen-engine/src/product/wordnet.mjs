// SPDX-License-Identifier: AGPL-3.0-only
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {tokenize} from '../engine/evaluation/index.mjs';

const file = new URL('../../data/linguistic-packs/wordnet/synsets.json.gz', import.meta.url);
const words = text => tokenize(text).map(t => t.key);
const windowWords = tokens => tokens.join(' ');
const add = (index, context, fill) => {
  if (!index.has(context)) index.set(context, new Map());
  const fillings = index.get(context);
  fillings.set(fill, (fillings.get(fill) ?? 0) + 1);
};

export function buildExampleIndex(pack) {
  const examples = new Map();
  const phrases = new Set();
  const seen = new Set();
  for (const sense of Object.values(pack.data)) {
    for (const member of sense.members ?? []) {
      if (/^[a-z]+(?:[ '-][a-z]+)*$/i.test(member) && member.includes(' ')) phrases.add(member.toLowerCase());
    }
    for (const example of sense.example ?? []) {
      const sentence = typeof example==='string' ? example : example.text;
      if (typeof sentence!=='string') continue;
      // Stop at punctuation so fragments do not cross sentence or clause boundaries.
      for (const part of sentence.split(/[.!?;:,“”\n]/u)) {
        const tokens = words(part);
        const key = windowWords(tokens);
        if (tokens.length < 2 || seen.has(key)) continue;
        seen.add(key);
        for (let i=0; i<tokens.length; i++) {
          for (let span=1; span<=3 && i+span<=tokens.length; span++) {
            const fill = windowWords(tokens.slice(i,i+span));
            const left = tokens[i-1] ?? '';
            const right = tokens[i+span] ?? '';
            if (left) add(examples,left+'|',fill);
            if (right) add(examples,'|'+right,fill);
            if (left && right) add(examples,left+'|'+right,fill);
            if (i>=2) add(examples,windowWords(tokens.slice(i-2,i))+'|',fill);
            if (i+span+1<tokens.length) add(examples,'|'+windowWords(tokens.slice(i+span,i+span+2)),fill);
            if (!left && right) add(examples,'^|'+right,fill);
            if (left && !right) add(examples,left+'|$',fill);
          }
        }
      }
    }
  }
  return {examples, phrases:[...phrases].sort(), exampleCount:seen.size, version:pack.version};
}

export async function openExampleIndex() {
  return buildExampleIndex(JSON.parse(gunzipSync(await readFile(file))));
}

export function contextEvidence(index, leftText, rightText) {
  const leftWords = words(leftText.split(/[.!?;:,“”\n]/u).at(-1));
  const rightWords = words(rightText.split(/[.!?;:,“”\n]/u)[0]);
  const left = leftWords.at(-1) ?? '';
  const right = rightWords[0] ?? '';
  const before = left ? index.examples.get(left+'|') : null;
  const after = right ? index.examples.get('|'+right) : null;
  const across = left && right ? index.examples.get(left+'|'+right) : null;
  const widerLeft=leftWords.length>=2 ? index.examples.get(windowWords(leftWords.slice(-2))+'|') : null;
  const widerRight=rightWords.length>=2 ? index.examples.get('|'+windowWords(rightWords.slice(0,2))) : null;
  const start=!left && right ? index.examples.get('^|'+right) : null;
  const end=left && !right ? index.examples.get(left+'|$') : null;
  const fillings = new Set([...before?.keys() ?? [], ...after?.keys() ?? [], ...across?.keys() ?? []]);
  return {
    fillings,
    needsEdge:!left && right ? 'start' : left && !right ? 'end' : null,
    inspect(fill) {
      const key = fill.toLowerCase();
      return {left, right, before:before?.get(key) ?? 0, after:after?.get(key) ?? 0, across:across?.get(key) ?? 0,
        widerLeft:widerLeft?.get(key)??0,widerRight:widerRight?.get(key)??0,start:start?.get(key)??0,end:end?.get(key)??0};
    }
  };
}
