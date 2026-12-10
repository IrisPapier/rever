// SPDX-License-Identifier: AGPL-3.0-only
// Standalone statistical, spelling-to-phoneme predictor. No lexicon mutation.
import {features} from "./phonetic-resolver.mjs";
const own=(x,k)=>Object.hasOwn(x,k)?x[k]:null;
function dist(row){if(!row)return null;return {n:Object.values(row).reduce((s,x)=>s+x,0),row};}
export function createG2P(model,gate=null){
 if(model.version!==1)throw Error("Unsupported G2P model version");
 const inventory=new Map(Object.entries(model.inventory).map(([g,r])=>[g,dist(r)]));
 const context=new Map(Object.entries(model.contexts).map(([k,r])=>[k,dist(r)]));
 function predict(raw,{unguarded=false}={}){
  if(typeof raw!=="string"||!/^([a-z]{2,40})$/i.test(raw))return null;
  const w=raw.toLowerCase(),n=w.length,dp=Array.from({length:n+1},()=>[[],[]]);
  dp[0][0].push({p:"",score:0});
  function keep(a,v){
   const old=a.findIndex(x=>x.p===v.p);if(old>=0){if(a[old].score>=v.score)return;a.splice(old,1);}
   a.push(v);a.sort((x,y)=>y.score-x.score||x.p.localeCompare(y.p));if(a.length>2)a.pop();
  }
  for(let i=0;i<n;i++){
   if(!dp[i][0].length&&!dp[i][1].length)continue;
   const opts=[];
   for(let len=1;len<=3&&i+len<=n;len++){
    const g=w.slice(i,i+len),base=inventory.get(g);if(!base)continue;
    const l=i?w[i-1]:"^",r=i+len<n?w[i+len]:"$";
    const a=context.get(l+"|"+g+"|"+r),b=context.get(l+"|"+g+"|*"),c=context.get("*|"+g+"|"+r);
    // Context posterior shrinks to the global grapheme distribution.
    const weight=x=>x?x.n/(x.n+12):0;
    const wa=weight(a),wb=weight(b),wc=weight(c),total=wb+wc;
    const mass=(base.n**0.55)*(len===1?1:0.82);
    for(const [p,count] of Object.entries(base.row)){
     const prior=count/base.n;
     const side=total?(wb*((b?.row[p]??0)/(b?.n||1))+wc*((c?.row[p]??0)/(c?.n||1)))/total:prior;
     const backed=0.25*prior+0.75*side;
     const prob=(1-wa)*backed+wa*((a?.row[p]??0)/(a?.n||1));
     if(prob>0)opts.push({len,p,primary:p.split(" ").filter(t=>t.endsWith("1")).length,mass:mass*prob});
    }
   }
   const norm=opts.reduce((s,x)=>s+x.mass,0);
   if(!norm)continue;
   for(let j=0;j<2;j++)for(const prev of dp[i][j])for(const o of opts){
    if(j+o.primary>1)continue;
    const p=prev.p&&o.p?prev.p+" "+o.p:prev.p||o.p;
    keep(dp[i+o.len][j+o.primary],{p,score:prev.score+Math.log(o.mass/norm)});
   }
  }
  const [best,second]=dp[n][1];if(!best)return null;
  const f=features(best.p);if(!f?.rhyme||!f.stress?.includes("1"))return null;
  const normalizedScore=best.score/n, margin=second?best.score-second.score:99;
  const accepted=!!gate&&normalizedScore>=gate.minScore&&margin>=gate.minMargin;
  if(!accepted&&!unguarded)return null;
  return {...f,source:"g2p-cmu-v1",status:"inferred",format:"arpabet-prediction",dialect:"US-trained",normalizedScore,margin,accepted};
 }
 return Object.freeze({predict});
}
