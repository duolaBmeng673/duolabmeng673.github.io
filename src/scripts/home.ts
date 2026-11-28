import { STORAGE_KEYS } from '../lib/storage-keys';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

// 1. Stage Presets + Terminal + RSS Copy
function initHeroStage() {
  const stage = document.querySelector<HTMLElement>('[data-hero-stage]');
  if (!stage || stage.dataset.initialized === '1') return;
  stage.dataset.initialized = '1';

  const buttons = [...stage.querySelectorAll<HTMLButtonElement>('[data-preset-slug]')];
  const panels = [...stage.querySelectorAll<HTMLElement>('[data-preset-panel]')];
  const cmdNode = stage.querySelector<HTMLElement>('[data-terminal-cmd]');
  const copyBtn = stage.querySelector<HTMLButtonElement>('[data-copy-rss]');

  let typingTimer = 0;
  let resetTimer = 0;

  const typeCommand = (text: string, animate: boolean) => {
    if (!cmdNode) return;
    window.clearTimeout(typingTimer);
    if (!animate || reducedMotion()) {
      cmdNode.textContent = text;
      return;
    }
    let idx = 0;
    cmdNode.textContent = '';
    const step = () => {
      idx += 1;
      cmdNode.textContent = text.slice(0, idx);
      if (idx < text.length) {
        typingTimer = window.setTimeout(step, 18);
      }
    };
    step();
  };

  const activatePreset = (slug: string, persist: boolean, animate: boolean) => {
    const matched = buttons.find((btn) => btn.dataset.presetSlug === slug) ?? buttons[0];
    if (!matched) return;
    const activeSlug = matched.dataset.presetSlug ?? 'all';

    for (const btn of buttons) {
      btn.setAttribute('aria-checked', String(btn.dataset.presetSlug === activeSlug));
    }
    for (const panel of panels) {
      panel.hidden = panel.dataset.presetPanel !== activeSlug;
    }

    typeCommand(`notes ls --cat=${activeSlug} --limit=6`, animate);

    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEYS.preset, activeSlug);
      } catch {
        /* Storage is optional. */
      }
    }
    const PRESET_TRAIL_RGB: Record<string, string> = {
      all: '139 92 246',
      research: '37 99 235',
      cs: '225 65 107',
      '837': '13 148 136',
    };
    document.documentElement.dataset.preset = activeSlug;
    document.documentElement.style.setProperty('--trail-rgb', PRESET_TRAIL_RGB[activeSlug] ?? PRESET_TRAIL_RGB.all);
    window.dispatchEvent(new CustomEvent('duolabmeng673:preset-change', { detail: { slug: activeSlug } }));
  };

  const initial = document.documentElement.dataset.preset || 'all';
  activatePreset(initial, false, false);

  for (const btn of buttons) {
    btn.addEventListener('click', () => {
      const slug = btn.dataset.presetSlug;
      if (slug) activatePreset(slug, true, true);
    });
  }

  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/rss.xml`);
    } catch {
      /* Clipboard permission fallback */
    }
    copyBtn.textContent = '✓ 已复制 RSS';
    window.clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => {
      copyBtn.textContent = '⧉ 复制 RSS';
    }, 1400);
  });

  initStageWindows(stage);
}

// 2. Draggable Floating Windows inside Hero Stage (bounded + click-to-front + persistent cache)
interface StageWindowPos {
  left: number;
  top: number;
}

interface StageLayoutState {
  positions: Record<string, StageWindowPos>;
  order: string[];
}

function initStageWindows(stage: HTMLElement) {
  const wins = [...stage.querySelectorAll<HTMLElement>('.win')];
  if (!wins.length) return;

  const root = document.documentElement;
  const resetBtn = stage.querySelector<HTMLButtonElement>('[data-stage-reset]');
  const desktopMedia = window.matchMedia?.('(min-width: 900px)');
  const INTERACTIVE_SELECTOR = 'a, button, input, select, textarea, [role="button"], [role="radio"]';
  const STAGE_INSET = 6;
  const DRAG_THRESHOLD = 3;

  const getWinId = (win: HTMLElement, index: number) => win.dataset.winId || `w${index + 1}`;
  const winById = new Map(wins.map((win, index) => [getWinId(win, index), win]));
  const idByWin = new Map(wins.map((win, index) => [win, getWinId(win, index)]));

  let topZ = 10;
  let resetAnimTimer = 0;

  const state: StageLayoutState = {
    positions: {},
    order: [],
  };

  const setWinPos = (id: string, coord: StageWindowPos) => {
    root.style.setProperty(`--stage-${id}-left`, `${coord.left.toFixed(3)}%`);
    root.style.setProperty(`--stage-${id}-top`, `${coord.top.toFixed(3)}%`);
  };

  const clearWinPos = (id: string) => {
    root.style.removeProperty(`--stage-${id}-left`);
    root.style.removeProperty(`--stage-${id}-top`);
  };

  const setWinZ = (id: string, z: number) => {
    root.style.setProperty(`--stage-${id}-z`, String(z));
  };

  const clearWinZ = (id: string) => {
    root.style.removeProperty(`--stage-${id}-z`);
  };

  const readLayout = (): StageLayoutState | null => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.stageLayout);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<StageLayoutState>;
      if (!parsed || typeof parsed !== 'object') return null;

      const positions: Record<string, StageWindowPos> = {};
      if (parsed.positions && typeof parsed.positions === 'object') {
        for (const [id, coord] of Object.entries(parsed.positions)) {
          if (!winById.has(id) || !coord || typeof coord !== 'object') continue;
          const left = Number(coord.left);
          const top = Number(coord.top);
          if (Number.isFinite(left) && Number.isFinite(top)) {
            positions[id] = {
              left: Math.max(0, Math.min(95, left)),
              top: Math.max(0, Math.min(95, top)),
            };
          }
        }
      }

      const order = Array.isArray(parsed.order)
        ? parsed.order.filter((id): id is string => typeof id === 'string' && winById.has(id))
        : [];
      return { positions, order };
    } catch {
      return null;
    }
  };

  const writeLayout = () => {
    try {
      const hasPositions = Object.keys(state.positions).length > 0;
      const hasOrder = state.order.length > 0;
      if (!hasPositions && !hasOrder) {
        localStorage.removeItem(STORAGE_KEYS.stageLayout);
      } else {
        localStorage.setItem(STORAGE_KEYS.stageLayout, JSON.stringify(state));
      }
    } catch {
      /* Storage is optional. */
    }
  };

  const syncResetControl = () => {
    const hasMoved = Object.keys(state.positions).length > 0;
    if (hasMoved) {
      stage.dataset.hasMoved = 'true';
      root.setAttribute('data-stage-moved', 'true');
      if (resetBtn) {
        resetBtn.setAttribute('aria-hidden', 'false');
        resetBtn.tabIndex = 0;
      }
    } else {
      delete stage.dataset.hasMoved;
      root.removeAttribute('data-stage-moved');
      if (resetBtn) {
        resetBtn.setAttribute('aria-hidden', 'true');
        resetBtn.tabIndex = -1;
      }
    }
  };

  const clampPercentBounds = (win: HTMLElement, leftPct: number, topPct: number) => {
    const stageRect = stage.getBoundingClientRect();
    const winRect = win.getBoundingClientRect();
    if (stageRect.width <= 0 || stageRect.height <= 0 || winRect.width <= 0 || winRect.height <= 0) {
      return { left: leftPct, top: topPct };
    }
    const minLeft = Math.min(STAGE_INSET, Math.max(0, (stageRect.width - winRect.width) / 2));
    const maxLeft = Math.max(minLeft, stageRect.width - winRect.width - minLeft);
    const minTop = Math.min(STAGE_INSET, Math.max(0, (stageRect.height - winRect.height) / 2));
    const maxTop = Math.max(minTop, stageRect.height - winRect.height - minTop);
    const clampedLeftPx = Math.min(maxLeft, Math.max(minLeft, (leftPct / 100) * stageRect.width));
    const clampedTopPx = Math.min(maxTop, Math.max(minTop, (topPct / 100) * stageRect.height));
    return {
      left: Number(((clampedLeftPx / stageRect.width) * 100).toFixed(3)),
      top: Number(((clampedTopPx / stageRect.height) * 100).toFixed(3)),
    };
  };

  const applySavedLayout = () => {
    const saved = readLayout();
    if (!saved) {
      syncResetControl();
      return;
    }

    state.positions = saved.positions;
    state.order = saved.order;

    for (const [id, coord] of Object.entries(state.positions)) {
      const win = winById.get(id);
      if (!win) continue;
      const alreadySet = Boolean(root.style.getPropertyValue(`--stage-${id}-left`));
      const bounded = desktopMedia?.matches ? clampPercentBounds(win, coord.left, coord.top) : coord;
      if (!alreadySet || Math.abs(bounded.left - coord.left) > 0.25 || Math.abs(bounded.top - coord.top) > 0.25) {
        setWinPos(id, bounded);
      }
    }

    if (state.order.length > 0) {
      state.order.forEach((id, idx) => {
        if (!root.style.getPropertyValue(`--stage-${id}-z`)) {
          setWinZ(id, 11 + idx);
        }
      });
      topZ = 10 + state.order.length;
      const activeId = state.order[state.order.length - 1];
      root.setAttribute('data-stage-active', activeId);
      for (const item of wins) {
        if (idByWin.get(item) === activeId) item.dataset.winActive = 'true';
        else delete item.dataset.winActive;
      }
    }

    syncResetControl();
  };

  const bringToFront = (win: HTMLElement) => {
    const id = idByWin.get(win);
    topZ += 1;
    if (id) {
      setWinZ(id, topZ);
      root.setAttribute('data-stage-active', id);
      state.order = [...state.order.filter((item) => item !== id), id];
      writeLayout();
    } else {
      win.style.zIndex = String(topZ);
    }
    for (const item of wins) {
      if (item === win) item.dataset.winActive = 'true';
      else delete item.dataset.winActive;
    }
  };

  const resetLayout = () => {
    window.clearTimeout(resetAnimTimer);
    if (!reducedMotion()) stage.dataset.resetting = 'true';
    for (const win of wins) {
      const id = idByWin.get(win);
      if (id) {
        clearWinPos(id);
        clearWinZ(id);
      }
      win.style.left = '';
      win.style.top = '';
      win.style.zIndex = '';
      delete win.dataset.winActive;
      delete win.dataset.dragging;
    }
    root.removeAttribute('data-stage-active');
    state.positions = {};
    state.order = [];
    topZ = 10;
    syncResetControl();
    writeLayout();
    if (!reducedMotion()) {
      resetAnimTimer = window.setTimeout(() => {
        delete stage.dataset.resetting;
      }, 280);
    }
  };

  applySavedLayout();
  resetBtn?.addEventListener('click', resetLayout);

  for (const win of wins) {
    win.addEventListener('pointerdown', (event) => {
      if (desktopMedia && !desktopMedia.matches) return;
      if (event.button !== 0 && event.pointerType === 'mouse') return;

      // Always bring the clicked window above overlapping siblings and persist stacking order.
      bringToFront(win);

      const target = event.target as HTMLElement | null;
      const inTitlebar = Boolean(target?.closest('.wt'));
      if (!inTitlebar || target?.closest(INTERACTIVE_SELECTOR)) return;

      const stageRect = stage.getBoundingClientRect();
      const winRect = win.getBoundingClientRect();
      if (stageRect.width <= 0 || stageRect.height <= 0) return;

      const winId = idByWin.get(win);
      const pointerId = event.pointerId;
      const startX = event.clientX;
      const startY = event.clientY;
      const origLeft = winRect.left - stageRect.left;
      const origTop = winRect.top - stageRect.top;
      const minLeft = Math.min(STAGE_INSET, Math.max(0, (stageRect.width - winRect.width) / 2));
      const maxLeft = Math.max(minLeft, stageRect.width - winRect.width - minLeft);
      const minTop = Math.min(STAGE_INSET, Math.max(0, (stageRect.height - winRect.height) / 2));
      const maxTop = Math.max(minTop, stageRect.height - winRect.height - minTop);

      let dragging = false;
      let latestPct: StageWindowPos | null = null;

      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;
        if (!dragging) {
          if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
          dragging = true;
          delete stage.dataset.resetting;
          win.dataset.dragging = 'true';
          try {
            win.setPointerCapture(pointerId);
          } catch {
            /* Pointer capture is optional. */
          }
        }
        const nextLeft = Math.min(maxLeft, Math.max(minLeft, origLeft + dx));
        const nextTop = Math.min(maxTop, Math.max(minTop, origTop + dy));
        const leftPct = Number(((nextLeft / stageRect.width) * 100).toFixed(3));
        const topPct = Number(((nextTop / stageRect.height) * 100).toFixed(3));
        latestPct = { left: leftPct, top: topPct };
        if (winId) {
          setWinPos(winId, latestPct);
          state.positions[winId] = latestPct;
        }
        syncResetControl();
      };

      const finish = (endEvent: PointerEvent) => {
        if (endEvent.pointerId !== pointerId) return;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        if (dragging) {
          delete win.dataset.dragging;
          if (winId && latestPct) {
            state.positions[winId] = latestPct;
            writeLayout();
          }
          try {
            if (win.hasPointerCapture(pointerId)) win.releasePointerCapture(pointerId);
          } catch {
            /* Ignore capture release errors. */
          }
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    });

    win.addEventListener('dblclick', (event) => {
      if (desktopMedia && !desktopMedia.matches) return;
      const target = event.target as HTMLElement | null;
      if (!target?.closest('.wt') || target.closest(INTERACTIVE_SELECTOR)) return;
      const winId = idByWin.get(win);
      if (!winId || !state.positions[winId]) return;
      if (!reducedMotion()) stage.dataset.resetting = 'true';
      clearWinPos(winId);
      delete state.positions[winId];
      syncResetControl();
      writeLayout();
      if (!reducedMotion()) {
        window.clearTimeout(resetAnimTimer);
        resetAnimTimer = window.setTimeout(() => {
          delete stage.dataset.resetting;
        }, 280);
      }
    });
  }
}

initHeroStage();
