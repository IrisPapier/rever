// SPDX-License-Identifier: AGPL-3.0-only
import {writingSlot,InputError} from '../src/product/studio.mjs';
const segmenter=new Intl.Segmenter('en',{granularity:'sentence'});

// Accept a whole-draft or whole-sentence reply only when its immutable anchors
// match exactly. The caller still checks spelling, scope, dictionary and grammar.
export function extractInsertion(answer,draft){
  if(typeof answer!=='string')return null;
  const local=[...segmenter.segment(draft)].find(p=>p.segment.includes('◇'))?.segment.trim();
  // A sentence-initial diamond can make ICU attach this sentence to the
  // previous one. Use a one-code-unit stand-in only to find boundaries.
  const index=draft.indexOf('◇');
  const probe=draft.replace('◇','X');
  const boundary=[...segmenter.segment(probe)].find(p=>p.index<=index&&index<p.index+p.segment.length);
  const realigned=boundary&&draft.slice(boundary.index,boundary.index+boundary.segment.length).trim();
  for(const template of new Set([draft,local,realigned].filter(Boolean))){
    const [left,right]=template.split('◇');
    if((left||right)&&answer.startsWith(left)&&answer.endsWith(right)&&answer.length>left.length+right.length){
      return answer.slice(left.length,answer.length-right.length).trim();
    }
  }
  return null;
}


// Best keeps its one-word contract. Other insertion tools can replace a
// contiguous phrase selected by the author, preserving UTF-16 offsets.
export function editingSlot(q){
  if(!q.selection||q.studio==='best'||q.studio==='words'||!q.studio)return writingSlot(q);
  const {start,end}=q.selection;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<=start||
      end>q.text.length||end-start>240||q.text.includes('◇'))throw new InputError('selection');
  const previous=q.text.slice(start,end);
  if(!/^[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’-][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*(?:[\p{Zs}\t]+[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’-][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*){0,15}$/u.test(previous)||
     /[\p{L}\p{N}\p{M}'’-]$/u.test(q.text.slice(0,start))||
     /^[\p{L}\p{N}\p{M}'’-]/u.test(q.text.slice(end)))throw new InputError('selection');
  return {left:q.text.slice(0,start),right:q.text.slice(end),previous};
}

// Normalize only passive edges of a selection. The public edit still refers
// to the author's exact original span and includes its untouched padding.
export function narrowSelection(text,selection){
  if(!selection||typeof text!=='string')return selection;
  const {start,end}=selection;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<=start||end>text.length)
    throw new InputError('selection');
  const selected=text.slice(start,end);
  if(!selected.isWellFormed?.()&&/[\uD800-\uDFFF]/u.test(selected))throw new InputError('selection');
  if(/[\r\n\u2028\u2029]/u.test(selected))throw new InputError('selection');
  const before=selected.match(/^[\p{Zs}\t“"«(\[{\u2018.,;:!?…»”)\]}]+/u)?.[0]??'';
  const after=selected.match(/[\p{Zs}\t”"»)\]}.,;:!?…]+$/u)?.[0]??'';
  const a=start+before.length,b=end-after.length;
  if(a>=b||/[\p{L}\p{M}\p{N}]$/u.test(text.slice(0,a))||/^[\p{L}\p{M}\p{N}]/u.test(text.slice(b)))throw new InputError('selection');
  return a===start&&b===end?selection:{start:a,end:b};
}
export function selectedEdit(text,original,selection,inserted){
  return {span:[original.start,original.end],spanUnit:'UTF-16 [start,end)',
    insertText:text.slice(original.start,selection.start)+inserted+text.slice(selection.end,original.end),
    ...(original.start!==selection.start||original.end!==selection.end?{contentSpan:[selection.start,selection.end]}:{})};
}
