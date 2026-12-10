// SPDX-License-Identifier: AGPL-3.0-only
let worker, nextId = 0, modulePromise;
const waiting = new Map();
function send(task, params) {
    if (!worker) {
        worker = new Worker(new URL('./palindrome-notebook-worker.mjs', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data: { id, result, failed } }) => {
            const entry = waiting.get(id);
            if (!entry)
                return;
            waiting.delete(id);
            if (failed)
                entry.reject(Error('Mirror search failed'));
            else
                entry.resolve({ id, result });
        };
        worker.onerror = () => {
            for (const entry of waiting.values())
                entry.reject(Error('Mirror search unavailable'));
            waiting.clear();
            worker.terminate();
            worker = null;
        };
    }
    const id = ++nextId;
    return new Promise((resolve, reject) => {
        waiting.set(id, { resolve, reject });
        worker.postMessage({ id, task, ...params });
    });
}
export const mirrorNotebook = {
    async solve(query) { return (await send('solve', { query })).result; },
    async frames(query) {
        const { id, result } = await send('frames', { query });
        return { ...result, pin: async (index) => (await send('pin', { index, source: id })).result };
    },
    async apply(text, row) {
        modulePromise !== null && modulePromise !== void 0 ? modulePromise : (modulePromise = import('./palindrome-notebook-release.mjs'));
        const { applyPalindrome } = await modulePromise;
        return applyPalindrome(text, row);
    }
};
