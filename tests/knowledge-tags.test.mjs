import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { getKnowledgeTags, getBlogKnowledgeTags, validateKnowledgeTags, validateKnowledgePosts, validateBlogKnowledgeTags, validateBlogKnowledgePosts, knowledgeCategories } from '../src/lib/knowledge-tags.ts';
import * as filtering from '../src/lib/knowledge-filter.ts';
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const entries = JSON.parse(read('src/data/knowledge-entries.json'));
const dictionary = JSON.parse(read('src/data/tags.json'));
const blogEntries = JSON.parse(read('src/data/blog-knowledge-entries.json'));
const blogDictionary = JSON.parse(read('src/data/blog-tags.json'));

test('all 53 notes have knowledge points while the eight approved entries and 47 mappings remain exact', () => {
  const approvedIds = ['symmetric-key-cryptography-des', 'public-key-cryptography-dh-rsa', 'hash-functions-principles', 'symmetric-authentication-kerberos', 'public-key-authentication-pki', 'access-control-models', 'windows-authentication-access-control', 'traditional-computer-viruses'];
  const approved = Object.fromEntries(approvedIds.map((id) => [id, entries[id]]));
  const approvedDictionary = Object.fromEntries(Object.values(approved).flatMap((entry) => entry.knowledgeTags.map((name) => [name, dictionary[name]])));
  const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  assert.equal(digest(approved), 'b06a4aa4926edd0cce7d11d90bcab8a69c5bd8bc0283f69d420b2e8c6c7cde36');
  assert.equal(digest(approvedDictionary), 'ca8282f493f0eb920826aad3443049789a11e791f9efcecc09d1efcff7b42574');
  assert.equal(Object.keys(entries).length, 53);
  assert.deepEqual(Object.keys(knowledgeCategories), ['concept', 'algorithm', 'protocol', 'model', 'struct', 'threat', 'defense']);
  for (const entry of Object.values(entries)) {
    assert.ok(entry.knowledgeTags.length > 0);
    assert.equal(new Set(entry.knowledgeTags).size, entry.knowledgeTags.length, 'no repeated label within a note');
  }
  assert.equal(new Set(Object.values(entries).flatMap((entry) => entry.knowledgeTags)).size, Object.keys(dictionary).length);
  const warnings = [];
  validateKnowledgeTags(entries, dictionary, (message) => warnings.push(message));
  assert.deepEqual(warnings, []);
  assert.ok(getKnowledgeTags('security-basics').length > 0);
  assert.deepEqual(getKnowledgeTags('unknown-note'), []);
});

test('chapter-only numbering validates without changing note metadata; missing and mismatched notes fail', () => {
  const posts = Object.entries(entries).map(([id, entry]) => ({ id, data: ['security-basics', 'risk-management'].includes(id) ? { syllabusChapter: entry.section } : { syllabusSection: entry.section, syllabusChapter: 'ignored' } }));
  assert.doesNotThrow(() => validateKnowledgePosts(posts));
  assert.throws(() => validateKnowledgePosts(posts.filter((post) => post.id !== 'security-basics')), /security-basics/);
  assert.throws(() => validateKnowledgePosts(posts.map((post) => post.id === 'risk-management' ? { ...post, data: { syllabusChapter: '01' } } : post)), /risk-management/);
  assert.throws(() => validateKnowledgePosts([]), /未匹配/);
});

test('missing dictionary items fail together, unknown categories fail, unused labels warn', () => {
  const items = { sample: { section: 'x', knowledgeTags: ['缺项 A', '缺项 B', '缺项 A'] } };
  assert.throws(() => validateKnowledgeTags(items, {}), /缺项 A、缺项 B$/);
  assert.throws(() => validateKnowledgeTags(items, { '缺项 A': 'new-category' }), /类别无效/);
  const warnings = [];
  validateKnowledgeTags({}, { unused: 'concept' }, (message) => warnings.push(message));
  assert.deepEqual(warnings, ['tags.json 未使用的知识点标签：unused']);
  assert.throws(() => validateKnowledgeTags({ x: { section: '3.a', knowledgeTags: ['对称 Needham-Schroeder'] } }, dictionary), /缺少知识点标签/);
});

test('knowledge category filters preserve unrelated URL state and drop legacy tag params', () => {
  assert.equal(filtering.readKnowledgeCategory('?category=struct'), 'struct');
  assert.equal(filtering.readKnowledgeCategory('?category=unknown'), '');
  assert.equal(filtering.matchesKnowledgeCategory(['concept', 'struct'], 'struct'), true);
  assert.equal(filtering.matchesKnowledgeCategory(['concept'], 'struct'), false);
  assert.equal(filtering.matchesKnowledgeCategory(['concept'], ''), true);
  assert.equal(filtering.writeKnowledgeCategory('https://example.com/study-notes/837/?view=outline&tag=ACL#chapter', 'protocol'), '/study-notes/837/?view=outline&category=protocol#chapter');
  assert.equal(filtering.writeKnowledgeCategory('https://example.com/path/?category=struct&view=x#y', ''), '/path/?view=x#y');
});

test('both modules and every chapter render exact chip labels as siblings of working article links', () => {
  const modules = [
    'dist/study-notes/837/information-security/index.html',
    'dist/study-notes/837/network-security/index.html',
    'dist/study-notes/837/computer-networks/index.html',
  ];
  const expectedCounts = { [modules[0]]: 16, [modules[1]]: 19, [modules[2]]: 18 };
  const chapters = readdirSync(new URL('../dist/study-notes/837/chapter/', import.meta.url))
    .map((name) => `dist/study-notes/837/chapter/${name}/index.html`);
  const moduleIds = new Set(), chapterIds = new Set();
  for (const page of [...modules, ...chapters]) {
    const html = read(page);
    assert.equal((html.match(/data-knowledge-category=/g) ?? []).length, modules.includes(page) ? 7 : 0);
    const rows = [...html.matchAll(/<li\b[^>]*data-knowledge-entry[^]*?<\/li>/g)].map(([row]) => row);
    assert.ok(rows.length > 0, page);
    if (modules.includes(page)) assert.equal(rows.length, expectedCounts[page]);
    for (const row of rows) {
      const id = row.match(/href="\/study-notes\/837\/([^/]+)\/"/)?.[1];
      assert.ok(entries[id], `configured note: ${id}`);
      const ids = modules.includes(page) ? moduleIds : chapterIds;
      assert.ok(!ids.has(id), `no duplicated note in a directory level: ${id}`);
      ids.add(id);
      const labels = [...row.matchAll(/data-t="([^"]+)"/g)].map((match) => match[1]);
      assert.deepEqual(labels, entries[id].knowledgeTags);
      assert.doesNotMatch(row, /<button\b[^>]*data-t=/, 'card knowledge chips must be non-interactive spans');
      assert.equal((row.match(/<a\b/g) ?? []).length, 1);
      assert.ok(!/<a\b[^>]*>[^]*?<button[^]*?<\/a>/.test(row), 'no nested interactive controls');
      assert.ok(!row.includes('<small>'), `description replaced: ${id}`);
      assert.ok(!row.includes('undefined'));
      assert.ok(html.includes('data-knowledge-directory'));
    }
  }
  assert.deepEqual([...moduleIds].sort(), Object.keys(entries).sort());
  assert.deepEqual([...chapterIds].sort(), Object.keys(entries).sort());
});

test('article headers and global post listings reuse the same knowledge labels without changing source metadata', () => {
  const decode = (text) => text.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const search = JSON.parse(read('dist/search-index.json'));
  const archive = read('dist/blog/index.html');
  for (const [id, entry] of Object.entries(entries)) {
    const post = search.find((record) => record.href === `/study-notes/837/${id}/`);
    assert.deepEqual(post.knowledgeTags, entry.knowledgeTags.map((name) => ({ name, category: dictionary[name] })));
    for (const name of entry.knowledgeTags) assert.ok(post.searchText.includes(name.toLocaleLowerCase()));
    const html = read(`dist${post.href}index.html`);
    const header = html.match(/<header\b[^>]*class="article-header"[^]*?<\/header>/)?.[0];
    assert.ok(header && !header.includes('article-description'));
    assert.deepEqual([...header.matchAll(/data-knowledge-label="([^"]+)"/g)].map((match) => decode(match[1])), entry.knowledgeTags);
    assert.doesNotMatch(header, /<a\b[^>]*class="knowledge-chip"/, 'article header chips must be non-clickable spans');
    assert.ok(!header.includes('class="tag-list"'), 'no duplicate legacy pills in the article header');
    assert.ok(html.includes(`name="description" content="${post.description.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`), 'SEO description retained');
    const row = [...archive.matchAll(/<article\b[^>]*data-timeline-row[^]*?<\/article>/g)].find(([row]) => row.includes(`href="${post.href}"`))?.[0];
    assert.ok(row && !row.includes('note-description'));
    assert.deepEqual([...row.matchAll(/data-knowledge-label="([^"]+)"/g)].map((match) => decode(match[1])), entry.knowledgeTags);
    for (const [, content] of row.matchAll(/<a\b[^>]*>([^]*?)<\/a>/g)) assert.ok(!/<a\b/.test(content), 'title and filter links are siblings');
  }
  const paper = read('dist/blog/bert/index.html');
  assert.ok(paper.includes('class="article-description"'));
  const paperHeader = paper.match(/<header\b[^>]*class="article-header"[^]*?<\/header>/)?.[0] ?? '';
  assert.ok(!paperHeader.includes('class="tag-list"'));
  assert.deepEqual(
    [...paperHeader.matchAll(/data-knowledge-label="([^"]+)"/g)].map((match) => decode(match[1])),
    blogEntries.bert.knowledgeTags,
  );
  assert.deepEqual(search.find((record) => record.href === '/blog/bert/').tags, ['NLP', 'Transformers', 'Pretraining']);
});

test('all 18 technical posts have independent curated knowledgeTags rendered across /blog/, search, and article headers', () => {
  const decode = (text) => text.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  assert.equal(Object.keys(blogEntries).length, 18);
  const warnings = [];
  validateBlogKnowledgeTags(blogEntries, blogDictionary, dictionary, (msg) => warnings.push(msg));
  assert.deepEqual(warnings, []);
  assert.throws(() => validateBlogKnowledgeTags(blogEntries, { ...blogDictionary, BFS: 'concept' }, dictionary), /类别不一致/);
  assert.throws(() => validateBlogKnowledgePosts([]), /未匹配原文章/);

  const search = JSON.parse(read('dist/search-index.json'));
  const archive = read('dist/blog/index.html');
  for (const [id, entry] of Object.entries(blogEntries)) {
    const href = `/blog/${id}/`;
    const post = search.find((record) => record.href === href);
    assert.ok(post, href);
    assert.deepEqual(post.knowledgeTags, entry.knowledgeTags.map((name) => ({ name, category: blogDictionary[name] })));
    assert.deepEqual(getBlogKnowledgeTags(id), post.knowledgeTags);
    for (const name of entry.knowledgeTags) assert.ok(post.searchText.includes(name.toLocaleLowerCase()));

    const timelineRow = [...archive.matchAll(/<article\b[^>]*data-timeline-row[^]*?<\/article>/g)].find(([block]) => block.includes(`href="${href}"`))?.[0];
    assert.ok(timelineRow && !timelineRow.includes('note-description') && !timelineRow.includes('note-taxonomy') && !timelineRow.includes('阅读笔记'));
    assert.deepEqual([...timelineRow.matchAll(/data-knowledge-label="([^"]+)"/g)].map((m) => decode(m[1])), entry.knowledgeTags);
    assert.doesNotMatch(timelineRow, /<button\b[^>]*class="knowledge-chip/, 'blog card chips must be non-interactive spans');
    assert.equal((timelineRow.match(/<a\b/g) ?? []).length, 1, 'no nested links in blog timeline card');

    const html = read(`dist${href}index.html`);
    const header = html.match(/<header\b[^>]*class="article-header"[^]*?<\/header>/)?.[0] ?? '';
    assert.deepEqual([...header.matchAll(/data-knowledge-label="([^"]+)"/g)].map((m) => decode(m[1])), entry.knowledgeTags);
    assert.doesNotMatch(header, /<a\b[^>]*class="knowledge-chip"/, 'technical article header chips must be non-clickable spans');
  }

  const blogLegendIds = [...archive.matchAll(/data-blog-category="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(blogLegendIds, Object.keys(knowledgeCategories));
  for (const catId of Object.keys(knowledgeCategories)) {
    const count = new Set(Object.values(blogEntries).flatMap((e) => e.knowledgeTags.filter((t) => blogDictionary[t] === catId))).size;
    assert.match(archive, new RegExp(`data-blog-category="${catId}"[\\s\\S]*?class="knowledge-cat-count">${count}<\\/span>`));
  }
});

function control(dataset = {}) {
  return { dataset, hidden: false, attrs: {}, handlers: {}, classes: new Set(), textContent: '', focused: false,
    setAttribute(name, value) { this.attrs[name] = value; },
    addEventListener(name, fn) { this.handlers[name] = fn; }, focus() { this.focused = true; },
    get classList() { return { toggle: (name, value) => value ? this.classes.add(name) : this.classes.delete(name), contains: (name) => this.classes.has(name) }; },
  };
}
test('directory category legend clicks dim non-matching chips without hiding rows while card chips stay inert', () => {
  const chips = [control({ t: 'ACL', c: 'struct' }), control({ t: 'RBAC', c: 'model' }), control({ t: 'DAC', c: 'model' })];
  const rows = [['struct'], ['struct', 'model'], ['concept']].map((cats) => control({ knowledgeCategories: JSON.stringify(cats) }));
  const legends = [control({ knowledgeCategory: 'struct' }), control({ knowledgeCategory: 'model' })];
  const allCategoryBtn = control();
  const empty = control(), controls = control();
  const root = {
    querySelectorAll(selector) { return selector === '[data-knowledge-entry]' ? rows : selector === '[data-t]' ? chips : selector === '[data-knowledge-category]' ? legends : []; },
    querySelector(selector) { return { '[data-knowledge-category-all]': allCategoryBtn, '[data-knowledge-empty]': empty, '[data-knowledge-controls]': controls }[selector] ?? null; },
  };
  const location = new URL('https://example.com/study-notes/837/?view=outline#chapter');
  const window = { addEventListener(name, fn) { this[name] = fn; } };
  const history = { pushState(_state, _title, path) { location.href = new URL(path, location).href; } };
  const script = ts.transpileModule(read('src/scripts/knowledge-directory.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(script, { document: { querySelectorAll: () => [root] }, location, window, history, exports: {}, require: () => filtering });
  assert.equal(chips.every((chip) => !chip.handlers.click), true, 'card chips must not bind click handlers');
  legends[0].handlers.click();
  assert.deepEqual(rows.map((row) => row.hidden), [false, false, false]);
  assert.equal(chips[0].classes.has('is-muted'), false);
  assert.equal(chips[1].classes.has('is-muted'), true);
  assert.equal(empty.hidden, true);
  assert.equal(location.searchParams.get('category'), 'struct');
  legends[1].handlers.click();
  assert.deepEqual(rows.map((row) => row.hidden), [false, false, false]);
  assert.equal(chips[0].classes.has('is-muted'), true);
  assert.equal(chips[1].classes.has('is-muted'), false);
  assert.equal(empty.hidden, true);
  assert.equal(location.searchParams.get('category'), 'model');
  allCategoryBtn.handlers.click();
  assert.deepEqual(rows.map((row) => row.hidden), [false, false, false]);
  assert.equal(chips.every((chip) => !chip.classes.has('is-muted')), true);
  assert.equal(empty.hidden, true);
  assert.equal(location.searchParams.has('category'), false);
  location.search = '?category=struct'; window.popstate();
  assert.deepEqual(rows.map((row) => row.hidden), [false, false, false]);
  assert.equal(chips[0].classes.has('is-muted'), false);
  assert.equal(chips[1].classes.has('is-muted'), true);
  location.search = '?tag=ACL'; window.popstate();
  assert.deepEqual(rows.map((row) => row.hidden), [false, false, false], 'legacy tag param does not filter entries');
});

test('all study modules render one left sidebar category filter without top sticky bars or mobile popover toggle', () => {
  for (const page of [
    'dist/study-notes/837/information-security/index.html',
    'dist/study-notes/837/network-security/index.html',
    'dist/study-notes/837/computer-networks/index.html',
  ]) {
    const html = read(page);
    assert.equal((html.match(/class="study-sidebar"/g) ?? []).length, 1, page);
    assert.equal((html.match(/<aside\b[^>]*class="knowledge-sidebar-panel"/g) ?? []).length, 1, page);
    assert.equal((html.match(/data-knowledge-category=/g) ?? []).length, 7, page);
    assert.equal((html.match(/data-knowledge-category-all(?:\s|>)/g) ?? []).length, 1, page);
    assert.doesNotMatch(html, /data-knowledge-toggle|class="knowledge-aside|data-knowledge-sentinel|class="knowledge-controls"/, page);
    const dirIdx = html.indexOf('class="knowledge-directory"');
    const sidebarIdx = html.indexOf('class="study-sidebar"');
    const chaptersIdx = html.indexOf('class="study-chapters"');
    assert.ok(dirIdx !== -1 && dirIdx < html.indexOf('class="page-intro"'), page);
    assert.ok(sidebarIdx !== -1 && sidebarIdx < chaptersIdx, 'left sidebar precedes main chapter list');
    assert.doesNotMatch(html, /class="home-about-links"/, 'bottom module footer links must be omitted');
  }
  for (const page of ['dist/index.html', 'dist/study-notes/837/chapter/02/index.html', 'dist/study-notes/837/security-basics/index.html']) {
    const other = read(page);
    assert.ok(!other.includes('class="knowledge-sidebar-panel"'), page);
    assert.ok(!/data-knowledge-toggle/.test(other), page);
  }
});

test('knowledge-directory keeps all rows, chapters, and nav links visible while dimming tags and syncing ?category=', () => {
  const chips = [control({ t: 'ACL', c: 'struct' }), control({ t: 'RSA', c: 'algorithm' })];
  const rows = [['struct'], ['algorithm']].map((cats) => control({ knowledgeCategories: JSON.stringify(cats) }));
  const chapter01 = { hidden: false, querySelector: (sel) => (sel === '[data-knowledge-entry]:not([hidden])' ? (rows[0].hidden ? null : rows[0]) : null) };
  const chapter02 = { hidden: false, querySelector: (sel) => (sel === '[data-knowledge-entry]:not([hidden])' ? (rows[1].hidden ? null : rows[1]) : null) };
  const nav01 = { ...control({ chapterNavLink: 'chapter-01' }), closest: () => null };
  const nav02 = { ...control({ chapterNavLink: 'chapter-02' }), closest: () => null };
  const legends = [control({ knowledgeCategory: 'struct' }), control({ knowledgeCategory: 'algorithm' })];
  const allCategoryBtn = control();
  const empty = control();
  const root = {
    querySelectorAll(selector) {
      return {
        '[data-knowledge-entry]': rows,
        '[data-t]': chips,
        '[data-knowledge-category]': legends,
        '[data-chapter-nav-link]': [nav01, nav02],
        '[data-knowledge-chapter]': [chapter01, chapter02],
      }[selector] ?? [];
    },
    querySelector(selector) {
      return {
        '[data-knowledge-category-all]': allCategoryBtn,
        '[data-knowledge-empty]': empty,
        '#chapter-01': chapter01,
        '#chapter-02': chapter02,
      }[selector] ?? null;
    },
  };
  const location = new URL('https://example.com/study-notes/837/information-security/');
  const window = { addEventListener(name, fn) { this[name] = fn; } };
  const history = { pushState(_state, _title, path) { location.href = new URL(path, location).href; } };
  const document = { querySelectorAll: () => [root], addEventListener() {} };
  const script = ts.transpileModule(read('src/scripts/knowledge-directory.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(script, { document, location, window, history, exports: {}, require: () => filtering });
  assert.equal(chapter01.hidden, false);
  assert.equal(chapter02.hidden, false);
  legends[0].handlers.click();
  assert.deepEqual(rows.map((r) => r.hidden), [false, false]);
  assert.equal(chips[0].classes.has('is-muted'), false);
  assert.equal(chips[1].classes.has('is-muted'), true);
  assert.equal(chapter01.hidden, false);
  assert.equal(chapter02.hidden, false);
  assert.equal(nav01.hidden, false);
  assert.equal(nav02.hidden, false);
  assert.equal(empty.hidden, true);
  assert.equal(location.searchParams.get('category'), 'struct');
  allCategoryBtn.handlers.click();
  assert.deepEqual(rows.map((r) => r.hidden), [false, false]);
  assert.equal(chips.every((c) => !c.classes.has('is-muted')), true);
  assert.equal(chapter02.hidden, false);
  assert.equal(nav02.hidden, false);
  assert.equal(location.searchParams.has('category'), false);
  location.search = '?category=algorithm';
  window.popstate();
  assert.deepEqual(rows.map((r) => r.hidden), [false, false]);
  assert.equal(chips[0].classes.has('is-muted'), true);
  assert.equal(chips[1].classes.has('is-muted'), false);
  assert.equal(chapter01.hidden, false);
  assert.equal(chapter02.hidden, false);
});
