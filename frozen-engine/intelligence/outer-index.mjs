// SPDX-License-Identifier: AGPL-3.0-only
// Peel the shorter outer word off both ends. The only remaining test
// is whether the residue of the longer word and the middle read both ways.
import {applyCase} from './joint-proof.mjs';
import {palindromeKey} from '../src/engine/data/federated-lexicon.mjs';
const reverse=s=>[...s].reverse().join('');
const palindrome=s=>s===reverse(s);
const common='a an the this his her our my their your its some no each any all one more such another'.split(' ');
const links='of to from by at in on over under as for out with off into up about after through without against if but or and is are am was were be has had have did do does may can will must not never now yet still then so also just too here there again it I you we they he she me us them go see say love hate like need want feel take make keep find let get call look leave lost read miss hear saw said'.toLowerCase().split(' ');
const terms=['',...common,...links];
function lower(arr,key){
 let a=0,b=arr.length;
 while(a<b){const m=(a+b)>>>1;if(arr[m]<key)a=m+1;else b=m}
 return a;
}
export function buildOuterIndex(lex){
 const scores=new Map();
 for(const w of lex.candidateKeys()){
   if(!/^[a-z]{1,18}$/.test(w)||w.length===1&&!['a','i'].includes(w))continue;
   const f=lex.frequency(w)??0;
   if(f<(w.length===2?4:2.8))continue;
   const form=lex.searchRecord(w).surface;
   if(w!==form&&w!=='i')continue;
   scores.set(w,Math.min(5.3,f)-(w.length===2?.4:0));
 }
 const left=new Map(),right=new Map();
 let pairs=0;
 function add(map,key,l,r){
   if(!map.has(key))map.set(key,[]);
   map.get(key).push([l,r]);pairs++;
 }
 for(const w of scores.keys()){
   const rev=reverse(w);
   for(let n=1;n<=w.length;n++){
     const tail=rev.slice(-n),head=rev.slice(0,n);
     if(scores.has(tail))add(left,w.slice(n),w,tail);
     if(w.length>n&&scores.has(head))add(right,rev.slice(n),head,w);
   }
 }
 const lKeys=[...left.keys()].sort(),rKeys=[...right.keys()].sort();
 function visit(map,keys,mid,add){
   const prefix=reverse(mid);
   for(let i=0;i<prefix.length;i++){
     if(!palindrome(prefix.slice(i)))continue;
     for(const pair of map.get(prefix.slice(0,i))??[])add(pair);
   }
   for(let i=lower(keys,prefix);i<keys.length&&keys[i].startsWith(prefix);i++){
      if(palindrome(keys[i].slice(prefix.length)))for(const pair of map.get(keys[i]))add(pair);
   }
 }
 function around(word){
   const rows=new Map();
   for(const l of terms)for(const r of terms){
     const centre=[l,word,r].filter(Boolean),mid=centre.join('');
     function emit([a,b]){
       const words=[a,...centre,b],raw=words.join(' ');
       if(rows.has(raw))return;
       const avg=words.reduce((s,w)=>s+(scores.get(w)??4),0)/words.length;
       const score=avg+Math.min(scores.get(a),scores.get(b))-.8*(words.length-new Set(words).size)-.24*words.length
         -(common.includes(b)||links.slice(0,25).includes(b)?5:0)-(a.length<3?.5:0)-(b.length<3?1:0);
       const text=words.map(w=>w==='i'?'I':w).join(' ');
       const edge=s=>s==='i'?'I':s;
       const start=[a,l].filter(Boolean).map(edge).join(' '),end=[r,b].filter(Boolean).map(edge).join(' ');
       rows.set(raw,{value:text[0].toUpperCase()+text.slice(1),start:start[0].toUpperCase()+start.slice(1),end,score});
     }
     visit(left,lKeys,mid,emit);visit(right,rKeys,reverse(mid),emit);
   }
   return [...rows.values()].sort((a,b)=>b.score-a.score);
 }
 return {around,stats:{pairs,words:scores.size,left:left.size,right:right.size}};
}

export function enrichJoint(rows,{q,c,makeIndex,validRow,stats}){
 const raw=q.text.split('◇');
 if(raw.length!==3)return rows;
 const center=palindromeKey(raw[1]),outside=palindromeKey(raw[0]);
 if(center.length<1||center.length>24||outside!==reverse(palindromeKey(raw[2])))return rows;
 const index=makeIndex();
 const offsets=[q.text.indexOf('◇'),q.text.lastIndexOf('◇')];
 const seen=new Set(rows.map(row=>row.completed.toLowerCase()));
 const paths=index.around(center);
 const extra=[];
 let checked=0;
 for(const {start,end,score} of paths){
   if(checked>=1000||extra.length>=100)break;
   checked++;
   const written=applyCase([start,end],raw,c.positions);
   const completed=raw[0]+written[0]+raw[1]+written[1]+raw[2];
   if(seen.has(completed.toLowerCase()))continue;
   const row=validRow(completed,completed,'outer-pair',false);
   if(!row)continue;
   const edits=offsets.map((at,i)=>({span:[at,at+1],spanUnit:'UTF-16 [start,end)',insertText:written[i]}));
   extra.push({...row,edits,mirrorEvidence:{score,reading:'form only'}});
   seen.add(completed.toLowerCase());
 }
 stats.outerPairs={...index.stats,paths:paths.length,checked,admitted:extra.length,limited:checked<paths.length};
 // Alphabetic fragments are allowed. Preserve intentional forms and names;
 // prefer alternatives without unexplained initials when choosing an example.
 const desired=new Set([...(q.preferredWords??[]),...(c.requiredWords??[])].map(w=>w.toLowerCase()));
 const ending=new Set('a an the and or of from into with as at by in on this that their his my your our to for'.split(' '));
 const grade=(row,position)=>{
   const edits=row.edits.map(e=>e.insertText);
   const words=edits.join(' ').split(/\s+/);
   const obscure=words.filter(w=>!desired.has(w.toLowerCase())&&w!=='I'&&(/^[A-Z]{2,}$/.test(w)||w.length<=2&&/^[A-Z]/.test(w)&&!terms.includes(w.toLowerCase())));
   const dangling=!raw[2].trim().match(/[a-z]/i)&&ending.has(words.at(-1).toLowerCase());
   const all=row.completed.toLowerCase().match(/[a-z]+/g)??[];
   const pattern=all.length>=4&&all.length%2===0&&all[0]===all[all.length/2]&&all[1]!==all[all.length/2+1];
   row.mirrorEvidence.boundary={obscure,dangling,parallel:pattern};
   return (position<4?1:0)+3/Math.sqrt(position+1)-3*obscure.length-3*Number(dangling)
      +Number(pattern)*5+Number(row.source==='outer-pair')*.35-words.length*.16;
 };
 const both=[...rows.map((r,i)=>[r,grade(r,i)]),...extra.map((r,i)=>[r,grade(r,i)])];
 return both.sort((a,b)=>b[1]-a[1]).map(p=>p[0]);
}
