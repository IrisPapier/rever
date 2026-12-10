// SPDX-License-Identifier: AGPL-3.0-only
import {wordsOf} from './contract.mjs';
// Extract only a single audience-directed complement. Do not drop negation,
// turn a purpose clause into the action, or rewrite an unknown audience.
export function instructionFrom(source){
  const m=source.trim().match(/^(?:please +)?(?:ask|invite|encourage|remind|urge|prompt|tell|persuade|get|help) +([a-z][a-z '-]{1,58}?) +to +([a-z][a-z' -]+)[.!]?$/i);
  if(!m||/\b(?:not|never|avoid|stop|prevent|except|unless|if|who|that|to|from|without|but)\b/i.test(m[1]))return null;
  if(/\b(?:ourselves|themselves|its|him|her|them|they|their|his|she|he|my|our|we|us)\b/i.test(m[2]))return null;
  const words=wordsOf(m[2]);
  if(words.length<3||words.length>12||/^(?:not|never|avoidance|a|an|the|no|this|that|our|your|and|or|of|with|from|in|at|on|their)$/i.test(words[0]))return null;
  return m[2][0].toUpperCase()+m[2].slice(1).trim()+'.';
}
export function usableAction(value,source){
 const action=instructionFrom(source);
 if(!action)return null;
 const words=new Set(wordsOf(value.toLowerCase()));
 const [verb,...object]=wordsOf(action.toLowerCase());
 const content=object.filter(w=>w.length>=3&&!/^(?:the|and|for|with|from|into|your|this|that|before|after|without)$/.test(w));
 const hits=content.filter(w=>words.has(w));
 return {verb:words.has(verb),terms:[...new Set(hits)],total:content.length};
}
