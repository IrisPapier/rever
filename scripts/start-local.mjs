// SPDX-License-Identifier: AGPL-3.0-only
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {matchesRelease} from '../integration/release-profile.mjs';

const root = new URL('../', import.meta.url);
const lock = JSON.parse(await readFile(new URL('integration/language-lock.json', root), 'utf8'));
const env = Object.fromEntries(Object.entries(process.env)
  .filter(([key]) => !/^(?:LI_|REVER_|NODE_OPTIONS$|NODE_PATH$)/iu.test(key)));
const children = [];
const shutdown = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => shutdown.abort());
}

async function start(directory, args, settings) {
  const child = spawn(process.execPath, args, {
    cwd: fileURLToPath(new URL(directory, root)),
    env: {...env, ...settings},
    stdio: ['pipe', 'pipe', 'inherit']
  });
  const done = once(child, 'exit');
  child.stdin.on('error', () => {});
  children.push({child, done});
  const signal = AbortSignal.any([shutdown.signal, AbortSignal.timeout(30000)]);
  const lines = createInterface({input: child.stdout, signal});
  try {
    for await (const line of lines) {
      const address = line.match(/http:\/\/127\.0\.0\.1:\d+/u)?.[0];
      if (address) return address;
    }
    signal.throwIfAborted();
    throw new Error(args.at(-1) + ' did not report a loopback address');
  } finally {
    lines.close();
    child.stdout.resume();
  }
}

try {
  const absent = fileURLToPath(new URL('.local/disabled-provider', root));
  const language = await start('frozen-engine/', ['intelligence/server.mjs'], {
    LI_PORT: '0', LI_SUPERVISED: '1', LI_DISABLE_MODEL: '1', LI_RUNTIME: lock.modelRuntime,
    LI_PYTHON: absent, LI_PARSER: absent, LI_ORT_PYTHON: absent,
    LI_HARPER: '', LI_MEANING_INDEX: absent, LI_LT_PORT: '', LI_PARSER_PREWARM: '0'
  });
  const capabilities = await fetch(language + '/v1/capabilities', {signal: AbortSignal.timeout(10000)});
  const details = await capabilities.json();
  if (!capabilities.ok || !matchesRelease(lock, details) || details.model.status !== 'disabled') {
    throw new Error('The language service did not match the deterministic release profile');
  }
  const product = await start('./', ['scripts/serve-prototype.mjs', '--literary-universe'], {
    REVER_LANGUAGE_SERVICE: language, REVER_SUPERVISED: '1', REVER_HARPER: ''
  });
  console.log(product + '/universe/');
  const stop = new Promise(resolve => {
    if (shutdown.signal.aborted) resolve();
    else shutdown.signal.addEventListener('abort', resolve, {once: true});
  });
  const exited = await Promise.race([stop, ...children.map(({done}) => done)]);
  if (exited && !shutdown.signal.aborted) throw new Error('A local RÊVER service exited');
} catch (error) {
  if (!shutdown.signal.aborted) {
    console.error(error.message);
    process.exitCode = 1;
  }
} finally {
  for (const {child} of children) child.stdin.end();
  await Promise.allSettled(children.map(async ({child, done}) => {
    const timeout = setTimeout(() => child.kill(), 5000);
    try {
      await done;
    } finally {
      clearTimeout(timeout);
    }
  }));
}
