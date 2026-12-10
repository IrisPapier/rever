// SPDX-License-Identifier: AGPL-3.0-only
import {observeCall,requestSignal} from './route-evidence.mjs';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
export function modelWorker(config){
  let idle,proc,active,lastStatus=config.disabled?'disabled':'cold',peakMiB=null;
  let startupTimer,startup,failedStartup;
  const idleMs=120000;
  const runtime=config.runtime??'onnx-cpu';
  const startupReports=runtime==='llama.cpp'&&config.startupReports;
  const startupLimit=180000;
  function stopStartupTimer(){ clearTimeout(startupTimer); }
  function failStartup(details){
    stopStartupTimer();
    startup=details;
    lastStatus='failed';
    const stage=details.stage??'startup';
    failedStartup='Local Windows model initialization failed ('+stage+'). Use local tools or the deterministic mode, run Rêver Diagnostics, then restart after repair.';
    active?.finish(Error(failedStartup));
  }
  function scheduleRelease(){ idle=setTimeout(release,idleMs).unref(); }
  function release(){
    clearTimeout(idle);
    stopStartupTimer();
    const p=proc;proc=null;
    if(p){lastStatus='idle-unloaded';p.kill();active?.finish(Error('model was closed'))}
  }
  function start(){
    const p=spawn(config.python,['-u',fileURLToPath(new URL(config.script??'./model.py',import.meta.url)),config.weights,config.profile],{stdio:['pipe','pipe','inherit'],env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
    proc=p;
    if(startupReports){
      startup={status:'loading',stage:'python-process'};
      lastStatus='loading';
      startupTimer=setTimeout(()=>{
        if(proc!==p)return;
        proc=null;p.kill();
        failStartup({...startup,status:'failed',stage:'startup-timeout',lastStage:startup?.stage,limitMs:startupLimit});
      },startupLimit).unref();
    }
    const offline=(exitCode,signal)=>{
      if(proc!==p)return;
      proc=null;
      if(startupReports&&startup?.status==='loading') {
        failStartup({...startup,status:'failed',stage:'python-process-exit',lastStage:startup?.stage,
          ...(typeof exitCode==='number'&&{exitCode}),...(signal&&{signal})});
      } else if(!failedStartup) {lastStatus='unavailable';active?.finish(Error('model unavailable'));}
    };
    // Drain stdout on close so a structured failure emitted immediately before exit wins.
    p.once(startupReports?'close':'exit',offline);
    p.once('error',error=>{
      if(startupReports&&proc===p){
        proc=null;failStartup({status:'failed',stage:'spawn-python',systemCode:error.code});
      }else offline();
    });
    p.stdin.on('error',()=>{if(!startupReports)offline();});
    createInterface({input:p.stdout}).on('line',line=>{
      if(proc!==p||(!startupReports&&!active))return;
      try{
        const r=JSON.parse(line);
        if(startupReports&&r.startup){
          if(r.startup.status==='loading'&&startup?.status==='loading')startup=r.startup;
          else if(r.startup.status==='failed'){proc=null;failStartup(r.startup);}
          else if(r.startup.status==='ready'&&startup?.status==='loading'){
            stopStartupTimer();
            startup=r.startup;lastStatus='ready';
            if(active)active.begin();else scheduleRelease();
          }
          return;
        }
        if(!active)return;
        if(r.error||!Array.isArray(r.value))throw Error('model response error'+(r.error?' ('+r.error+')':''));
        lastStatus='ready';peakMiB=r.peakMiB;active.finish(null,r.value);
      } catch(e){if(active){lastStatus='failed';active.finish(e);}}
    });
  }
  function prime(){
    if(config.disabled||proc||failedStartup||requestSignal()?.aborted)return;
    start();
    if(!startupReports)scheduleRelease();
  }
  return {prime,state:()=>({id:config.id,revision:config.rev,runtime,...(config.sha256&&{sha256:config.sha256,engineVersion:config.engineVersion}),status:lastStatus,peakMiB,memoryMetric:config.memoryMetric??(config.script?'not reported':'MLX peak allocated memory'),profile:config.profile,idleMs,...(startup&&{startup}),...(failedStartup&&{recovery:failedStartup})}),close:release,
    ask(op,payload){return observeCall(config,op,payload,async()=>{
      const signal=requestSignal();
      signal?.throwIfAborted();
      if(config.disabled)throw Error('model disabled');
      if(failedStartup)throw Error(failedStartup);
      if(active)throw Error('model busy');
      clearTimeout(idle);
      if(!proc)start();
      const p=proc;
      return new Promise((resolve,reject)=>{
        let timer;
        const inferenceLimit = startupReports && op === 'verse' && payload.form === 'poetry' ? 180000 : 30000;
        const begin=()=>{timer=setTimeout(()=>{proc=null;lastStatus='timeout';p.kill();active?.finish(Error('model timeout'));},inferenceLimit);};
        const abort=()=>{
          stopStartupTimer();
          proc=null;lastStatus='cancelled';p.kill();active?.finish(Error('request cancelled'));
        };
        signal?.addEventListener('abort',abort,{once:true});
        active={begin,finish(error,value){signal?.removeEventListener('abort',abort);clearTimeout(timer);active=null;if(proc)scheduleRelease();if(error)reject(error);else resolve(value);}};
        if(!startupReports||startup?.status==='ready')begin();
        p.stdin.write(JSON.stringify({op,payload})+'\n');
      });
    })}};
}
