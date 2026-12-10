// SPDX-License-Identifier: AGPL-3.0-only
import {readRecords, vocabulary} from '../data/mirror-notebook/lexicon.mjs';
function bridge(words) {
    const flip = s => [...s].reverse().join('');
    const letters = s => s.toLowerCase().replace(/[^a-z]/g, '');
    const seq = s => { var _a; return (_a = s.toLowerCase().match(/[a-z]+(?:['’-][a-z]+)*/g)) !== null && _a !== void 0 ? _a : []; };
    const parts = s => s.toLowerCase().split(/[,\s]+/).filter(Boolean);
    const rank = new Map(words.map((w, i) => [w, i]));
    const dirs = [words, words.map(flip)].map(xs => xs.slice().sort());
    const lower = (xs, k) => { let a = 0, b = xs.length; while (a < b) {
        const m = (a + b) >> 1;
        if (xs[m] < k)
            a = m + 1;
        else
            b = m;
    } return a; };
    const cache = new Map();
    function matches(r, side) {
        if (!r)
            return words;
        const key = side + r;
        if (cache.has(key))
            return cache.get(key);
        const dir = dirs[side], values = [];
        for (let k = 1; k < r.length; k++) {
            const v = side ? flip(r.slice(0, k)) : r.slice(0, k);
            if (rank.has(v))
                values.push(v);
        }
        for (let at = lower(dir, r); at < dir.length && dir[at].startsWith(r); at++)
            values.push(side ? flip(dir[at]) : dir[at]);
        values.sort((a, b) => rank.get(a) - rank.get(b));
        if (cache.size >= 192)
            cache.delete(cache.keys().next().value);
        cache.set(key, values);
        return values;
    }
    function residual(a, b) {
        const x = letters(a), y = flip(letters(b));
        let i = 0;
        while (i < x.length && x[i] === y[i])
            i++;
        if (i < Math.min(x.length, y.length))
            return { conflict: i + 1 };
        return { r: x.slice(i) || y.slice(i), side: +(x.length > y.length), matched: i };
    }
    function solve(q) {
        const { left, right } = q;
        if ([left, right].some(s => s.length > 360 || /[^\x00-\x7F]/u.test(s.replace(/[\p{P}\p{Z}\p{S}]/gu, '')) || /[0-9◇]/.test(s)))
            return { error: 'Use English words on each side. The space between the boxes is your gap.' };
        const required = [...new Set(parts(q.need))], ban = new Set(parts(q.ban)), exclude = letters(q.avoid);
        if (!/^[A-Za-z\s,]*$/.test(q.avoid) || [...required, ...ban].some(w => !/^[a-z]+$/.test(w)))
            return { error: 'Use English words separated by spaces or commas. Enter single letters under Avoid letters.' };
        const spell = new Map(q.need.split(/[,\s]+/).filter(Boolean).map(w => [w.toLowerCase(), w]));
        const accept = w => rank.has(w) || spell.has(w);
        const allow = w => !ban.has(w) && ![...letters(w)].some(c => exclude.includes(c));
        const base = seq(left + ' ' + right);
        if (!Number.isSafeInteger(q.max) || q.max < 1 || q.max > 48)
            return { error: 'Choose a maximum of 1 to 48 words.' };
        if (![...base, ...required].every(allow))
            return { error: 'A fixed or required word conflicts with an exclusion.' };
        const remaining = required.filter(w => !base.includes(w));
        const slots = q.max - base.length;
        if (slots < remaining.length)
            return { error: 'The word limit cannot fit your fixed and required words.' };
        const initial = residual(left, right);
        if (initial.conflict)
            return { error: 'Fixed ends disagree at letter pair ' + initial.conflict + '. Edit a fixed end to continue.' };
        const side = initial.r ? initial.side : Number(q.side === 'right');
        function attach(a, b, w, s) {
            var _a;
            w = w === 'i' ? 'I' : (_a = spell.get(w)) !== null && _a !== void 0 ? _a : w;
            return s ? [a, w + (b && !/^\s/.test(b) ? ' ' : '') + b] : [a + (a && !/\s$/.test(a) ? ' ' : '') + w, b];
        }
        const join = (a, b) => a + (a && b && !/\s$/.test(a) && !/^\s/.test(b) ? ' ' : '') + b;
        function proof(value) {
            const chars = letters(value), tokens = seq(value);
            return Boolean(chars) && chars === flip(chars) && tokens.length <= q.max && tokens.every(allow) && required.every(w => tokens.includes(w)) && value.startsWith(left) && value.endsWith(right);
        }
        const existing = join(left, right), closed = proof(existing) ? existing : null;
        let visits = 0;
        const advance = (r, s, w) => {
            const t = s ? flip(w) : w;
            if (!(r.startsWith(t) || t.startsWith(r)))
                return null;
            return t.length > r.length ? [t.slice(r.length), 1 - s] : [r.slice(t.length), s];
        };
        function finish(a, b, r, s, need, n, depth, stop) {
            if (!need.length && r === flip(r) && proof(join(a, b)))
                return join(a, b);
            if (!n || !depth || n < need.length || visits >= stop)
                return null;
            const dirs = r ? [s] : [0, 1];
            for (const dir of dirs) {
                const choices = matches(r, dir);
                const plan = need.concat(choices.slice(0, 36));
                const next = [];
                for (const w of plan) {
                    if (!allow(w) || !accept(w))
                        continue;
                    const state = advance(r, dir, w);
                    if (!state)
                        continue;
                    const todo = need.filter(x => x !== w);
                    if (todo.length >= n)
                        continue;
                    const [u, v] = attach(a, b, w, dir);
                    if (!todo.length && state[0] === flip(state[0]) && proof(join(u, v)))
                        return join(u, v);
                    next.push([u, v, ...state, todo]);
                }
                for (const item of next) {
                    if (++visits > stop)
                        return null;
                    const v = finish(...item, n - 1, depth - 1, stop);
                    if (v)
                        return v;
                }
            }
            return null;
        }
        const closeOnly = q.scope === 'close' || slots === 1;
        const items = [], filter = q.filter.trim().toLowerCase();
        if (slots) {
            const options = matches(initial.r, side);
            const choices = new Set([...remaining, ...options]);
            for (const word of choices) {
                if (!accept(word) || !word.includes(filter) || !allow(word))
                    continue;
                const state = advance(initial.r, side, word);
                if (!state)
                    continue;
                const todo = remaining.filter(w => w !== word);
                if (todo.length >= slots)
                    continue;
                const [a, b] = attach(left, right, word, side);
                const direct = proof(join(a, b));
                if (closeOnly && !direct)
                    continue;
                const complete = direct ? join(a, b) : finish(a, b, ...state, todo, slots - 1, 3, visits + 72);
                items.push({ word, left: a, right: b, complete, direct, supplied: !rank.has(word) });
                if (!closeOnly && items.length >= 48)
                    break;
            }
        }
        items.sort((a, b) => Number(b.direct) - Number(a.direct) || Number(!!b.complete) - Number(!!a.complete));
        return { items, closeOnly, closed, side, remaining, matched: initial.matched, pending: side ? flip(initial.r) : initial.r, visits };
    }
    return solve;
}
function makeFrameSearch() {
    const process = { env: { LI_READING: "plain" } };
    const rev = s => [...s].reverse().join('');
    const closed = s => s === rev(s);
    const small = {
        D: 'a an the my our your his her their each every this that no one',
        M: 'the some any these my our your all their no many more two',
        P: 'in on at by with for of from to as into over after before under near',
        I: 'i we you they', H: 'he she it', O: 'me him her you us it them',
        B: 'is was', R: 'are were', A: 'may will can must should could did would',
        J: 'and or but', W: 'why how when where', E: 'now again here there never ever always still just once'
    };
    const forms = [
        'F? L', 'F? N', 'N? N', 'N? L', 'L? N', 'L? F', 'F? I Y', 'F? I V O', 'N? I V D N', 'L V', 'N T', 'N Y', 'L Y', 'I V', 'I Y', 'H T', 'H Y', 'V O', 'V L', 'V D N', 'V M L', 'V P N', 'V P D N', 'V P M L', 'V P L',
        'L V N', 'L V L', 'L V D N', 'N T N', 'N T L', 'N T D N', 'N Y D N', 'L Y N', 'N Y L', 'I V N', 'I V L', 'I Y N', 'I Y D N', 'H T N',
        'D N T', 'D N Y', 'M L V', 'D N B F', 'M L R F', 'L R F', 'N B F', 'N B D N', 'L V P N', 'N T P N', 'N Y P N',
        'L A V', 'N A V', 'I A V', 'I V P N', 'H T P N', 'L E V', 'N E T', 'I E V', 'E V N', 'V F L', 'V D F N', 'V M F L',
        'A I V N?', 'A I V L?', 'A D N V?', 'A L V?', 'B D N F?', 'B H D N?', 'W A I V?', 'W A I V N?',
        'N? I V', 'N? I Y', 'F? I V', 'F? V N', 'L? V O', 'V N, V N', 'V L, V L', 'V P N, V M N', 'V N J V N', 'V N P N',
        'N? V D N', 'N? I V O', 'L? I V O', 'L V, L V', 'N T, N T', 'I V, I V', 'I Y D N J D N', 'I Y D N P D N'
    ].map(spec => ({ spec, slots: spec.replace(/[,?]/g, '').split(' ') }));
    // Optional title, contrast, address and conditional readings. Search these
    // separately so their extra branches never steal the original clause quota.
    const extended = [
        'F N', 'F L', 'N P N', 'N P D N', 'N P L', 'L P N', 'L P D N', 'F N P N', 'F N P D N',
        'N J N', 'L J L', 'F J F', 'N Q N', 'N Q D N', 'N Q L', 'F Q F', 'N J D N', 'N P F N',
        'V N', 'V L E', 'V N E', 'V F N', 'V D N E', 'V O D N', 'V O P N', 'V O P D N',
        'E V', 'E V L', 'E V D N', 'E V P N', 'I V F N', 'I V D N', 'I V D F N',
        'N, I V O', 'N, I V', 'N, V O', 'N, V D N', 'N, V P N', 'N, V L', 'N, V N',
        'N S I V', 'N S I Y', 'N S L V', 'L S I V', 'L S I Y', 'D N S I V',
        'N B E F', 'N B P N', 'N B P D N', 'L R P N', 'I A V D N', 'I A V L', 'I A V P N',
        'V N, E V N', 'V D N, V L', 'V D N J V', 'V D N J V N', 'V P N, V D N',
        'W V N?', 'W B D N?', 'W A H V?', 'W A I V D N?', 'A I V D N?', 'A I V O?'
    ].map(spec => ({ spec, slots: spec.replace(/[,?]/g, '').split(' ') }));
    // Relative clauses and questions can surround a word that never occurs
    // at either edge. The two boundaries need not break at the same letter.
    const embedded = [
        'B H D N I Y?', 'B H N I Y?', 'B H F N I Y?', 'B H D F N I Y?',
        'B H D N H Y?', 'B H N H Y?', 'B H L I Y?', 'B H F L I Y?',
        'B H D N I V?', 'B H N I V?', 'B H N?', 'B H F?', 'B H F N?',
        'R L I Y?', 'R M L I Y?', 'W B D N I Y?', 'W B N I Y?', 'W R M L I Y?',
        'N I Y', 'L I Y', 'N I V', 'L I V', 'D N I Y', 'D N I V', 'F N I Y',
        'I Y N', 'I Y F N', 'I Y L', 'I Y F L', 'I Y N P N', 'I Y N P D N',
        'I Y D F N', 'I Y D N P N', 'I Y D N P L', 'I Y D N P F N',
        'I Y N J N', 'I Y F N J N', 'D N Y N', 'D N T N', 'N Y N', 'N Y L',
        'N T O', 'N Y O', 'N T F', 'N Y F', 'L V O', 'L Y O', 'L V F', 'L Y F',
        'E F J F', 'E V D F N', 'E V F N', 'E V D N P N', 'E V N P N',
        'I A V N', 'I A V D N', 'A I V P N?', 'A I V F N?', 'A I V D F N?',
        'F N, F N', 'F L, F L', 'N, V D F N', 'I V N, I V L', 'N, I Y O', 'N, I Y D N',
        'N, I Y', 'L, I Y', 'N, I V D N', 'L, I V D N', 'N? I Y D N', 'L? I Y D N'
    ].map(spec => ({ spec, slots: spec.replace(/[,?]/g, '').split(' ') }));
    const paired = [
        'D N, D N', 'M L, M L', 'D F N, D N', 'D N, D F N', 'D N J D N',
        'D N P D N', 'M L P M L', 'F N J F N', 'N J N', 'F L', 'F N', 'N F',
        'U L V N?', 'U L V L?', 'U L V D N?', 'U H V N?', 'U I V N?',
        'U L V P N?', 'U M L V?', 'U M L V N?', 'U D N V D N?',
        'N, V D N', 'V N J V N', 'V P N, V D N', 'V P N, V M N', 'N Y D N',
        'N T D N', 'N T N', 'L V N', 'N A V', 'V P D N', 'V P M L', 'V D N',
        'V N, V L', 'V F L', 'E F J F', 'V D N, V D N', 'P N, P N'
    ].map(spec => ({ spec, slots: spec.replace(/[,?]/g, '').split(' ') }));
    const capFirst = w => w[0].toUpperCase() + w.slice(1);
    function realize(spec, words) {
        const shape = spec.split(' ');
        return words.map((w, i) => (!i || shape[i - 1].endsWith('?') || w === 'i' ? capFirst(w) : w) + shape[i].slice(1)).join(' ');
    }
    function clauseSearch(lexicon) {
        var _a, _b;
        const lookup = grammarLexicon(lexicon), cache = new Map(), weight = new Map();
        const all = [];
        for (const w of lexicon.candidateKeys()) {
            if (!/^[a-z]{3,15}$/.test(w))
                continue;
            const f = (_a = lexicon.frequency(w)) !== null && _a !== void 0 ? _a : 0;
            if (f < 3.25 || ((_b = lexicon.searchRecord(w)) === null || _b === void 0 ? void 0 : _b.surface) !== w)
                continue;
            weight.set(w, Math.min(f, 5.4));
            all.push(w);
        }
        all.sort((a, b) => weight.get(b) - weight.get(a));
        const fixed = Object.fromEntries(Object.entries(small).map(([k, v]) => [k, v.split(' ')]));
        fixed.U = ['do', 'does', 'did', 'can', 'will', 'would', 'could', 'should', 'must', 'may'];
        fixed.Q = ['not', 'without', 'versus', 'against'];
        fixed.S = ['that', 'when', 'as', 'if', 'while', 'until'];
        function matches(w, tag) {
            if (fixed[tag])
                return fixed[tag].includes(w);
            if (!cache.has(w)) {
                const r = lookup({ key: w, surface: w }), pos = new Set();
                if (r.pos.has('NOUN')) {
                    if (r.nouns.some(n => { var _a; return ((_a = n.morphology) === null || _a === void 0 ? void 0 : _a.number) === 'plural'; }))
                        pos.add('L');
                    if (!pos.has('L') || r.nouns.some(n => { var _a; return ((_a = n.morphology) === null || _a === void 0 ? void 0 : _a.number) === 'singular'; }))
                        pos.add('N');
                }
                if (r.pos.has('ADJ'))
                    pos.add('F');
                for (const v of r.verbs) {
                    const m = v.morphology;
                    if (['base', 'infinitive'].includes(m === null || m === void 0 ? void 0 : m.verbForm))
                        pos.add('V');
                    if ((m === null || m === void 0 ? void 0 : m.tense) === 'present' && m.person === 'third')
                        pos.add('T');
                    if ((m === null || m === void 0 ? void 0 : m.tense) === 'past' && m.verbForm === 'finite')
                        pos.add('Y');
                }
                cache.set(w, pos);
            }
            return cache.get(w).has(tag);
        }
        // Index the final unresolved slot by its exact mirror overhang. Also
        // keep two-letter buckets for steps that leave more than one slot.
        function direction(reverse) {
            const buckets = new Map(), finish = new Map();
            const put = (map, key, w) => { if (!map.has(key))
                map.set(key, []); map.get(key).push(w); };
            for (const w of all) {
                const t = reverse ? rev(w) : w;
                for (let k = 1; k <= 2; k++)
                    put(buckets, t.slice(0, k), w);
                for (let k = 0; k < t.length; k++)
                    if (closed(t.slice(k)))
                        put(finish, t.slice(0, k), w);
            }
            return { buckets, finish };
        }
        const dirs = [direction(false), direction(true)];
        return function search(anchor, { budget = 140000, offset = 0, limit = 72, more = false, required = [] } = {}) {
            var _a, _b, _c;
            const hits = new Map(), xs = [];
            let visits = 0;
            if (more === 'bound') {
                // Bind whole required words to distinct slots BEFORE enumerating the
                // remaining dictionary. Never truncate an anchor or skip the final proof.
                const needed = [...new Set([anchor, ...required.map(w => w.toLowerCase())])];
                if (needed.length <= 5 && needed.every(w => /^[a-z]{1,20}$/.test(w))) {
                    const templates = needed.length === 1 ? paired : [...paired, ...forms, ...embedded, ...extended];
                    for (const { spec, slots } of templates) {
                        if (slots.length < needed.length)
                            continue;
                        const locked = Array(slots.length);
                        function bind(k) {
                            if (xs.length >= 1024)
                                return;
                            if (k === needed.length) {
                                xs.push({ spec, slots, locks: locked.slice() });
                                return;
                            }
                            const word = needed[k];
                            for (let j = 0; j < slots.length; j++) {
                                if (locked[j] || !matches(word, slots[j]))
                                    continue;
                                locked[j] = word;
                                bind(k + 1);
                                locked[j] = undefined;
                            }
                        }
                        bind(0);
                    }
                }
            }
            else
                for (const { spec, slots } of more === 'nested' ? embedded : more ? extended : forms)
                    for (let i = 0; i < slots.length; i++) {
                        if (!fixed[slots[i]] && matches(anchor, slots[i]))
                            xs.push({ spec, slots, i });
                    }
            for (const { spec, slots, i, locks } of xs) {
                const parts = Array(slots.length), start = visits;
                const quota = Math.ceil(budget / Math.max(1, xs.length));
                function walk(a, b, rest, fromRight) {
                    var _a, _b;
                    if (a > b) {
                        if (!closed(rest) || new Set(parts).size < parts.length - 1)
                            return;
                        const key = parts.join(' ');
                        if (hits.has(key) || /\b(?:a [aeiou]|an [^aeiou])/.test(key))
                            return;
                        if (!closed(parts.join('')))
                            throw Error('invalid mirror traversal');
                        const content = parts.filter((_, j) => !fixed[slots[j]]);
                        if (new Set(content).size !== content.length)
                            return;
                        const merit = content.reduce((v, w) => { var _a; return v + ((_a = weight.get(w)) !== null && _a !== void 0 ? _a : 3); }, 0) / content.length +
                            (spec.includes(',') ? -.9 : 0) + (spec.includes('?') ? .24 : 0) + Number(parts.length >= 3 && parts.length <= 5) * .28;
                        hits.set(key, { value: realize(spec, parts), pattern: spec, merit });
                        return;
                    }
                    const size = j => { var _a, _b; return j === i || (locks === null || locks === void 0 ? void 0 : locks[j]) ? 1 : (_b = (_a = fixed[slots[j]]) === null || _a === void 0 ? void 0 : _a.length) !== null && _b !== void 0 ? _b : all.length; };
                    const right = rest ? fromRight : size(b) < size(a);
                    const j = right ? b : a, tag = slots[j], dir = dirs[+right];
                    let choices = (locks === null || locks === void 0 ? void 0 : locks[j]) ? [locks[j]] : j === i ? [anchor] : fixed[tag];
                    if (!choices && a === b) {
                        choices = [...((_a = dir.finish.get(rest)) !== null && _a !== void 0 ? _a : [])];
                        for (let k = 3; k <= rest.length; k++) {
                            if (!closed(rest.slice(k)))
                                continue;
                            const t = rest.slice(0, k), w = right ? rev(t) : t;
                            if (weight.has(w))
                                choices.push(w);
                        }
                    }
                    if (!choices)
                        choices = rest ? ((_b = dir.buckets.get(rest.slice(0, 2))) !== null && _b !== void 0 ? _b : []) : all;
                    const advance = choices.length > 100 ? offset * 53 : 0;
                    for (let k = 0; k < choices.length; k++) {
                        if (visits >= budget || visits - start >= quota)
                            return;
                        visits++;
                        const w = choices[(k + advance) % choices.length], t = right ? rev(w) : w;
                        if (!(t.startsWith(rest) || rest.startsWith(t)) || !matches(w, tag))
                            continue;
                        parts[j] = w;
                        walk(a + Number(!right), b - Number(right), t.length > rest.length ? t.slice(rest.length) : rest.slice(t.length), t.length > rest.length ? !right : right);
                    }
                }
                walk(0, slots.length - 1, '', false);
            }
            const counts = new Map();
            const rows = [...hits.values()].sort((a, b) => b.merit - a.merit);
            for (const r of rows) {
                r.index = (_a = counts.get(r.pattern)) !== null && _a !== void 0 ? _a : 0;
                counts.set(r.pattern, r.index + 1);
            }
            rows.sort((a, b) => a.index - b.index || b.merit - a.merit);
            if (!more && ['nested', 'directed', 'voice', 'images'].includes(process.env.LI_READING)) {
                // Only extend readings grounded in a finite clause, a question or a
                // determiner. Reserve the old pool for short phrases and imperatives.
                const nested = search(anchor, { more: 'nested', budget: 125000, limit: 160, offset });
                const seen = new Set(rows.map(r => r.value.toLowerCase().replace(/[,?]/g, '')));
                const extra = nested.rows.filter(r => !seen.has(r.value.toLowerCase().replace(/[,?]/g, '')) &&
                    !r.pattern.includes(',') && (/\?$/.test(r.pattern) || /\b[VDTBY]\b/.test(r.pattern)));
                extra.sort((a, b) => Number(b.pattern.endsWith('?')) - Number(a.pattern.endsWith('?')) || b.merit - a.merit);
                const bound = ['directed', 'images'].includes(process.env.LI_READING) ? search(anchor, { more: 'bound', required, budget: 85000, limit: 48, offset }) : null;
                const locked = (_b = bound === null || bound === void 0 ? void 0 : bound.rows.filter(r => !seen.has(r.value.toLowerCase().replace(/[,?]/g, '')) &&
                    (required.length > 1 || r.pattern.endsWith('?') || r.pattern.includes(',') || r.pattern === 'F L' || r.pattern === 'E F J F'))) !== null && _b !== void 0 ? _b : [];
                const chosen = [...locked.slice(0, 6), ...extra.slice(0, 10)];
                if (bound)
                    for (const entry of bound.rows) {
                        if (!['F L', 'E F J F', 'D N, D N', 'M L, M L'].includes(entry.pattern))
                            continue;
                        // A two-word title may already have been proposed as a question.
                        const idx = rows.findIndex(r => r.value.toLowerCase().replace(/[,?]/g, '') === entry.value.toLowerCase());
                        if (idx >= 0)
                            rows.splice(idx, 1);
                        if (!chosen.includes(entry))
                            chosen.unshift(entry);
                    }
                const list = rows.slice();
                list.splice(3, 0, ...chosen);
                return { rows: list.slice(0, limit), visits: visits + nested.visits + ((_c = bound === null || bound === void 0 ? void 0 : bound.visits) !== null && _c !== void 0 ? _c : 0), found: hits.size + extra.length, extra: extra.length, bound: bound ? { offered: locked.length, assignments: bound.forms, visits: bound.visits } : undefined, forms: xs.length + nested.forms, vocabulary: all.length };
            }
            if (!more && process.env.LI_READING === 'literary') {
                const second = search(anchor, { more: true, budget: 95000, limit, offset });
                const seen = new Set(rows.map(r => r.value.toLowerCase().replace(/[,?]/g, '')));
                const extra = second.rows.filter(r => !seen.has(r.value.toLowerCase().replace(/[,?]/g, '')));
                const mixed = rows.flatMap((r, i) => extra[i] ? [r, extra[i]] : [r]).concat(extra.slice(rows.length));
                return { rows: mixed.slice(0, limit), visits: visits + second.visits, found: hits.size + extra.length, extra: extra.length, forms: xs.length + second.forms, vocabulary: all.length };
            }
            return { rows: rows.slice(0, limit), visits, found: hits.size, forms: xs.length, vocabulary: all.length };
        };
    }
    function frames(search, q) {
        var _a;
        const split = s => s.toLowerCase().split(/[\s,]+/).filter(Boolean);
        const required = [...new Set(split(q.need))], ban = new Set(split(q.ban));
        if (q.left || q.right)
            return { error: 'Sentence frames start from words alone. Clear the fixed ends or continue with the word list.' };
        if (!required.length || required.length > 5 || required.some(w => !/^[a-z]{1,20}$/.test(w)))
            return { error: 'Enter one to five English words under Must include.' };
        const excluded = q.avoid.toLowerCase().replace(/[\s,]/g, '');
        if (!Number.isSafeInteger(q.max) || q.max < 1 || q.max > 48 || !/^[a-z]*$/.test(excluded) || [...ban].some(w => !/^[a-z]+$/.test(w)))
            return { error: 'Check the word limit, banned words and letters.' };
        const items = [], seen = new Set(), stats = { visits: 0, proposed: 0, rejected: 0, duplicate: 0 };
        const passes = (v, words) => {
            const s = words.join('');
            return s && s === s.split('').reverse().join('') && words.length <= q.max && !words.some(w => ban.has(w)) &&
                required.every(w => words.includes(w)) && ![...excluded].some(c => s.includes(c)) && /^[a-z ,?]+$/i.test(v);
        };
        // Independent quotas. For multiple bindings rotate which term is privileged,
        // including terms that cannot begin the expression themselves.
        const anchors = [...required].sort();
        const stacks = [];
        for (const [more, budget] of [['bound', 85000], [false, 140000], ['nested', 125000], [true, 95000]]) {
            for (const anchor of anchors) {
                const result = search(anchor, { required: anchors, more, budget: Math.ceil(budget / anchors.length), limit: 1e6 });
                stats.visits += result.visits;
                const stack = [];
                for (const row of result.rows) {
                    stats.proposed++;
                    const ws = (_a = row.value.toLowerCase().match(/[a-z]+/g)) !== null && _a !== void 0 ? _a : [];
                    if (!passes(row.value, ws)) {
                        stats.rejected++;
                        continue;
                    }
                    const k = ws.join(' ');
                    if (seen.has(k)) {
                        stats.duplicate++;
                        continue;
                    }
                    seen.add(k);
                    stack.push({ value: row.value, pattern: row.pattern, source: more || 'main' });
                }
                stacks.push(stack);
            }
        }
        for (let j = 0; stacks.some(s => s.length > j); j++)
            for (const s of stacks)
                if (s[j])
                    items.push(s[j]);
        return { items, stats };
    }
    function decode(vocab) {
        const data = new Map(vocab.map(row => [row[0], row]));
        return { candidateKeys: () => data.keys(), frequency: w => { var _a; return (_a = data.get(w)) === null || _a === void 0 ? void 0 : _a[1]; }, searchRecord: w => ({ surface: w }), lookup: ({ key }) => {
                var _a, _b;
                const t = (_b = (_a = data.get(key)) === null || _a === void 0 ? void 0 : _a[2]) !== null && _b !== void 0 ? _b : 0;
                return { pos: new Set([...(t & 1 ? ['NOUN'] : []), ...(t & 2 ? ['ADJ'] : [])]),
                    nouns: [t & 4 ? 'plural' : '', t & 8 ? 'singular' : ''].map(number => ({ morphology: { number } })),
                    verbs: [t & 16 ? { verbForm: 'base' } : {}, t & 32 ? { tense: 'present', person: 'third' } : {}, t & 64 ? { tense: 'past', verbForm: 'finite' } : {}].map(morphology => ({ morphology })) };
            } };
    }
    const search = clauseSearch(decode(readRecords()));
    return q => frames(search, q);
    function grammarLexicon(lex) { return lex.lookup; }
}

// The two searches above are the offline Notebook kernels. State is local to
// one editor. Actions resolve indices against a versioned immutable view.
export function createMirror(initial = {}) {
    const solve = bridge(vocabulary), undo = [], redo = [];
    let find, revision = 0, choices = [], current;
    const defaults = { left: '', right: '', need: '', ban: '', avoid: '', max: 12, filter: '', side: 'left', scope: 'all' };
    function validate(p) {
        var _a, _b, _c;
        if (!p || typeof p !== 'object' || Array.isArray(p))
            throw TypeError('Expected notebook fields');
        for (const [k, v] of Object.entries(p)) {
            if (!Object.prototype.hasOwnProperty.call(defaults, k) || typeof v !== typeof defaults[k])
                throw TypeError('Invalid field ' + k);
            if (typeof v === 'string' && v.length > ((_a = { left: 360, right: 360, filter: 30 }[k]) !== null && _a !== void 0 ? _a : 120))
                throw RangeError(k);
        }
        if (!['left', 'right'].includes((_b = p.side) !== null && _b !== void 0 ? _b : 'left') || !['all', 'close'].includes((_c = p.scope) !== null && _c !== void 0 ? _c : 'all'))
            throw RangeError('Invalid side or scope');
    }
    validate(initial);
    let state = { q: { ...defaults, ...initial }, pinned: null };
    function view() {
        var _a;
        const { q, pinned } = state;
        current = solve(q);
        return { revision, input: { ...q }, canUndo: !!undo.length, canRedo: !!redo.length, pinned,
            status: current.error ? 'invalid' : current.closed ? 'form-checked' : 'unfinished',
            ...current, items: ((_a = current.items) !== null && _a !== void 0 ? _a : []).map(x => ({ ...x })) };
    }
    function commit(q, pinned = null) {
        validate(q);
        undo.push(state);
        if (undo.length > 100)
            undo.shift();
        redo.length = 0;
        state = { q, pinned };
        revision++;
        choices = [];
        return view();
    }
    function check(id) { if (id !== revision)
        throw Error('Stale notebook selection'); }
    return {
        view,
        update(p) {
            validate(p);
            const q = { ...state.q, ...p }, v = state.pinned;
            return commit(q, v && q.left === state.q.left && q.right === state.q.right && solve({ ...q, left: v, right: '' }).closed === v ? v : null);
        },
        clear: () => commit({ ...defaults }),
        frames() {
            var _a;
            const { q } = state, checked = solve(q);
            choices = [];
            if (checked.error)
                return { revision, error: checked.error, items: [] };
            find !== null && find !== void 0 ? find : (find = makeFrameSearch());
            const r = find(q);
            choices = (_a = r.items) !== null && _a !== void 0 ? _a : [];
            return { ...r, revision, items: choices.map(x => ({ ...x })) };
        },
        choose(action, index, id) {
            var _a, _b;
            check(id);
            if (!Number.isInteger(index) || index < 0)
                throw RangeError('Invalid index');
            const { q } = state;
            if (action === 'use' || action === 'pin') {
                const v = (_a = choices[index]) === null || _a === void 0 ? void 0 : _a.value;
                if (!v)
                    throw RangeError('No such frame');
                if (action === 'use')
                    return commit({ ...q, left: v, right: '', filter: '' });
                const w = v.split(' ');
                if (w.length < 3)
                    throw RangeError('No interior to edit');
                return commit({ ...q, left: w[0], right: w[w.length - 1], filter: '', scope: 'all' }, v);
            }
            const item = (_b = (current !== null && current !== void 0 ? current : solve(q)).items) === null || _b === void 0 ? void 0 : _b[index];
            if (!item)
                throw RangeError('No such path');
            if (action === 'add')
                return commit({ ...q, left: item.left, right: item.right, filter: '' });
            if (action !== 'finish' || !item.complete)
                throw Error('No checked finish');
            return commit({ ...q, left: item.complete.slice(0, item.complete.length - q.right.length), filter: '' });
        },
        restore() { if (!state.pinned)
            throw Error('No pinned frame'); return commit({ ...state.q, left: state.pinned, right: '', filter: '' }); },
        undo() { if (undo.length) {
            redo.push(state);
            state = undo.pop();
            revision++;
            choices = [];
        } return view(); },
        redo() { if (redo.length) {
            undo.push(state);
            state = redo.pop();
            revision++;
            choices = [];
        } return view(); }
    };
}
// Request builders preserve v1.2 constraints. Verify again before accepting
// text with any document rules outside the four local fields.
export function palindromeRequest(text, options = {}) {
    if (typeof text !== 'string')
        throw TypeError('Expected text');
    return { ...options, studio: 'palindrome', text, constraints: { ...options.constraints, palindrome: true } };
}
export function applyPalindrome(text, row) {
    var _a, _b;
    if (((_a = row === null || row === void 0 ? void 0 : row.proof) === null || _a === void 0 ? void 0 : _a.state) !== 'pass' || typeof row.completed !== 'string')
        throw Error('No checked candidate');
    const edits = (_b = row.edits) !== null && _b !== void 0 ? _b : (row.edit ? [row.edit] : []);
    if (!edits.length)
        throw Error('Whole draft requires explicit adoption');
    let value = text, bound = text.length;
    for (const e of [...edits].reverse()) {
        const [a, b] = e.span;
        if (e.spanUnit !== 'UTF-16 [start,end)' || !Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 0 || a > b || b > bound || typeof e.insertText !== 'string')
            throw Error('Invalid edit');
        value = value.slice(0, a) + e.insertText + value.slice(b);
        bound = a;
    }
    if (value !== row.completed)
        throw Error('Changed draft');
    return value;
}
