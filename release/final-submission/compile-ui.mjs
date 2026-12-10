// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {updateGalaxyFocus} from '../final-release/galaxy-focus.mjs';
const [platform,root,compiler]=process.argv.slice(2);
const ts=platform==='Windows'?createRequire(import.meta.url)(resolve(compiler)):null;
if(ts)assert.equal(ts.version,'6.0.3');
for(const file of ['app/palindrome-studio.mjs','universe/app.mjs','universe/copy.mjs']){
  const path=join(root,file);
  let source=await readFile(path,'utf8');
  if(ts){
    source=source.replaceAll(".replaceAll('’',",".replace(/’/g,");
    if(file==='app/palindrome-studio.mjs')source=source.replaceAll(".replaceAll(gap, '')",".split(gap).join('')")
      .replaceAll(".replaceAll(gap, ' ')",".split(gap).join(' ')");
    if(file==='universe/app.mjs'){
      const syntax=ts.createSourceFile('app.js',source,ts.ScriptTarget.Latest,true);
      const end=syntax.statements.filter(s=>ts.isImportDeclaration(s)).at(-1).end;
      source=source.slice(0,end)+'\nexport async function start() {\n'+source.slice(end)+'\n}\n';
      const helpers=`const readMedia = query => typeof matchMedia === 'function' ? matchMedia(query) : {matches: false};
function watchMedia(query, listener) {
  if (typeof query.addEventListener === 'function') query.addEventListener('change', listener);
  else if (typeof query.addListener === 'function') query.addListener(listener);
}`;
      source=source.replace(/(?=const motion =)/u,helpers+'\n')
        .replaceAll("desktopFlightPointer.addEventListener('change', ",'watchMedia(desktopFlightPointer, ')
        .replaceAll("motion.addEventListener('change', ",'watchMedia(motion, ')
        .replace(/(?<=const (?:motion|desktopFlightPointer) = )matchMedia\(/gu,'readMedia(')
        .replace("if (listOnly || loading || engine) return;",
          "if (listOnly || loading || engine || typeof ResizeObserver !== 'function') return;");
    }
    const out=ts.transpileModule(source,{fileName:file,reportDiagnostics:true,compilerOptions:{
      allowJs:true,target:ts.ScriptTarget.ES2019,module:ts.ModuleKind.ESNext,
      verbatimModuleSyntax:true,newLine:ts.NewLineKind.LineFeed}});
    assert.deepEqual(out.diagnostics,[],file);
    source=out.outputText;
  }
  if(file==='universe/app.mjs')source=updateGalaxyFocus(source);
  await writeFile(path,source);
}
