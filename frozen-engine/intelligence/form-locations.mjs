// SPDX-License-Identifier: AGPL-3.0-only
// Public editor evidence uses original UTF-16 offsets. The verifier counts
// NFC code points, so preserve the whole source grapheme for every position.
const graphemes=new Intl.Segmenter('en',{granularity:'grapheme'});
function characterSpans(text){
  const spans=[];
  for(const {index,segment} of graphemes.segment(text)){
    for(const _ of segment.normalize('NFC'))spans.push([index,index+segment.length]);
  }
  return spans;
}
function letters(text){
  return [...text.matchAll(/[a-z]/gi)].map(m=>({lower:m[0].toLowerCase(),span:[m.index,m.index+1]}));
}
export function mirrorSpans(text){
  const gap=text.indexOf('◇');
  const finalGap=text.lastIndexOf('◇');
  const left=letters(gap<0?text:text.slice(0,gap));
  const right=gap<0?[...left].reverse():letters(text).filter(c=>c.span[0]>finalGap).reverse();
  const count=gap<0?Math.floor(left.length/2):Math.min(left.length,right.length);
  for(let i=0;i<count;i++){
    if(left[i].lower!==right[i].lower)return [left[i].span,right[i].span];
  }
  return [];
}

export function locateForm(text,proof){
  let spans;
  const original=index=>(spans??=characterSpans(text))[index];
  const lines=[...text.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)];
  const normalized=text.normalize('NFC');
  const tokens=[...normalized.matchAll(/[\p{L}\p{N}\p{M}]+(?:['’\-][\p{L}\p{N}\p{M}]+)*/gu)];
  const matchSpan=m=>{
    if(normalized===text)return [m.index,m.index+m[0].length];
    const start=[...normalized.slice(0,m.index)].length;
    return [original(start)[0],original(start+[...m[0]].length-1)[1]];
  };
  const complete=!text.includes('◇');
  for(const check of proof.checks){
    if(check.state==='pass')continue;
    const {rule,expected,observed}=check;
    let found=[];
    if(rule==='palindrome')found=mirrorSpans(text);
    if(rule==='excludeLetters'){
      const blocked=new Set(observed.found);
      for(const [i,c] of [...normalized].entries()){
        if(blocked.has(c.toLowerCase()))found.push(original(i));
      }
    }
    if(rule==='bannedWords'){
      const blocked=new Set(observed.found.map(w=>w.normalize('NFC').toLowerCase()));
      found=tokens.filter(m=>blocked.has(m[0].toLowerCase())).map(matchSpan);
    }
    if(rule==='maxWords'&&complete)found=tokens.slice(expected).map(matchSpan);
    if(rule==='maxChars'&&complete&&original(expected))found=[[original(expected)[0],text.length]];
    if(rule==='positions'&&complete){
      found=expected.flatMap((p,i)=>observed[i]!==p.char.normalize('NFC')&&original(p.index)?[original(p.index)]:[]);
    }
    if(rule==='acrostic'){
      for(const row of check.lines){
        if(row.state!=='fail')continue;
        const line=lines[row.line];
        const at=line?.[0].search(/\S/u);
        if(at>=0){
          const start=line.index+at;
          found.push([start,start+String.fromCodePoint(text.codePointAt(start)).length]);
        }
      }
    }
    if(rule==='rhymeScheme'){
      // A conflict belongs to a group. Let the author inspect either end.
      for(const row of observed.lines){
        if(!row.word||row.state==='pending')continue;
        if(observed.fits!==false&&observed.fixedFits!==false&&!row.unresolved)continue;
        const line=lines[row.line];
        const last=[...line[0].matchAll(/[\p{L}\p{N}\p{M}]+(?:['’\-][\p{L}\p{N}\p{M}]+)*/gu)].at(-1);
        if(last)found.push([line.index+last.index,line.index+last.index+last[0].length]);
      }
    }
    if(rule==='syllablesPerLine')found=observed.lines.filter(l=>['fail','unverified'].includes(l.state)&&l.span[1]>l.span[0]).map(l=>l.span);
    if(found.length)check.locations={unit:'UTF-16 [start,end)',spans:found.slice(0,32),total:found.length};
  }
  return proof;
}
