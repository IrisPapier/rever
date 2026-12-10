// SPDX-License-Identifier: AGPL-3.0-only
import {matchesRelease} from '../integration/release-profile.mjs';
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir, readFile, realpath, rename, stat, unlink, writeFile} from 'node:fs/promises';
import {availableParallelism, cpus, homedir, release, totalmem} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const frozen = join(root, 'frozen-engine');
const runtime = join(root, 'runtime');
const win = process.platform === 'win32';
const architecture = win ? 'win-x64' : 'mac-arm64';
const options = new Set(process.argv.slice(2));
if ([...options].some(arg=>!['--diagnostics','--no-browser','--verify'].includes(arg))) throw Error('Invalid launcher option');
if (win ? process.arch !== 'x64' : process.platform !== 'darwin' || process.arch !== 'arm64') {
  throw Error('This candidate requires native Windows x64 or Apple Silicon macOS.');
}
const diagnostics = options.has('--diagnostics');
const state = process.env.REVER_CANDIDATE_STATE
  ?? (win ? join(process.env.LOCALAPPDATA ?? homedir(), 'ReverRuntimeCandidate')
    : join(homedir(), 'Library', 'Application Support', 'Rever-Checker-Palindrome-Test-20261209'));
await mkdir(state, {recursive:true, mode:0o700});
const reportPath = join(state, 'diagnostics.json');
const packageManifestBytes = await readFile(join(root,'package-manifest.json'));
const packageManifest = JSON.parse(packageManifestBytes);
const runtimePolicy = packageManifest.runtimePolicy ?? {llm:'llama.cpp',quant:'q8'};
const llm=runtimePolicy.llm;
if(!['mlx','llama.cpp'].includes(llm) || (win&&llm!=='llama.cpp') ||
   (llm==='llama.cpp'&&runtimePolicy.quant!=='q8') ||
   ![undefined,'batch'].includes(runtimePolicy.optimization)) throw Error('Unrecognized package runtime policy');
const lockFile=llm==='mlx'?'models.json':'gguf-lock.json';
const descriptor = JSON.parse(await readFile(join(frozen,'intelligence',lockFile),'utf8'));
const lock=llm==='mlx'?descriptor.standard:descriptor;
const languageLock = JSON.parse(await readFile(join(root,'integration','language-lock.json'),'utf8'));
const receipt = JSON.parse(await readFile(join(frozen,'intelligence','build-receipt.json'),'utf8'));
if (languageLock.build !== packageManifest.languageBuild || languageLock.build !== receipt.build ||
    languageLock.releaseProfile !== receipt.releaseProfile || languageLock.strategy !== receipt.strategy ||
    packageManifest.releaseProfile !== receipt.releaseProfile || packageManifest.languageStrategy !== receipt.strategy ||
    packageManifest.runtimeBuild !== receipt.runtimeBuild || languageLock.modelRevision !== lock.revision ||
    languageLock.modelSHA256 !== lock.sha256 || languageLock.modelId !== lock.id) {
  throw Error('Language RC package, runtime or strategy does not match the product lock.');
}
const report = {
  languageBuild:receipt.build, releaseProfile:receipt.releaseProfile, languageStrategy:receipt.strategy,
  architecture, system: release(), cpu:cpus()[0]?.model, logicalThreads:availableParallelism(),
  memoryMiB:Math.round(totalmem()/1048576), node:process.version,
  build: packageManifest.build, model: lock.id, sha256: lock.sha256, llama:lock.llamaVersion,
  modeRequested: win ? 'CPU' : 'Metal', runtimePolicy, checks: [], native: []
};
const started = performance.now();
const children = [];
const mutable = join(state,'runtime');
await mkdir(mutable,{recursive:true});
let stopping = false;
function stop() {
  if (stopping) return;
  stopping=true;
  for (const child of children) {
    child.stdin.end();
    const timer=setTimeout(()=>{if(child.exitCode===null)child.kill()},3000).unref();
    child.once('exit',()=>clearTimeout(timer));
  }
}
for (const signal of ['SIGINT','SIGTERM','SIGHUP']) process.on(signal, stop);

const safeEnv = Object.fromEntries(Object.entries(process.env).filter(([key])=>
  !/^(LI_|REVER_|NODE_|PYTHON|HF_|XDG_CACHE_HOME$|DYLD_|LD_|JAVA_TOOL_OPTIONS$|JDK_JAVA_OPTIONS$|_JAVA_OPTIONS$)/iu.test(key)));
const env={...safeEnv, TEMP:mutable, TMP:mutable, TMPDIR:mutable,
  XDG_CACHE_HOME:mutable, HF_HOME:join(mutable,'huggingface'), HF_HUB_OFFLINE:'1', TRANSFORMERS_OFFLINE:'1',
  PYTHONDONTWRITEBYTECODE:'1', PYTHONNOUSERSITE:'1', PYTHONUTF8:'1',
  OMP_NUM_THREADS:'1', OPENBLAS_NUM_THREADS:'1', MKL_NUM_THREADS:'1'};
const python=join(runtime,'python',win?'python.exe':'bin/python3');
const java=join(runtime,'java','bin',win?'java.exe':'java');
const bridge=join(runtime,'llama',win?'rever-llama.dll':'rever-llama.dylib');
const weights=join(runtime,'models','qwen');
const verified=join(runtime,'models','wordnet-index');
const harper=join(runtime,'harper');
const languageTool=join(runtime,'LanguageTool-6.6');
let diagnosticStep='package';

async function audit(files, hash) {
  for (const [relative, expected] of Object.entries(files)) {
    const path=join(root,relative);
    const file=await stat(path).catch(error=>{
      if(error.code==='ENOENT')throw Error('Asset missing: '+relative);
      throw error;
    });
    if (!file.isFile() || file.size !== expected.size) throw Error('Asset is incomplete: '+relative);
    if (hash) {
      const sha=createHash('sha256');
      for await (const buffer of createReadStream(path)) sha.update(buffer);
      if (sha.digest('hex') !== expected.sha256) throw Error('Asset checksum mismatch: '+relative);
    }
  }
}
function start(script,cwd,extra,args=[]) {
  const child=spawn(process.execPath,['--max-old-space-size=1536',script,...args],
    {cwd, env:{...env,...extra}, stdio:['pipe','pipe',diagnostics?'pipe':'inherit'], windowsHide:true});
  children.push(child);
  if(diagnostics && child.stderr){
    createInterface({input:child.stderr}).on('line',line=>{
      if(line.startsWith('REVER_PROFILE ')){
        try{
          const data=JSON.parse(line.slice(14));
          if(Object.values(data).every(value=>typeof value==='number'||/^[a-z_/]+$/u.test(value)))report.native.push(data);
        }catch{}
      }else if(/^(?:native-init |load_tensors: .*offloaded |load_tensors: .*buffer size|llama_model_load_from_file_impl: using device |llama_context: flash_attn)/u.test(line)){
        report.native.push(line);
      }
    });
  }
  child.stdin.on('error',()=>{});
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Local startup timed out: '+script)),25000);
    const failed=error=>{clearTimeout(timer);reject(error)};
    child.once('error',failed);
    child.once('exit',code=>{
      failed(Error('Local process stopped: '+script+' ('+code+')'));
      if(!stopping){console.error('Local process exited unexpectedly: '+script);process.exitCode=1;stop();}
    });
    createInterface({input:child.stdout}).on('line',line=>{
      const url=line.match(/http:\/\/127\.0\.0\.1:\d+/u)?.[0];
      if(url){clearTimeout(timer);resolve(url);}
    });
  });
}
async function request(origin,path,body,timeout=90000) {
  const resp=await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(timeout),
    ...(body&&{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})});
  if(!resp.ok)throw Error(path+' returned HTTP '+resp.status);
  return resp.json();
}
async function runDiagnostic(product) {
  const cases=[
    ['dictionary','/v1/dictionary',{text:'our'},out=>out.grammar?.length||Object.keys(out.grammar??{}).length],
    ['Hard palindrome proof','/v1/verify',{text:'Never odd or even.',constraints:{palindrome:true}},
      out=>out.document?.state==='pass'],
    ['Checker','/v1/evaluate',{profile:'checker',text:'She are ready.',constraints:{}},
      out=>out.state==='findings' && ['Harper','spaCy','LanguageTool'].every(provider=>
        out.diagnostics?.runs?.some(row=>row.source===provider&&['findings','no-issue'].includes(row.status)))],
    ['Best','/v1/recommend',{studio:'best',mode:'guided',text:'At dawn the puddles were frozen. The air was still ◇.',trace:true},
      out=>out.candidates?.length && out.routing?.calls?.some(x=>x.runtime===llm&&x.status==='ok')],
    ['WordNet meaning','/v1/recommend',{studio:'words',mode:'hybrid',meaning:'a tool used to see far away',text:''},
      out=>out.routing?.calls?.some(x=>x.channel==='combined'&&x.status==='ok')],
    ['T5 span','/v1/recommend',{studio:'creative',mode:'span',text:'The wind blew ◇ through the open window.',trace:true},
      out=>out.routing?.calls?.some(x=>x.model==='Xenova/t5-small'&&x.status==='ok')],
    ['DeBERTa relation','/v1/compare',{premise:'The library closes before sunset.',hypothesis:'The library is closed after sunset.'},
      out=>['evidence','ambiguous'].includes(out.state)&&out.model?.status==='ready'],
    ['Acrostic','/v1/recommend',{studio:'acrostic',mode:'hybrid',text:'A quiet morning at a railway platform.',
      constraints:{acrostic:'SUN',lineCount:3,requiredWords:['train']}},
      out=>out.candidates?.length && out.candidates.every(row=>row.proof?.state==='pass')]
  ];
  for (const [name,path,data,check] of cases) {
    const start=performance.now();
    try {
      const response=await request(product,path,data);
      report.checks.push({name,pass:Boolean(check(response)),state:response.state,
        ms:Math.round(performance.now()-start), candidates:response.candidates?.length,
        calls:response.routing?.calls?.map(({model,runtime,op,status,elapsedMs,resultCache})=>({model,runtime,op,status,elapsedMs,resultCache})),
        providers:response.diagnostics?.runs?.map(({source,status})=>({source,status}))});
    } catch(error) {
      report.checks.push({name,pass:false,ms:Math.round(performance.now()-start),error:error.message});
    }
  }
}
try {
  if (packageManifest.architecture !== architecture) throw Error('Package architecture does not match this host');
  const fullCheck=diagnostics||options.has('--verify');
  if(fullCheck)console.error('Checking '+Object.keys(packageManifest.files).length+' package files (SHA-256)…');
  await audit(packageManifest.files,fullCheck);
  if(diagnostics&&win){
    const powershell=join(process.env.SystemRoot??'C:/Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
    const program=await readFile(new URL('./report-hardware.ps1',import.meta.url),'utf8');
    const info=spawnSync(powershell,['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(program,'utf16le').toString('base64')],
      {env,windowsHide:true,encoding:'utf8',timeout:8000});
    try{if(info.status===0)report.windows=JSON.parse(info.stdout)}catch{}
  }
  if (options.has('--verify')&&!diagnostics) {
    console.log('All package files passed SHA-256 verification.');
  } else {
    diagnosticStep='runtime';
    if(win){
      const prereq=spawnSync(python,['-c','import ctypes; ctypes.WinDLL("msvcp140_1.dll"); import onnxruntime'],
        {env,windowsHide:true,encoding:'utf8',timeout:35000});
      if(prereq.status!==0){
        throw Error('Windows needs the Microsoft Visual C++ v14 x64 runtime for ONNX. Install or repair VC_redist.x64.exe, then reopen Rêver. https://aka.ms/vc14/vc_redist.x64.exe');
      }
      report.vcRuntime='msvcp140_1.dll and ONNX import passed';
    }
    const versionArgs=[['Python',python,['-c',[
      'from importlib.util import find_spec','import sys','assert all(find_spec(p) is not None for p in ("numpy","onnxruntime","spacy","en_core_web_sm"))',
      'print(sys.version.split()[0])'].join('; ')]],
      ['Java',java,['-version']]];
    for (const [name,binary,args] of versionArgs) {
      const check=spawnSync(binary,args,{env,windowsHide:true,encoding:'utf8',timeout:35000});
      if(check.status!==0)throw Error(name+' could not start. '+(check.stderr||check.error?.code||'Exit '+check.status).split('\n').at(0));
      report[name]=((check.stdout||check.stderr).split('\n')[0]).trim();
    }
    const modelDir=revision=>join(runtime,'models',revision);
    diagnosticStep='language engine';
    const engine=await start('intelligence/server.mjs',frozen,{
      LI_PORT:'0', LI_SUPERVISED:'1', LI_RUNTIME:llm, LI_MODEL_DIR:weights,
      ...(llm==='llama.cpp'&&{LI_LLAMA_BRIDGE:bridge,LI_GGUF_QUANT:runtimePolicy.quant,
        ...(runtimePolicy.optimization&&{LI_GGUF_EXPERIMENT:runtimePolicy.optimization}),
        ...(diagnostics&&{LI_PROFILE_TIMING:'1'})}),
      LI_PROFILE:'standard', LI_PYTHON:python, LI_PARSER:python, LI_ORT_PYTHON:python, LI_JAVA:java, LI_LT_HOME:languageTool,
      LI_HARPER:harper, LI_MEANING_INDEX:verified,
      LI_MASK_DIR:modelDir('bb432e3f5502192ed482fae6a2bb0124ef61c51d'),
      LI_SPAN_DIR:modelDir('4e0d91096b13cb313b43a14f35fdbb311a6d9728'),
      LI_RELATION_DIR:modelDir('6bc2a55c7c0f7e2bc68de60bb248e523e2612abb'),
      LI_SEMANTIC_DIR:modelDir('751bff37182d3f1213fa05d7196b954e230abad9')
    });
    const capabilities=await request(engine,'/v1/capabilities',null,6000);
    const enabled=(key)=>capabilities[key]?.status==='cold';
    if(!matchesRelease(languageLock,capabilities) || capabilities.runtimeBuild !== receipt.runtimeBuild || capabilities.model?.runtime!==llm ||
        capabilities.model.revision!==lock.revision ||
        (llm==='llama.cpp'&&capabilities.model.sha256!==lock.sha256) ||
        (packageManifest.runtimeBuild&&capabilities.runtimeBuild!==packageManifest.runtimeBuild) || !['model','masked','spanModel','relation','meaning'].every(enabled) ||
        !['harper','parser','languageTool'].every(key=>capabilities.providers?.[key])) {
      throw Error('A required local language capability is missing.');
    }
    report.capabilities=Object.fromEntries(['model','masked','spanModel','relation','meaning','providers'].map(key=>[key,capabilities[key]]));
    diagnosticStep='product host';
    const product=await start('scripts/serve-prototype.mjs',root,{
      REVER_SUPERVISED:'1',REVER_LANGUAGE_SERVICE:engine,REVER_PORT:'0',REVER_HARPER:'',REVER_PERSONAL_DIRECTORY:join(state,'personal')
    },['--literary-universe']);
    const integrated=await request(product,'/api/universe-tools',null,6000);
    if(!integrated.languageWorkbench)throw Error('Product did not connect to the frozen workbench');
    report.startupMs=Math.round(performance.now()-started);
    const address=product+'/universe/';
    if (!diagnostics) {
      console.log('RÊVER · 格外');
      const summary={
        build:packageManifest.build,ui:packageManifest.productUi,architecture,runtime:packageManifest.runtimePolicy?.llm??'llama.cpp',
        manifestSHA256:createHash('sha256').update(packageManifestBytes).digest('hex'),
        productPort:Number(new URL(product).port),launchMs:report.startupMs,recordedAt:new Date().toISOString()
      };
      const current=join(state,'startup.json');
      const pending=current+'.'+process.pid+'.tmp';
      try{
        await writeFile(pending,JSON.stringify(summary)+'\n',{mode:0o600,flag:'wx'});
        await rename(pending,current);
      }catch(error){
        console.warn('Startup diagnostics could not be saved: '+error.code);
      }finally{
        await unlink(pending).catch(()=>{});
      }
    }
    console.log(JSON.stringify({product:address,engine,launchMs:report.startupMs,runtime:llm}));
    if(diagnostics){
      diagnosticStep='smoke checks';
      await runDiagnostic(product);
      const current=await request(engine,'/v1/capabilities',null,6000);
      report.loadedProviders=Object.fromEntries(['model','masked','spanModel','relation','meaning','checkerLifecycle'].map(key=>[key,current[key]]));
      report.memory={...Object.fromEntries(['model','masked','spanModel','relation','meaning'].map(key=>[key,current[key]?.peakMiB]))};
      report.pass=report.checks.every(row=>row.pass);
      if(!report.pass)process.exitCode=1;
      stop();
    }else if(!options.has('--no-browser')){
      const command=win?'rundll32.exe':'/usr/bin/open';
      const args=win?['url.dll,FileProtocolHandler',address]:[address];
      const browser=spawn(command,args,{stdio:'ignore',windowsHide:true});
      browser.on('error',()=>console.log('Open this address in your browser: '+address));
      browser.unref();
    }
  }
} catch(error) {
  report.failure={step:diagnosticStep,message:error.message.replaceAll(root,'[package]/').replaceAll(state,'[state]')};
  console.error(error.message);
  process.exitCode=1;
  stop();
} finally {
  if(diagnostics||report.failure){
    await writeFile(reportPath,JSON.stringify(report,null,2)+'\n',{mode:0o600});
    console.log('Diagnostics: '+await realpath(reportPath));
  }
}
