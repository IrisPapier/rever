// SPDX-License-Identifier: AGPL-3.0-only
import {win32} from 'node:path';
import {stat} from 'node:fs/promises';

export async function findInstalledChrome(env, isFile=async file=>(await stat(file).catch(()=>null))?.isFile()) {
  const directories=[env.LOCALAPPDATA,env.ProgramFiles,env['ProgramFiles(x86)']];
  for(const directory of directories) {
    if(typeof directory!=='string' || !win32.isAbsolute(directory)) continue;
    const browser=win32.join(directory,'Google','Chrome','Application','chrome.exe');
    if(await isFile(browser)) return browser;
  }
  return null;
}
