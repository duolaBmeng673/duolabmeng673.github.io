import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { OPEN_BRACKET_RE, stripHeadingBadge } from './heading-tokens.mjs';

const element = (tagName, properties, children = []) => ({ type: 'element', tagName, properties, children });
const text = (value) => ({ type: 'text', value });

function decorateHeadingLead(children, state = { done: false }) {
  return children.flatMap((child) => {
    if (state.done) return [child];
    if (child.type === 'text') {
      if (!child.value) return [child];
      state.done = true;
      const stripped = stripHeadingBadge(child.value);
      const match = stripped.match(OPEN_BRACKET_RE);
      if (match) {
        const ch = match[1];
        const rest = stripped.slice(ch.length);
        const punct = element('span', { className: ['lead-punct'] }, [text(ch)]);
        return rest ? [punct, text(rest)] : [punct];
      }
      return stripped ? [text(stripped)] : [];
    }
    if (child.children?.length) {
      return [{ ...child, children: decorateHeadingLead(child.children, state) }];
    }
    state.done = true;
    return [child];
  });
}

// Explicitly reviewed local demos only; never embed arbitrary article URLs.
const patternRoot = '../content/837考研/网络安全基础考点笔记总结/5 典型模式匹配算法/';
const demos = {
  'kmp-algorithm': { file: 'a 单模式匹配算法/5.a.1 KMP算法/kmp_step_by_step.html', reference: 'kmp_steps_anim.svg', title: 'KMP 手动分步演算', height: 600 },
  'bm-algorithm': { file: 'a 单模式匹配算法/5.a.2 BM算法/bm-demo.html', reference: 'bm-demo.html', title: 'BM 算法逐步演示', height: 880 },
  'ac-algorithm': { file: 'b 多模式匹配算法/5.b.1 AC 算法/ac_demo.html', reference: 'ac_demo.html', title: 'AC 自动机初始化与匹配演示', height: 880 },
  'wm-algorithm': { file: 'b 多模式匹配算法/5.b.2 WM 算法/wm_simulator.html', reference: 'wm_simulator.html', title: 'Wu-Manber 多模式匹配交互模拟', height: 1900 },
};

function embeddedDocument(slug, demo) {
  const original = readFileSync(new URL(patternRoot + demo.file, import.meta.url), 'utf8');
  const tokens = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../styles/global.css', import.meta.url), 'utf8');
  const light = `${tokens.match(/:root \{([\s\S]*?)\n\}/)[1]}\n${css.match(/:root \{([\s\S]*?)\n\}/)[1]}`;
  const dark = `${tokens.match(/:root\[data-theme="dark"\] \{([\s\S]*?)\n\}/)[1]}\n${css.match(/:root\[data-theme="dark"\] \{([\s\S]*?)\n\}/)[1]}`;
  const key = createHash('sha256').update(slug + original).digest('hex').slice(0, 24);
  let source = original;
  if (slug === 'kmp-algorithm') {
    source = source.replace(/<style>[\s\S]*?<\/style>/, `<style>
:root {${light}
  --bm-ok: #bbf7d0; --bm-okb: #16a34a;
  --bm-m: #dcfce7; --bm-mb: #22c55e;
  --bm-bad: #fecaca; --bm-badb: #dc2626;
  --bm-pat: #dbeafe; --bm-patb: #60a5fa;
  --bm-hl: #fde68a; --bm-hl-fg: #111827;
  --bm-ac: #2563eb; --bm-btn: #2563eb; --bm-btn-fg: #ffffff;
}
@media(prefers-color-scheme:dark) { :root:not([data-theme]) {${dark}
  --bm-ok: #14532d; --bm-okb: #4ade80;
  --bm-m: rgba(20, 83, 45, 0.55); --bm-mb: #22c55e;
  --bm-bad: #7f1d1d; --bm-badb: #f87171;
  --bm-pat: #1e3a8a; --bm-patb: #60a5fa;
  --bm-hl: #78350f; --bm-hl-fg: #fef3c7;
  --bm-ac: #60a5fa; --bm-btn: #3b82f6; --bm-btn-fg: #ffffff;
} }
:root[data-theme="light"] {${light}
  --bm-ok: #bbf7d0; --bm-okb: #16a34a;
  --bm-m: #dcfce7; --bm-mb: #22c55e;
  --bm-bad: #fecaca; --bm-badb: #dc2626;
  --bm-pat: #dbeafe; --bm-patb: #60a5fa;
  --bm-hl: #fde68a; --bm-hl-fg: #111827;
  --bm-ac: #2563eb; --bm-btn: #2563eb; --bm-btn-fg: #ffffff;
}
:root[data-theme="dark"] {${dark}
  --bm-ok: #14532d; --bm-okb: #4ade80;
  --bm-m: rgba(20, 83, 45, 0.55); --bm-mb: #22c55e;
  --bm-bad: #7f1d1d; --bm-badb: #f87171;
  --bm-pat: #1e3a8a; --bm-patb: #60a5fa;
  --bm-hl: #78350f; --bm-hl-fg: #fef3c7;
  --bm-ac: #60a5fa; --bm-btn: #3b82f6; --bm-btn-fg: #ffffff;
}
* { box-sizing:border-box; transition:none !important; }
body { margin:0; padding:16px; max-width:none; background:var(--surface); color:var(--text); font:14px/1.7 var(--sans); }
h1 { font-size:1.1rem; } .sub,.st { color:var(--text-muted); }
.diagram { max-width:100%; overflow-x:auto; padding:6px; border:1px solid var(--border); border-radius:10px; background:var(--surface-soft); }
.next-table { max-width:100%; overflow-x:auto; }
svg { display:block; min-width:740px; width:100%; height:auto; cursor:pointer; }
svg text { fill:var(--text); font:700 16px var(--mono); text-anchor:middle; dominant-baseline:central; }
.c { stroke:var(--border-strong); stroke-width:1.5; fill:var(--surface-raised); }
.t { fill:var(--bm-pat); stroke:var(--bm-patb); }
.m { fill:var(--bm-m); stroke:var(--bm-mb); }
.ok { fill:var(--bm-ok); stroke:var(--bm-okb); stroke-width:2; }
.bad { fill:var(--bm-bad); stroke:var(--bm-badb); stroke-width:2; }
.ix { fill:var(--text-muted); font-size:11px; font-weight:400; } .lb { fill:var(--text); font-weight:700; } .p { fill:var(--bm-ac); font-size:14px; font-weight:700; }
.bar { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:10px 0; }
label { display:inline-flex; align-items:center; gap:6px; font-size:13px; color:var(--text-muted); max-width:100%; }
input,select,button { max-width:100%; min-height:38px; padding:5px 10px; border:1px solid var(--border-strong); border-radius:var(--radius-small); background:var(--surface-raised); color:var(--text); font:inherit; }
input { min-width:0; font-family:var(--mono); }
button { padding:5px 14px; cursor:pointer; }
button:hover:not(:disabled) { background:var(--row-hover); } button:disabled { opacity:.45; color:var(--text-muted); cursor:default; }
button.p { background:var(--bm-btn); color:var(--bm-btn-fg); border-color:var(--bm-btn); font-weight:600; }
button.p:hover:not(:disabled) { filter:brightness(1.06); background:var(--bm-btn); }
.err { color:var(--bm-badb); font-size:13px; font-weight:600; }
:focus-visible { outline:none; }
#msg { min-height:80px; padding:10px 14px; border-left:4px solid var(--bm-ac); border-radius:0 8px 8px 0; background:var(--surface-soft); line-height:1.65; }
#msg code { background:var(--surface-raised); border:1px solid var(--border); padding:1px 5px; border-radius:4px; font-family:var(--mono); }
#msg .gd { color:var(--bm-okb); font-weight:700; }
#msg .bd { color:var(--bm-badb); font-weight:700; }
#msg.bad { border-left-color:var(--bm-badb); }
#msg.done { border-left-color:var(--bm-okb); }
table { border-collapse:collapse; margin-top:12px; font:14px var(--mono); } td { padding:6px 12px; border:1px solid var(--border); text-align:center; }
td.h { background:var(--bm-hl); color:var(--bm-hl-fg); font-weight:700; } td.l { background:var(--surface-soft); font-weight:600; }
</style>`)
      .replace('<svg id="sv"', '<div class="diagram"><svg role="img" aria-label="KMP 当前匹配状态" id="sv"')
      .replace('</svg>', '</svg></div>')
      .replace('<table id="tb"></table>', '<div class="next-table"><table aria-label="模式串的 next 数组" id="tb"></table></div>')
      .replace('<div id="msg">', '<div id="msg" role="status" aria-live="polite">')
      .replaceAll('stroke="#c01c28"', 'stroke="var(--bm-ac)"');
  } else {
    const themeStyle = `<style>
:root {${light}}
@media(prefers-color-scheme:dark) { :root:not([data-theme]) {${dark}} }
:root[data-theme="light"] {${light}}
:root[data-theme="dark"] {${dark}}
:root { --fg:var(--text); --mut:var(--text-muted); --mu:var(--text-muted); --bd:var(--border-strong); --card:var(--surface-soft); --ac:var(--accent); --acc:var(--warm); --node:var(--surface-soft); }
* { box-sizing:border-box; }
body { margin:0; padding:16px; max-width:none; background:var(--surface); color:var(--text); font-family:var(--sans); overflow-wrap:anywhere; }
h1 { font-size:1.2rem; }
.wrap { padding:0; } .card { background:var(--surface); border-color:var(--border); border-radius:var(--radius); }
input,select,button { max-width:100%; min-height:40px; background:var(--surface-raised); color:var(--text); border:1px solid var(--border-strong); border-radius:var(--radius-small); }
button { cursor:pointer; } button:hover { background:var(--row-hover); } button.p,button.pri { background:var(--accent); color:var(--button-text); }
input,select { min-width:0; } label { max-width:100%; } .ctl { align-items:start; }
#tbc,#tgs,#tb,#preT,#ptrT,.t3>div { max-width:100%; overflow-x:auto; }
#info,#msg,#d,.desc { color:var(--text); background:var(--surface-soft); }
.t3 h3 { color:var(--text-muted); } th { background:var(--surface-soft); color:var(--text); }
.tag { background:var(--surface-soft); color:var(--text); }
:focus-visible { outline:none; }
@media(prefers-reduced-motion:reduce) { *,*::before,*::after { transition:none!important; animation:none!important; } }
</style>`;
    source = source.replace('</head>', themeStyle + '</head>');
  }
  const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src 'none'; connect-src 'none'; form-action 'none'; base-uri 'none'">`;
  const bridge = `<script>(() => {
const key = ${JSON.stringify(key)};
let queued=false,lastHeight=0;
const measure=()=>{ queued=false; const body=document.body; const height=Math.ceil(Math.max(body.scrollHeight,body.getBoundingClientRect().height)+4); if(height!==lastHeight){lastHeight=height;parent.postMessage({type:'blog-demo:size',key,height},'*')} };
const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(measure)}};
window.addEventListener('message',event=>{if(event.source!==parent||event.data?.type!=='blog-demo:theme'||event.data.key!==key)return;const theme=event.data.theme;if(theme!=='light'&&theme!=='dark')return;document.documentElement.dataset.theme=theme;schedule()});
new ResizeObserver(schedule).observe(document.body); new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,characterData:true});window.addEventListener('resize',schedule);
parent.postMessage({type:'blog-demo:ready',key},'*');schedule();
})();</script>`;
  const html = source.replace(/(<head[^>]*>)/i, '$1' + policy).replace('</body>', bridge + '</body>');
  return { html, key };
}

const isReference = (node, reference) => node.type === 'element'
  && ['img', 'a'].includes(node.tagName)
  && String(node.properties?.[node.tagName === 'img' ? 'src' : 'href'] ?? '').replace(/^\.\//, '') === reference;

const seenFirstArticleImage = new WeakSet();

// Marks raw inline <svg> diagrams and isolated <img src="data:image/svg+xml..."> in mdast html blocks.
// Runs before katex-formulas in mdastPlugins so KaTeX math SVGs and iframe srcdoc demos are untouched.
export const articleSvgHtml = {
  name: 'article-svg-html-marker',
  html(node, context) {
    if (!node.value) return;
    let next = node.value;
    if (/<svg\b/i.test(next) && !next.includes('class="katex')) {
      next = next.replace(/<svg\b([^>]*)>/gi, (full, attrs) => {
        if (/\bdata-svg-diagram=/i.test(attrs)) return full;
        if (/\baria-hidden="true"/i.test(attrs) && !/\brole="img"/i.test(attrs)) return full;
        if (/\bviewBox="0 0 400000\b/i.test(attrs)) return full;
        return `<svg data-svg-diagram="true"${attrs}>`;
      });
    }
    if (/<img\b/i.test(next)) {
      next = next.replace(/<img\b([^>]*)>/gi, (full, attrs) => {
        if (/\bdata-svg-diagram=/i.test(attrs)) return full;
        const srcM = attrs.match(/\bsrc=["']([^"']+)["']/i);
        const src = srcM?.[1] ?? '';
        if (/\.svg(?:$|[?#])/i.test(src) || src.startsWith('data:image/svg+xml')) {
          return `<img data-svg-diagram="true"${attrs}>`;
        }
        return full;
      });
    }
    if (next !== node.value) context.setProperty(node, 'value', next);
  },
};

function isDiagramNode(node) {
  if (node?.type !== 'element') return false;
  if (node.tagName === 'img') {
    const src = String(node.properties?.src ?? '');
    return /\.svg(?:$|[?#])/i.test(src) || src.startsWith('data:image/svg+xml');
  }
  if (node.tagName === 'svg') {
    const vb = String(node.properties?.viewBox ?? '');
    const isKatexSvg = node.properties?.width === '400em'
      || vb.startsWith('0 0 400000')
      || (node.properties?.ariaHidden === 'true' && node.properties?.role !== 'img');
    return !isKatexSvg;
  }
  return false;
}

export const articlePresentation = {
  name: 'article-display-only',
  element: {
    filter: ['h2', 'h3', 'h4', 'h5', 'h6', 'p', 'li', 'blockquote', 'img', 'svg'],
    visit(node, context) {
      if (/^h[2-6]$/.test(node.tagName)) {
        context.setProperty(node, 'children', decorateHeadingLead(node.children));
        return;
      }
      if (node.tagName === 'svg') {
        const vb = String(node.properties?.viewBox ?? '');
        const isKatexSvg = node.properties?.width === '400em'
          || vb.startsWith('0 0 400000')
          || (node.properties?.ariaHidden === 'true' && node.properties?.role !== 'img');
        if (!isKatexSvg && !node.properties?.['data-svg-diagram']) {
          context.setProperty(node, 'data-svg-diagram', 'true');
        }
        return;
      }
      const slug = context.data.astro?.frontmatter.studySlug;
      const demo = demos[slug];
      if (node.tagName === 'img') {
        const src = String(node.properties?.src ?? '');
        if (/\.svg(?:$|[?#])/i.test(src) || src.startsWith('data:image/svg+xml')) {
          context.setProperty(node, 'data-svg-diagram', 'true');
        }
        if (demo && isReference(node, demo.reference)) return;
        const docKey = context.data.astro ?? context.data;
        if (!seenFirstArticleImage.has(docKey)) {
          seenFirstArticleImage.add(docKey);
          if (!node.properties?.loading) context.setProperty(node, 'loading', 'eager');
        } else if (!node.properties?.loading) {
          context.setProperty(node, 'loading', 'lazy');
        }
        return;
      }
      const reference = demo ? node.children?.find((child) => isReference(child, demo.reference)) : null;
      if (!reference) {
        if (node.children?.some(isDiagramNode)) {
          context.setProperty(
            node,
            'children',
            node.children.map((child) => (isDiagramNode(child) ? element('span', { className: ['article-svg-card'] }, [child]) : child)),
          );
        }
        return;
      }
      const { html, key } = embeddedDocument(slug, demo);
      const frame = element('iframe', {
        className: ['article-interactive'], title: demo.title, sandbox: ['allow-scripts'],
        loading: 'lazy', height: demo.height, dataDemoKey: key, srcDoc: html,
      });
      const fallback = slug === 'kmp-algorithm' ? [element('details', { className: ['interactive-fallback'] }, [
        element('summary', {}, [text('查看原始动画（备用）')]), element('p', {}, [reference]),
      ])] : [];
      const embed = element('div', { className: ['article-demo'] }, [frame, ...fallback]);
      if (reference.tagName === 'img') context.replaceNode(node, embed);
      else context.setProperty(node, 'children', [...node.children.map((child) => child === reference
        ? element('span', {}, [text(demo.title)]) : child), embed]);
    },
  },
};
