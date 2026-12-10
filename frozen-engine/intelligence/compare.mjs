// SPDX-License-Identifier: AGPL-3.0-only
import {fields} from './contract.mjs';
import {InputError} from '../src/product/studio.mjs';

export async function comparePassages(q,worker){
  fields(q,['premise','hypothesis']);
  const {premise,hypothesis}=q;
  if([premise,hypothesis].some(s=>typeof s!=='string'||s.length>2400))throw new InputError('two text fields of at most 2400 UTF-16 units');
  const result=detail=>({...detail,model:worker.state(),scope:'directional model evidence from premise to hypothesis',automaticCorrection:false});
  if([premise,hypothesis].some(s=>!s.trim()||s.includes('◇')))return result({state:'pending',reason:'unfinished'});
  try{
    const [row]=await worker.ask('compare',{premise,hypotheses:[hypothesis]});
    if(row.state==='skipped')return result(row);
    const [first,second]=Object.values(row.scores).sort((a,b)=>b-a);
    return result({...row,state:first-second<0.2?'ambiguous':'evidence',margin:first-second});
  }catch(error){
    return result({state:'unavailable',reason:error.message});
  }
}
