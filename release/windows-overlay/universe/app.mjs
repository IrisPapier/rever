// SPDX-License-Identifier: AGPL-3.0-only
import { mountStudioWriting } from './studio-writing.mjs';
import { openPersonalStorage } from './personal-storage.mjs';
import { copy } from './copy.mjs';
import { brand } from './brand.mjs';
import { continents, domains, domain } from './domains.mjs';
import { loadTraditionalChinese } from './chinese-script.mjs';
import { guideReadings, passageReadings, selectGuide, selectPassage, solutionFor } from './literary-reading.mjs';
import { verseConstraints } from './suggestions.mjs';
import { works, atDestination, filterWorks, filtersFor, findWork, hasEdition, hasParallelEditions, languageModes, needsParallelEditions, openState, makePersonalArchive, mergePersonalArchive, observeDraft, pageOf, parallelLanguages, periodsOf, personalStorageKey, personalTextLimit, sampleWorks, simplifyChinese, structureOf, validQuery, worksPerPage, writePersonalWork } from './library.mjs';
export async function start() {
    var _a;
    const $ = id => document.getElementById(id);
    const persistence = await openPersonalStorage();
    window.reverPersonalStorage = persistence;
    const session = openState(persistence);
    let personalSavedOnDisk = true;
    const { state } = session;
    const readMedia = query => typeof matchMedia === 'function' ? matchMedia(query) : { matches: false };
    function watchMedia(query, listener) {
        if (typeof query.addEventListener === 'function')
            query.addEventListener('change', listener);
        else if (typeof query.addListener === 'function')
            query.addListener(listener);
    }
    const motion = readMedia('(prefers-reduced-motion: reduce)');
    const desktopFlightPointer = readMedia('(any-hover: hover) and (any-pointer: fine)');
    const immersive = id => domain(id) && id !== 'earth';
    const writingDomain = id => immersive(id) && id !== 'personal';
    let traditional = state.languageMode === 'zh-Hant' ? await loadTraditionalChinese().catch(() => null) : null;
    const initialScriptUnavailable = state.languageMode === 'zh-Hant' && !traditional;
    if (initialScriptUnavailable)
        state.languageMode = 'zh-Hans';
    const interfaceTag = () => state.locale === 'zh' ? state.languageMode : 'en';
    const interfaceText = value => state.languageMode === 'zh-Hant' && traditional && value ? traditional(value) : value;
    const t = key => {
        var _a, _b, _c;
        return state.languageMode === 'zh-Hant' && ((_a = copy[key]) === null || _a === void 0 ? void 0 : _a[2]) ||
            interfaceText((_c = (_b = copy[key]) === null || _b === void 0 ? void 0 : _b[state.locale === 'zh' ? 1 : 0]) !== null && _c !== void 0 ? _c : key);
    };
    const local = item => interfaceText(item === null || item === void 0 ? void 0 : item[state.locale === 'zh' ? 'zh' : 'en']);
    const readingChinese = value => state.languageMode === 'zh-Hans' ? simplifyChinese(value) : interfaceText(value);
    function catalogName(work, field) {
        if (state.locale === 'en' && work[field + 'En'])
            return work[field + 'En'];
        if (work.language === 'zh') {
            const label = state.locale === 'zh' ? work[field + 'Zh'] : null;
            return readingChinese(label !== null && label !== void 0 ? label : work[field]);
        }
        if (state.locale === 'zh' && work[field + 'Zh'])
            return readingChinese(work[field + 'Zh']);
        return work[field];
    }
    const titleOf = work => catalogName(work, 'title');
    const authorOf = work => work.author === 'Anonymous' ? t('anonymous') : catalogName(work, 'author');
    const periodNames = new Map([
        ['19th century · 19 世纪', ['19th century', '19 世纪']],
        ['Middle Kingdom · 古埃及中王国', ['Middle Kingdom', '古埃及中王国']],
        ['Quechua dramatic tradition · 克丘亚戏剧传统', ['Quechua dramatic tradition', '克丘亚戏剧传统']],
        ['Tang dynasty · 唐代', ['Tang dynasty', '唐代']],
        ['唐代 · Tang dynasty', ['Tang dynasty', '唐代']],
        ['古代希伯来文学 · Ancient Hebrew literature', ['Ancient Hebrew literature', '古代希伯来文学']],
        ['東晉 · Eastern Jin', ['Eastern Jin', '东晋']],
        ['清代 · Qing dynasty', ['Qing dynasty', '清代']]
    ]);
    function periodLabel(work) {
        var _a, _b;
        if (work.period)
            return interfaceText((_b = (_a = periodNames.get(work.period)) === null || _a === void 0 ? void 0 : _a[state.locale === 'zh' ? 1 : 0]) !== null && _b !== void 0 ? _b : work.period);
        if (work.year == null)
            return '';
        const year = work.year < 0 ? t('yearBeforeCommonEra').replace('{year}', -work.year) : String(work.year);
        return work.yearApproximate ? t('yearApproximate').replace('{year}', year) : year;
    }
    function centuryLabel(start) {
        const end = start + 99;
        return start < 0
            ? t('yearBeforeCommonEra').replace('{year}', (-start) + '–' + Math.max(1, -end))
            : `${start}–${end}`;
    }
    function readingLabel(work) {
        if (work.excerptOf === 'wright-gadsby' || work.id === 'wright-gadsby')
            return t('constraintSample');
        if (work.display === 'link')
            return t('linkOnly');
        if (work.display === 'full' && work.form === 'poem')
            return t('fullPoem');
        return t(work.display);
    }
    const regionOf = name => { var _a, _b; return interfaceText((_b = (_a = continents.find(region => region[0] === name)) === null || _a === void 0 ? void 0 : _a[state.locale === 'zh' ? 1 : 0]) !== null && _b !== void 0 ? _b : name); };
    const themeOf = theme => t(theme === 'home' ? 'homeTheme' : theme);
    const locationName = id => id === 'home' ? t('home') :
        (id === 'personal' && state.personal.name) || local(domain(id));
    const options = () => ({ low: state.low, reduced: state.reduced || motion.matches });
    const save = () => {
        if (!session.save())
            $('announcement').textContent = t('storage');
    };
    const changePersonal = async (update) => {
        const change = async () => {
            await persistence.refresh();
            const value = session.updatePersonal(update);
            personalSavedOnDisk = await persistence.confirm() && session.personalDurable;
            return value;
        };
        return navigator.locks ? navigator.locks.request(personalStorageKey, change) : change();
    };
    let engine, loading = false, travelling = '', active = domain(state.location) ? state.location : 'home';
    const updateSceneLanguage = () => engine === null || engine === void 0 ? void 0 : engine.language(state.locale, state.personal.name, titleOf, interfaceText);
    let readerWork, personalReader, collectionResults, studioView, toolkitReady = false, verifyReady = false, toolFrame, toolLoaded = false, selectedTool = 'words';
    let languageCapabilities, mountSuggestions, updateVerse, contextTool, rhymeTool, meaningTool;
    const shell = $('experience');
    const params = new URLSearchParams(location.search);
    const linkedWork = findWork(params.get('work'));
    const validDestination = id => id === 'home' || Boolean(domain(id));
    const requestedPlace = params.get('place');
    if (validDestination(requestedPlace))
        active = requestedPlace;
    if (linkedWork)
        active = (_a = workDestination(linkedWork, requestedPlace)) !== null && _a !== void 0 ? _a : active;
    history.replaceState({ ...history.state, reverPlace: active }, '');
    let navigationIntent;
    let listOnly = params.get('view') === 'list';
    const diagnostics = params.get('diagnostics') === '1';
    if (diagnostics)
        window.reverUniverseDiagnostics = {
            metrics: () => engine === null || engine === void 0 ? void 0 : engine.metrics(), reset: () => engine === null || engine === void 0 ? void 0 : engine.resetPerf()
        };
    function node(tag, value, className) {
        const el = document.createElement(tag);
        if (value !== undefined)
            el.textContent = value;
        if (className)
            el.className = className;
        return el;
    }
    function button(value, action, className) {
        const el = node('button', value, className);
        el.type = 'button';
        el.addEventListener('click', action);
        return el;
    }
    function link(value, href) {
        const el = node('a', value);
        el.href = href;
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
        return el;
    }
    function workDestination(work, preferred) {
        if (domain(preferred) && atDestination(work, preferred))
            return preferred;
        return atDestination(work, 'earth') ? 'earth' : work.galaxies.find(id => immersive(id) && atDestination(work, id));
    }
    function updatePause() {
        engine === null || engine === void 0 ? void 0 : engine.pause(Boolean(studioView || document.querySelector('dialog[open]')));
    }
    function show(dialog) {
        if (!dialog.open)
            dialog.showModal();
        updatePause();
    }
    for (const dialog of document.querySelectorAll('dialog'))
        dialog.addEventListener('close', updatePause);
    function dialogHeader(dialog, title, toolkit = false) {
        const header = node('div', undefined, 'dialog-head');
        const heading = node('h2', title);
        heading.id = dialog.id + '-title';
        const actions = node('div', undefined, 'actions');
        if (toolkit)
            actions.append(button(t('tools'), openTools));
        actions.append(button(t('close'), () => dialog.close()));
        header.append(heading, actions);
        return header;
    }
    function toggleSaved(work) {
        state.saved = state.saved.includes(work.id) ? state.saved.filter(id => id !== work.id) : [...state.saved, work.id];
        save();
        if ($('collection').open)
            collectionResults === null || collectionResults === void 0 ? void 0 : collectionResults();
    }
    function languageName(language) {
        var _a;
        const key = (_a = { 'zh-Hans': 'simplifiedScript', 'zh-Hant': 'traditionalScript' }[language]) !== null && _a !== void 0 ? _a : language;
        if (copy[key])
            return t(key);
        try {
            return new Intl.DisplayNames([interfaceTag()], { type: 'language' }).of(language);
        }
        catch {
            return language;
        }
    }
    function readingChooser(label, id, choices, selected, change) {
        const wrapper = node('label', t(label), 'reading-chooser');
        const select = node('select');
        select.id = id;
        for (const { key, label, language } of choices) {
            const option = new Option(label, key);
            if (language)
                option.lang = language;
            select.append(option);
        }
        select.value = selected;
        select.addEventListener('change', () => change(select.value));
        wrapper.append(select);
        return wrapper;
    }
    function textIn(tag, value, language, className) {
        const el = node(tag, value, className);
        el.lang = language;
        el.dir = 'auto';
        return el;
    }
    function renderGuide(host, work) {
        const readings = guideReadings(work);
        if (!readings.length)
            return false;
        const { reading, missing } = selectGuide(readings, work.language, state.languageMode);
        const details = node('details', undefined, 'work-guide');
        const guide = textIn('p', reading.text, reading.language, 'guide-text');
        const note = node('p', t(state.languageMode === 'multilingual' ? 'originalGuidePending' : 'preferredReadingUnavailable'), 'help');
        note.hidden = !missing;
        const applyLanguage = language => {
            const guideReading = readings.find(item => item.language === language);
            guide.textContent = guideReading.text;
            guide.lang = language;
            note.hidden = true;
        };
        details.append(node('summary', t('workGuide')));
        if (readings.length > 1) {
            details.append(readingChooser('guideLanguage', 'guide-language', readings.map(({ language }) => ({
                key: language, label: languageName(language)
            })), reading.language, applyLanguage));
        }
        details.append(note, guide, node('p', t('guideCredit'), 'reader-note'));
        host.append(details);
        return true;
    }
    function editionCitation(edition) {
        const version = edition.version;
        if (edition.kind !== 'rever-ai')
            return version;
        // The method has its own line. Keep the bibliographic citation in its source language.
        return version === null || version === void 0 ? void 0 : version.replace(/^(据馆藏原文自译|据英译转译) · /u, '');
    }
    function renderEditionCredit(host, details, reading, work) {
        const { edition } = reading;
        details.hidden = !edition;
        details.replaceChildren();
        if (!edition)
            return;
        details.append(node('h3', t('translationDetails')));
        if (edition.legacy) {
            details.append(link(work.source.label, work.source.url));
        }
        else {
            const ai = edition.kind === 'rever-ai';
            if (ai)
                host.append(node('p', t('aiTranslation'), 'reader-note'));
            if (edition.translator)
                details.append(node('p', ai ? t('aiTranslation') : edition.translator));
            const citation = editionCitation(edition);
            if (citation) {
                details.append(edition.url ? link(citation, edition.url) : node('p', citation));
            }
            else if (edition.url)
                details.append(link(t('translationSource'), edition.url));
            if (edition.license) {
                const license = node('p');
                const label = edition.license === 'Public Domain' ? t('publicDomainEdition') : edition.license;
                license.append(edition.licenseUrl ? link(label, edition.licenseUrl) : label);
                details.append(license);
            }
            if (ai) {
                const method = !edition.via ? t('translationDirect') :
                    edition.via === 'en' ? t('translationViaEnglish') :
                        t('translationRelay').replace('{language}', languageName(edition.via));
                details.append(node('p', method));
                const review = edition.verification;
                if ((review === null || review === void 0 ? void 0 : review.status) === 'checked') {
                    details.append(node('p', t(review.humanReviewed ? 'translationHumanReview' : 'translationAiReview')));
                }
                else if ((review === null || review === void 0 ? void 0 : review.status) === 'pending') {
                    details.append(node('p', t('translationReviewPending')));
                }
            }
        }
        if (edition.formNote) {
            const text = reading.language === 'zh-Hant' && traditional ? traditional(edition.formNote) : edition.formNote;
            const note = node('p', t('translationFormNote') + ' · ');
            const language = /^\p{Script=Han}/u.test(text) ? (reading.language === 'zh-Hant' ? 'zh-Hant' : 'zh-Hans') : 'en';
            note.append(textIn('span', text, language));
            details.append(note);
        }
    }
    function renderPassage(host, work, editionDetails, onReading) {
        var _a;
        const readings = passageReadings(work);
        const { reading, missing } = selectPassage(readings, state.languageMode);
        if (!reading) {
            const source = node('p');
            source.append(link(t('source'), work.source.url));
            host.append(node('p', t('sourceReadingOnly'), 'help'), source);
            return;
        }
        const notice = node('p', t(state.languageMode === 'multilingual' ? 'originalNotShown' : 'preferredReadingUnavailable'), 'help');
        notice.hidden = !missing;
        const view = node('section', undefined, 'reader-passage');
        const solution = work.answer ? node('details', undefined, 'riddle-solution') : null;
        const solutionBody = solution && node('div');
        let selected = reading;
        const updateSolution = () => {
            if (!solution)
                return;
            solutionBody.replaceChildren();
            if (!solution.open)
                return;
            const answer = solutionFor(work, selected, interfaceTag());
            const text = answer.lang === 'zh-Hant' && traditional ? traditional(answer.text) :
                answer.lang === 'zh-Hans' ? simplifyChinese(answer.text) : answer.text;
            solutionBody.append(textIn('p', text, answer.lang, 'riddle-answer'));
            if (answer.note) {
                const note = answer.noteLanguage === 'zh-Hant' && traditional ? traditional(answer.note) : answer.note;
                solutionBody.append(textIn('p', note, answer.noteLanguage, 'reading-context'));
            }
        };
        const display = current => {
            var _a, _b;
            selected = current;
            const excerpt = ((_a = current.edition) === null || _a === void 0 ? void 0 : _a.coverage) ? current.edition.coverage === 'excerpt' : work.display !== 'full';
            const description = current.edition ? t(excerpt ? 'translatedExcerpt' : 'translatedReading') : readingLabel(work);
            view.replaceChildren(node('p', [description, languageName(current.language)].join(' · '), 'help'));
            const contextual = work.readingContext;
            if (contextual) {
                let language = current.language;
                const key = (_b = { 'zh-Hans': 'zh', 'zh-Hant': 'zhHant' }[language]) !== null && _b !== void 0 ? _b : language;
                let context = contextual[key];
                if (!context && language === 'zh-Hant' && contextual.zh && traditional)
                    context = traditional(contextual.zh);
                if (!context) {
                    context = local(contextual);
                    language = interfaceTag();
                }
                if (context)
                    view.append(textIn('p', context, language, 'reading-context'));
            }
            const text = current.script === 'zh-Hant' ? traditional(current.text) :
                current.script === 'zh-Hans' ? simplifyChinese(current.text) : current.text;
            view.append(textIn('blockquote', text, current.language, work.form === 'word-square' ? 'work-text word-square' : 'work-text'));
            renderEditionCredit(view, editionDetails, current, work);
            updateSolution();
            onReading(current.language);
        };
        const change = async (key) => {
            const pending = readings.find(item => item.key === key);
            if (pending.language === 'zh-Hant' && !traditional) {
                try {
                    traditional = await loadTraditionalChinese();
                }
                catch {
                    const select = host.querySelector('#reader-language');
                    select.value = selected.key;
                    notice.textContent = t('scriptLoadFailed');
                    notice.hidden = false;
                    return;
                }
                if (host.querySelector('#reader-language').value !== key)
                    return;
            }
            notice.hidden = true;
            display(pending);
        };
        if (readings.length > 1) {
            const choices = readings.map(item => {
                var _a, _b, _c;
                return ({
                    key: item.key,
                    label: item.key === 'original' ? t(item.language === 'zh' ? 'sourceScript' : 'sourceReading') + ' · ' + languageName(item.language) :
                        [languageName(item.language), item.alternate && ((_b = (_a = item.edition) === null || _a === void 0 ? void 0 : _a.translator) !== null && _b !== void 0 ? _b : t('alternateEdition')),
                            item.alternate && ((_c = item.edition) === null || _c === void 0 ? void 0 : _c.coverage) === 'excerpt' && t('excerpt')].filter(Boolean).join(' · ')
                });
            });
            host.append(readingChooser('readerVersions', 'reader-language', choices, reading.key, change));
        }
        host.append(notice, view);
        if (solution) {
            solution.append(node('summary', t('riddleAnswer')), solutionBody);
            solution.addEventListener('toggle', updateSolution);
            host.append(solution);
        }
        if (reading.script === 'zh-Hant' && !traditional) {
            view.append(node('p', t('scriptLoadFailed'), 'help'));
            const fallback = (_a = readings.find(item => !item.script)) !== null && _a !== void 0 ? _a : readings[0];
            if (fallback.key !== reading.key) {
                host.querySelector('#reader-language').value = fallback.key;
                display(fallback);
                notice.textContent = t('scriptLoadFailed');
                notice.hidden = false;
            }
        }
        else
            display(reading);
    }
    function renderWorkSources(work, details, edition, hasGuide) {
        const source = node('section');
        source.append(node('h3', t('workSourceDetails')), link(work.source.label, work.source.url));
        const rightsKey = {
            'public-domain-original': 'publicDomain',
            'public-domain-translation': 'publicDomainTranslation',
            'open-attribution-sharealike': 'openAttributionSharealike',
            'lexical-record': 'lexicalRecord',
            'source-link': 'sourceReadingOnly'
        }[work.rights.status];
        if (rightsKey) {
            const license = node('p');
            license.append(work.rights.licenseUrl ? link(t(rightsKey), work.rights.licenseUrl) : t(rightsKey));
            source.append(license);
        }
        if (work.rights.attribution) {
            const key = {
                'Credit the author where known and cite the edition. The original text is reproduced without edition notes.': 'originalAttribution',
                'Credit the translator and cite the historical public-domain edition.': 'historicalAttribution',
                'Selected short examples from Wiktionary contributors, revision 95452081. The examples are grouped and reordered.': 'wiktionaryAttribution',
                'Selected headword from the public-domain web2 word list. The catalog includes the headword spelling.': 'wordListAttribution',
                'See the linked edition for rights.': 'sourceRightsAttribution'
            }[work.rights.attribution];
            const attribution = node('p', key ? t(key) : work.rights.attribution);
            attribution.dir = 'auto';
            source.append(attribution);
        }
        details.append(node('summary', t('sourcesEditions')), source, edition);
        if (hasGuide) {
            const guide = node('section');
            guide.append(node('h3', t('workGuide')), node('p', t('guideCredit')));
            details.append(guide);
        }
        const records = parallelLanguages.filter(language => { var _a; return (_a = work.editionLinks) === null || _a === void 0 ? void 0 : _a[language]; });
        if (records.length) {
            const external = node('section');
            external.append(node('h3', t('translationRecord')));
            for (const language of records) {
                const record = work.editionLinks[language];
                const item = node('p', languageName(language) + ' · ');
                item.append(link(record.label, record.url));
                external.append(item);
            }
            details.append(external);
        }
    }
    function workLinkControls(work) {
        const address = new URL(location.pathname, location.origin);
        address.searchParams.set('work', work.id);
        const place = workDestination(work, active);
        if (place)
            address.searchParams.set('place', place);
        const panel = node('div', undefined, 'reader-share');
        panel.id = 'reader-share';
        panel.hidden = true;
        const field = node('input');
        field.type = 'url';
        field.value = address.href;
        field.readOnly = true;
        field.setAttribute('aria-label', t('workLink'));
        const notice = node('output', '', 'help');
        const copy = button(t('copyLink'), async () => {
            try {
                await navigator.clipboard.writeText(address.href);
                notice.textContent = t('linkCopied');
            }
            catch {
                field.select();
                notice.textContent = t('linkCopyManual');
            }
        });
        const toggle = button(t('workLink'), () => {
            panel.hidden = !panel.hidden;
            toggle.setAttribute('aria-expanded', String(!panel.hidden));
            if (!panel.hidden)
                field.select();
        });
        toggle.setAttribute('aria-controls', panel.id);
        toggle.setAttribute('aria-expanded', 'false');
        panel.append(field, copy, notice);
        return { panel, toggle };
    }
    function renderReader(work) {
        var _a, _b;
        const dialog = $('reader');
        const body = node('div', undefined, 'reader-body');
        body.tabIndex = 0;
        const date = periodLabel(work);
        const meta = node('p', [
            authorOf(work), date, t(work.form), t(work.language), ...work.regions.map(regionOf)
        ].filter(Boolean).join(' · '), 'meta');
        const title = titleOf(work);
        const header = dialogHeader(dialog, title, true);
        const originalTitle = work.title;
        if (title !== originalTitle && !(work.language === 'zh' && state.locale === 'zh')) {
            const original = node('p', originalTitle, 'meta');
            original.dir = 'auto';
            body.append(original);
        }
        body.append(meta);
        let shownLanguage, readerContext;
        const trackLanguage = language => {
            shownLanguage = language;
            if (readerContext)
                readerContext.hidden = !contextTool || language !== 'en';
        };
        const provenance = node('details', undefined, 'reader-sources');
        const edition = node('section');
        edition.hidden = true;
        renderPassage(body, work, edition, trackLanguage);
        const hasGuide = renderGuide(body, work);
        if (work.constraints.length) {
            const structure = node('details', undefined, 'structure');
            structure.append(node('summary', t('structure')));
            for (const constraint of work.constraints)
                structure.append(node('p', t(constraint)));
            const pattern = structureOf(work);
            if (pattern)
                structure.append(node('code', pattern));
            body.append(structure);
        }
        renderWorkSources(work, provenance, edition, hasGuide);
        if ((_a = work.themes) === null || _a === void 0 ? void 0 : _a.length)
            body.append(node('p', work.themes.map(themeOf).join(' · '), 'meta'));
        body.append(provenance);
        const actions = node('div', undefined, 'actions');
        const sourceWork = (_b = work.excerptOf) !== null && _b !== void 0 ? _b : work.sourceWorkId;
        if (findWork(sourceWork))
            actions.append(button(t('sourceWork'), () => openReader(sourceWork)));
        const saveWork = button('', () => {
            toggleSaved(work);
            updateSaveButton();
        });
        function updateSaveButton() {
            const saved = state.saved.includes(work.id);
            saveWork.textContent = t(saved ? 'saved' : 'save');
            saveWork.setAttribute('aria-pressed', String(saved));
        }
        updateSaveButton();
        const share = workLinkControls(work);
        actions.append(saveWork, share.toggle);
        if (work.language === 'en' || hasEdition(work, 'en')) {
            readerContext = contextShortcut(() => contextTool === null || contextTool === void 0 ? void 0 : contextTool.readSelection(body));
            trackLanguage(shownLanguage);
            actions.append(readerContext);
        }
        const formGalaxy = work.form === 'poem' ? 'poetry' : work.form === 'pangram' ? 'wordplay' : work.form;
        const eligible = work.galaxies.filter(id => writingDomain(id) && atDestination(work, id));
        const galaxy = eligible.includes(active) ? active : eligible.includes(formGalaxy) ? formGalaxy : eligible[0];
        if (galaxy)
            actions.append(button(t('writeFrom'), () => openStudio(galaxy, work)));
        const footer = node('div', undefined, 'reader-actions');
        footer.append(actions, share.panel);
        dialog.replaceChildren(header, body, footer);
        return body;
    }
    function openReader(id, scroll = 0) {
        personalReader = null;
        readerWork = findWork(id);
        if (!readerWork)
            return;
        const body = renderReader(readerWork);
        show($('reader'));
        body.focus({ preventScroll: true });
        body.scrollTop = scroll;
    }
    $('reader').addEventListener('close', () => {
        if ($('reader').open || (studioView === null || studioView === void 0 ? void 0 : studioView.restoreReader) || (navigationIntent === null || navigationIntent === void 0 ? void 0 : navigationIntent.record) === false)
            return;
        const address = new URL(location.href);
        if (!readerWork || findWork(address.searchParams.get('work')) !== readerWork)
            return;
        address.searchParams.delete('work');
        history.replaceState(history.state, '', address);
    });
    function openPersonalReader(id, scroll = 0) {
        const work = state.personal.entries.find(item => item.id === id);
        if (!work)
            return;
        const dialog = $('reader');
        const header = dialogHeader(dialog, work.title, true);
        header.querySelector('h2').dir = 'auto';
        const body = node('div', undefined, 'reader-body');
        body.tabIndex = 0;
        body.append(node('p', [t('personalPrivate'), studioTitle(work.studio), work.archived && t('personalArchivedMeta')]
            .filter(Boolean).join(' · '), 'meta'));
        const passage = node('blockquote', work.text, 'work-text');
        passage.dir = 'auto';
        passage.dataset.personalPassage = '';
        body.append(passage);
        if (work.revisions.length) {
            const revisions = node('details', undefined, 'structure');
            revisions.append(node('summary', t('personalRevisions')));
            for (const revision of work.revisions) {
                const title = node('h3', revision.title), text = node('blockquote', revision.text, 'work-text');
                title.dir = text.dir = 'auto';
                revisions.append(title, text);
            }
            body.append(revisions);
        }
        const footer = node('div', undefined, 'reader-actions');
        const actions = node('div', undefined, 'actions');
        const manage = button(t(work.archived ? 'personalRestoreWork' : 'personalArchiveWork'), async () => {
            var _a;
            const archived = !work.archived;
            manage.disabled = true;
            try {
                await changePersonal(galaxy => {
                    const existing = galaxy.entries.find(item => item.id === id);
                    if (existing)
                        existing.archived = archived;
                });
            }
            finally {
                manage.disabled = false;
            }
            if (!archived)
                showPersonalPage(id);
            if (active === 'personal') {
                renderShelf();
                engine === null || engine === void 0 ? void 0 : engine.setWorks(visibleWorks, { transition: false });
                renderSceneStatus();
            }
            $('announcement').textContent = t(personalSavedOnDisk ? (archived ? 'personalArchivedNotice' : 'personalRestoredNotice') : 'storage');
            if (dialog.open)
                dialog.close();
            const next = (_a = $('shelf').querySelector('[data-personal-id="' + id + '"]')) !== null && _a !== void 0 ? _a : $('shelf').querySelector('h2');
            if (next) {
                if (next.tagName === 'H2')
                    next.tabIndex = -1;
                next.focus({ preventScroll: true });
            }
        });
        actions.append(button(t('personalEdit'), () => openStudio(work.studio, null, { personalId: id })), manage);
        if (/[a-z]{2}/i.test(work.text)) {
            actions.append(contextShortcut(() => contextTool === null || contextTool === void 0 ? void 0 : contextTool.readSelection(body, undefined, '[data-personal-passage]')));
        }
        footer.append(actions);
        readerWork = null;
        personalReader = id;
        dialog.replaceChildren(header, body, footer);
        show(dialog);
        body.focus({ preventScroll: true });
        body.scrollTop = scroll;
    }
    const unique = values => [...new Set(values)];
    const asc = values => unique(values).sort((a, b) => String(a).localeCompare(String(b), state.locale, { numeric: true }));
    function filterControls(shelf, pool, update, { earth = false, collection = false } = {}) {
        var _a;
        const current = state.filters[shelf] = { ...filtersFor(state, shelf) };
        const form = node('form', undefined, 'filters');
        form.addEventListener('submit', event => event.preventDefault());
        const fields = earth || collection ? [] : [['word'], ['author']];
        if (earth)
            fields.push(['word'], ['author']);
        fields.push(['theme', asc(pool.flatMap(work => work.themes)), themeOf], ['form', asc(pool.map(work => work.form)), t]);
        const languages = asc(pool.map(work => work.language));
        if (earth || (shelf === 'wordplay' && languages.length > 1))
            fields.push(['language', languages, languageName]);
        if (earth)
            fields.push(['period', asc(pool.flatMap(periodsOf)), centuryLabel], ['editions', ['parallelReady', ...parallelLanguages], value => { var _a; return t((_a = { en: 'englishEdition', zh: 'chineseEdition' }[value]) !== null && _a !== void 0 ? _a : value); }]);
        const error = node('p', '', 'help');
        error.id = shelf + '-word-status';
        error.setAttribute('role', 'status');
        const inputs = new Map();
        function changed(name) {
            const input = inputs.get(name);
            current[name] = input.value;
            save();
            if (name === 'word')
                updateWordStatus();
            update(name);
        }
        function updateWordStatus() {
            const input = inputs.get('word');
            if (!input)
                return;
            const valid = validQuery(input.value.trim());
            error.textContent = valid ? t('searchHelp') : t('singleWord');
            if (valid)
                input.removeAttribute('aria-invalid');
            else
                input.setAttribute('aria-invalid', 'true');
        }
        for (const [name, values, display] of fields) {
            const label = node('label', t(name));
            const input = node(values ? 'select' : 'input');
            input.name = name;
            if (values)
                input.append(new Option(t('all'), ''), ...values.map(value => new Option(display(value), value)));
            else
                input.type = 'search';
            if (name === 'word')
                input.setAttribute('aria-describedby', error.id);
            input.value = (_a = current[name]) !== null && _a !== void 0 ? _a : '';
            if (values && input.selectedIndex < 0) {
                input.value = '';
                delete current[name];
            }
            inputs.set(name, input);
            label.append(input);
            form.append(label);
            input.addEventListener(values ? 'change' : 'input', () => changed(name));
        }
        if (inputs.has('word'))
            form.append(error);
        updateWordStatus();
        form.append(button(t('clear'), () => {
            delete current.region;
            for (const [name, input] of inputs) {
                delete current[name];
                input.value = '';
            }
            updateWordStatus();
            save();
            update('clear');
        }));
        return { form, setRegion(name) {
                if (name)
                    current.region = name;
                else
                    delete current.region;
                save();
                update('region');
            } };
    }
    function listResults(host, shown, total, { empty = 'noWorks', showAvailability = false, showRegions = false, onPage, requestedPage = 1 } = {}) {
        const page = pageOf(shown, requestedPage);
        onPage === null || onPage === void 0 ? void 0 : onPage(page);
        const range = page.pages === 1 ? page.end : `${page.start}–${page.end}`;
        const output = node('p', shown.length ? `${range} / ${total} · ${t('resultCount')}` : t(empty), 'result-count');
        output.setAttribute('role', 'status');
        const list = node('ul', undefined, 'works');
        for (const work of page.entries) {
            const item = node('li');
            const action = button(titleOf(work), () => openReader(work.id));
            action.dataset.workId = work.id;
            const details = [authorOf(work), t(work.form)];
            if (showRegions)
                details.push(work.regions.map(regionOf).join(' / '));
            if (showAvailability) {
                details.push(readingLabel(work));
                if (needsParallelEditions(work)) {
                    const edition = hasParallelEditions(work) ? 'parallelReady' : hasEdition(work, 'en') ? 'englishEdition'
                        : hasEdition(work, 'zh') ? 'chineseEdition' : 'parallelPending';
                    details.push(t(edition));
                }
            }
            action.append(node('small', details.join(' · ')));
            item.append(action);
            list.append(item);
        }
        host.replaceChildren(output, list);
        if (page.pages > 1) {
            const navigation = node('nav', undefined, 'actions shelf-pagination');
            navigation.setAttribute('aria-label', t('resultPages'));
            function step(direction) {
                var _a;
                listResults(host, shown, total, { empty, showAvailability, showRegions, onPage, requestedPage: page.page + direction });
                const controls = [...host.querySelectorAll('.shelf-pagination button')];
                const preferred = controls[direction > 0 ? 1 : 0];
                (_a = ((preferred === null || preferred === void 0 ? void 0 : preferred.disabled) ? controls.find(control => !control.disabled) : preferred)) === null || _a === void 0 ? void 0 : _a.focus();
            }
            const previous = button(t('previousPage'), () => step(-1));
            const next = button(t('nextPage'), () => step(1));
            previous.disabled = page.page === 1;
            next.disabled = page.page === page.pages;
            navigation.append(previous, node('span', `${page.page} / ${page.pages}`), next);
            host.append(navigation);
        }
    }
    let shelfControls, shelfResults, shelfRefresh, shownPage = [], visibleWorks = [];
    const browseShelves = new Set(['earth']);
    const shelfPages = new Map();
    const personalBatchSize = 6;
    let personalPage = 1, pendingBirth;
    const personalWorks = () => state.personal.entries.filter(work => !work.archived);
    function personalMatches() {
        const { title, studio } = filtersFor(state, 'personal');
        const folded = value => value.normalize('NFKC').toLocaleLowerCase(state.locale);
        const query = typeof title === 'string' ? folded(title.trim()) : '';
        return personalWorks().filter(work => (!studio || work.studio === studio) && (!query || folded(work.title).includes(query)));
    }
    function showPersonalPage(id) {
        const index = personalMatches().findIndex(item => item.id === id);
        if (index >= 0)
            personalPage = Math.floor(index / personalBatchSize) + 1;
        return index >= 0;
    }
    function revealNewStar() {
        if (active !== 'personal' || studioView || !pendingBirth || !engine)
            return;
        engine.lightNewStar(pendingBirth);
        pendingBirth = null;
    }
    function personalShelfIndex(title, items, open) {
        const section = node('details', undefined, 'personal-index');
        section.append(node('summary', t(title) + ' · ' + items.length));
        const content = node('div');
        section.append(content);
        function draw(requested = 1) {
            const page = pageOf(items, requested);
            const list = node('ul', undefined, 'works');
            for (const item of page.entries) {
                const row = node('li');
                const control = button(item.title, () => open(item));
                control.dir = 'auto';
                control.append(node('small', studioTitle(item.studio)));
                row.append(control);
                list.append(row);
            }
            content.replaceChildren(list);
            if (page.pages > 1) {
                const nav = node('nav', undefined, 'actions shelf-pagination');
                nav.setAttribute('aria-label', t('resultPages'));
                function step(direction) {
                    var _a;
                    draw(page.page + direction);
                    const controls = [...content.querySelectorAll('nav button')];
                    const preferred = controls[direction > 0 ? 1 : 0];
                    (_a = ((preferred === null || preferred === void 0 ? void 0 : preferred.disabled) ? controls.find(control => !control.disabled) : preferred)) === null || _a === void 0 ? void 0 : _a.focus();
                }
                const previous = button(t('previousPage'), () => step(-1));
                const next = button(t('nextPage'), () => step(1));
                previous.disabled = page.page === 1;
                next.disabled = page.page === page.pages;
                nav.append(previous, node('span', page.page + ' / ' + page.pages), next);
                content.append(nav);
            }
        }
        section.addEventListener('toggle', () => { if (section.open && !content.childElementCount)
            draw(); });
        return section;
    }
    function renderPersonalShelf(shelf) {
        var _a, _b;
        const name = node('input');
        name.maxLength = 48;
        name.value = state.personal.name;
        name.dir = 'auto';
        const rename = node('details');
        rename.append(node('summary', t('personalRename')));
        const form = node('form', undefined, 'personal-controls');
        const label = node('label', t('personalName'));
        label.append(name);
        const submit = node('button', t('personalSaveName'));
        form.append(label, submit, node('p', t('personalResetName'), 'help'));
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            const updatedName = name.value.trim();
            await changePersonal(galaxy => { galaxy.name = updatedName; });
            if (!personalSavedOnDisk)
                $('announcement').textContent = t('storage');
            renderPlace();
            updateSceneLanguage();
            rename.open = false;
            rename.querySelector('summary').focus();
        });
        rename.append(form);
        const studioOptions = () => domains.filter(item => writingDomain(item.id)).map(item => new Option(studioTitle(item.id), item.id));
        const studios = node('select');
        studios.append(...studioOptions());
        studios.value = 'poetry';
        const studioLabel = node('label', t('personalChooseStudio'));
        studioLabel.append(studios);
        const create = node('div', undefined, 'personal-controls');
        create.append(studioLabel, button(t('personalStart'), () => openStudio(studios.value, null, { fresh: true })));
        const results = node('div');
        shelf.append(node('h2', t('works')), node('p', t('personalPrivacy'), 'help'));
        const filters = filtersFor(state, 'personal');
        if (personalWorks().length >= personalBatchSize || filters.title || filters.studio) {
            const search = node('details', undefined, 'personal-index');
            search.open = Boolean(filters.title || filters.studio);
            search.append(node('summary', t('personalSearch')));
            const fields = node('div', undefined, 'personal-controls');
            const titleLabel = node('label', t('personalSearchTitle'));
            const studioLabel = node('label', t('personalSearchStudio'));
            const title = node('input');
            title.type = 'search';
            title.dir = 'auto';
            title.maxLength = 90;
            title.value = (_a = filters.title) !== null && _a !== void 0 ? _a : '';
            const studio = node('select');
            studio.append(new Option(t('personalAllStudios'), ''), ...studioOptions());
            studio.value = (_b = filters.studio) !== null && _b !== void 0 ? _b : '';
            const sync = () => {
                state.filters.personal = { title: title.value, studio: studio.value };
                personalPage = 1;
                save();
                draw();
                engine === null || engine === void 0 ? void 0 : engine.setWorks(visibleWorks);
            };
            title.addEventListener('input', sync);
            studio.addEventListener('change', sync);
            titleLabel.append(title);
            studioLabel.append(studio);
            fields.append(titleLabel, studioLabel);
            search.append(fields);
            shelf.append(search);
        }
        shelf.append(results, create, rename);
        const drafts = [...new Set([...Object.keys(state.drafts), ...Object.keys(state.draftTitles)])].flatMap(slot => {
            const [studio, draft] = slot.split('/');
            const text = state.drafts[slot], title = state.draftTitles[slot];
            if (!(draft === null || draft === void 0 ? void 0 : draft.startsWith('draft-')) || state.personal.bindings[slot] || !writingDomain(studio) ||
                (!(typeof text === 'string' && text.trim()) && !(typeof title === 'string' && title.trim())))
                return [];
            return [{ studio, draft, title: (typeof title === 'string' && title.trim()) || t('personalUntitled') }];
        });
        if (drafts.length)
            shelf.append(personalShelfIndex('personalDrafts', drafts, item => openStudio(item.studio, null, { draftSlot: item.draft })));
        const archived = state.personal.entries.filter(work => work.archived);
        if (archived.length)
            shelf.append(personalShelfIndex('personalArchived', archived, item => openPersonalReader(item.id)));
        function draw() {
            const works = personalMatches();
            const count = works.length;
            const pages = Math.max(1, Math.ceil(count / personalBatchSize));
            personalPage = Math.min(pages, Math.max(1, personalPage));
            const start = (personalPage - 1) * personalBatchSize;
            visibleWorks = works.slice(start, start + personalBatchSize);
            const summary = node('p', count ? pages === 1 ? t(count === 1 ? 'personalCountOne' : 'personalCount').replace('{count}', count) :
                `${start + 1}–${start + visibleWorks.length} / ${count}` :
                t(personalWorks().length ? 'noWorks' : 'personalEmpty'), 'result-count');
            summary.setAttribute('role', 'status');
            const list = node('ul', undefined, 'works');
            for (const work of visibleWorks) {
                const row = node('li');
                const control = button(work.title, () => openPersonalReader(work.id));
                control.dataset.personalId = work.id;
                control.dir = 'auto';
                control.append(node('small', studioTitle(work.studio)));
                row.append(control);
                list.append(row);
            }
            results.replaceChildren(summary, list);
            if (pages > 1) {
                const nav = node('nav', undefined, 'actions shelf-pagination');
                nav.setAttribute('aria-label', t('resultPages'));
                const move = direction => {
                    var _a;
                    personalPage += direction;
                    draw();
                    engine === null || engine === void 0 ? void 0 : engine.setWorks(visibleWorks);
                    const controls = [...results.querySelectorAll('button:not([data-personal-id])')];
                    const preferred = controls[direction > 0 ? 1 : 0];
                    (_a = (preferred.disabled ? controls.find(control => !control.disabled) : preferred)) === null || _a === void 0 ? void 0 : _a.focus();
                };
                const previous = button(t('personalPrevious'), () => move(-1));
                const next = button(t('personalNext'), () => move(1));
                previous.disabled = personalPage === 1;
                next.disabled = personalPage === pages;
                nav.append(previous, next);
                results.append(nav);
            }
        }
        draw();
    }
    function updateShelf({ refresh = false, reset = false, syncScene = true } = {}) {
        if (!shelfResults)
            return;
        const filters = filtersFor(state, active);
        const pool = filterWorks(works.filter(work => atDestination(work, active)), filters);
        const earth = active === 'earth';
        const showFullShelf = browseShelves.has(active);
        if (immersive(active) || !showFullShelf) {
            const previous = (Array.isArray(state.batches[active]) ? state.batches[active] : []).map(findWork).filter(Boolean);
            const same = !refresh && !reset && previous.length && previous.every(work => pool.includes(work));
            const lastSeen = refresh ? [...shownPage, ...previous] : previous;
            const groupBy = earth && !filters.region ? work => work.regions[0] :
                active === 'poetry' ? work => work.language : work => work.form;
            visibleWorks = same ? previous : sampleWorks(pool, lastSeen, Math.random, earth ? worksPerPage : undefined, groupBy);
            state.batches[active] = visibleWorks.map(work => work.id);
            save();
        }
        else
            visibleWorks = [];
        shelfRefresh.disabled = pool.length < 2;
        const empty = earth && filters.region === 'Antarctica' ? 'noAntarcticWorks' : 'noWorks';
        if (reset)
            shelfPages.delete(active);
        listResults(shelfResults, showFullShelf ? pool : visibleWorks, pool.length, {
            empty, showAvailability: earth || showFullShelf, showRegions: earth && !filters.region,
            onPage(page) {
                shownPage = page.entries;
                if (showFullShelf)
                    shelfPages.set(active, page.page);
            },
            requestedPage: showFullShelf ? shelfPages.get(active) : 1
        });
        if (immersive(active) && syncScene)
            engine === null || engine === void 0 ? void 0 : engine.setWorks(visibleWorks, { transition: refresh || reset });
    }
    function resetEarthRegion() {
        const filters = state.filters.earth;
        if (!(filters === null || filters === void 0 ? void 0 : filters.region))
            return false;
        delete filters.region;
        delete state.batches.earth;
        shelfPages.delete('earth');
        return true;
    }
    function renderShelf() {
        var _a;
        const shelf = $('shelf');
        const filtersOpen = shelf.dataset.location === active && ((_a = shelf.querySelector('details')) === null || _a === void 0 ? void 0 : _a.open);
        shelf.dataset.location = active;
        shelf.hidden = active === 'home';
        shelf.replaceChildren();
        shelfControls = shelfResults = shelfRefresh = null;
        shownPage = [];
        if (shelf.hidden)
            return;
        if (active === 'personal') {
            renderPersonalShelf(shelf);
            return;
        }
        const earth = active === 'earth';
        const top = node('div', undefined, 'shelf-top');
        top.append(node('h2', t('works')));
        const continentButtons = new Map();
        const syncContinentButtons = () => {
            var _a;
            const current = (_a = filtersFor(state, 'earth').region) !== null && _a !== void 0 ? _a : '';
            for (const [name, control] of continentButtons)
                control.setAttribute('aria-pressed', String(name === current));
        };
        const details = node('details');
        details.open = Boolean(filtersOpen);
        details.append(node('summary', t('filters')));
        shelfControls = filterControls(active, works.filter(work => atDestination(work, active)), name => {
            updateShelf({ reset: true });
            if (earth && (name === 'region' || name === 'clear')) {
                syncContinentButtons();
                engine === null || engine === void 0 ? void 0 : engine.focusRegion(filtersFor(state, active).region);
            }
        }, { earth });
        shelf.append(top);
        if (earth) {
            const choices = node('div', undefined, 'continent-choices');
            choices.setAttribute('role', 'group');
            choices.setAttribute('aria-label', t('continents'));
            for (const name of ['', ...continents.map(([name]) => name)]) {
                const control = button(name ? regionOf(name) : t('allRegions'), () => shelfControls.setRegion(name));
                continentButtons.set(name, control);
                choices.append(control);
            }
            shelf.append(choices);
            syncContinentButtons();
        }
        details.append(shelfControls.form);
        shelfResults = node('div');
        const controls = node('div', undefined, 'actions shelf-actions');
        const browse = button(t('browseAll'), () => {
            if (browseShelves.has(active))
                browseShelves.delete(active);
            else
                browseShelves.add(active);
            browse.setAttribute('aria-pressed', String(browseShelves.has(active)));
            updateShelf({ syncScene: false });
        });
        browse.setAttribute('aria-pressed', String(browseShelves.has(active)));
        shelfRefresh = button(t('refresh'), () => {
            browseShelves.delete(active);
            browse.setAttribute('aria-pressed', 'false');
            updateShelf({ refresh: true });
        });
        controls.append(shelfRefresh, browse);
        shelf.append(details, controls, shelfResults);
        updateShelf({ syncScene: false });
    }
    let collectionPage = 1;
    function openCollection({ scroll = 0, listScroll = 0 } = {}) {
        const dialog = $('collection');
        const results = node('div');
        collectionResults = () => {
            const saved = state.saved.map(findWork).filter(Boolean);
            const selected = filterWorks(saved, filtersFor(state, 'collection'));
            listResults(results, selected, saved.length, {
                empty: saved.length ? 'noWorks' : 'noSaved',
                onPage(page) { collectionPage = page.page; },
                requestedPage: collectionPage
            });
        };
        const { form } = filterControls('collection', works, () => {
            collectionPage = 1;
            collectionResults();
        }, { collection: true });
        dialog.replaceChildren(dialogHeader(dialog, t('mySky'), true), form, results);
        collectionResults();
        show(dialog);
        dialog.scrollTop = scroll;
        results.querySelector('.works').scrollTop = listScroll;
    }
    const viewControls = $('view-controls');
    const freeFlightPanel = $('free-flight-panel');
    const freeFlightToggle = $('free-flight-toggle');
    const freeFlightKeys = $('free-flight-keys');
    const viewCommands = Object.freeze({ ArrowLeft: 'left', ArrowUp: 'up', ArrowDown: 'down', ArrowRight: 'right', '+': 'in', '=': 'in', '-': 'out' });
    const viewButtons = [...viewControls.querySelectorAll('[data-view]')];
    for (const control of viewButtons)
        control.onclick = () => engine === null || engine === void 0 ? void 0 : engine.adjustView(control.dataset.view);
    viewControls.addEventListener('keydown', event => {
        if (!viewControls.open || event.ctrlKey || event.metaKey || event.altKey)
            return;
        const command = viewCommands[event.key];
        if (command) {
            event.preventDefault();
            engine === null || engine === void 0 ? void 0 : engine.adjustView(command);
        }
    });
    function renderViewControls() {
        const free = Boolean(engine === null || engine === void 0 ? void 0 : engine.freeFlight);
        shell.dataset.freeFlight = String(free);
        freeFlightPanel.hidden = !engine || active !== 'home' || Boolean(travelling) || !desktopFlightPointer.matches;
        freeFlightKeys.hidden = !free;
        freeFlightKeys.textContent = t('freeFlightKeys');
        freeFlightToggle.textContent = t(free ? 'exitFreeFlight' : 'freeFlight');
        freeFlightToggle.setAttribute('aria-pressed', String(free));
        freeFlightToggle.setAttribute('aria-describedby', free ? freeFlightKeys.id : '');
        viewControls.hidden = !engine || Boolean(travelling) || free;
        if (viewControls.hidden)
            viewControls.open = false;
        viewControls.firstElementChild.textContent = t('viewControls');
        $('view-keys').textContent = t('viewKeys');
        for (const button of viewButtons) {
            const command = button.dataset.view;
            const label = t('view' + command[0].toUpperCase() + command.slice(1));
            if (command === 'reset')
                button.textContent = label;
            else
                button.setAttribute('aria-label', label);
        }
    }
    function exitFreeFlight() {
        engine === null || engine === void 0 ? void 0 : engine.exitFreeFlight();
        renderViewControls();
    }
    freeFlightToggle.onclick = () => {
        if (engine === null || engine === void 0 ? void 0 : engine.freeFlight)
            exitFreeFlight();
        else if (desktopFlightPointer.matches && (engine === null || engine === void 0 ? void 0 : engine.enterFreeFlight()))
            renderViewControls();
    };
    watchMedia(desktopFlightPointer, () => {
        if ((engine === null || engine === void 0 ? void 0 : engine.freeFlight) && !desktopFlightPointer.matches)
            exitFreeFlight();
        else
            renderViewControls();
    });
    window.addEventListener('keydown', event => {
        var _a, _b;
        if (!(engine === null || engine === void 0 ? void 0 : engine.freeFlight) || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
            studioView || document.querySelector('dialog[open]') ||
            ((_b = (_a = event.target).closest) === null || _b === void 0 ? void 0 : _b.call(_a, 'input,select,textarea,[contenteditable]:not([contenteditable="false"])')))
            return;
        if (event.key === 'Escape') {
            event.preventDefault();
            exitFreeFlight();
            freeFlightToggle.focus({ preventScroll: true });
        }
        else if (engine.freeFlightKey(event.code, true))
            event.preventDefault();
    });
    window.addEventListener('keyup', event => engine === null || engine === void 0 ? void 0 : engine.freeFlightKey(event.code, false));
    window.addEventListener('blur', () => engine === null || engine === void 0 ? void 0 : engine.clearFreeFlightInput());
    const destinations = $('destinations');
    function previewDestination(button) {
        engine === null || engine === void 0 ? void 0 : engine.previewDestination(button === null || button === void 0 ? void 0 : button.dataset.destination);
    }
    function focusedDestination() {
        return destinations.querySelector('button:focus-visible');
    }
    destinations.addEventListener('pointerover', event => {
        if (event.pointerType === 'mouse')
            previewDestination(event.target.closest('button'));
    });
    destinations.addEventListener('pointerleave', () => previewDestination(focusedDestination()));
    destinations.addEventListener('focusin', () => previewDestination(focusedDestination()));
    destinations.addEventListener('focusout', event => {
        if (!destinations.contains(event.relatedTarget))
            previewDestination();
    });
    function renderNavigation() {
        var _a, _b;
        document.documentElement.lang = interfaceTag();
        const chinese = state.locale === 'zh';
        const name = chinese ? brand.bilingual : brand.display;
        document.title = name + ' · ' + t('universe');
        $('home').textContent = name;
        $('home').setAttribute('aria-label', name + ' · ' + t('home'));
        $('my-sky').textContent = t('mySky');
        $('tools').textContent = t('tools');
        $('settings').textContent = t('settings');
        fillLanguageChoices($('locale'));
        $('credits').textContent = t('credits');
        $('tagline').textContent = t('tagline');
        $('skip').textContent = t('skip');
        $('explore').textContent = t('enterEarth');
        $('destinations').setAttribute('aria-label', t('destinations'));
        const focused = (_a = document.activeElement) === null || _a === void 0 ? void 0 : _a.dataset.destination;
        $('destinations').replaceChildren(...['home', ...domains.map(item => item.id)].map(id => {
            const el = button(locationName(id), () => navigate(id));
            el.dataset.destination = id;
            if (id === (travelling || active))
                el.setAttribute('aria-current', 'location');
            return el;
        }));
        if (focused)
            (_b = [...$('destinations').children].find(el => el.dataset.destination === focused)) === null || _b === void 0 ? void 0 : _b.focus();
    }
    function renderPlace() {
        var _a, _b;
        const spec = domain(active);
        shell.dataset.location = active;
        shell.dataset.travelling = String(Boolean(travelling));
        shell.dataset.fallback = String(!engine && !loading);
        $('heading').textContent = active === 'home' ? t('universe') : locationName(active);
        $('heading').dir = active === 'personal' ? 'auto' : '';
        $('subtitle').textContent = active === 'personal' ? t('creation') :
            interfaceText(state.locale === 'zh' ? (_a = spec === null || spec === void 0 ? void 0 : spec.zhSub) !== null && _a !== void 0 ? _a : '' : (_b = spec === null || spec === void 0 ? void 0 : spec.enSub) !== null && _b !== void 0 ? _b : '');
        renderSceneStatus();
        $('explore').hidden = active !== 'home';
        $('enable-3d').hidden = Boolean(engine || loading);
        $('enable-3d').textContent = t(listOnly ? 'enable3D' : 'retry');
        $('shelf').inert = Boolean(travelling);
        $('nursery').hidden = !writingDomain(active) || Boolean(travelling);
        $('nursery').textContent = t('nursery') + ' · ' + t('nurseryAction');
        $('flight').hidden = !travelling;
        $('flight-label').textContent = travelling ? t('travel') + ' ' + locationName(travelling) : '';
        $('fallback').hidden = Boolean(engine);
        renderViewControls();
        renderNavigation();
    }
    function renderSceneStatus() {
        const earthHint = (engine === null || engine === void 0 ? void 0 : engine.landPicking) ? 'rotate' : (engine === null || engine === void 0 ? void 0 : engine.mapLoading) ? 'regionsLoading' : 'regionsWithoutMap';
        const hint = $('hint');
        const text = active === 'home' ? t('intro') : active === 'personal' ?
            (personalWorks().length && engine ? t('pickStar') : '') : t(engine ? active === 'earth' ? earthHint : 'pickStar'
            : loading ? 'intro' : 'mapFallback');
        hint.textContent = text;
        $('home-list-notice').hidden = active !== 'home' || Boolean(engine || loading);
        $('home-list-notice').textContent = t('mapFallback');
        $('sky-credit').hidden = !(engine === null || engine === void 0 ? void 0 : engine.skyImage);
        $('nursery-credit').hidden = !writingDomain(active) || !(engine === null || engine === void 0 ? void 0 : engine.nurseryImage);
        $('sky-treatment').textContent = t('skyTreatment');
        $('nursery-treatment').textContent = t('skyTreatment');
    }
    function focusActiveDestination() {
      const destination = destinations.querySelector('[aria-current="location"]');
      if (destination) destination.focus({preventScroll: true});
    }
    function arrive(id) {
      const focused = document.activeElement;
      const returnToNavigation = focused === $('skip') || focused === $('explore') || Boolean(focused && focused.closest('#labels'));
        const changed = active !== id;
        const wasTravelling = Boolean(travelling);
        const resetRegion = id === 'earth' && (changed || wasTravelling) && resetEarthRegion();
        active = id;
        travelling = '';
        state.location = id;
        save();
        renderPlace();
        if (changed || resetRegion) {
            renderShelf();
            if (immersive(id))
                engine === null || engine === void 0 ? void 0 : engine.setWorks(visibleWorks, { transition: false });
        }
        revealNewStar();
        if (returnToNavigation) focusActiveDestination();
        if ((navigationIntent === null || navigationIntent === void 0 ? void 0 : navigationIntent.id) === id) {
            const { record, work } = navigationIntent;
            navigationIntent = null;
            if (record && changed) {
                const address = new URL(location.href);
                address.searchParams.set('place', id);
                address.searchParams.delete('work');
                history.pushState({ ...history.state, reverPlace: id }, '', address);
            }
            if (work)
                openReader(work.id);
        }
    }
    function navigate(id, { record = true, work } = {}) {
        if (!validDestination(id))
            return;
        if (studioView)
            closeStudio(false);
        const focused = document.activeElement;
        navigationIntent = { id, record, work, focusSkip: focused === $('explore') || Boolean(focused === null || focused === void 0 ? void 0 : focused.closest('#labels')) };
        if (id === travelling || (!travelling && id === active)) {
            if (!travelling) {
                if (id === 'home' && (engine === null || engine === void 0 ? void 0 : engine.freeFlight))
                    exitFreeFlight();
                navigationIntent = null;
                revealNewStar();
                if (work)
                    openReader(work.id);
            }
            return;
        }
        if ($('sky').getBoundingClientRect().top < -80)
            window.scrollTo({ top: 0 });
        if (engine)
            engine.navigate(id);
        else
            arrive(id);
    }
    window.addEventListener('popstate', event => {
        var _a;
        const address = new URL(location.href);
        const work = findWork(address.searchParams.get('work'));
        const explicit = address.searchParams.get('place');
        const id = work ? workDestination(work, explicit) : validDestination(explicit) ? explicit : (_a = event.state) === null || _a === void 0 ? void 0 : _a.reverPlace;
        if (!validDestination(id))
            return;
        if (listOnly !== (address.searchParams.get('view') === 'list')) {
            if (listOnly)
                address.searchParams.set('view', 'list');
            else
                address.searchParams.delete('view');
            history.replaceState(event.state, '', address);
        }
        for (const dialog of document.querySelectorAll('dialog[open]'))
            dialog.close();
        navigate(id, { record: false, work });
    });
    function select(kind, id) {
        if (kind === 'destination')
            navigate(id);
        else if (kind === 'work')
            active === 'personal' ? openPersonalReader(id) : openReader(id);
        else if (kind === 'nursery')
            openStudio(active);
        else if (kind === 'region' && active === 'earth')
            shelfControls === null || shelfControls === void 0 ? void 0 : shelfControls.setRegion(id);
    }
    function setListView(useList) {
        listOnly = useList;
        const address = new URL(location.href);
        if (useList)
            address.searchParams.set('view', 'list');
        else
            address.searchParams.delete('view');
        history.replaceState(history.state, '', address);
        if (useList) {
            engine === null || engine === void 0 ? void 0 : engine.dispose();
            engine = null;
            if (travelling)
                arrive(travelling);
            else
                renderPlace();
        }
        else
            void loadScene();
    }
    async function loadScene() {
        if (listOnly || loading || engine || typeof ResizeObserver !== 'function')
            return;
        loading = true;
        renderPlace();
        try {
            const { createUniverse } = await import('./scene.mjs');
            engine = await createUniverse($('space'), $('labels'), {
                select, arrive, assetsChanged: renderSceneStatus,
                depart(id) {
                    travelling = id;
                    renderPlace();
                    if (navigationIntent === null || navigationIntent === void 0 ? void 0 : navigationIntent.focusSkip)
                        $('skip').focus({ preventScroll: true });
                },
                lost() {
                    engine === null || engine === void 0 ? void 0 : engine.dispose();
                    engine = null;
                    if (travelling)
                        arrive(travelling);
                    else
                        renderPlace();
                }
            }, options());
            engine.options(options());
            updateSceneLanguage();
            if (active !== 'home') {
                engine.navigate(active, { instant: true, silent: true, region: active === 'earth' ? filtersFor(state, active).region : undefined });
                if (immersive(active))
                    engine.setWorks(visibleWorks, { transition: false });
            }
            revealNewStar();
            updatePause();
        }
        catch (error) {
            console.warn('Rêver 3D unavailable', error);
        }
        finally {
            loading = false;
            renderPlace();
        }
    }
    const toolIds = ['words', 'meaning', 'best', 'dictionary', 'phrase', 'creative', 'wordContext', 'check', 'writing', 'rhyme'];
    const integratedTools = new Set(['words', 'best', 'dictionary', 'phrase', 'creative', 'check', 'writing']);
    const integratedOnly = new Set(['phrase', 'creative']);
    const workbenchStudio = id => id === 'check' ? 'checker' : id;
    let languageToolFrame;
    const sendLocale = frame => {
        var _a;
        return (_a = frame === null || frame === void 0 ? void 0 : frame.contentWindow) === null || _a === void 0 ? void 0 : _a.postMessage({
            reverLocale: state.locale === 'zh' ? 1 : 0, reverScript: interfaceTag()
        }, location.origin);
    };
    window.addEventListener('message', event => {
        var _a, _b;
        if (event.origin !== location.origin || event.source !== (palindromeFrame === null || palindromeFrame === void 0 ? void 0 : palindromeFrame.contentWindow))
            return;
        if (((_a = event.data) === null || _a === void 0 ? void 0 : _a.reverLocaleReady) === true)
            sendLocale(palindromeFrame);
        if (((_b = event.data) === null || _b === void 0 ? void 0 : _b.reverDraftChanged) === true && (studioView === null || studioView === void 0 ? void 0 : studioView.id) === 'palindrome') {
            updatePalindromeSave === null || updatePalindromeSave === void 0 ? void 0 : updatePalindromeSave();
        }
    });
    function contextShortcut(getSelection) {
        const control = button(t('contextLookUpWord'), () => {
            const selection = getSelection();
            openTools();
            setTool('wordContext');
            contextTool.panel.prepare(selection);
            contextTool.panel.focus();
        });
        control.className = 'context-shortcut';
        control.hidden = !contextTool;
        control.addEventListener('pointerdown', event => { if (getSelection())
            event.preventDefault(); });
        return control;
    }
    function renderTools() {
        const dialog = $('toolkit');
        const header = dialogHeader(dialog, t('tools'));
        const nav = node('nav', undefined, 'tool-list');
        nav.setAttribute('aria-label', t('toolsList'));
        for (const id of toolIds) {
            if ((id === 'wordContext' && !contextTool) || (id === 'meaning' && !meaningTool))
                continue;
            if (!(languageCapabilities === null || languageCapabilities === void 0 ? void 0 : languageCapabilities.languageWorkbench) && integratedOnly.has(id))
                continue;
            const control = button(t(id), () => setTool(id));
            control.dataset.tool = id;
            nav.append(control);
        }
        const status = node('p', '', 'help');
        status.id = 'toolkit-status';
        if (!toolFrame) {
            toolFrame = node('iframe');
            toolFrame.addEventListener('load', () => {
                if (!toolFrame.hasAttribute('src'))
                    return;
                toolLoaded = true;
                setTool(selectedTool);
                sendLocale(toolFrame);
            });
            languageToolFrame = node('iframe');
            languageToolFrame.hidden = true;
            languageToolFrame.addEventListener('load', () => {
                var _a;
                if (languageToolFrame.hasAttribute('src') && integratedTools.has(selectedTool)) {
                    const bridge = (_a = languageToolFrame.contentWindow) === null || _a === void 0 ? void 0 : _a.reverLanguageWorkbench;
                    bridge === null || bridge === void 0 ? void 0 : bridge.select(workbenchStudio(selectedTool));
                    bridge === null || bridge === void 0 ? void 0 : bridge.setLocale(interfaceTag());
                }
            });
            dialog.append(header, nav, status, toolFrame, languageToolFrame);
        }
        else {
            dialog.firstChild.replaceWith(header);
            dialog.children[1].replaceWith(nav);
        }
        for (const panel of [contextTool === null || contextTool === void 0 ? void 0 : contextTool.panel, rhymeTool, meaningTool]) {
            if (!panel)
                continue;
            if (!panel.root.isConnected)
                toolFrame.before(panel.root);
            panel.update();
        }
        setTool(selectedTool);
    }
    function setTool(id) {
        var _a;
        selectedTool = id;
        for (const button of $('toolkit').querySelectorAll('[data-tool]')) {
            button.setAttribute('aria-pressed', String(button.dataset.tool === id));
        }
        const status = $('toolkit-status');
        const localPanels = { wordContext: contextTool === null || contextTool === void 0 ? void 0 : contextTool.panel, rhyme: rhymeTool, meaning: meaningTool };
        for (const [name, panel] of Object.entries(localPanels)) {
            if (panel)
                panel.root.hidden = name !== id;
        }
        languageToolFrame.hidden = true;
        if (localPanels[id]) {
            status.hidden = toolFrame.hidden = true;
            return;
        }
        if ((languageCapabilities === null || languageCapabilities === void 0 ? void 0 : languageCapabilities.languageWorkbench) && integratedTools.has(id)) {
            status.hidden = toolFrame.hidden = true;
            languageToolFrame.hidden = false;
            languageToolFrame.title = t(id);
            if (!languageToolFrame.hasAttribute('src'))
                languageToolFrame.src = '../language-workbench?studio=' + workbenchStudio(id);
            else {
                const bridge = (_a = languageToolFrame.contentWindow) === null || _a === void 0 ? void 0 : _a.reverLanguageWorkbench;
                bridge === null || bridge === void 0 ? void 0 : bridge.select(workbenchStudio(id));
                bridge === null || bridge === void 0 ? void 0 : bridge.setLocale(interfaceTag());
            }
            return;
        }
        status.textContent = id === 'rhyme' ? t('reserved') : toolkitReady ? '' : t('engineOff');
        status.hidden = !status.textContent;
        toolFrame.hidden = !toolkitReady || id === 'rhyme';
        if (toolFrame.hidden)
            return;
        toolFrame.title = t(id);
        if (!toolFrame.hasAttribute('src'))
            toolFrame.src = '../studio?embed=universe#' + id;
        else if (toolLoaded && toolFrame.contentWindow.location.hash !== '#' + id)
            toolFrame.contentWindow.location.hash = id;
    }
    function openTools() {
        if (!toolFrame)
            renderTools();
        show($('toolkit'));
    }
    fetch('../api/universe-tools')
        .then(response => response.ok && response.json())
        .then(capabilities => {
        languageCapabilities = capabilities;
        toolkitReady = (capabilities === null || capabilities === void 0 ? void 0 : capabilities.studio) === true;
        verifyReady = (capabilities === null || capabilities === void 0 ? void 0 : capabilities.verify) === true;
        updateVerse === null || updateVerse === void 0 ? void 0 : updateVerse();
        mountSuggestions === null || mountSuggestions === void 0 ? void 0 : mountSuggestions();
        if (toolFrame)
            renderTools();
        if ($('studio-verification'))
            $('studio-verification').hidden = !verifyReady;
        if ((capabilities === null || capabilities === void 0 ? void 0 : capabilities.wordContext) === true) {
            import('./word-context.mjs').then(({ createWordContext, readWordSelection, draftWordSelection }) => {
                contextTool = {
                    panel: createWordContext({ t, node, button, interpretation: capabilities.interpretation === true }),
                    readSelection: readWordSelection, draftSelection: draftWordSelection
                };
                for (const control of document.querySelectorAll('.context-shortcut'))
                    control.hidden = false;
                if (toolFrame)
                    renderTools();
            }).catch(() => { });
        }
        if ((capabilities === null || capabilities === void 0 ? void 0 : capabilities.rhyme) === true) {
            import('./rhyme.mjs').then(({ createRhymeTool }) => {
                rhymeTool = createRhymeTool({ t, node });
                if (toolFrame)
                    renderTools();
            }).catch(() => { });
        }
        if ((capabilities === null || capabilities === void 0 ? void 0 : capabilities.meaning) === true) {
            import('./meaning.mjs').then(({ createMeaningTool }) => {
                meaningTool = createMeaningTool({ t, node, link });
                if (toolFrame)
                    renderTools();
            }).catch(() => { });
        }
    })
        .catch(() => { });
    let palindromeFrame, pendingPalindrome, updatePalindromeSave;
    function boundSlot(studio, id) {
        return Object.keys(state.personal.bindings).find(slot => slot.startsWith(studio + '/') && state.personal.bindings[slot] === id);
    }
    function seedPalindrome() {
        var _a, _b;
        const bridge = (_a = palindromeFrame === null || palindromeFrame === void 0 ? void 0 : palindromeFrame.contentWindow) === null || _a === void 0 ? void 0 : _a.reverUniversePersonal;
        if (!pendingPalindrome || !bridge)
            return;
        if (pendingPalindrome.work)
            bridge.open(pendingPalindrome.work, (_b = boundSlot('palindrome', pendingPalindrome.work.id)) === null || _b === void 0 ? void 0 : _b.slice(11));
        else
            palindromeFrame.contentWindow.reverUniverseDraft(pendingPalindrome.title);
        pendingPalindrome = null;
    }
    function studioTitle(id) {
        const name = local(domain(id));
        return state.locale === 'zh' ? name + t('studio') : name + ' ' + t('studio');
    }
    function draftObservation(id, draft, rules) {
        const result = observeDraft(id, draft, { ...rules, language: state.locale });
        switch (id) {
            case 'acrostic':
                return [t('initialsObserved') + ' · ' + (result.initials || '—'),
                    draft.trim() && result.matches !== null ? t(result.matches ? 'exactInitials' : 'differentInitials') : ''].filter(Boolean).join(' · ');
            case 'lipogram':
                return result.occurrences === null ? t('omissionUnknown') : t('omissionObserved') + ' · ' + result.occurrences;
            case 'wordplay':
                if (rules.pattern === 'mirror')
                    return draft.trim() ? t(result.mirror ? 'mirrorComplete' : 'mirrorDraft') : '';
                return result.missing ? t('missingAlphabet') + ' · ' + result.missing : t('completeAlphabet');
            case 'poetry':
                return t('linesObserved') + ' · ' + result.lines + ' / ' + t('stanzasObserved') + ' · ' + result.stanzas;
            default:
                return t('wordsObserved') + ' · ' + result.words;
        }
    }
    function personalSaveControls(studio, snapshot, { slot, chosen, initialTitle = '' } = {}) {
        var _a, _b;
        const form = node('form', undefined, 'personal-save personal-controls');
        const status = node('p', '', 'help');
        status.setAttribute('role', 'status');
        const title = slot && node('input');
        if (title) {
            title.maxLength = 90;
            title.dir = 'auto';
            title.value = (_b = (_a = chosen === null || chosen === void 0 ? void 0 : chosen.title) !== null && _a !== void 0 ? _a : state.draftTitles[slot]) !== null && _b !== void 0 ? _b : initialTitle;
            const label = node('label', t('personalTitle'));
            label.append(title);
            form.append(label);
            title.addEventListener('input', () => {
                if (chosen)
                    chosen.title = title.value;
                else
                    state.draftTitles[slot] = title.value;
                save();
            });
        }
        const submit = node('button', t(studioView.personalId || state.personal.bindings[slot] ? 'personalUpdate' : 'personalSave'));
        const visit = button(t('personalReturn'), () => navigate('personal'));
        const savedId = studioView.personalId || state.personal.bindings[slot];
        const studioAtOpen = studioView;
        const baselines = studioAtOpen.baselines;
        const baseline = (key, id) => {
            var _a, _b;
            if (!baselines.has(key))
                baselines.set(key, (_b = (_a = state.personal.entries.find(item => item.id === id)) === null || _a === void 0 ? void 0 : _a.updated) !== null && _b !== void 0 ? _b : null);
            return baselines.get(key);
        };
        if (slot)
            baseline(slot, savedId);
        visit.hidden = !savedId;
        if (!slot) {
            let draftId;
            updatePalindromeSave = () => {
                const value = snapshot();
                if (!value || draftId === value.id)
                    return;
                draftId = value.id;
                const id = value.id.startsWith('private-') ? value.id.slice(8) : state.personal.bindings['palindrome/' + value.id];
                const saved = state.personal.entries.find(item => item.id === id);
                baseline('palindrome/' + value.id, id);
                submit.textContent = t(saved ? 'personalUpdate' : 'personalSave');
                visit.hidden = !saved;
                status.textContent = '';
            };
            updatePalindromeSave();
        }
        form.append(submit, visit, status);
        form.addEventListener('submit', async (event) => {
            var _a, _b, _c, _d;
            event.preventDefault();
            const value = snapshot();
            if (!((_a = value === null || value === void 0 ? void 0 : value.text) === null || _a === void 0 ? void 0 : _a.trim())) {
                status.textContent = t('personalEmptyDraft');
                return;
            }
            if (value.text.length > personalTextLimit) {
                status.textContent = t('personalTooLong');
                return;
            }
            const titleValue = ((_c = (_b = title === null || title === void 0 ? void 0 : title.value) !== null && _b !== void 0 ? _b : value.title) !== null && _c !== void 0 ? _c : '').trim().slice(0, 90) || t('personalUntitled');
            const draftSlot = slot || 'palindrome/' + value.id;
            const restoredId = ((_d = value.id) === null || _d === void 0 ? void 0 : _d.startsWith('private-')) ? value.id.slice(8) : state.personal.bindings['palindrome/' + value.forkedFrom];
            const id = slot ? studioAtOpen.personalId : restoredId;
            const originSlot = value.forkedFrom ? 'palindrome/' + value.forkedFrom : draftSlot;
            const expectedUpdated = baseline(originSlot, id !== null && id !== void 0 ? id : state.personal.bindings[draftSlot]);
            submit.disabled = true;
            let work;
            let added = false;
            try {
                work = await changePersonal(galaxy => {
                    const count = galaxy.entries.length;
                    const result = writePersonalWork(galaxy, { id, slot: draftSlot, studio, title: titleValue, text: value.text, options: value.options, expectedUpdated });
                    added = galaxy.entries.length > count;
                    return result;
                });
            }
            finally {
                submit.disabled = false;
            }
            if (!work)
                return;
            baselines.set(draftSlot, work.updated);
            baselines.set(originSlot, work.updated);
            submit.textContent = t('personalUpdate');
            visit.hidden = false;
            const inCurrentFilter = showPersonalPage(work.id);
            status.textContent = t(personalSavedOnDisk ? (inCurrentFilter || work.archived ? 'personalSaved' : 'personalFiltered') : 'storage');
            if (title && !title.value.trim())
                title.value = work.title;
            if (added) {
                pendingBirth = work.id;
            }
            if (active === 'personal') {
                renderShelf();
                engine === null || engine === void 0 ? void 0 : engine.setWorks(visibleWorks, { transition: false });
                renderSceneStatus();
            }
        });
        return form;
    }
    function renderStudio({ verseOpen } = {}) {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k;
        const host = $('studio');
        const { id, work } = studioView;
        mountSuggestions = null;
        updateVerse = null;
        updatePalindromeSave = null;
        const heading = node('h1', studioTitle(id));
        heading.tabIndex = -1;
        const back = button(t('back'), () => closeStudio());
        const blank = button(t('blank'), () => {
            if (id === 'palindrome') {
                pendingPalindrome = { title: '' };
                seedPalindrome();
                studioView.personalId = null;
                renderStudio().focus();
            }
            else {
                studioView.work = null;
                studioView.personalId = null;
                studioView.freshSlot = 'draft-' + crypto.randomUUID();
                renderStudio().focus();
            }
        });
        const inspiration = work ? node('p', t('inspiration') + ' · ' + work.title, 'meta') : node('p', '', 'meta');
        inspiration.hidden = !work;
        const actions = node('div', undefined, 'actions');
        actions.append(back, blank);
        if (id === 'palindrome') {
            if (!palindromeFrame) {
                palindromeFrame = node('iframe');
                palindromeFrame.addEventListener('load', () => {
                    sendLocale(palindromeFrame);
                    seedPalindrome();
                    updatePalindromeSave === null || updatePalindromeSave === void 0 ? void 0 : updatePalindromeSave();
                });
                palindromeFrame.src = '../app/palindrome-editor.html?embed=universe';
            }
            palindromeFrame.title = studioTitle(id);
            palindromeFrame.hidden = false;
            // Keep a loaded frame attached, including across locale and modal changes.
            for (const child of [...host.children]) {
                if (child !== palindromeFrame)
                    child.remove();
            }
            const saveWork = personalSaveControls(id, () => { var _a, _b; return (_b = (_a = palindromeFrame.contentWindow) === null || _a === void 0 ? void 0 : _a.reverUniversePersonal) === null || _b === void 0 ? void 0 : _b.current(); });
            actions.classList.add('palindrome-studio-actions');
            const extras = node('details', undefined, 'palindrome-studio-extras');
            const tools = node('div', undefined, 'actions');
            tools.append(blank);
            for (const id of ['dictionary', 'words']) {
                tools.append(button(t(id === 'dictionary' ? 'dictionary' : 'words'), () => {
                    openTools();
                    setTool(id);
                }));
            }
            extras.append(node('summary', t('palindromeMoreActions')), tools);
            actions.append(saveWork, extras);
            host.prepend(heading, actions, inspiration);
            if (!palindromeFrame.parentNode)
                host.append(palindromeFrame);
        }
        else {
            if (palindromeFrame)
                palindromeFrame.hidden = true;
            for (const child of [...host.children]) {
                if (child !== palindromeFrame)
                    child.remove();
            }
            const personal = state.personal.entries.find(item => item.id === studioView.personalId);
            const slot = (_a = (personal && boundSlot(id, personal.id))) !== null && _a !== void 0 ? _a : id + '/' + (personal ? 'private-' + personal.id : (_c = (_b = studioView.freshSlot) !== null && _b !== void 0 ? _b : work === null || work === void 0 ? void 0 : work.id) !== null && _c !== void 0 ? _c : 'blank');
            const copies = Array.isArray(state.draftCopies[slot]) ? state.draftCopies[slot] : [];
            const chosen = copies[state.draftSelection[slot] - 1];
            const version = node('label', t('draftVersions'), 'draft-rule');
            version.hidden = copies.length === 0;
            if (copies.length) {
                const choices = node('select');
                choices.id = 'studio-versions';
                choices.append(new Option(t('primaryDraft'), '0'), ...copies.map((_, i) => new Option(t('importedDraft') + ' ' + (i + 1), i + 1)));
                choices.value = chosen ? state.draftSelection[slot] : '0';
                choices.addEventListener('change', () => {
                    var _a;
                    state.draftSelection[slot] = Number(choices.value);
                    save();
                    renderStudio();
                    (_a = $('studio-versions')) === null || _a === void 0 ? void 0 : _a.focus();
                });
                version.append(choices);
            }
            const label = node('label', t('draft'));
            label.htmlFor = 'studio-draft';
            const draft = node('textarea');
            draft.id = label.htmlFor;
            draft.dir = 'auto';
            actions.append(contextShortcut(() => contextTool === null || contextTool === void 0 ? void 0 : contextTool.draftSelection(draft)));
            const text = (_e = (_d = chosen === null || chosen === void 0 ? void 0 : chosen.text) !== null && _d !== void 0 ? _d : state.drafts[slot]) !== null && _e !== void 0 ? _e : personal === null || personal === void 0 ? void 0 : personal.text;
            const savedRules = chosen ? chosen.options : (_f = state.draftOptions[slot]) !== null && _f !== void 0 ? _f : personal === null || personal === void 0 ? void 0 : personal.options;
            draft.value = typeof text === 'string' ? text : '';
            const rules = {
                target: typeof (savedRules === null || savedRules === void 0 ? void 0 : savedRules.target) === 'string' ? savedRules.target : (id === 'lipogram' ? (_g = work === null || work === void 0 ? void 0 : work.omit) !== null && _g !== void 0 ? _g : 'e' : ''),
                pattern: (_h = savedRules === null || savedRules === void 0 ? void 0 : savedRules.pattern) !== null && _h !== void 0 ? _h : 'alphabet'
            };
            const rule = node('label', '', 'draft-rule');
            const observation = node('output', '', 'draft-observation');
            observation.htmlFor = draft.id;
            const verification = node('div', undefined, 'actions');
            verification.hidden = !verifyReady;
            const verifyStatus = node('p', '', 'help');
            verifyStatus.setAttribute('role', 'status');
            let revision = 0, verifying = false;
            const verify = button(t('verifyLanguage'), async () => {
                const started = revision;
                verifying = verify.disabled = true;
                verifyStatus.textContent = t('verifyWorking');
                let result;
                try {
                    const response = await fetch('../api/universe-verify', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ studio: id, text: draft.value, target: verificationTarget() })
                    });
                    if (response.ok)
                        result = await response.json();
                }
                catch {
                    // A restarted local service leaves the draft and local observations usable.
                }
                if (started === revision) {
                    const key = { pass: 'verifyPassed', fail: 'verifyFailed', pending: 'verifyPending', unverified: 'verifyUnverified' }[result === null || result === void 0 ? void 0 : result.state];
                    verifyStatus.textContent = t(key !== null && key !== void 0 ? key : 'verifyUnavailable');
                }
                verifying = false;
                verify.disabled = !canVerifyDraft();
            });
            const verificationTarget = () => rules.target.replace(/\s+/gu, '');
            const canVerifyDraft = () => draft.value.trim() && draft.value.length <= 8000 && (id === 'lipogram'
                ? /^[a-z]$/i.test(verificationTarget()) : /^[a-z]{1,80}$/i.test(verificationTarget()));
            if (['acrostic', 'lipogram'].includes(id)) {
                verification.id = 'studio-verification';
                verification.append(verify, node('p', t('verifyLanguageScope'), 'help'), verifyStatus);
            }
            else
                verification.hidden = true;
            function invalidateVerification() {
                revision++;
                verifyStatus.textContent = '';
                verify.disabled = verifying || !canVerifyDraft();
            }
            const updateObservation = () => { observation.textContent = draftObservation(id, draft.value, rules); };
            let suggestions;
            mountSuggestions = () => {
                var _a;
                const writer = (_a = { motto: 'slogan', wordplay: 'creative', lipogram: 'creative' }[id]) !== null && _a !== void 0 ? _a : id;
                if (suggestions || !(languageCapabilities === null || languageCapabilities === void 0 ? void 0 : languageCapabilities.studio))
                    return;
                const previous = () => { var _a; return (_a = (chosen ? chosen.options : state.draftOptions[slot])) !== null && _a !== void 0 ? _a : {}; };
                suggestions = mountStudioWriting(draft, {
                    studio: writer, preserveSelectedMeaning: id === 'lipogram',
                    t: ([en, zh]) => state.locale === 'zh' ? interfaceText(zh) : en,
                    stored: savedRules === null || savedRules === void 0 ? void 0 : savedRules.writing,
                    onChange(writing) {
                        const settings = { ...previous(), writing };
                        if (chosen)
                            chosen.options = settings;
                        else
                            state.draftOptions[slot] = settings;
                        save();
                    },
                    baseRules() {
                        if (id === 'poetry')
                            return verseConstraints(previous());
                        const restricted = rules.target.replace(/\s+/gu, '');
                        if (id === 'acrostic')
                            return /^[a-z]{1,32}$/iu.test(restricted) ?
                                { acrostic: restricted, lineCount: restricted.length } : null;
                        if (id === 'lipogram')
                            return /^[a-z]$/iu.test(restricted) ? { excludeLetters: restricted } : null;
                        return {};
                    }
                });
                status.before(suggestions.root);
            };
            if (['acrostic', 'lipogram', 'wordplay'].includes(id)) {
                const wordplay = id === 'wordplay';
                const control = node(wordplay ? 'select' : 'input');
                const key = wordplay ? 'pattern' : 'target';
                if (wordplay) {
                    control.append(new Option(t('patternAlphabet'), 'alphabet'));
                    if (rules.pattern === 'mirror')
                        control.append(new Option(t('legacyMirrorPattern'), 'mirror'));
                }
                else
                    control.maxLength = id === 'lipogram' ? 8 : 80;
                control.value = rules[key];
                rule.append(t(wordplay ? 'studioPattern' : id + 'Target'), control);
                control.addEventListener(wordplay ? 'change' : 'input', () => {
                    rules[key] = control.value;
                    if (chosen)
                        chosen.options = { ...chosen.options, ...rules };
                    else
                        state.draftOptions[slot] = { ...state.draftOptions[slot], ...rules };
                    save();
                    updateObservation();
                    invalidateVerification();
                    suggestions === null || suggestions === void 0 ? void 0 : suggestions.invalidate();
                });
            }
            else
                rule.hidden = true;
            const status = node('p', t(session.durable ? 'editing' : 'storage'), 'help');
            draft.addEventListener('input', () => {
                if (chosen)
                    chosen.text = draft.value;
                else
                    state.drafts[slot] = draft.value;
                save();
                status.textContent = t(session.durable ? 'editing' : 'storage');
                updateObservation();
                invalidateVerification();
            });
            updateObservation();
            invalidateVerification();
            const saveWork = personalSaveControls(id, () => ({
                text: draft.value, options: { ...savedRules, ...(chosen ? chosen.options : state.draftOptions[slot]), ...rules }
            }), { slot, chosen, initialTitle: (_j = personal === null || personal === void 0 ? void 0 : personal.title) !== null && _j !== void 0 ? _j : (_k = state.personal.entries.find(item => item.id === state.personal.bindings[slot])) === null || _k === void 0 ? void 0 : _k.title });
            host.prepend(heading, actions, inspiration, node('p', t(id + 'Prompt')), version, rule, label, draft, saveWork, observation, verification, status);
            mountSuggestions();
            if (id === 'poetry') {
                import('./verse.mjs').then(({ createVersePanel }) => {
                    if (!draft.isConnected || (studioView === null || studioView === void 0 ? void 0 : studioView.id) !== id)
                        return;
                    const panel = createVersePanel(draft, {
                        t, node, settings: {
                            syllables: typeof (savedRules === null || savedRules === void 0 ? void 0 : savedRules.syllables) === 'string' ? savedRules.syllables : '',
                            scheme: typeof (savedRules === null || savedRules === void 0 ? void 0 : savedRules.scheme) === 'string' ? savedRules.scheme : ''
                        },
                        onChange(key, value) {
                            const settings = { ...(chosen ? chosen.options : state.draftOptions[slot]), [key]: value };
                            if (chosen)
                                chosen.options = settings;
                            else
                                state.draftOptions[slot] = settings;
                            save();
                            suggestions === null || suggestions === void 0 ? void 0 : suggestions.invalidate();
                        },
                        available: () => (languageCapabilities === null || languageCapabilities === void 0 ? void 0 : languageCapabilities.verifyVerse) === true
                    });
                    if (verseOpen !== undefined)
                        panel.root.open = verseOpen;
                    observation.after(panel.root);
                    updateVerse = panel.update;
                }).catch(() => { });
            }
        }
        return heading;
    }
    function openStudio(id, work, { personalId, fresh = false, draftSlot } = {}) {
        if (!writingDomain(id))
            return;
        pendingPalindrome = null;
        const collection = $('collection'), reader = $('reader');
        const restoreCollection = collection.open ? { scroll: collection.scrollTop, listScroll: collection.querySelector('.works').scrollTop } : null;
        const restoreReader = reader.open && readerWork ? { id: readerWork.id, scroll: reader.querySelector('.reader-body').scrollTop } : null;
        const restorePersonal = reader.open && personalReader ? { id: personalReader, scroll: reader.querySelector('.reader-body').scrollTop } : null;
        studioView = { id, work, personalId, restoreReader, restoreCollection, restorePersonal, baselines: new Map(),
            freshSlot: draftSlot !== null && draftSlot !== void 0 ? draftSlot : (fresh && id !== 'palindrome' ? 'draft-' + crypto.randomUUID() : undefined) };
        reader.close();
        collection.close();
        if (id === 'palindrome') {
            if (personalId)
                pendingPalindrome = { work: state.personal.entries.find(item => item.id === personalId) };
            else if (work || fresh)
                pendingPalindrome = { title: work ? t('inspiration') + ' · ' + work.title : '' };
        }
        $('studio').hidden = false;
        shell.hidden = document.querySelector('.footer').hidden = true;
        document.body.classList.toggle('universe-open', false);
        renderStudio().focus();
        seedPalindrome();
        updatePause();
    }
    function closeStudio(restore = true) {
        if (!studioView)
            return;
        const { restoreCollection, restoreReader, restorePersonal } = studioView;
        studioView = null;
        mountSuggestions = null;
        updateVerse = null;
        updatePalindromeSave = null;
        $('studio').hidden = true;
        shell.hidden = document.querySelector('.footer').hidden = false;
        document.body.classList.toggle('universe-open', true);
        if (restore && restoreCollection)
            openCollection(restoreCollection);
        if (restore && restoreReader)
            openReader(restoreReader.id, restoreReader.scroll);
        if (restore && restorePersonal)
            openPersonalReader(restorePersonal.id, restorePersonal.scroll);
        if (active === 'personal')
            renderShelf();
        if (restore && !document.querySelector('dialog[open]')) focusActiveDestination();
        updatePause();
        if (restore)
            revealNewStar();
    }
    function translateStudio() {
        var _a, _b;
        const draft = $('studio-draft');
        const selection = draft && [draft.selectionStart, draft.selectionEnd, draft.selectionDirection];
        const scroll = draft && [draft.scrollTop, draft.scrollLeft];
        const verseOpen = (_a = $('studio').querySelector('.verse-check')) === null || _a === void 0 ? void 0 : _a.open;
        const constraintsOpen = (_b = $('studio').querySelector('.studio-writing .constraint-panel')) === null || _b === void 0 ? void 0 : _b.open;
        renderStudio({ verseOpen });
        const editor = $('studio-draft');
        if (editor && selection) {
            editor.setSelectionRange(...selection);
            [editor.scrollTop, editor.scrollLeft] = scroll;
        }
        const constraints = $('studio').querySelector('.studio-writing .constraint-panel');
        if (constraints && constraintsOpen !== undefined)
            constraints.open = constraintsOpen;
    }
    function personalArchiveControls() {
        const panel = node('section', undefined, 'personal-archive');
        const download = button(t('archiveExport'), () => {
            const content = new Blob([JSON.stringify(makePersonalArchive(state), null, 2)], { type: 'application/json' });
            const downloadLink = node('a');
            downloadLink.href = URL.createObjectURL(content);
            downloadLink.download = 'rever-personal-archive.json';
            downloadLink.click();
            setTimeout(() => URL.revokeObjectURL(downloadLink.href), 1000);
        });
        const label = node('label', t('archiveImport'));
        const input = node('input');
        input.type = 'file';
        input.accept = 'application/json,.json';
        label.append(input);
        const status = node('p', '', 'help');
        status.setAttribute('role', 'status');
        input.addEventListener('change', async () => {
            const file = input.files[0];
            if (!file)
                return;
            input.disabled = true;
            try {
                if (file.size > 12000000)
                    throw Error('Archive too large');
                const archive = JSON.parse(await file.text());
                const result = await changePersonal(() => mergePersonalArchive(state, archive));
                save();
                status.textContent = [t('archiveFavoriteCount') + ' · ' + result.favorites,
                    t('archiveDraftCount') + ' · ' + result.drafts,
                    result.works ? t('archiveWorkCount') + ' · ' + result.works : '',
                    result.revisions ? t('archiveRevisionCount') + ' · ' + result.revisions : '',
                    result.unavailable ? t('archiveMissingCount') + ' · ' + result.unavailable : '',
                    session.durable && personalSavedOnDisk ? '' : t('storage')].filter(Boolean).join(' / ');
                if (studioView && result.drafts)
                    renderStudio();
                if (active === 'personal') {
                    renderPlace();
                    renderShelf();
                    engine === null || engine === void 0 ? void 0 : engine.setWorks(visibleWorks, { transition: false });
                }
                updateSceneLanguage();
            }
            catch {
                status.textContent = t('archiveInvalid');
            }
            finally {
                input.value = '';
                input.disabled = false;
            }
        });
        panel.append(node('h3', t('personalArchive')), node('p', t('archiveHelp'), 'help'), download, label, status);
        return panel;
    }
    function fillLanguageChoices(select) {
        const choices = {
            multilingual: [t('multilingual'), interfaceTag()],
            'zh-Hans': ['简体中文', 'zh-Hans'],
            'zh-Hant': ['繁體中文', 'zh-Hant'],
            en: ['English', 'en']
        };
        select.setAttribute('aria-label', t('globalLanguage'));
        select.replaceChildren(...languageModes.map(mode => {
            const [description, tag] = choices[mode];
            const option = new Option(description, mode);
            option.lang = tag;
            return option;
        }));
        select.value = state.languageMode;
    }
    let languageChange = 0;
    async function setLanguageMode(mode) {
        if (!languageModes.includes(mode))
            return;
        const request = ++languageChange;
        if (mode === 'zh-Hant' && !traditional) {
            try {
                traditional = await loadTraditionalChinese();
            }
            catch {
                if (request !== languageChange)
                    return;
                $('announcement').textContent = t('scriptLoadFailed');
                fillLanguageChoices($('locale'));
                if ($('preferences').open)
                    fillLanguageChoices($('preferences-language'));
                return;
            }
        }
        if (request !== languageChange)
            return;
        state.languageMode = mode;
        save();
        renderPlace();
        renderShelf();
        if (studioView)
            translateStudio();
        if (toolFrame)
            renderTools();
        sendLocale(toolFrame);
        sendLocale(palindromeFrame);
        updateSceneLanguage();
        if ($('preferences').open) {
            openPreferences();
            $('preferences-language').focus();
        }
    }
    function openPreferences() {
        const dialog = $('preferences');
        dialog.replaceChildren(dialogHeader(dialog, t('settings')));
        for (const key of ['low', 'reduced']) {
            const label = node('label', undefined, 'preference');
            const checkbox = node('input');
            checkbox.type = 'checkbox';
            checkbox.checked = state[key];
            checkbox.addEventListener('change', () => {
                state[key] = checkbox.checked;
                engine === null || engine === void 0 ? void 0 : engine.options(options());
                save();
            });
            label.append(checkbox, ' ' + t(key));
            dialog.append(label);
        }
        if (motion.matches)
            dialog.append(node('p', t('reducedSystem'), 'help'));
        const languageLabel = node('label', t('globalLanguage'), 'preference');
        const language = node('select');
        language.id = 'preferences-language';
        fillLanguageChoices(language);
        language.addEventListener('change', () => setLanguageMode(language.value));
        languageLabel.append(language);
        dialog.append(languageLabel);
        const changeView = button(t(engine ? 'listView' : listOnly ? 'enable3D' : 'retry'), () => {
            dialog.close();
            setListView(Boolean(engine));
        });
        changeView.disabled = loading;
        dialog.append(changeView);
        if (engine === null || engine === void 0 ? void 0 : engine.missingDetails) {
            dialog.append(button(t('retry'), () => {
                dialog.close();
                engine === null || engine === void 0 ? void 0 : engine.dispose();
                engine = null;
                void loadScene();
            }));
        }
        dialog.append(personalArchiveControls());
        show(dialog);
    }
    function openCredits() {
        const dialog = $('attribution');
        const list = node('ul');
        for (const [credit, url] of [
            ['Blue Marble · NASA/Goddard Space Flight Center Scientific Visualization Studio; Reto Stöckli (NASA/GSFC)', 'https://svs.gsfc.nasa.gov/2915/'],
            ['Blue Marble cloud composite · NASA Goddard Space Flight Center; Reto Stöckli and Robert Simmon', 'https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/'],
            ['M51 · NASA, ESA, S. Beckwith (STScI), and The Hubble Heritage Team (STScI/AURA) · CC BY 4.0', 'https://esahubble.org/images/heic0506a/'],
            ['NGC 602 · NASA, ESA and the Hubble Heritage Team (STScI/AURA)-ESA/Hubble Collaboration · CC BY 4.0', 'https://esahubble.org/images/heic0702a/'],
            ['Natural Earth · Admin 0 Map Units 5.1.1', 'https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-admin-0-details/'],
            ['Three.js r180 · MIT', 'https://github.com/mrdoob/three.js/tree/r180'],
            ['Three Globe 2.41.12 · MIT', 'https://github.com/vasturiano/three-globe']
        ]) {
            const row = node('li');
            row.append(link(credit, url));
            list.append(row);
        }
        dialog.replaceChildren(dialogHeader(dialog, t('credits')), list, link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'));
        show(dialog);
    }
    $('home').onclick = () => navigate('home');
    $('explore').onclick = () => navigate('earth');
    $('skip').onclick = () => engine === null || engine === void 0 ? void 0 : engine.skip();
    $('nursery').onclick = () => openStudio(active);
    $('enable-3d').onclick = () => setListView(false);
    $('my-sky').onclick = openCollection;
    $('tools').onclick = openTools;
    $('settings').onclick = openPreferences;
    $('credits').onclick = openCredits;
    $('locale').onchange = () => setLanguageMode($('locale').value);
    watchMedia(motion, () => engine === null || engine === void 0 ? void 0 : engine.options(options()));
    window.addEventListener('rever-personal-storage', () => {
        if (!session.refreshPersonal())
            return;
        updateSceneLanguage();
        if (active === 'personal' && !studioView) {
            renderPlace();
            renderShelf();
            engine === null || engine === void 0 ? void 0 : engine.setWorks(visibleWorks, { transition: false });
        }
    });
    window.addEventListener('storage', event => {
        if (event.key !== personalStorageKey || !session.refreshPersonal())
            return;
        updateSceneLanguage();
        renderPlace();
        if (active === 'personal') {
            renderShelf();
            if (!travelling)
                engine === null || engine === void 0 ? void 0 : engine.setWorks(visibleWorks, { transition: false });
        }
    });
    const resetInitialEarthRegion = active === 'earth' && resetEarthRegion();
    renderPlace();
    renderShelf();
    if (initialScriptUnavailable)
        $('announcement').textContent = t('scriptLoadFailed');
    if (linkedWork || validDestination(requestedPlace) || resetInitialEarthRegion) {
        state.location = active;
        save();
        if (linkedWork)
            openReader(linkedWork.id);
    }
    void loadScene();
}
