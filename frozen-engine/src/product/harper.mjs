// SPDX-License-Identifier: AGPL-3.0-only
// Optional npm install in node_modules, or an isolated prefix selected at launch.
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

export async function openHarper(prefix,{reportSetupError=false}={}) {
  try {
    const paths=prefix ? ['index.js','binaryInlined.js'].map(file=>
      pathToFileURL(resolve(prefix,'node_modules/harper.js/dist',file))) :
      ['harper.js','harper.js/binaryInlined'];
    const [{LocalLinter},{binaryInlined}]=await Promise.all(paths.map(path=>import(path)));
    const linter=new LocalLinter({binary:binaryInlined});
    await linter.setup();
    return async text=>{
      const lints=await linter.lint(text,{language:'plaintext'});
      try {
        return lints.map(lint=>{
          const span=lint.span();
          const suggestions=lint.suggestions();
          try {
            return {kind:lint.lint_kind(),message:lint.message(),start:span.start,end:span.end,
              source:lint.get_problem_text(),suggestions:suggestions.map(s=>s.get_replacement_text())};
          } finally {
            span.free();
            for (const suggestion of suggestions) suggestion.free();
          }
        });
      } finally {
        for (const lint of lints) lint.free();
      }
    };
  } catch (error) {
    if (prefix) console.warn('Harper initialization:',String(error));
    if(reportSetupError && error.code!=='ERR_MODULE_NOT_FOUND') return async()=>{throw error;};
    return null;
  }
}
