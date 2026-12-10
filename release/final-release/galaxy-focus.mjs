// SPDX-License-Identifier: AGPL-3.0-only
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

export function updateGalaxyFocus(source){
  function replace(pattern,newText){
    if([...source.matchAll(pattern)].length!==1)throw Error('Unexpected galaxy focus call site: '+pattern);
    source=source.replace(pattern,match=>{
      if(!newText)return '';
      const indent=/^[ \t]*/u.exec(match)[0];
      return newText.split('\n').map(line=>indent+line).join('\n');
    });
  }
  replace(/^[ \t]*function arrive\(id, \{\s*focus = true\s*\} = \{\}\) \{/gm,
    `function focusActiveDestination() {
  const destination = destinations.querySelector('[aria-current="location"]');
  if (destination) destination.focus({preventScroll: true});
}
function arrive(id) {
  const focused = document.activeElement;
  const returnToNavigation = focused === $('skip') || focused === $('explore') || Boolean(focused && focused.closest('#labels'));`);
  replace(/^[ \t]*if \(focus && \(changed \|\| wasTravelling\)\)\s*\$\('heading'\)\.focus\(\{\s*preventScroll: true\s*\}\);/gm,
    'if (returnToNavigation) focusActiveDestination();');
  replace(/^[ \t]*\$\('heading'\)\.focus\(\{\s*preventScroll: true\s*\}\);\n(?=[ \t]*\}\n+[ \t]*async function loadScene)/gm,'');
  replace(/^[ \t]*if \(!document\.querySelector\('dialog\[open\]'\)\)\s*\$\('heading'\)\.focus\(\{\s*preventScroll: true\s*\}\);/gm,
    "if (restore && !document.querySelector('dialog[open]')) focusActiveDestination();");
  if(/\$\('heading'\)\.focus\(/u.test(source))throw Error('Unexpected remaining galaxy heading focus');
  return source;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [input,output=input]=process.argv.slice(2);
  await writeFile(output,updateGalaxyFocus(await readFile(input,'utf8')));
}
