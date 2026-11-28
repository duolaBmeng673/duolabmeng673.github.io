import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markdownToHtml, markdownToMdast } from 'satteri';
import { articleHeadings } from '../src/plugins/article-headings.mjs';
import { articleInlineSvg } from '../src/plugins/article-inline-svg.mjs';
import { articlePresentation } from '../src/plugins/article-presentation.mjs';
import { tokenizeHeadingText, normalizeTocSections } from '../src/plugins/heading-tokens.mjs';
import { preprocessCjkEmphasis, stripCjkEmphasisSentinels } from '../src/plugins/cjk-emphasis.mjs';
import { findResidualBoldInHtml } from '../scripts/check-bold.mjs';
import { rankSearch, searchSnippet } from '../src/lib/search.ts';
import { activityLevel, createActivityCalendar } from '../src/lib/activity.ts';

const render = async (source) => (await markdownToHtml(source, { mdastPlugins: [articleHeadings], data: { astro: { frontmatter: { title: '标题' } } } })).html;
test('cryptography SVG blocks retain their bytes in isolated image documents without leaking styles or IDs', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 100" aria-label="加密与解密">\n<style>.s{fill:red}</style>\n<defs><marker id="a"/></defs><text class="s">原图</text>\n</svg>';
  const source = `${svg}\n\n${svg}\n\n\`\`\`html\n${svg}\n\`\`\``;
  const options = { mdastPlugins: [articleInlineSvg], data: { astro: { frontmatter: { subject: '信息安全导论', syllabusChapter: '02' } } } };
  const { html } = markdownToHtml(source, options);
  const images = [...html.matchAll(/<img\b[^>]*src="data:image\/svg\+xml;base64,([^"]+)"[^>]*>/g)];
  assert.equal(images.length, 2);
  for (const [, encoded] of images) assert.equal(Buffer.from(encoded, 'base64').toString(), svg);
  assert.ok(html.includes('alt="加密与解密"'));
  assert.ok(!html.includes('<style>'));
  assert.ok(html.includes('<pre'), 'SVG code examples remain code');
  const untouched = markdownToHtml(svg, { mdastPlugins: [articleInlineSvg] });
  assert.ok(untouched.html.includes('<svg'), 'other articles keep their existing rendering');
});
test('outline removes duplicate H1, demotes section trees, and preserves anchor IDs', async () => {
  const html = await render('# 标题\n\n## 正确章节\n\n# Introduction\n\n## Details\n\n### More');
  assert.ok(!html.includes('<h1'));
  assert.ok(html.includes('id="标题"'));
  assert.match(html, /<h2[^>]*>正确章节<\/h2>/);
  assert.match(html, /<h2[^>]*>Introduction<\/h2>/);
  assert.match(html, /<h3[^>]*>Details<\/h3>/);
  assert.match(html, /<h4[^>]*>More<\/h4>/);
});
test('correct hierarchy, fenced code, tables and math nodes survive AST heading plugin', async () => {
  const source = '## Section\n\n### Child\n\n```python\n# unchanged code\n```\n\n|A|B|\n|-|-|\n|1|2|';
  const html = await render(source);
  assert.match(html, /<h2[^>]*>Section/); assert.match(html, /<h3[^>]*>Child/);
  assert.ok(html.includes('# unchanged code')); assert.ok(html.includes('<table>'));
  const result = await markdownToMdast('## H\n\n$$\nx^2\n$$', { features: { math: true }, mdastPlugins: [articleHeadings], data: { astro: { frontmatter: { title: '标题' } } } });
  assert.ok(JSON.stringify(result).includes('math'));
});
test('a fresh plugin pass does not demote already normalized headings again', async () => {
  const html = await render('## Introduction\n\n### Details');
  assert.match(html, /<h2[^>]*>Introduction/); assert.match(html, /<h3[^>]*>Details/);
});
const record = (title, body, tags=[],date='2026-10-28', knowledgeTags=[]) => ({ title, body, tags, knowledgeTags, date, shortTitle:null, subtitle:null,description:'',category:'Research',subcategory:'Paper Notes',series:'NLP',href:`/${title}/`,searchText:[title,...tags,...knowledgeTags.map(t=>t.name)].join(' ') });
test('Chinese, full body, mixed technical terms and ranking work without tokenization services', () => {
  const records=[record('正文命中','BERT 与跨站请求伪造和 CSRF Token。'),record('BERT','语言模型',[],'2024-07-13'),record('标签命中','',['BERT'])];
  assert.deepEqual(rankSearch(records,'BERT').map(r=>r.title),['标签命中','BERT','正文命中']);
  assert.equal(rankSearch(records,'跨站请求伪造')[0].title,'正文命中');
  assert.equal(rankSearch(records,'csrf Token')[0].title,'正文命中');
  assert.equal(rankSearch(records,'BERT 跨站')[0].title,'正文命中');
  assert.equal(rankSearch(records,'不存在xyz').length,0);
  assert.ok(searchSnippet(records[0],'CSRF').includes('CSRF'));

  const tagPriorityRecords = [
    record('CDMA', 'CDMA 扩频通信', ['CDMA'], '2026-11-01', [{ name: 'CDMA', category: 'concept' }]),
    record('网络数据包的捕获', 'DMA 直接内存存取', ['网卡'], '2026-10-29', [{ name: 'DMA', category: 'concept' }]),
    record('DMA 扩展', '前端标签命中', ['DMA'], '2026-11-15', []),
  ];
  assert.deepEqual(rankSearch(tagPriorityRecords, 'DMA').map((r) => r.title), ['网络数据包的捕获', 'DMA 扩展', 'CDMA']);
});
test('search tie breaking is deterministic and uses date only after score', () => {
  const records=[record('b','ssl',[],'2024-01-01'),record('a','ssl',[],'2024-01-01'),record('c','ssl')];
  assert.deepEqual(rankSearch(records,'ssl').map(r=>r.title),['c','a','b']);
});
test('activity calendar uses local dates, sums activity types, and handles leap days and range edges', () => {
  const today = new Date(2024, 2, 1);
  const records = [
    { date: '2024-02-29', type: 'coding', count: 2, description: '实现功能' },
    { date: '2024-02-29', type: 'research', count: 1 },
    { date: '2024-02-29', type: 'coding', count: 1 },
    { date: '2023-03-02', type: 'learning', count: 9 },
    { date: '2023-03-03', type: 'writing', count: 3 },
    { date: '2024-03-02', type: 'writing', count: 5 },
  ];
  const result = createActivityCalendar(records, today);
  assert.equal(result.start, '2023-03-03');
  assert.equal(result.end, '2024-03-01');
  assert.equal(result.activityDays, 2);
  assert.equal(result.totalActivities, 7);
  const leapDay = result.columns.flat().find((day) => day?.date === '2024-02-29');
  assert.deepEqual(leapDay.types, { coding: 3, writing: 0, research: 1, learning: 0, site: 0, revision: 0 });
  assert.deepEqual(leapDay.descriptions.coding, ['实现功能']);
  assert.equal(activityLevel(leapDay), 3);
  assert.equal(result.columns.flat().filter(Boolean).length, 365);
  assert.equal(result.columns.flat().filter((day) => day?.date === '2023-03-02').length, 0);
  assert.throws(() => createActivityCalendar([{ date: '2024-02-30', type: 'coding', count: 1 }], today), /Invalid activity date/);
});
test('heading presentation transforms leading full-width brackets and strips 原题/重点 markers without mutating IDs', () => {
  const { html } = markdownToHtml(
    '## （原题）入侵检测模型\n\n### 【重点】检测方法\n\n### 【参考】检测步骤\n\n#### （1）静态包过滤',
    {
      mdastPlugins: [articleHeadings],
      hastPlugins: [articlePresentation],
      data: { astro: { frontmatter: { title: '标题' } } },
    },
  );
  assert.match(html, /<h2 id="原题入侵检测模型">入侵检测模型<\/h2>/);
  assert.match(html, /<h3 id="重点检测方法">检测方法<\/h3>/);
  assert.match(html, /<h3 id="参考检测步骤"><span class="lead-punct">【<\/span>参考】检测步骤<\/h3>/);
  assert.match(html, /<h4 id="1静态包过滤"><span class="lead-punct">（<\/span>1）静态包过滤<\/h4>/);
  assert.deepEqual(tokenizeHeadingText('（原题）SSL 协议位于哪一层？'), [
    { type: 'text', value: 'SSL 协议位于哪一层？' },
  ]);
  assert.deepEqual(tokenizeHeadingText('【重点】TCP 状态机'), [
    { type: 'text', value: 'TCP 状态机' },
  ]);
  assert.deepEqual(tokenizeHeadingText('《信息安全》'), [
    { type: 'lead-punct', value: '《' },
    { type: 'text', value: '信息安全》' },
  ]);
});

test('normalizeTocSections removes single top-level wrapper heading and promotes children without touching normal outlines', () => {
  const wrapped = [
    { depth: 2, slug: 'c2', text: '第二章 密码学基础' },
    { depth: 3, slug: 's1', text: '1 古典替换密码' },
    { depth: 4, slug: 's11', text: '1.1 移位密码' },
    { depth: 3, slug: 's2', text: '2 基于统计的密码分析' },
  ];
  assert.deepEqual(normalizeTocSections(wrapped), [
    { depth: 2, slug: 's1', text: '1 古典替换密码' },
    { depth: 3, slug: 's11', text: '1.1 移位密码' },
    { depth: 2, slug: 's2', text: '2 基于统计的密码分析' },
  ]);

  const normal = [
    { depth: 2, slug: 'a', text: '1 对称密钥密码' },
    { depth: 3, slug: 'a1', text: '1.1 分组密码' },
    { depth: 4, slug: 'a11', text: 'RIP' },
    { depth: 2, slug: 'b', text: '2 DES' },
  ];
  assert.deepEqual(normalizeTocSections(normal), normal);

  const singleOnly = [{ depth: 2, slug: 'only', text: '唯一小节' }];
  assert.deepEqual(normalizeTocSections(singleOnly), singleOnly);
});

test('cjk-emphasis parses CJK punctuation-adjacent bold spans cleanly while skipping code/math', () => {
  const renderCjk = (md) => markdownToHtml(preprocessCjkEmphasis(md), {
    features: { math: true },
    mdastPlugins: [stripCjkEmphasisSentinels],
  }).html;

  assert.equal(renderCjk('**Simplification：**提醒').trim(), '<p><strong>Simplification：</strong>提醒</p>');
  assert.equal(renderCjk('在分组中**“看到了” IP 地址**，通常').trim(), '<p>在分组中<strong>“看到了” IP 地址</strong>，通常</p>');
  assert.equal(renderCjk('找到**默认网关（接口）**的地址').trim(), '<p>找到<strong>默认网关（接口）</strong>的地址</p>');
  assert.equal(renderCjk('中文__加粗__中文').trim(), '<p>中文<strong>加粗</strong>中文</p>');
  assert.match(renderCjk('除**连字符（`-`）**外'), /<strong>连字符（<code>-<\/code>）<\/strong>外/);
  assert.match(renderCjk('```md\n**不该改：**文\n```\n`__keep__`'), /<code\b[^>]*>\*\*不该改：\*\*文[\s\S]*<code>__keep__<\/code>/);

  const sampleHtml = '<p>正常</p><pre><code>**code**</code></pre><code>__inline__</code><span class="katex"><span>**math**</span></span><!-- **comment** --><p>**broken**字</p>';
  const hits = findResidualBoldInHtml(sampleHtml, 'sample.html');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].context, '**broken**字');
});
