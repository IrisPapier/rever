// SPDX-License-Identifier: AGPL-3.0-only
import {palindromeDraftPrefix,personalKey,personalStorageKey} from './personal-keys.mjs';
import {rebasePersonalStorage} from './library.mjs';

const path = new URL('../api/personal-state',import.meta.url);
const fallback = {
  getItem:key => localStorage.getItem(key),
  setItem:(key,value) => localStorage.setItem(key,value),
  keys:() => Object.keys(localStorage),
  confirm:async () => true,
  refresh:async () => {}
};

async function call(ops,keepalive=false) {
  const body = ops ? JSON.stringify({ops}) : null;
  return fetch(path,{
    method:ops?'POST':'GET',
    headers:{'X-Rever-Local-Data':'v1',...(body && {'Content-Type':'application/json'})},
    ...(body && {body,keepalive:keepalive && body.length < 12_000}),
    signal:AbortSignal.timeout(2000)
  });
}

export async function openPersonalStorage() {
  let first;
  try {
    const res = await call();
    if (res.status === 404) return fallback;
    if (!res.ok) throw Error('Local storage unavailable');
    first = await res.json();
    if (first.version !== 1) throw Error('Unsupported personal storage');
  } catch {
    return {...fallback,confirm:async () => false};
  }
  let values = first.values, revision = first.revision, write, timer;
  const pending = new Map();
  const confirmed = () => pending.size === 0;
  const notify = () => window.dispatchEvent(new Event('rever-personal-storage'));
  const current = key => pending.get(key)?.after ?? values[key] ?? null;

  function accept(snapshot) {
    if (snapshot.revision < revision) return;
    const shouldNotify = values[personalStorageKey] !== snapshot.values[personalStorageKey];
    values = snapshot.values;
    revision = snapshot.revision;
    if (shouldNotify) queueMicrotask(notify);
  }

  async function flush(keepalive=false) {
    clearTimeout(timer);
    if (write) return write;
    write = (async () => {
      try {
        for (let attempt=0; pending.size && attempt<8; attempt++) {
          // Bound each batch. A large library should still sync by running multiple writes.
          const batch = [...pending].slice(0,250).map(([key,item]) => ({key,...item}));
          const response = await call(batch,keepalive);
          if (!response.ok && response.status !== 409) break;
          const snapshot = await response.json();
          for (const op of batch) {
            const queued = pending.get(op.key);
            if (!queued) continue;
            if (response.ok && queued.after === op.after) {
              pending.delete(op.key);
              continue;
            }
            const remote = snapshot.values[op.key] ?? null;
            if (response.status === 409 && queued.before !== remote && queued.after !== remote &&
                op.key.startsWith(palindromeDraftPrefix) && op.key !== palindromeDraftPrefix+'words' && remote) {
              const copy = JSON.parse(remote);
              if (typeof copy?.text === 'string') {
                copy.id = crypto.randomUUID();
                copy.title = (copy.title || '').slice(0,70);
                copy.forkedFrom ??= op.key.slice(palindromeDraftPrefix.length);
                pending.set(palindromeDraftPrefix+copy.id,{before:null,after:JSON.stringify(copy)});
              }
            }
            pending.set(op.key,{before:remote,
              after:response.ok ? queued.after : rebasePersonalStorage(op.key,queued.before,queued.after,remote)});
          }
          accept(snapshot);
        }
      } catch {
        // Leave unconfirmed writes queued. The browser copy is available for backup.
      }
      return confirmed();
    })().finally(() => {
      write = null;
      window.dispatchEvent(new CustomEvent('rever-personal-storage-sync',{detail:confirmed()}));
    });
    return write;
  }

  function setItem(key,after) {
    if (!personalKey(key)) return;
    if (current(key) === after) return;
    pending.set(key,{before:pending.get(key)?.before ?? values[key] ?? null,after});
    try {fallback.setItem(key,after);} catch {}
    clearTimeout(timer);
    timer = setTimeout(() => {flush();},180);
  }

  // The origin used by the prior Full Edition is retained by its launcher.
  // Adopt existing local records only where the host has no corresponding record.
  try {
    for (const key of fallback.keys().filter(personalKey)) {
      if (values[key] == null) {
        const old = fallback.getItem(key);
        if (old !== null) setItem(key,old);
      }
    }
    if (pending.size) await flush();
  } catch {}
  window.addEventListener('pagehide',() => {flush(true);});
  async function refresh() {
    try {
      if (pending.size && !await flush()) return;
      const response = await call();
      if (response.ok && !pending.size) accept(await response.json());
    } catch {}
  }
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) flush(true);
    else refresh();
  });
  return {getItem:current,setItem,keys:()=>[...new Set([...Object.keys(values),...pending.keys()])],
    confirm:flush,refresh,hosted:true,synced:confirmed};
}
