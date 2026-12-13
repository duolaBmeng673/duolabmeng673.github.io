import { STORAGE_KEYS } from '../lib/storage-keys';

type FontSize = 'small' | 'medium' | 'large';
type ThemeMode = 'dark' | 'light' | 'system';
type TocFoldMode = 'expanded' | 'collapsed';
const scales = { small: '0.94', medium: '1', large: '1.12' };
const root = document.documentElement;
const sizes = document.querySelectorAll<HTMLButtonElement>('[data-font-size]');
const bold = document.querySelector<HTMLButtonElement>('[data-font-bold]');
const scrim = document.querySelector<HTMLButtonElement>('[data-svg-scrim]');
const gridToggle = document.querySelector<HTMLButtonElement>('[data-ambient-grid-toggle]');
const tileToggle = document.querySelector<HTMLButtonElement>('[data-tile-bg-toggle]');
const tocFoldBtn = document.querySelector<HTMLButtonElement>('[data-toc-fold]');
const panel = document.querySelector<HTMLDetailsElement>('.type-settings');
const summary = panel?.querySelector<HTMLElement>('summary');
const theme = document.querySelector<HTMLButtonElement>('[data-theme-cycle]');
const modes: ThemeMode[] = ['system', 'light', 'dark'];
const media = matchMedia('(prefers-color-scheme: dark)');
const isHome = document.body?.dataset?.channel === 'home' || (document.body?.classList?.contains('home-page') ?? false);
let settings: { size: FontSize; bold: boolean } = { size: 'medium', bold: false };
let svgScrim = false;
let ambientGrid = !isHome;
let tocFold: TocFoldMode = 'expanded';
let tileBg = false;
try { tileBg = localStorage.getItem(STORAGE_KEYS.tileBg) === 'true'; } catch { /* Preferences are optional. */ }
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.typography) || '{}');
  if (saved.size in scales) settings.size = saved.size;
  settings.bold = saved.bold === true;
} catch { /* Preferences are optional. */ }
try {
  svgScrim = localStorage.getItem(STORAGE_KEYS.svgScrim) === 'true';
} catch { /* Preferences are optional. */ }
try {
  const savedGrid = localStorage.getItem(STORAGE_KEYS.ambientGrid);
  if (savedGrid === 'true') ambientGrid = true;
  else if (savedGrid === 'false') ambientGrid = false;
} catch { /* Preferences are optional. */ }
try {
  if (localStorage.getItem(STORAGE_KEYS.tocFold) === 'collapsed') tocFold = 'collapsed';
} catch { /* Preferences are optional. */ }
let mode = (root.dataset.themeMode ?? 'system') as ThemeMode;
const save = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch {} };
const syncPanelExpanded = () => {
  summary?.setAttribute('aria-expanded', String(Boolean(panel?.open)));
};
const applyTypography = () => {
  root.style.setProperty('--font-scale', scales[settings.size]);
  root.toggleAttribute('data-font-bold', settings.bold);
  sizes.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.fontSize === settings.size)));
  bold?.setAttribute('aria-checked', String(settings.bold));
  save(STORAGE_KEYS.typography, JSON.stringify(settings));
};
const applyScrim = () => {
  root.style.setProperty('--svg-scrim-opacity', svgScrim ? '0.8' : '0');
  scrim?.setAttribute('aria-checked', String(svgScrim));
  save(STORAGE_KEYS.svgScrim, String(svgScrim));
};
const applyAmbientGrid = (persist = false) => {
  root.toggleAttribute('data-ambient-grid-off', !ambientGrid);
  gridToggle?.setAttribute('aria-checked', String(ambientGrid));
  if (persist) save(STORAGE_KEYS.ambientGrid, String(ambientGrid));
};
const applyTileBg = (persist = false) => {
  root.toggleAttribute('data-tile-bg-off', !tileBg);
  tileToggle?.setAttribute('aria-checked', String(tileBg));
  if (persist) save(STORAGE_KEYS.tileBg, String(tileBg));
};
const applyTocFold = (notify = false) => {
  const expanded = tocFold === 'expanded';
  root.toggleAttribute('data-toc-collapsed', !expanded);
  tocFoldBtn?.setAttribute('aria-checked', String(expanded));
  save(STORAGE_KEYS.tocFold, tocFold);
  if (notify && typeof CustomEvent === 'function' && typeof document.dispatchEvent === 'function') {
    document.dispatchEvent(new CustomEvent('duolabmeng673:toc-fold-change', { detail: { mode: tocFold } }));
  }
};
const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
const reduceMotionMedia = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
let themeTransitionSeq = 0;
let fallbackAnimTimer: ReturnType<typeof setTimeout> | undefined;
const nextMacrotask = () => new Promise<void>((resolve) => {
  if (typeof setTimeout === 'function') {
    setTimeout(resolve, 0);
  } else {
    resolve();
  }
});
const commitTheme = (resolved: 'dark' | 'light') => {
  root.dataset.theme = resolved;
  root.dataset.themeMode = mode;
  if (themeMeta) themeMeta.content = resolved === 'dark' ? '#0a0a0b' : '#f7f6f2';
};
const triggerFallbackTransition = () => {
  if (typeof setTimeout !== 'function') return;
  root.classList?.add('theme-switching-fallback');
  if (typeof clearTimeout === 'function') clearTimeout(fallbackAnimTimer);
  fallbackAnimTimer = setTimeout(() => root.classList?.remove('theme-switching-fallback'), 420);
};
const applyTheme = (animate = false) => {
  const resolved = mode === 'system' ? (media.matches ? 'dark' : 'light') : mode;
  const changed = root.dataset.theme !== resolved;
  const doc = document as Document & {
    startViewTransition?: (cb: () => void | Promise<void>) => {
      updateCallbackDone?: Promise<void>;
      ready?: Promise<void>;
      finished?: Promise<void>;
    };
  };
  if (animate && changed && !reduceMotionMedia?.matches && typeof doc.startViewTransition === 'function') {
    const seq = ++themeTransitionSeq;
    root.classList?.add('theme-switching');
    try {
      const vt = doc.startViewTransition(async () => {
        commitTheme(resolved);
        // Flush MutationObserver microtasks and one macrotask for React MessageChannel effects
        // without awaiting animation frames, which Chromium pauses during ViewTransition DOM update.
        await Promise.resolve();
        await nextMacrotask();
      });
      Promise.resolve(vt?.updateCallbackDone).catch(() => {});
      Promise.resolve(vt?.ready).catch(() => {});
      Promise.resolve(vt?.finished)
        .catch(() => {})
        .finally(() => {
          if (seq === themeTransitionSeq) root.classList?.remove('theme-switching');
        });
      return;
    } catch {
      if (seq === themeTransitionSeq) root.classList?.remove('theme-switching');
    }
  }
  if (animate && changed && !reduceMotionMedia?.matches) {
    triggerFallbackTransition();
  }
  commitTheme(resolved);
};
sizes.forEach((button) => button.addEventListener('click', () => {
  settings.size = button.dataset.fontSize as FontSize;
  applyTypography();
}));
bold?.addEventListener('click', () => { settings.bold = !settings.bold; applyTypography(); });
scrim?.addEventListener('click', () => { svgScrim = !svgScrim; applyScrim(); });
gridToggle?.addEventListener('click', () => { ambientGrid = !ambientGrid; applyAmbientGrid(true); });
tileToggle?.addEventListener('click', () => { tileBg = !tileBg; applyTileBg(true); });
tocFoldBtn?.addEventListener('click', () => {
  tocFold = tocFold === 'expanded' ? 'collapsed' : 'expanded';
  applyTocFold(true);
});
panel?.addEventListener('toggle', syncPanelExpanded);
theme?.addEventListener('click', () => {
  mode = modes[(modes.indexOf(mode) + 1) % 3];
  applyTheme(true); save(STORAGE_KEYS.theme, mode);
});
media.addEventListener('change', () => { if (mode === 'system') applyTheme(true); });
document.addEventListener('click', (event) => {
  if (panel?.open && !panel.contains(event.target as Node)) {
    panel.open = false;
    syncPanelExpanded();
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && panel?.open) {
    panel.open = false;
    syncPanelExpanded();
    summary?.focus();
  }
});
syncPanelExpanded(); applyTypography(); applyScrim(); applyAmbientGrid(false); applyTileBg(false); applyTocFold(false); applyTheme(false);
