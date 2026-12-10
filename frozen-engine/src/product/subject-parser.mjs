// SPDX-License-Identifier: AGPL-3.0-only
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

const worker = fileURLToPath(new URL('./subject-parser.py', import.meta.url));
const failed = status => ({status, issues:[]});
// Cold import was measured at about 17 seconds before model load.
const startupMs = 28000;
const checkerWaitMs = 2500;
async function checkerReady(current) {
  let timer;
  try {
    return await Promise.race([current.ready,new Promise(resolve=>
      {timer=setTimeout(()=>resolve('loading'),checkerWaitMs)})]);
  } finally { clearTimeout(timer); }
}
const requestMs = 5000;

export function openSubjectParser(python, clauseWindows=false) {
  if (!python) return null;
  const pending = new Map();
  let session, waiting = 0, nextId = 0, phase = 'cold', loadMs = null, timings = null;

  function stop(current, status) {
    if (session !== current) return;
    session = null;
    phase = status;
    clearTimeout(current.timer);
    current.resolve(false);
    current.process.kill();
    for (const finish of pending.values()) finish(failed(status));
  }

  function start() {
    const started = performance.now();
    const args = ['-u',worker,'--ready-signal',...(clauseWindows?['--clause-windows']:[])];
    const proc = spawn(python,args,{stdio:['pipe','pipe','inherit'],
      env:{...process.env,OPENBLAS_NUM_THREADS:'1',VECLIB_MAXIMUM_THREADS:'1',OMP_NUM_THREADS:'1'}});
    let resolve;
    const ready = new Promise(finish=>{resolve=finish});
    const current = {process:proc,ready,resolve,timer:setTimeout(()=>stop(current,'startup-timeout'),startupMs)};
    session=current;
    phase='loading';
    loadMs=null;
    timings=null;
    for (const event of ['exit','error']) proc.once(event,()=>stop(current,'error'));
    proc.stdin.on('error',()=>stop(current,'error'));
    createInterface({input:proc.stdout}).on('line',line=>{
      if (session!==current) return;
      try{
        const result=JSON.parse(line);
        if(result.event==='ready' && phase==='loading'){
          clearTimeout(current.timer);
          loadMs=Math.round(performance.now()-started);
          timings={pythonImportMs:result.importMs,pythonModelMs:result.loadMs};
          phase='ready';
          resolve(true);
        } else {
          pending.get(result.id)?.({status:result.status,issues:result.issues,windows:result.windows});
        }
      }catch{stop(current,'error')}
    });
    return current;
  }

  const parse=async (text, preview=false)=>{
    if (waiting>=16) return failed('busy');
    waiting++;
    try{
      const current=session??start();
      const readiness=preview?await checkerReady(current):await current.ready;
      if(readiness==='loading')return failed('loading');
      if(!readiness||session!==current)return failed(phase==='ready'?'error':phase);
      const id=++nextId;
      return await new Promise(resolve=>{
        const timer=setTimeout(()=>stop(current,'request-timeout'),requestMs);
        pending.set(id,result=>{clearTimeout(timer);pending.delete(id);resolve(result)});
        current.process.stdin.write(JSON.stringify({id,text})+'\n');
      });
    }finally{waiting--}
  };
  parse.prime=()=>{if(!session)start()};
  parse.state=()=>({status:phase,loadMs,...timings,startupBudgetMs:startupMs,parseBudgetMs:requestMs});
  parse.close=()=>{if(session)stop(session,'closed')};
  return parse;
}
