// SPDX-License-Identifier: AGPL-3.0-only
import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,rename,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {personalKey} from './personal-keys.mjs';

export const personalLimit = 16 * 1024 * 1024;
const empty = () => ({version:1,revision:0,values:{}});

function parse(bytes) {
  const state = JSON.parse(bytes);
  if (state?.version !== 1 || !Number.isSafeInteger(state.revision) || state.revision < 0 ||
      !state.values || Array.isArray(state.values) || typeof state.values !== 'object' ||
      !Object.entries(state.values).every(([key,value]) => personalKey(key) && typeof value === 'string')) {
    throw Error('Invalid personal data');
  }
  return state;
}

export function createPersonalStore(directory) {
  const current = join(directory,'personal-state.json');
  const previous = join(directory,'personal-state.previous.json');
  let tail = Promise.resolve();
  const serial = action => {
    const done = tail.then(action);
    tail = done.catch(() => {});
    return done;
  };

  async function read() {
    try {
      const bytes = await readFile(current);
      return {state:parse(bytes),bytes};
    } catch (error) {
      try {
        const prior = await readFile(previous);
        return {state:parse(prior),recovered:true};
      } catch (priorError) {
        if (error.code === 'ENOENT' && priorError.code === 'ENOENT') return {state:empty()};
        // Preserve an unreadable store until it can be inspected or restored.
        throw Error('Personal data needs recovery');
      }
    }
  }

  async function write(file, bytes) {
    const temp = join(directory,`.personal-${randomUUID()}.tmp`);
    try {
      const handle = await open(temp,'wx',0o600);
      try {
        await handle.writeFile(bytes);
        await handle.sync();
      } finally {
        await handle.close();
      }
      await rename(temp,file);
    } finally {
      await unlink(temp).catch(() => {});
    }
  }

  return {
    get:() => serial(async () => {
      const {state,recovered} = await read();
      return {...state,...(recovered && {recovered:true})};
    }),
    update(ops) {
      if (!Array.isArray(ops) || !ops.length || ops.length > 1000 ||
          new Set(ops.map(op=>op?.key)).size !== ops.length ||
          !ops.every(op => personalKey(op?.key) && typeof op.after === 'string' &&
            (op.before === null || typeof op.before === 'string'))) return Promise.resolve({status:400});
      return serial(async () => {
        const {state,bytes,recovered} = await read();
        if (ops.some(op => (state.values[op.key] ?? null) !== op.before)) return {status:409,state};
        const next = {version:1,revision:state.revision+1,values:{...state.values}};
        for (const op of ops) next.values[op.key] = op.after;
        const serialized = JSON.stringify(next);
        if (Buffer.byteLength(serialized) > personalLimit) return {status:413};
        await mkdir(directory,{recursive:true,mode:0o700});
        if (recovered) {
          // Keep the unreadable data for recovery before installing the new snapshot.
          await rename(current,join(directory,`personal-state.damaged-${randomUUID()}.json`)).catch(error => {
            if (error.code !== 'ENOENT') throw error;
          });
        }
        if (bytes) await write(previous,bytes);
        await write(current,serialized);
        return {status:200,state:next};
      });
    }
  };
}
