import { rankSearch, loadSearchIndex, type SearchRecord } from '../lib/search';
type RecordWithId = SearchRecord & { id: string };
let records: RecordWithId[] = JSON.parse(document.querySelector('#notes-index')?.textContent ?? '[]');
let fullIndex = false;
let run = 0;
const KNOWLEDGE_CATEGORIES = new Set(['concept', 'algorithm', 'protocol', 'model', 'struct', 'threat', 'defense']);
const categoryLinks = [...document.querySelectorAll<HTMLAnchorElement>('[data-category-filter]')];
const legendButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-blog-category]')];
const search = document.querySelector<HTMLInputElement>('[data-search-input]');
const empty = document.querySelector<HTMLElement>('[data-archive-empty]');
const status = document.querySelector<HTMLElement>('[data-result-status]');
const title = document.querySelector<HTMLElement>('[data-archive-title]');
const tagChips = [...document.querySelectorAll<HTMLElement>('.blog-tag-chip')];
const monthGroups = [...document.querySelectorAll<HTMLElement>('[data-blog-month]')];
const timelineRows = [...document.querySelectorAll<HTMLElement>('[data-timeline-row]')];
let category = 'all', query = '', activeCategory = '';

const readUrl = () => {
  const params = new URLSearchParams(location.search);
  // Preserve shared links created before Study Notes gained its own entry point.
  category = params.get('category') === 'Study Notes' || categoryLinks.some((link) => link.dataset.categoryFilter === params.get('category')) ? params.get('category')! : 'all';
  const rawKcat = params.get('kcat') ?? '';
  activeCategory = KNOWLEDGE_CATEGORIES.has(rawKcat) ? rawKcat : '';
  query = params.get('q') ?? '';
  if (search) search.value = query;
};

const setTransientStatus = (message: string, visible: boolean) => {
  if (!status) return;
  status.textContent = message;
  status.classList.toggle('visually-hidden', !visible);
};

const apply = async (writeUrl = true) => {
  const current = ++run;
  if (writeUrl) {
    const params = new URLSearchParams();
    if (category !== 'all') params.set('category', category);
    if (activeCategory) params.set('kcat', activeCategory);
    if (query) params.set('q', query);
    const next = `${location.pathname}${params.size ? `?${params}` : ''}`;
    if (next !== location.pathname + location.search) history.replaceState(null, '', next);
  }
  if (query && !fullIndex) {
    setTransientStatus('正在搜索正文…', true);
    try {
      const index = await loadSearchIndex();
      records = records.map((record) => ({ ...record, ...index.find((entry) => entry.href === record.href) }));
      fullIndex = true;
    } catch {
      if (current === run) setTransientStatus('正文索引加载失败，请刷新重试。', true);
      return;
    }
    if (current !== run) return;
  }
  const regularOnly = category === 'all' && !query;
  if (title) title.textContent = query ? '搜索结果' : category === 'Study Notes' ? '学习笔记检索' : '技术&论文笔记';
  const filtered = records.filter((record) =>
    (category === 'all' || record.category === category) &&
    (!regularOnly || record.category !== 'Study Notes')
  );
  const visible = rankSearch(filtered, query);
  const ids = new Set(visible.map((record) => record.id));

  categoryLinks.forEach((link) => {
    const active = link.dataset.categoryFilter === category;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
  });
  legendButtons.forEach((button) => {
    const active = button.dataset.blogCategory === activeCategory;
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('is-active', active);
  });
  tagChips.forEach((chip) => {
    chip.classList.toggle('is-muted', Boolean(activeCategory && chip.dataset.c !== activeCategory));
  });

  timelineRows.forEach((row) => { row.hidden = !ids.has(row.dataset.id ?? ''); });
  monthGroups.forEach((group) => {
    const visibleCount = group.querySelectorAll('[data-timeline-row]:not([hidden])').length;
    group.hidden = visibleCount === 0;
    const countEl = group.querySelector<HTMLElement>('[data-month-count]');
    if (countEl) countEl.textContent = `共 ${visibleCount} 篇`;
  });

  if (empty) empty.hidden = ids.size > 0;
  setTransientStatus(`${ids.size} 篇笔记 · 按发布日期排序`, false);
  const queryStatus = document.querySelector<HTMLElement>('[data-active-query]');
  if (queryStatus) queryStatus.hidden = !query;
  const queryLabel = document.querySelector<HTMLElement>('[data-query-label]');
  if (queryLabel) queryLabel.textContent = `搜索：${query}`;
};

categoryLinks.forEach((link) => link.addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  category = link.dataset.categoryFilter ?? 'all';
  void apply();
}));
legendButtons.forEach((button) => button.addEventListener('click', () => {
  const clicked = button.dataset.blogCategory ?? '';
  activeCategory = activeCategory === clicked ? '' : clicked;
  void apply();
}));
const clearQuery = () => { query = ''; if (search) { search.value = ''; search.dispatchEvent(new Event('input')); } };
document.querySelector('[data-clear-filters]')?.addEventListener('click', () => {
  category = 'all'; activeCategory = ''; clearQuery(); void apply(); search?.focus();
});
document.querySelector('[data-clear-query]')?.addEventListener('click', () => { clearQuery(); void apply(); search?.focus(); });
window.addEventListener('popstate', () => { readUrl(); void apply(false); });
readUrl(); void apply(false);
export {};
