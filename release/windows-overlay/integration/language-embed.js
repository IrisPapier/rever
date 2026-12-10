// SPDX-License-Identifier: AGPL-3.0-only
import { mountConstraints } from '/constraint-controls.js';
import { brand, brandCopy } from '/universe/brand.mjs';
import { loadTraditionalChinese } from '/universe/chinese-script.mjs';
import { candidatePresentation, organizeWorkbench } from '/workbench-view.js';
const kind = document.getElementById('kind');
const editor = document.getElementById('draft');
const rules = document.getElementById('rules');
const filters = document.getElementById('filters');
const page = document.documentElement;
if (new URLSearchParams(location.search).get('debug') === '1')
    page.classList.add('rever-debug');
for (const control of [rules, filters, document.getElementById('preferred')])
    control.readOnly = true;
let locale = 'en';
let requestedLocale = locale;
let traditional;
const zh = value => locale === 'zh-Hant' && traditional ? traditional(value) : value;
const t = pair => locale === 'en' ? pair[0] : zh(pair[1]);
const settings = mountConstraints(kind, rules, filters, t);
const updateStructure = organizeWorkbench(t);
window.reverProductRecommendation = settings.options;
window.reverProductPresentCandidate = candidatePresentation(t);
const findStatus = {
    empty: ['No matching result was found. Try changing the input or filters.', '未找到匹配结果。请尝试调整文字或筛选条件。'],
    busy: ['Language tools are busy. Try again shortly.', '语言工具正忙，请稍后重试。'],
    fallback: ['Some language checks were unavailable. Review the results shown.', '部分语言检查暂不可用，请核对当前结果。'],
    pending: ['More text is needed for a complete check.', '需要更多文字才能完成核验。'],
    unverified: ['Some checks could not be completed.', '部分检查暂无法完成。'],
    unavailable: ['The language service is temporarily unavailable.', '语言服务暂不可用。']
};
window.reverProductStatus = result => {
    var _a, _b, _c;
    if (page.classList.contains('rever-debug'))
        return [result.state, result.elapsedMs + ' ms', result.message,
            ...((_a = result.warnings) !== null && _a !== void 0 ? _a : []).map(row => row.message)].filter(Boolean).join(' · ');
    if (((_b = result.feasibility) === null || _b === void 0 ? void 0 : _b.state) === 'conflict')
        return t(['The conditions conflict. Review the input.', '约束冲突，请核对输入。']);
    if ((_c = result.routing) === null || _c === void 0 ? void 0 : _c.degraded)
        return t(findStatus.fallback);
    if (result.empty || result.state === 'empty')
        return t(findStatus.empty);
    return findStatus[result.state] ? t(findStatus[result.state]) : '';
};
const transient = new Map([
    ['Finding candidates…', ['Finding candidates…', '正在查找候选…']],
    ['Request cancelled.', ['Request cancelled.', '已取消。']],
    ['Failed to fetch', findStatus.unavailable],
    ['The search found no verified option within its limits.', findStatus.empty]
]);
const stateLine = document.getElementById('state');
new MutationObserver(() => {
    const known = transient.get(stateLine.textContent);
    if (known && t(known) !== stateLine.textContent)
        stateLine.textContent = t(known);
}).observe(stateLine, { childList: true, characterData: true, subtree: true });
const labels = {
    kind: '工作室', mode: '候选方法', 'mirror-mode': '回文探索', placement: '整句标语将出现在哪里？',
    prose: '未指定创作方向时', lookup: '无缺口时的短语检索', meaning: '要查找的释义（可选）', brief: '创作方向（可选）',
    sort: '排序', scope: '收录范围', size: '每页条数'
};
const menus = {
    kind: { best: '最佳选词', words: '单词检索', slogan: '标语', poetry: '诗歌', acrostic: '藏头诗', palindrome: '回文', creative: '创意写作',
        phrase: '短语检索', interpret: '语境释义', checker: '拼写与语法检查', writing: '写作评价', verify: '约束核对', dictionary: '词典' },
    mode: { auto: '按任务选择', context: '上下文补写 · 本机模型', hybrid: '本机模型与检索核验', guided: '语境与候选预测', masked: '本机 CPU 词语预测',
        span: '短语补写 · CPU 预览', infill: '从完整句提取插入内容', focused: '从缺口两侧推测候选', baseline: '确定性基线', rerank: '复核排序',
        contrast: '语境对比', 'span-rerank': '短语排序 · CPU 预览' },
    'mirror-mode': { '': '按草稿选择', form: '仅验证形式', sentence: '短语或句子', poetry: '诗歌表达' },
    placement: { standalone: '独立海报 · 无图示', onsite: '现场提示 · 可见物品', brand: '品牌文案 · 配标识' },
    prose: { original: '原有创意建议', sentence: '保留句式 · 预览' }, lookup: { auto: '自动', description: '描述意思', index: '按短语措辞搜索' },
    sort: { frequency: '词频', alphabetical: '字母顺序' }, scope: { ordinary: '常用小写词，排除所有格', all: '全部拼写，含专有名词' }
};
const actions = { gap: '在光标处插入 ◇', 'check-form': '核对草稿形式', explore: '探索更多', back: '上一页', next: '下一页',
    surround: '保留中心并加缺口', between: '保留两侧并加缺口', reflect: '查看镜像字母', 'health-check': '检查连接' };
function applyLocale() {
    var _a;
    updateStructure();
    const localize = (node, translation, english) => {
        var _a;
        var _b;
        if (!node || !translation)
            return;
        const text = [...node.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
        if (!text)
            return;
        (_a = (_b = node.dataset).english) !== null && _a !== void 0 ? _a : (_b.english = text.textContent);
        text.textContent = locale === 'en' ? (english !== null && english !== void 0 ? english : node.dataset.english) : zh(translation) + ' ';
    };
    for (const [id, label] of Object.entries(labels))
        localize((_a = document.getElementById(id)) === null || _a === void 0 ? void 0 : _a.closest('label'), label);
    const best = kind.value === 'best';
    localize(editor.closest('label'), best ? '草稿' : '草稿或创作方向', best ? 'Draft ' : undefined);
    for (const [id, values] of Object.entries(menus))
        for (const option of document.getElementById(id).options)
            localize(option, values[option.value]);
    for (const [id, label] of Object.entries(actions))
        localize(document.getElementById(id), label);
    const run = document.getElementById('run');
    run.textContent = kind.value === 'best' ? (locale === 'en' ? 'Find words' : zh('查找单词')) : (locale === 'en' ? 'Run' : zh('运行'));
    page.lang = locale;
    const name = locale === 'en' ? brand.display : brand.bilingual;
    document.title = name + ' · ' + t(['Language workbench', '语言工作台']);
    const heading = document.querySelector('h1');
    heading.textContent = name;
    const description = [...document.querySelectorAll('h1 ~ p')].find(node => node.hasAttribute('data-brand-tagline') || node.textContent.includes(brandCopy.tagline[0]));
    if (description) {
        description.setAttribute('data-brand-tagline', '');
        description.textContent = t(['Language workbench', '语言工作台']) + ' · ' + t(brandCopy.tagline);
    }
}
kind.addEventListener('change', applyLocale);
applyLocale();
window.reverLanguageWorkbench = {
    select(studio) {
        if (studio === kind.value || ![...kind.options].some(option => option.value === studio))
            return;
        kind.value = studio;
        kind.dispatchEvent(new Event('change'));
    },
    async setLocale(language) {
        const next = language === 'zh' || language === 'zh-Hans' ? 'zh-Hans' : language === 'zh-Hant' ? 'zh-Hant' : 'en';
        requestedLocale = next;
        if (locale === next)
            return;
        if (next === 'zh-Hant' && !traditional) {
            traditional = await loadTraditionalChinese().catch(() => null);
            if (requestedLocale !== next)
                return;
        }
        locale = next === 'zh-Hant' && !traditional ? 'zh-Hans' : next;
        applyLocale();
        settings.refresh();
    },
    load({ studio, text, constraints, selection, locale: language }) {
        if (language)
            this.setLocale(language);
        this.select(studio);
        editor.value = text;
        editor.setSelectionRange(selection.start, selection.end);
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        rules.value = JSON.stringify(constraints);
        rules.dispatchEvent(new Event('input', { bubbles: true }));
        settings.refresh();
    },
    read() { return editor.value; }
};

// Present returned writing evidence without changing scoring or candidate rendering.
{
  const rawEvaluation = document.getElementById('raw');
  const evaluationResults = document.getElementById('results');
  const writingSummary = document.createElement('section');
  writingSummary.id = 'rever-writing-summary';
  writingSummary.setAttribute('aria-live', 'polite');
  writingSummary.hidden = true;
  evaluationResults.before(writingSummary);

  const headings = {
    writing: ['Writing analysis', '写作分析'],
    morphology: ['Word form evidence', '词形证据'],
    frequency: ['Word frequency evidence', '词频证据'],
    repetition: ['Repetition', '重复用词'],
    syntax: ['Grammar checks', '语法检查'],
    coverage: ['Words with evidence', '有证据的词项'],
    scope: ['Observations apply to the supported English text and rules.', '以下结果仅涵盖受支持的英文文本和规则。'],
    noFindings: ['No findings in the completed checks.', '已完成的检查未发现问题。'],
    findings: ['See the highlighted findings below.', '请查看下方标出的问题。'],
    loading: ['Some checks are still loading. Try Run again in a few seconds.', '部分检查正在加载，等待几秒后可再次运行。'],
    partial: ['Some checks could not finish. Try Run again to retry.', '部分检查未完成，可再次运行重试。'],
    unavailable: ['No evidence is available for this item.', '此项暂无可用证据。'],
    provider: ['Check status', '检查状态']
  };

  function writingRow(list, label, detail) {
    const item = document.createElement('li');
    const strong = document.createElement('strong');
    strong.textContent = t(label);
    item.append(strong, document.createTextNode(' · ' + detail));
    list.append(item);
  }

  function writingCoverage(module) {
    const coverage = module && module.coverage;
    return coverage && Number.isInteger(coverage.evaluated) && Number.isInteger(coverage.total) && coverage.total > 0
      ? t(headings.coverage) + ' ' + coverage.evaluated + '/' + coverage.total
      : t(headings.unavailable);
  }

  function updateWritingView() {
    writingSummary.replaceChildren();
    writingSummary.hidden = true;
    if (kind.value !== 'writing' && kind.value !== 'checker') return;
    const json = rawEvaluation.textContent;
    if (!json) return;
    let response;
    try { response = JSON.parse(json); } catch { return; }
    if (!response || !response.diagnostics) return;
    const statuses = (response.diagnostics.runs || []).map(run => run.status);
    const waiting = statuses.includes('loading');
    const reduced = statuses.some(status => ['failed','skipped','partial','unavailable'].includes(status));
    const modules = response.writing && response.writing.modules;
    const list = document.createElement('ul');
    if (modules && kind.value === 'writing') {
      const title = document.createElement('h2');
      title.textContent = t(headings.writing);
      const scope = document.createElement('p');
      scope.textContent = t(headings.scope);
      writingSummary.append(title, scope);
      writingRow(list, headings.morphology, writingCoverage(modules.morphological));
      writingRow(list, headings.frequency, writingCoverage(modules.frequency));
      const repetition = modules.diversity && (modules.diversity.evidence || [])[0];
      if (repetition && Number.isInteger(repetition.distinctCount) && Number.isInteger(repetition.tokenCount)) {
        const repeated = (repetition.repeated || []).slice(0, 6).map(row => row.key);
        const count = t(['Distinct words', '不同词项']) + ' ' + repetition.distinctCount + '/' + repetition.tokenCount;
        writingRow(list, headings.repetition, count + (repeated.length ? ' · ' + repeated.join(', ') : ''));
      }
    }
    if (response.state === 'findings') writingRow(list, headings.syntax, t(headings.findings));
    else if (response.state === 'no-issue') writingRow(list, headings.syntax, t(headings.noFindings));
    if (waiting || reduced) writingRow(list, headings.provider, t(waiting ? headings.loading : headings.partial));
    if (!list.children.length) return;
    for (const row of evaluationResults.children) {
      const label = row.firstElementChild && row.firstElementChild.textContent;
      if (['Partial coverage', 'No findings'].includes(label)) row.hidden = true;
    }
    writingSummary.append(list);
    writingSummary.hidden = false;
  }

  new MutationObserver(updateWritingView).observe(rawEvaluation, {childList: true, subtree: true});
  new MutationObserver(updateWritingView).observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
  kind.addEventListener('change', updateWritingView);
}
