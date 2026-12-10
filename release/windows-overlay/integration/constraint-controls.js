// SPDX-License-Identifier: AGPL-3.0-only
const option = (en, zh, type, extra = {}) => ({ label: [en, zh], type, ...extra });
const number = (en, zh, min, max) => option(en, zh, 'number', { min, max });
const text = (en, zh, extra) => option(en, zh, 'text', extra);
const word = /^[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*$/u;
const wordKey = value => value.normalize('NFC').toLowerCase();
const english = /^[a-z]+(?:['’\-][a-z]+)*$/iu;
const letters = /^[a-z]+$/iu;
const vowel = 'AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW'.split(' ');
const consonant = 'B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH'.split(' ');
const phonemes = [...consonant, ...vowel.flatMap(sound => [0, 1, 2].map(stress => sound + stress))].sort();
const pos = {
    ADJ: ['Adjective', '形容词'], ADV: ['Adverb', '副词'], AUX: ['Auxiliary', '助动词'], COMPL: ['Complementizer', '补语标记'],
    CONJ: ['Conjunction', '连词'], DET: ['Determiner', '限定词'], INTJ: ['Interjection', '感叹词'], NOUN: ['Noun', '名词'],
    ADP: ['Adposition', '介词／后置词'], PRON: ['Pronoun', '代词'], PROPN: ['Proper noun', '专有名词'], VERB: ['Verb', '动词']
};
const docs = {
    minWords: number('Minimum words', '最少单词数', 1, 8000), maxWords: number('Maximum words', '最多单词数', 1, 8000),
    maxChars: number('Maximum characters', '最多字符数', 1, 8000), lineCount: number('Number of lines', '行数', 1, 32),
    requiredWords: option('Required words', '必含词', 'words', { pattern: word }), bannedWords: option('Banned words', '禁用词', 'words', { pattern: word }),
    excludeLetters: option('Excluded letters', '排除字母', 'letters'), positions: option('Fixed character positions', '固定字符位置', 'positions'),
    acrostic: text('Acrostic initials', '藏头字母', { max: 32, pattern: letters, example: 'SEA' }),
    palindrome: option('Read the same in reverse', '要求正读与倒读一致', 'boolean'),
    syllablesPerLine: option('Syllables per line', '每行音节数', 'lineCounts'),
    rhymeScheme: text('Rhyme scheme', '韵式', { max: 32, pattern: /^(?=.*[a-z])[a-z.]+$/iu, example: 'ABAB' }),
    pronunciations: option('Draft pronunciation overrides', '本稿自定义发音', 'pronunciations')
};
const lexical = {
    pos: option('Part of speech', '词性', 'choice', { choices: pos }),
    prefix: text('Starts with', '词首'), suffix: text('Ends with', '词尾'), contains: text('Contains sequence', '包含字符序列'),
    excludes: text('Excludes sequence', '排除字符序列'),
    pattern: text('Spelling pattern', '拼写模式', { example: 'a??le', pattern: /^(?:[^\\]|\\.)+$/su,
        help: ['? matches one character. * matches any number. Use a backslash before a literal wildcard.', '? 匹配一个字符，* 匹配任意数量的字符。若要匹配通配符本身，请在其前加反斜杠。'] }),
    anagram: text('Rearrange these letters', '重新排列这些字母', { pattern: letters }), letters: text('Available letter pool', '可用字母池', { pattern: letters }),
    min: number('Minimum word length', '最短词长', 0, 80), max: number('Maximum word length', '最长词长', 0, 80),
    rhymeWith: text('Rhymes with', '押韵参照词', { pattern: english }), syllables: number('Word syllable count', '单词音节数', 1, 32)
};
const preferred = { preferred: option('Preferred words', '偏好词', 'words', { pattern: /^[a-z]{1,48}$/iu, maxRows: 16, max: 48 }) };
const preference = { preference: option('Vocabulary preference', '词汇偏好', 'choice', { choices: {
            familiar: ['Familiar words', '常用词'], neutral: ['Neutral', '不偏好'], uncommon: ['Uncommon words', '少见词']
        } }) };
const documentGroups = [
    [['Length and words', '篇幅与词汇'], ['minWords', 'maxWords', 'maxChars', 'requiredWords', 'bannedWords']],
    [['Form and structure', '形式与结构'], ['lineCount', 'excludeLetters', 'positions', 'acrostic', 'palindrome']],
    [['Sound and rhyme', '音节与押韵'], ['syllablesPerLine', 'rhymeScheme', 'pronunciations']]
];
const lexicalGroups = [
    [['Spelling and length', '拼写与词长'], ['prefix', 'suffix', 'contains', 'excludes', 'pattern', 'min', 'max', 'anagram', 'letters']],
    [['Grammar and sound', '词性与发音'], ['pos', 'rhymeWith', 'syllables']]
];
const unable = ['Enter a valid value for this field.', '请为此项输入有效内容。'];
const missing = ['Complete this setting or remove it.', '请填写此项或将其移除。'];
const typedStudios = new Set(['best', 'words', 'phrase', 'creative', 'acrostic', 'poetry', 'palindrome', 'slogan']);
const filtersStudios = new Set(['best', 'words', 'verify']);
const mandatory = { acrostic: 'acrostic', palindrome: 'palindrome' };
const identity = value => value.normalize('NFC').toLowerCase().replace(/’/g, "'");
function el(tag, value, className) {
    const element = document.createElement(tag);
    if (value)
        element.textContent = value;
    if (className)
        element.className = className;
    return element;
}
function labelled(label, control) {
    const heading = el('label', label);
    heading.append(control);
    return heading;
}
function createButton(label, action) {
    const button = el('button', label, 'secondary');
    button.type = 'button';
    button.addEventListener('click', action);
    return button;
}
function input(type, value, spec = {}) {
    var _a, _b;
    const result = el('input');
    result.type = type;
    result.value = value !== null && value !== void 0 ? value : '';
    if (type === 'number') {
        result.min = spec.min;
        result.max = spec.max;
        result.step = 1;
    }
    else {
        result.maxLength = (_a = spec.max) !== null && _a !== void 0 ? _a : 80;
        result.autocomplete = 'off';
        result.spellcheck = false;
        result.placeholder = (_b = spec.example) !== null && _b !== void 0 ? _b : '';
    }
    return result;
}
function meaningOf(control, spec) {
    const raw = control.value.trim().normalize('NFC');
    if (!raw)
        return { error: missing };
    if (spec.type === 'number') {
        const numeric = Number(raw);
        return /^\d+$/u.test(raw) && Number.isInteger(numeric) && numeric >= spec.min && numeric <= spec.max
            ? { value: numeric } : { error: unable };
    }
    return !spec.pattern || spec.pattern.test(raw) ? { value: raw } : { error: unable };
}
function choices(options, value, t) {
    const select = el('select');
    select.append(new Option(t(['Choose…', '请选择…']), ''), ...Object.entries(options).map(([key, label]) => new Option(t(label), key)));
    select.value = value !== null && value !== void 0 ? value : '';
    return select;
}
function repeating(spec, values, t, update) {
    const root = el('div', null, 'repeated-constraint');
    const list = el('div');
    const rows = [];
    function add(value, focus = false) {
        var _a, _b;
        const row = el('div', null, 'constraint-subrow');
        const controls = [];
        if (spec.type === 'positions') {
            controls.push(input('number', value ? value.index + 1 : '', { min: 1, max: 8000 }), input('text', value === null || value === void 0 ? void 0 : value.char, { max: 12 }));
            row.append(labelled(t(['Position counted from 1', '位置，从 1 开始']), controls[0]), labelled(t(['Character', '字符']), controls[1]));
        }
        else if (spec.type === 'pronunciations') {
            controls.push(input('text', value === null || value === void 0 ? void 0 : value[0]), input('text', value === null || value === void 0 ? void 0 : value[1], { max: 256, example: 'P OW1 AH0 T' }));
            row.append(labelled(t(['Word', '单词']), controls[0]), labelled(t(['ARPAbet sounds', 'ARPAbet 音素']), controls[1]));
            const sound = choices(Object.fromEntries(phonemes.map(p => [p, [p, p]])), '', t);
            const appendSound = () => {
                if (!sound.value)
                    return;
                const added = [controls[1].value.trim(), sound.value].filter(Boolean).join(' ');
                if (added.length <= 256)
                    controls[1].value = added;
                sound.value = '';
                update();
            };
            row.append(labelled(t(['Choose a phoneme', '选择音素']), sound), createButton(t(['Add sound', '添加音素']), appendSound));
        }
        else {
            const count = spec.type === 'lineCounts';
            controls.push(input(count ? 'number' : 'text', value, count ? { min: 1, max: 64 } : { max: (_a = spec.max) !== null && _a !== void 0 ? _a : 80 }));
            const label = labelled(count ? '' : t(['Word', '单词']), controls[0]);
            if (count)
                label.prepend(el('span'));
            row.append(label);
        }
        for (const control of controls)
            control.addEventListener('input', update);
        const record = { row, controls };
        const remove = createButton(t(['Remove row', '移除本行']), () => {
            rows.splice(rows.indexOf(record), 1);
            row.remove();
            numberLines();
            addButton.disabled = false;
            addButton.focus();
            update();
        });
        row.append(remove);
        list.append(row);
        rows.push(record);
        numberLines();
        addButton.disabled = rows.length >= ((_b = spec.maxRows) !== null && _b !== void 0 ? _b : 32);
        if (focus)
            controls[0].focus();
    }
    function numberLines() {
        if (spec.type !== 'lineCounts')
            return;
        rows.forEach(({ row }, index) => {
            row.querySelector('label span').textContent = t(['Syllables on line ' + (index + 1), '第 ' + (index + 1) + ' 行音节数']);
        });
    }
    const addButton = createButton(t(spec.type === 'words' ? ['Add another word', '再添加一个词'] : ['Add a row', '添加一行']), () => { add(undefined, true); update(); });
    root.append(list, addButton);
    for (const value of (values === null || values === void 0 ? void 0 : values.length) ? values : [undefined])
        add(value);
    return { root, read() {
            const values = [];
            const lastLine = spec.type === 'lineCounts' ? rows.findLastIndex(({ controls }) => controls[0].value) : -1;
            for (const [index, { controls }] of rows.entries()) {
                const [first, second] = controls;
                if (controls.some(control => control.validity.badInput))
                    return { error: t(unable) };
                if (controls.every(control => !control.value.trim())) {
                    if (index < lastLine)
                        return { error: t(['Fill the earlier line or remove its row.', '请填写前面的行，或移除对应的设置行。']) };
                    continue;
                }
                if (spec.type === 'positions') {
                    const position = meaningOf(first, { type: 'number', min: 1, max: 8000 });
                    const char = second.value.normalize('NFC');
                    if (position.error || Array.from(char).length !== 1)
                        return { error: t(['Enter a position and exactly one character.', '输入位置和一个字符。']) };
                    values.push({ index: position.value - 1, char });
                }
                else if (spec.type === 'pronunciations') {
                    const key = identity(first.value.trim());
                    const phone = second.value.trim().toUpperCase().split(/\s+/u);
                    if (!/^\p{L}+(?:['-]\p{L}+)*$/u.test(key) || phone.some(sound => !phonemes.includes(sound)) || !phone.some(sound => /\d$/u.test(sound))) {
                        return { error: t(['Choose one ARPAbet reading with a stressed or unstressed vowel for each word.', '为每个单词选择一组 ARPAbet 读音，其中至少有一个带重音数字的元音。']) };
                    }
                    if (values.some(([word]) => word === key))
                        return { error: t(['Enter each word only once.', '每个单词只需设置一次。']) };
                    values.push([key, phone.join(' ')]);
                }
                else {
                    const entry = meaningOf(first, spec.type === 'lineCounts' ? { type: 'number', min: 1, max: 64 } : spec);
                    if (entry.error)
                        return { error: t(entry.error) };
                    values.push(entry.value);
                }
            }
            if (!values.length)
                return { value: undefined };
            return { value: spec.type === 'pronunciations' ? Object.fromEntries(values) : values };
        } };
}
function controlFor(spec, value, t, update) {
    if (['positions', 'pronunciations', 'words', 'lineCounts'].includes(spec.type)) {
        return repeating(spec, spec.type === 'pronunciations' && value ? Object.entries(value) : value, t, update);
    }
    if (spec.type === 'letters') {
        const root = el('div', null, 'letter-choices');
        const picked = new Set(String(value !== null && value !== void 0 ? value : '').toUpperCase());
        for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
            const button = createButton(letter, () => {
                if (picked.has(letter))
                    picked.delete(letter);
                else
                    picked.add(letter);
                button.setAttribute('aria-pressed', String(picked.has(letter)));
                update();
            });
            button.setAttribute('aria-pressed', String(picked.has(letter)));
            root.append(button);
        }
        return { root, read: () => ({ value: [...picked].join('') || undefined }) };
    }
    if (spec.type === 'boolean') {
        const checkbox = input('checkbox');
        checkbox.checked = value !== false;
        checkbox.addEventListener('change', update);
        return { root: labelled(t(['Required', '启用']), checkbox), read: () => ({ value: checkbox.checked || undefined }) };
    }
    const root = spec.type === 'choice' ? choices(spec.choices, value, t) : input(spec.type, value, spec);
    root.setAttribute('aria-label', t(spec.label));
    root.addEventListener('input', update);
    root.addEventListener('change', update);
    return { root, read: () => {
            if (root.validity.badInput)
                return { error: t(unable) };
            if (!root.value.trim())
                return { value: undefined };
            const result = meaningOf(root, spec);
            return result.error ? { error: t(result.error) } : result;
        } };
}
function panel({ schemas, heading, groups, addAction, clearAction, t, update }) {
    const root = el('details', null, 'constraint-panel');
    const content = el('div', null, 'constraint-fields');
    const selectedPreview = el('span', null, 'constraint-selection');
    const fields = new Map();
    let locked;
    function render(values = {}, required) {
        locked = required;
        const summary = el('summary');
        summary.append(el('span', t(heading)), selectedPreview);
        root.replaceChildren(summary);
        content.replaceChildren();
        fields.clear();
        const add = choices(Object.fromEntries(Object.entries(schemas).map(([key, spec]) => [key, spec.label])), '', t);
        add.setAttribute('aria-label', t(addAction));
        for (const [label, keys] of groups !== null && groups !== void 0 ? groups : []) {
            const group = el('optgroup');
            group.label = t(label);
            for (const key of keys)
                group.append([...add.options].find(item => item.value === key));
            add.append(group);
        }
        const addButton = createButton(t(['Add', '添加']), () => {
            var _a;
            if (!add.value)
                return;
            show(add.value, schemas[add.value].type === 'boolean' ? true : undefined);
            (_a = fields.get(add.value).wrapper.querySelector('input,select,button')) === null || _a === void 0 ? void 0 : _a.focus();
            add.value = '';
            update();
        });
        const clearButton = createButton(t(clearAction), () => {
            var _a;
            render({}, locked);
            root.open = true;
            (_a = root.querySelector('select')) === null || _a === void 0 ? void 0 : _a.focus();
            update();
        });
        const status = el('p', null, 'constraint-count');
        status.setAttribute('aria-live', 'polite');
        const actions = el('div', null, 'constraint-actions');
        actions.append(add, addButton, clearButton);
        root.append(actions, content, status);
        function refresh() {
            for (const item of add.options)
                item.disabled = fields.has(item.value);
            clearButton.disabled = [...fields.keys()].every(key => key === locked);
            status.textContent = fields.size ? t(['Settings added', '已添加设置']) + ' · ' + fields.size : t(['No settings added', '暂无设置']);
        }
        function show(key, value) {
            if (!schemas[key] || fields.has(key))
                return;
            const spec = schemas[key];
            const wrapper = el('fieldset', null, 'constraint-field');
            wrapper.dataset.constraint = key;
            const legend = el('legend', t(spec.label));
            const error = el('p', null, 'constraint-error');
            error.hidden = true;
            error.id = 'constraint-error-' + key;
            error.setAttribute('role', 'status');
            const control = controlFor(spec, value, t, update);
            const remove = createButton(t(['Remove', '移除']) + ' · ' + t(spec.label), () => {
                fields.delete(key);
                wrapper.remove();
                refresh();
                add.focus();
                update();
            });
            remove.hidden = key === locked;
            wrapper.append(legend, control.root, remove, error);
            wrapper.setAttribute('aria-describedby', error.id);
            if (spec.help)
                wrapper.append(el('small', t(spec.help)));
            content.append(wrapper);
            fields.set(key, { wrapper, error, control });
            refresh();
        }
        for (const [key, value] of Object.entries(values))
            show(key, value);
        if (locked)
            show(locked, locked === 'palindrome' ? true : undefined);
        const requiredField = fields.get(locked);
        if (locked === 'palindrome')
            requiredField.wrapper.querySelector('input').disabled = true;
        refresh();
        if (locked === 'acrostic' && !values.acrostic)
            root.open = true;
    }
    function mark(key, message) {
        const field = fields.get(key);
        if (!field)
            return;
        field.error.textContent = message;
        field.error.hidden = !message;
        if (message)
            field.wrapper.setAttribute('aria-invalid', 'true');
        else
            field.wrapper.removeAttribute('aria-invalid');
    }
    function read() {
        const values = {};
        let ok = true;
        for (const [key, { control }] of fields) {
            const { value, error } = control.read();
            mark(key, error !== null && error !== void 0 ? error : '');
            if (error)
                ok = false;
            if (value !== undefined)
                values[key] = value;
        }
        const preview = Object.entries(values).map(([key, value]) => {
            const spec = schemas[key];
            const argument = spec.type === 'boolean' ? '' : spec.type === 'choice' ? t(spec.choices[value]) :
                spec.type === 'positions' ? value.map(entry => (entry.index + 1) + ' · ' + entry.char).join(', ') :
                    spec.type === 'pronunciations' ? Object.keys(value).join(', ') : Array.isArray(value) ? value.join(', ') : String(value);
            return [t(spec.label), argument].filter(Boolean).join(' · ');
        });
        const badges = preview.slice(0, 3).map(item => {
            const badge = el('span', item, 'constraint-badge');
            badge.title = item;
            return badge;
        });
        if (preview.length > 3)
            badges.push(el('span', '+' + (preview.length - 3), 'constraint-badge'));
        selectedPreview.replaceChildren(...badges);
        return { values, ok };
    }
    return { root, render, mark, read };
}
function readSource(field, fallback) {
    try {
        return JSON.parse(field.value);
    }
    catch {
        return fallback;
    }
}
export function mountConstraints(kind, rules, filters, t) {
    const oldRules = rules.closest('label'), oldFilters = filters.closest('label');
    const oldPreferred = document.getElementById('preferred');
    const visited = new Set();
    function update() {
        var _a;
        const doc = docPanel.read();
        const lex = lexPanel.read();
        const preferenceData = preferencePanel.read();
        const prefer = preferredPanel.read();
        const print = (input, data) => {
            const next = JSON.stringify(data);
            if (input.value === next)
                return;
            input.value = next;
            input.dispatchEvent(new Event('input', { bubbles: true }));
        };
        if (!docPanel.root.hidden)
            print(rules, doc.values);
        if (!lexPanel.root.hidden)
            print(filters, lex.values);
        if (!preferredPanel.root.hidden) {
            const next = ((_a = prefer.values.preferred) !== null && _a !== void 0 ? _a : []).join(', ');
            if (oldPreferred.value !== next) {
                oldPreferred.value = next;
                oldPreferred.dispatchEvent(new Event('input', { bubbles: true }));
            }
        }
        if (!preferencePanel.root.hidden)
            preferenceByStudio = preferenceData.values;
        return { doc, lex, preferenceData, prefer };
    }
    const make = (schemas, heading, groups) => panel({ schemas, heading, groups, addAction: ['Add a setting', '添加设置'], clearAction: ['Clear optional settings', '清除可选设置'], t, update });
    const docPanel = make(docs, ['Document constraints', '正文约束'], documentGroups);
    const lexPanel = make(lexical, ['Word filters', '单词筛选'], lexicalGroups);
    const preferencePanel = make(preference, ['Vocabulary options', '词汇选项']);
    const preferredPanel = make(preferred, ['Preferred words', '偏好词']);
    docPanel.root.id = 'product-document-constraints';
    lexPanel.root.id = 'product-word-filters';
    preferencePanel.root.id = 'product-vocabulary-options';
    preferredPanel.root.id = 'product-preferred-words';
    oldRules.before(docPanel.root);
    oldFilters.before(lexPanel.root);
    oldFilters.after(preferencePanel.root);
    oldPreferred.closest('label').before(preferredPanel.root);
    const limitArea = el('details', null, 'constraint-panel');
    limitArea.id = 'product-batch';
    const limit = input('number', 5, { min: 1, max: 20 });
    const resetLimit = () => {
        limit.value = 5;
        limit.dispatchEvent(new Event('input', { bubbles: true }));
        limit.focus();
    };
    const limitError = el('p', null, 'constraint-error');
    limitError.hidden = true;
    limitError.setAttribute('role', 'status');
    oldRules.before(limitArea);
    let preferenceByStudio = {};
    const limits = new Map();
    const meaning = document.getElementById('meaning');
    let previousStudio = null;
    const limitVisibility = () => { limitArea.hidden = !typedStudios.has(kind.value) || (kind.value === 'words' && !meaning.value.trim()); };
    function refresh({ first = false } = {}) {
        var _a;
        const studio = kind.value;
        const doc = readSource(rules, {});
        const lex = readSource(filters, {});
        const preferredWords = oldPreferred.value.split(/[\s,]+/u).filter(Boolean);
        docPanel.root.hidden = ['dictionary', 'interpret'].includes(studio);
        lexPanel.root.hidden = !filtersStudios.has(studio);
        preferredPanel.root.hidden = studio !== 'palindrome';
        preferencePanel.root.hidden = studio !== 'best';
        limitVisibility();
        docPanel.render(first ? {} : doc, mandatory[studio]);
        lexPanel.render(first ? {} : lex);
        preferredPanel.render({ ...(preferredWords.length && { preferred: preferredWords }) });
        preferencePanel.render(preferenceByStudio);
        const limitSettings = el('div', null, 'constraint-actions');
        limitSettings.append(labelled(t(['Results per request, 1–20', '每次返回 1–20 条']), limit), createButton(t(['Reset to 5', '恢复为 5 条']), resetLimit));
        limitArea.replaceChildren(el('summary', t(['Candidate count', '候选数量'])), limitSettings, limitError);
        if (previousStudio !== studio)
            limit.value = (_a = limits.get(studio)) !== null && _a !== void 0 ? _a : 5;
        previousStudio = studio;
        update();
    }
    function choose() {
        if (previousStudio) {
            if (previousStudio === 'best')
                preferenceByStudio = preferencePanel.read().values;
            limits.set(previousStudio, limit.value);
        }
        const first = !visited.has(kind.value);
        visited.add(kind.value);
        refresh({ first });
    }
    choose();
    kind.addEventListener('change', choose);
    meaning.addEventListener('input', limitVisibility);
    limit.addEventListener('input', () => {
        limitError.hidden = true;
        limit.removeAttribute('aria-invalid');
        rules.dispatchEvent(new Event('input', { bubbles: true }));
    });
    // A saved mirror branch or its undo can restore raw fields without an input event.
    document.addEventListener('click', event => {
        if (event.target.closest('#undo, #branch-list button, #results button')) {
            const snapshot = rules.value;
            queueMicrotask(() => { if (rules.value !== snapshot)
                refresh(); });
        }
    }, true);
    document.addEventListener('click', event => {
        var _a;
        if (!event.target.closest('#run, #check-form, #next, #back, #explore'))
            return;
        const { doc, lex, preferenceData, prefer } = update();
        const c = docPanel.root.hidden ? {} : doc.values;
        const f = lexPanel.root.hidden ? {} : lex.values;
        let ok = (docPanel.root.hidden || doc.ok) && (lexPanel.root.hidden || lex.ok) &&
            (preferredPanel.root.hidden || prefer.ok) && (preferencePanel.root.hidden || preferenceData.ok);
        function conflict(target, keys, label) {
            for (const key of keys)
                target.mark(key, t(label));
            target.root.open = true;
            ok = false;
        }
        if (kind.value === 'acrostic' && !c.acrostic)
            conflict(docPanel, ['acrostic'], ['Enter the letters that start the lines.', '请输入每行行首字母。']);
        for (const [keys, label] of documentConflicts(c))
            conflict(docPanel, keys, label);
        if (f.min > f.max)
            conflict(lexPanel, ['min', 'max'], ['Minimum length cannot exceed maximum length.', '最短词长不能大于最长词长。']);
        if (f.contains && f.excludes && identity(f.contains).includes(identity(f.excludes)))
            conflict(lexPanel, ['contains', 'excludes'], ['The required sequence contains the excluded sequence.', '必含字符序列包含排除序列。']);
        if (!limitArea.hidden && meaningOf(limit, { type: 'number', min: 1, max: 20 }).error) {
            limitArea.open = true;
            limitError.hidden = false;
            limitError.textContent = t(['Enter an integer from 1 to 20.', '请输入 1 至 20 的整数。']);
            limit.setAttribute('aria-invalid', 'true');
            ok = false;
        }
        if (ok)
            return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const invalid = [...document.querySelectorAll('[aria-invalid="true"]')].find(node => !node.closest('[hidden]'));
        if (invalid) {
            const details = invalid.closest('details');
            if (details)
                details.open = true;
            (_a = (invalid.matches('input,select,button') ? invalid : invalid.querySelector('input,select,button'))) === null || _a === void 0 ? void 0 : _a.focus();
        }
    }, true);
    return { refresh, options() {
            return { ...(!limitArea.hidden && { limit: Number(limit.value) }),
                ...(!preferencePanel.root.hidden && preferencePanel.read().values) };
        } };
}
function documentConflicts(c) {
    var _a, _b, _c;
    const issues = [];
    if (c.minWords > c.maxWords)
        issues.push([['minWords', 'maxWords'], ['Minimum words cannot exceed maximum words.', '最少单词数不能大于最多单词数。']]);
    if ((_a = c.requiredWords) === null || _a === void 0 ? void 0 : _a.some(value => { var _a; return (_a = c.bannedWords) === null || _a === void 0 ? void 0 : _a.map(identity).includes(identity(value)); })) {
        issues.push([['requiredWords', 'bannedWords'], ['A word cannot be both required and banned.', '同一个词不能同时必含和禁用。']]);
    }
    if ((_b = c.requiredWords) === null || _b === void 0 ? void 0 : _b.some(value => { var _a; return [...identity((_a = c.excludeLetters) !== null && _a !== void 0 ? _a : '')].some(letter => identity(value).includes(letter)); })) {
        issues.push([['requiredWords', 'excludeLetters'], ['A required word contains an excluded letter.', '必含词中出现了排除的字母。']]);
    }
    const positionValues = new Map();
    for (const { index, char } of (_c = c.positions) !== null && _c !== void 0 ? _c : []) {
        if (positionValues.has(index) && positionValues.get(index) !== char) {
            issues.push([['positions'], ['One position cannot require two different characters.', '同一个位置不能要求两个不同字符。']]);
        }
        if (c.maxChars !== undefined && index >= c.maxChars) {
            issues.push([['positions', 'maxChars'], ['The position exceeds the character limit.', '固定位置超出了字符上限。']]);
        }
        if (c.excludeLetters && identity(c.excludeLetters).includes(identity(char))) {
            issues.push([['positions', 'excludeLetters'], ['A fixed character is also excluded.', '固定字符同时被排除。']]);
        }
        positionValues.set(index, char);
    }
    const lineKeys = ['lineCount', 'acrostic', 'rhymeScheme', 'syllablesPerLine'].filter(key => c[key]);
    if (new Set(lineKeys.map(key => { var _a; return (_a = c[key].length) !== null && _a !== void 0 ? _a : c[key]; })).size > 1) {
        issues.push([lineKeys, ['Initials, rhyme and syllable settings must use the same line count.', '藏头、韵式和音节设置必须使用相同的行数。']]);
    }
    return issues;
}
export function palindromeRulePanels(t, update) {
    const make = (schemas, heading, groups) => panel({
        schemas, heading, groups, t, update,
        addAction: ['Add a setting', '添加条件'], clearAction: ['Clear settings', '清除条件']
    });
    const rules = make(docs, ['Writing constraints', '写作约束'], documentGroups);
    const vocabulary = make(preferred, ['Preferred words', '偏好词']);
    function read() {
        var _a;
        const doc = rules.read();
        const preference = vocabulary.read();
        const c = doc.values;
        const issues = documentConflicts(c);
        for (const [keys, label] of issues)
            for (const key of keys)
                rules.mark(key, t(label));
        return { ok: doc.ok && preference.ok && !issues.length, constraints: { ...c, palindrome: true },
            preferredWords: (_a = preference.values.preferred) !== null && _a !== void 0 ? _a : [] };
    }
    return {
        rules: rules.root, vocabulary: vocabulary.root, read,
        render(settings) {
            var _a, _b;
            rules.render((_a = settings.constraints) !== null && _a !== void 0 ? _a : {}, 'palindrome');
            vocabulary.render(((_b = settings.preferredWords) === null || _b === void 0 ? void 0 : _b.length) ? { preferred: settings.preferredWords } : {});
            read();
        }
    };
}
export function studioDocumentPanel(t, update, omit = []) {
    const schemas = Object.fromEntries(Object.entries(docs).filter(([key]) => !omit.includes(key)));
    const groups = documentGroups.map(([heading, keys]) => [heading, keys.filter(key => schemas[key])]).filter(([, keys]) => keys.length);
    const editor = panel({ schemas, heading: ['Writing constraints', '写作约束'], groups, t, update,
        addAction: ['Add a setting', '添加条件'], clearAction: ['Clear settings', '清除条件'] });
    return {
        root: editor.root,
        render: settings => editor.render(settings),
        read(extra = {}) {
            const { ok, values } = editor.read();
            const constraints = { ...values, ...extra };
            const issues = documentConflicts(constraints);
            for (const [keys, label] of issues)
                for (const key of keys)
                    editor.mark(key, t(label));
            return { ok: ok && !issues.length, constraints };
        }
    };
}
