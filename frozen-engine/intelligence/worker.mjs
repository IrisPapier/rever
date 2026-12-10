// SPDX-License-Identifier: AGPL-3.0-only
import {observeCall,requestSignal} from './route-evidence.mjs';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
export function modelWorker(config){
  let idle,proc,active,lastStatus=config.disabled?'disabled':'cold',peakMiB=null;
  const idleMs=120000;
  const runtime=config.runtime??'onnx-cpu';
  function release(){
    clearTimeout(idle);
    const p=proc;proc=null;
    if(p){lastStatus='idle-unloaded';p.kill();active?.finish(Error('model was closed'))}
  }
  function start(){
    const p=spawn(config.python,['-u',fileURLToPath(new URL(config.script??'./model.py',import.meta.url)),config.weights,config.profile],{stdio:['pipe','pipe','inherit'],env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
    proc=p;
    const offline=()=>{if(proc===p){proc=null;lastStatus='unavailable';active?.finish(Error('model unavailable'));}};
    p.once('exit',offline);p.once('error',offline);p.stdin.on('error',offline);
    createInterface({input:p.stdout}).on('line',line=>{
      if(proc!==p||!active)return;
      try{const r=JSON.parse(line);if(r.error||!Array.isArray(r.value))throw Error('model response error'+(r.error?' ('+r.error+')':''));lastStatus='ready';peakMiB=r.peakMiB;active.finish(null,r.value);}
      catch(e){lastStatus='failed';active.finish(e);}
    });
  }
  function prime(){
    if(config.disabled||proc||requestSignal()?.aborted)return;
    start();
    idle=setTimeout(release,idleMs).unref();
  }
  return {prime,state:()=>({id:config.id,revision:config.rev,runtime,...(config.sha256&&{sha256:config.sha256,engineVersion:config.engineVersion}),status:lastStatus,peakMiB,memoryMetric:config.memoryMetric??(config.script?'not reported':'MLX peak allocated memory'),profile:config.profile,idleMs}),close:release,
    ask(op,payload){return observeCall(config,op,payload,async()=>{
      const signal=requestSignal();
      signal?.throwIfAborted();
      if(config.disabled)throw Error('model disabled');
      if(active)throw Error('model busy');
      clearTimeout(idle);
      if(!proc)start();
      const p=proc;
      return new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{proc=null;lastStatus='timeout';p.kill();active?.finish(Error('model timeout'));},30000);
        const abort=()=>{
          proc=null;lastStatus='cancelled';p.kill();active?.finish(Error('request cancelled'));
        };
        signal?.addEventListener('abort',abort,{once:true});
        active={finish(error,value){signal?.removeEventListener('abort',abort);clearTimeout(timer);active=null;if(proc)idle=setTimeout(release,idleMs).unref();if(error)reject(error);else resolve(value);}};
        p.stdin.write(JSON.stringify({op,payload})+'\n');
      });
    })}};
}
