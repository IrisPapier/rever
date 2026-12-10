// SPDX-License-Identifier: AGPL-3.0-only
import {AsyncLocalStorage} from 'node:async_hooks';
const scope=new AsyncLocalStorage();
const requestScope=new AsyncLocalStorage();
export const withRequestSignal=(signal,run)=>requestScope.run(signal,run);
export const requestSignal=()=>requestScope.getStore();

export async function observeCall(config,op,payload,run){
  const calls=scope.getStore();
  if(!calls)return run();
  const call={model:config.id,revision:config.rev,runtime:config.runtime??'onnx-cpu',resultCache:'none',op,
    ...(op==='editorial'?{dimension:payload.task}:{}),status:'pending'};
  const start=performance.now();
  calls.push(call);
  try{
    const data=await run();
    if(op==='retrieve'){
      call.channel=data[0]?.mode;
      call.inference=call.channel==='combined';
      call.items=data[0]?.rows?.length??0;
    }else{call.inference=true;call.items=data.length}
    call.status='ok';
    return data;
  }catch(e){
    Object.assign(call,{status:'failed',reason:e.message});
    throw e;
  }finally{call.elapsedMs=Math.round(performance.now()-start)}
}

export function observedRecommend(recommend){
  return async(q,onPreview)=>{
    const calls=[];
    const result=await scope.run(calls,()=>recommend(q,onPreview));
    const {studio,mode}=result;
    const explicit=q.selection?'replacement':q.text?.includes('◇')?'gap':null;
    const meaning=result.descriptionSource;
    delete result.descriptionSource;
    const task=meaning?'description':explicit==='replacement'?(q.brief?'directed-replacement':'replacement'):
      explicit?(studio==='palindrome'&&q.text.split('◇').length>2?'joint-gaps':'gap'):
      studio==='words'?'filter':studio==='phrase'?'phrase-index':'composition';
    const failed=calls.filter(c=>c.status==='failed');
    if(failed.length&&!result.warnings.length){
      result.warnings.push({stage:failed[0].op,message:failed[0].reason});
      if(['ok','empty'].includes(result.state))result.state='fallback';
    }
    result.routing={task,...(meaning?{input:meaning}:studio==='phrase'&&explicit&&q.meaning?{input:'draft + meaning'}:{}),requested:q.mode??'auto',resolved:mode,
      models:[...new Set(calls.filter(c=>c.status==='ok'&&c.inference).map(c=>c.model))],
      degraded:failed.length>0||result.state==='fallback',calls};
    return result;
  };
}
