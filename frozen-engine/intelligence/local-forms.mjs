// SPDX-License-Identifier: AGPL-3.0-only
import {existsSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {delimiter} from 'node:path';

const path=url=>fileURLToPath(new URL(url,import.meta.url));
export function createFormWorker(){
  const java=process.env.LI_JAVA??'/Applications/PyCharm.app/Contents/jbr/Contents/Home/bin/java';
  const root=process.env.LI_LT_HOME??path('../.runs/components/LanguageTool-6.6');
  if(!existsSync(java)||!existsSync(root+'/libs/languagetool-core.jar'))return null;
  let proc,active,idle;
  const close=()=>{
    clearTimeout(idle);
    const child=proc;
    proc=null;
    child?.kill();
    active?.reject(Error('offline grammar worker unavailable'));
    active=null;
  };
  function start(rules){
    const child=spawn(java,['-Xms32m','-Xmx384m','-XX:ActiveProcessorCount=1','-XX:-UsePerfData',
      '-Djava.awt.headless=true','-cp',root+delimiter+root+'/libs/*',path('./FormWorker.java'),...rules],
      {stdio:['pipe','pipe','ignore']});
    proc=child;
    const disconnect=()=>{if(child===proc)close()};
    child.on('error',disconnect);
    child.on('exit',disconnect);
    child.stdin.on('error',disconnect);
    createInterface({input:child.stdout}).on('line',line=>{
      if(child!==proc||!active)return;
      try{
        const data=JSON.parse(line);
        if(data.error)return close();
        active.resolve(data);
        active=null;
        idle=setTimeout(close,120000).unref();
      }catch{close()}
    });
  }
  function request(segment,rules){
    if(active)throw Error('grammar worker busy');
    clearTimeout(idle);
    if(!proc)start(rules);
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(close,12000);
      active={resolve:data=>{clearTimeout(timer);resolve(data)},reject:e=>{clearTimeout(timer);reject(e)}};
      proc.stdin.write(JSON.stringify(segment)+'\n');
    });
  }
  return {request,close};
}
