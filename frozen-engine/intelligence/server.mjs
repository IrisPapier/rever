// SPDX-License-Identifier: AGPL-3.0-only
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {openEngine} from './engine.mjs';
import {withRequestSignal} from './route-evidence.mjs';
import {InputError} from '../src/product/studio.mjs';

const port=Number(process.env.LI_PORT??51321);
if(!Number.isInteger(port)||port<0||port>65535)throw Error('invalid port');
const receipt=await readFile(new URL('./build-receipt.json',import.meta.url),'utf8').then(JSON.parse,e=>{if(e.code==='ENOENT')return null;throw e});
const build=receipt?.build??execFileSync('git',['rev-parse','HEAD'],{cwd:new URL('.',import.meta.url),encoding:'utf8'}).trim();
const engine=await openEngine(),page=await readFile(new URL('./workbench.html',import.meta.url));
let pending=false, verifying=0;
const server=http.createServer(async(req,res)=>{
  const send=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json;charset=utf-8'});res.end(JSON.stringify(value))};
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  const local=/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/;
  if(!local.test('http://'+req.headers.host)||(req.headers.origin&&!local.test(req.headers.origin)))return send(403,{state:'error',message:'loopback origin required'});
  if(req.headers.origin){res.setHeader('Access-Control-Allow-Origin',req.headers.origin);res.setHeader('Vary','Origin')}
  if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'POST, GET, OPTIONS'});return res.end()}
  if(req.method==='GET'&&req.url.split('?',1)[0]==='/'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});return res.end(page)}
  if(req.method==='GET'&&req.url==='/v1/capabilities')return send(200,{...engine.capabilities(),build,releaseProfile:receipt.releaseProfile,...(receipt?.runtimeBuild&&{runtimeBuild:receipt.runtimeBuild}),service:{recommendationBusy:pending,verifying,uptimeSeconds:Math.floor(process.uptime()),requestSlots:1,verificationSlots:3}});
  const action=req.url?.slice(4);
  if(req.method!=='POST'||!req.url.startsWith('/v1/')||!['compare','recommend','verify','evaluate','interpret','dictionary','prepare-best'].includes(action))return send(404,{state:'error',message:'unknown route'});
  if(!req.headers['content-type']?.startsWith('application/json'))return send(415,{state:'error',message:'application/json required'});
  let input;
  try{
    let size=0;const chunks=[];
    for await(const data of req){size+=data.length;if(size>65536)return send(413,{state:'error',message:'64 KiB limit'});chunks.push(data)}
    input=JSON.parse(Buffer.concat(chunks).toString());
  }catch{return send(400,{state:'error',message:'invalid JSON'})}
  if(action==='prepare-best'){
    if(!input||typeof input.model!=='boolean')return send(400,{state:'error',message:'model flag required'});
    try{await engine.prepareBest(input.model,input.method);return send(200,{state:'ready',build})}
    catch{return send(503,{state:'error',message:'lexical preparation failed'})}
  }
  // A draft form proof only reads shared packs. It can finish during slow generation.
  const proofOnly=action==='verify';
  if(proofOnly?verifying>=3:pending){
    res.setHeader('Retry-After','1');
    return send(429,{state:'error',message:'busy; retry after current request'});
  }
  if(proofOnly)verifying++;else pending=true;
  const time=performance.now();
  const stream=action==='recommend'&&input?.studio==='best'&&req.headers.accept==='application/x-ndjson';
  function event(type,data){
    if(res.destroyed)return;
    if(!res.headersSent)res.writeHead(200,{'Content-Type':'application/x-ndjson;charset=utf-8'});
    res.write(JSON.stringify({type,...data})+'\n');
  }
  const controller=new AbortController();
  res.once('close',()=>{if(!res.writableFinished)controller.abort()});
  try{
    const result=await withRequestSignal(controller.signal,()=>
      engine[action](input,stream?candidates=>event('preview',{candidates,elapsedMs:Math.round(performance.now()-time)}):undefined));
    if(res.destroyed)return;
    const data={...result,build,elapsedMs:Math.round(performance.now()-time)};
    if(stream){event('final',data);res.end()}else send(200,data);
  }catch(e){
    if(res.destroyed)return;
    if(!(e instanceof InputError))console.error('request failed',e.name);
    const data={state:'error',message:e instanceof InputError?e.message:'engine failed'};
    if(res.headersSent){event('error',data);res.end()}else send(e instanceof InputError?400:500,data);
  }
  finally{if(proofOnly)verifying--;else pending=false}
});
server.listen(port,'127.0.0.1',()=>console.log(JSON.stringify({url:'http://127.0.0.1:'+server.address().port,build})));
const shutdown=()=>{engine.close();server.close();process.exit(0)};
for(const sig of ['SIGTERM','SIGINT'])process.on(sig,shutdown);
if(process.env.LI_SUPERVISED==='1'){
  process.stdin.once('end',shutdown);
  process.stdin.resume();
}
