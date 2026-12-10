// SPDX-License-Identifier: AGPL-3.0-only
// Request the data alongside the kernel on the first Worker load. ESM loads it once.
import '../data/mirror-notebook/lexicon.mjs';
import { createMirror } from './palindrome-notebook-release.mjs';
let frames;
self.onmessage = ({ data: { id, task, query, index, source } }) => {
    try {
        let result;
        if (task === 'pin') {
            if ((frames === null || frames === void 0 ? void 0 : frames.id) !== source)
                throw Error('Stale frame');
            result = frames.notebook.choose('pin', index, frames.result.revision);
            frames = null;
        }
        else {
            const notebook = createMirror(query);
            result = task === 'frames' ? notebook.frames() : notebook.view();
            if (task === 'frames')
                frames = { id, notebook, result };
        }
        self.postMessage({ id, result });
    }
    catch {
        self.postMessage({ id, failed: true });
    }
};
