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
  const slugPathNode = stage.querySelector<HTMLElement>('[data-terminal-slug-path]');
  const clockNode = stage.querySelector<HTMLElement>('[data-terminal-clock]');
  const copyBtn = stage.querySelector<HTMLButtonElement>('[data-copy-rss]');

  let typingTimer = 0;
  let resetTimer = 0;

  if (clockNode) {
    const syncClock = () => {
      const now = new Date();
      clockNode.textContent = [now.getHours(), now.getMinutes(), now.getSeconds()]
        .map((n) => String(n).padStart(2, '0'))
        .join(':');
      window.setTimeout(syncClock, Math.max(150, 1000 - now.getMilliseconds()));
    };
    syncClock();
  }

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
    if (slugPathNode) slugPathNode.textContent = activeSlug;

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

interface StageWindowSize {
  width: number;
  height: number;
}

interface StageLayoutState {
  positions: Record<string, StageWindowPos>;
  sizes: Record<string, StageWindowSize>;
  order: string[];
}

function initStageWindows(stage: HTMLElement) {
  const wins = [...stage.querySelectorAll<HTMLElement>('.win')];
  if (!wins.length) return;

  const root = document.documentElement;
  const resetBtn = stage.querySelector<HTMLButtonElement>('[data-stage-reset]');
  const desktopMedia = window.matchMedia?.('(min-width: 900px)');
  const INTERACTIVE_SELECTOR = 'a, button, input, select, textarea, [role="button"], [role="radio"]';
  const RESIZE_DIRS = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const;
  const STAGE_INSET = 6;
  const DRAG_THRESHOLD = 3;

  const getWinId = (win: HTMLElement, index: number) => win.dataset.winId || `w${index + 1}`;
  const winById = new Map(wins.map((win, index) => [getWinId(win, index), win]));
  const idByWin = new Map(wins.map((win, index) => [win, getWinId(win, index)]));

  let topZ = 10;
  let resetAnimTimer = 0;

  const state: StageLayoutState = {
    positions: {},
    sizes: {},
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

  const setWinSize = (id: string, size: StageWindowSize) => {
    root.style.setProperty(`--stage-${id}-width`, `${size.width.toFixed(3)}%`);
    root.style.setProperty(`--stage-${id}-height`, `${size.height.toFixed(3)}%`);
  };

  const clearWinSize = (id: string) => {
    root.style.removeProperty(`--stage-${id}-width`);
    root.style.removeProperty(`--stage-${id}-height`);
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

      const sizes: Record<string, StageWindowSize> = {};
      if (parsed.sizes && typeof parsed.sizes === 'object') {
        for (const [id, dim] of Object.entries(parsed.sizes)) {
          if (!winById.has(id) || !dim || typeof dim !== 'object') continue;
          const width = Number(dim.width);
          const height = Number(dim.height);
          if (Number.isFinite(width) && Number.isFinite(height)) {
            sizes[id] = {
              width: Math.max(10, Math.min(99, width)),
              height: Math.max(10, Math.min(99, height)),
            };
          }
        }
      }

      const order = Array.isArray(parsed.order)
        ? parsed.order.filter((id): id is string => typeof id === 'string' && winById.has(id))
        : [];
      return { positions, sizes, order };
    } catch {
      return null;
    }
  };

  const writeLayout = () => {
    try {
      const hasPositions = Object.keys(state.positions).length > 0;
      const hasSizes = Object.keys(state.sizes).length > 0;
      const hasOrder = state.order.length > 0;
      if (!hasPositions && !hasSizes && !hasOrder) {
        localStorage.removeItem(STORAGE_KEYS.stageLayout);
      } else {
        localStorage.setItem(STORAGE_KEYS.stageLayout, JSON.stringify(state));
      }
    } catch {
      /* Storage is optional. */
    }
  };

  const syncResetControl = () => {
    const hasMoved = Object.keys(state.positions).length > 0 || Object.keys(state.sizes).length > 0;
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

  const measureInlineWidth = (el: HTMLElement) => {
    if (typeof document.createRange === 'function') {
      const range = document.createRange();
      range.selectNodeContents(el);
      const w = range.getBoundingClientRect().width;
      if (Number.isFinite(w) && w > 0) return w;
    }
    return el.scrollWidth || el.getBoundingClientRect().width;
  };

  const computeMinSize = (win: HTMLElement, winId: string | undefined, stageRect: DOMRect) => {
    const maxW = Math.max(120, stageRect.width - 2 * STAGE_INSET);
    const maxH = Math.max(100, stageRect.height - 2 * STAGE_INSET);
    if (typeof win.querySelector !== 'function' || typeof window.getComputedStyle !== 'function') {
      return { minW: Math.min(260, maxW), minH: Math.min(180, maxH) };
    }

    const wt = win.querySelector<HTMLElement>('.wt');
    const wtH = wt ? Math.ceil(wt.getBoundingClientRect().height) : 32;
    let wtMinW = 140;
    if (wt) {
      const wtCs = getComputedStyle(wt);
      const padH = (Number.parseFloat(wtCs.paddingLeft) || 0) + (Number.parseFloat(wtCs.paddingRight) || 0);
      let kidsW = 0;
      for (const child of [...wt.children] as HTMLElement[]) {
        kidsW += child.getBoundingClientRect().width;
      }
      wtMinW = kidsW + padH + 24;
    }

    let minW = Math.max(240, wtMinW);
    let minH = Math.max(150, wtH + 80);

    if (winId === 'w1') {
      const wb = win.querySelector<HTMLElement>('.wb');
      const codeb = win.querySelector<HTMLElement>('.codeb');
      if (wb && codeb) {
        const wbCs = getComputedStyle(wb);
        const padH = (Number.parseFloat(wbCs.paddingLeft) || 0) + (Number.parseFloat(wbCs.paddingRight) || 0);
        const padV = (Number.parseFloat(wbCs.paddingTop) || 0) + (Number.parseFloat(wbCs.paddingBottom) || 0);
        let maxLineW = 0;
        for (const line of [...codeb.querySelectorAll<HTMLElement>('.l')]) {
          maxLineW = Math.max(maxLineW, measureInlineWidth(line));
        }
        const cbCs = getComputedStyle(codeb);
        const cbPadH = (Number.parseFloat(cbCs.paddingLeft) || 0) + (Number.parseFloat(cbCs.paddingRight) || 0);
        minW = Math.max(minW, maxLineW + padH + cbPadH + 16);
        minH = Math.max(minH, wtH + codeb.scrollHeight + padV + 6);
      }
    } else if (winId === 'w2') {
      const term = win.querySelector<HTMLElement>('.term');
      const p10kTop = win.querySelector<HTMLElement>('.p10k-top');
      const cmdLine = win.querySelector<HTMLElement>('.tl-cmd');
      if (term) {
        const tCs = getComputedStyle(term);
        const padH = (Number.parseFloat(tCs.paddingLeft) || 0) + (Number.parseFloat(tCs.paddingRight) || 0);
        const padV = (Number.parseFloat(tCs.paddingTop) || 0) + (Number.parseFloat(tCs.paddingBottom) || 0);
        let p10kMinW = 0;
        if (p10kTop) {
          for (const seg of [...p10kTop.children] as HTMLElement[]) {
            if (seg.classList.contains('p10k-bridge')) continue;
            p10kMinW += seg.getBoundingClientRect().width;
          }
          p10kMinW += 24; // reserve at least a crisp dashed bridge segment inside green box
        }
        const cmdMinW = cmdLine ? measureInlineWidth(cmdLine) + 12 : 0;
        minW = Math.max(minW, p10kMinW + padH + 8, cmdMinW + padH + 8);
        const termMain = term.querySelector<HTMLElement>('.term-main');
        const trailing = term.lastElementChild as HTMLElement | null;
        const innerH = termMain && trailing && trailing !== termMain
          ? termMain.scrollHeight + trailing.getBoundingClientRect().height + 8
          : term.scrollHeight - padV;
        minH = Math.max(minH, wtH + innerH + padV + 10);
      }
    } else if (winId === 'w3') {
      const pst = win.querySelector<HTMLElement>('.pst');
      if (pst) {
        const pCs = getComputedStyle(pst);
        const padH = (Number.parseFloat(pCs.paddingLeft) || 0) + (Number.parseFloat(pCs.paddingRight) || 0);
        let maxRowW = 0;
        for (const row of [...pst.querySelectorAll<HTMLElement>('.r')]) {
          const rCs = getComputedStyle(row);
          const rPad = (Number.parseFloat(rCs.paddingLeft) || 0) + (Number.parseFloat(rCs.paddingRight) || 0);
          let rowContent = 0;
          for (const part of [...row.children] as HTMLElement[]) {
            rowContent += part.getBoundingClientRect().width;
          }
          maxRowW = Math.max(maxRowW, rowContent + rPad + 36);
        }
        minW = Math.max(minW, maxRowW + padH + 8);
        const rowCount = pst.querySelectorAll('.r').length || 4;
        minH = Math.max(minH, wtH + rowCount * 30 + 18);
      }
    } else if (winId === 'w4') {
      const statsBar = win.querySelector<HTMLElement>('.heat-stats-bar');
      const statsH = statsBar ? statsBar.getBoundingClientRect().height : 28;
      minW = Math.max(minW, 460, stageRect.width * 0.42);
      minH = Math.max(minH, wtH + statsH + 145, 220);
    }

    return {
      minW: Math.min(maxW, Math.ceil(minW)),
      minH: Math.min(maxH, Math.ceil(minH)),
    };
  };

  const applySavedLayout = () => {
    const saved = readLayout();
    if (!saved) {
      syncResetControl();
      return;
    }

    state.positions = saved.positions;
    state.sizes = saved.sizes;
    state.order = saved.order;

    for (const [id, dim] of Object.entries(state.sizes)) {
      if (!winById.has(id)) continue;
      if (!root.style.getPropertyValue(`--stage-${id}-width`)) {
        setWinSize(id, dim);
      }
    }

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
        clearWinSize(id);
        clearWinZ(id);
      }
      win.style.left = '';
      win.style.top = '';
      win.style.width = '';
      win.style.height = '';
      win.style.zIndex = '';
      delete win.dataset.winActive;
      delete win.dataset.dragging;
      delete win.dataset.resizing;
    }
    root.removeAttribute('data-stage-active');
    state.positions = {};
    state.sizes = {};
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

    if (typeof document.createElement === 'function' && typeof win.appendChild === 'function') {
      const winId = idByWin.get(win);
      for (const dir of RESIZE_DIRS) {
        const handle = document.createElement('span');
        handle.className = 'win-resize';
        handle.dataset.dir = dir;
        handle.setAttribute('aria-hidden', 'true');
        handle.addEventListener('pointerdown', (event) => {
          if (desktopMedia && !desktopMedia.matches) return;
          if (event.button !== 0 && event.pointerType === 'mouse') return;
          event.stopPropagation();
          event.preventDefault();
          bringToFront(win);

          const stageRect = stage.getBoundingClientRect();
          const winRect = win.getBoundingClientRect();
          if (stageRect.width <= 0 || stageRect.height <= 0) return;

          const { minW, minH } = computeMinSize(win, winId, stageRect);
          const pointerId = event.pointerId;
          const startX = event.clientX;
          const startY = event.clientY;
          const origLeft = winRect.left - stageRect.left;
          const origTop = winRect.top - stageRect.top;
          const origW = winRect.width;
          const origH = winRect.height;
          const origRight = origLeft + origW;
          const origBottom = origTop + origH;

          let resizing = false;
          let latestSize: StageWindowSize | null = null;
          let latestPos: StageWindowPos | null = null;

          const onResizeMove = (moveEvent: PointerEvent) => {
            if (moveEvent.pointerId !== pointerId) return;
            const dx = moveEvent.clientX - startX;
            const dy = moveEvent.clientY - startY;
            if (!resizing) {
              if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
              resizing = true;
              delete stage.dataset.resetting;
              win.dataset.resizing = 'true';
              try {
                handle.setPointerCapture(pointerId);
              } catch {
                /* Pointer capture is optional. */
              }
            }

            let nextLeft = origLeft;
            let nextTop = origTop;
            let nextW = origW;
            let nextH = origH;

            if (dir.includes('e')) {
              const maxW = Math.max(minW, stageRect.width - STAGE_INSET - origLeft);
              nextW = Math.min(maxW, Math.max(minW, origW + dx));
            } else if (dir.includes('w')) {
              const maxLeft = origRight - minW;
              nextLeft = Math.min(maxLeft, Math.max(STAGE_INSET, origLeft + dx));
              nextW = origRight - nextLeft;
            }

            if (dir.includes('s')) {
              const maxH = Math.max(minH, stageRect.height - STAGE_INSET - origTop);
              nextH = Math.min(maxH, Math.max(minH, origH + dy));
            } else if (dir.includes('n')) {
              const maxTop = origBottom - minH;
              nextTop = Math.min(maxTop, Math.max(STAGE_INSET, origTop + dy));
              nextH = origBottom - nextTop;
            }

            latestSize = {
              width: Number(((nextW / stageRect.width) * 100).toFixed(3)),
              height: Number(((nextH / stageRect.height) * 100).toFixed(3)),
            };
            if (winId) {
              setWinSize(winId, latestSize);
              state.sizes[winId] = latestSize;
              if (dir.includes('w') || dir.includes('n')) {
                latestPos = {
                  left: Number(((nextLeft / stageRect.width) * 100).toFixed(3)),
                  top: Number(((nextTop / stageRect.height) * 100).toFixed(3)),
                };
                setWinPos(winId, latestPos);
                state.positions[winId] = latestPos;
              }
            }
            syncResetControl();
          };

          const finishResize = (endEvent: PointerEvent) => {
            if (endEvent.pointerId !== pointerId) return;
            window.removeEventListener('pointermove', onResizeMove);
            window.removeEventListener('pointerup', finishResize);
            window.removeEventListener('pointercancel', finishResize);
            if (resizing) {
              delete win.dataset.resizing;
              if (winId && latestSize) {
                state.sizes[winId] = latestSize;
                if (latestPos) state.positions[winId] = latestPos;
                writeLayout();
              }
              try {
                if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
              } catch {
                /* Ignore capture release errors. */
              }
            }
          };

          window.addEventListener('pointermove', onResizeMove);
          window.addEventListener('pointerup', finishResize);
          window.addEventListener('pointercancel', finishResize);
        });
        win.appendChild(handle);
      }
    }

    win.addEventListener('dblclick', (event) => {
      if (desktopMedia && !desktopMedia.matches) return;
      const target = event.target as HTMLElement | null;
      if (!target?.closest('.wt') || target.closest(INTERACTIVE_SELECTOR)) return;
      const winId = idByWin.get(win);
      if (!winId || (!state.positions[winId] && !state.sizes[winId])) return;
      if (!reducedMotion()) stage.dataset.resetting = 'true';
      clearWinPos(winId);
      clearWinSize(winId);
      delete state.positions[winId];
      delete state.sizes[winId];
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
initLightGlassConsole();

function initLightGlassConsole() {
  const panel = document.querySelector<HTMLElement>('[data-light-glass-console]');
  const stage = document.querySelector<HTMLElement>('[data-hero-stage]');
  if (!panel || !stage || panel.dataset.initialized === '1') return;
  panel.dataset.initialized = '1';

  interface GlassState {
    winAlpha: number;
    w1Alpha: number;
    syncW1: boolean;
    blur: number;
    sat: number;
    stageBd: number;
    w1Bd: number;
    innerBd: number;
    hiAlpha: number;
    shAlpha: number;
    shBlur: number;
  }

  const DEFAULTS: GlassState = {
    winAlpha: 0.24,
    w1Alpha: 0.15,
    syncW1: false,
    blur: 9,
    sat: 150,
    stageBd: 0.22,
    w1Bd: 0.12,
    innerBd: 0.00,
    hiAlpha: 0.42,
    shAlpha: 0.04,
    shBlur: 8,
  };

  const PRESETS: Record<string, GlassState> = {
    default: { ...DEFAULTS },
    clear: {
      winAlpha: 0.34,
      w1Alpha: 0.34,
      syncW1: true,
      blur: 20,
      sat: 165,
      stageBd: 0.72,
      w1Bd: 0.28,
      innerBd: 0.48,
      hiAlpha: 0.65,
      shAlpha: 0.10,
      shBlur: 24,
    },
    liquid: {
      winAlpha: 0.44,
      w1Alpha: 0.44,
      syncW1: true,
      blur: 22,
      sat: 190,
      stageBd: 0.85,
      w1Bd: 0.32,
      innerBd: 0.52,
      hiAlpha: 0.82,
      shAlpha: 0.12,
      shBlur: 26,
    },
    mist: {
      winAlpha: 0.76,
      w1Alpha: 0.78,
      syncW1: false,
      blur: 18,
      sat: 140,
      stageBd: 0.56,
      w1Bd: 0.18,
      innerBd: 0.36,
      hiAlpha: 0.40,
      shAlpha: 0.08,
      shBlur: 18,
    },
  };

  type NumKey = Exclude<keyof GlassState, 'syncW1'>;
  const FLOAT_KEYS: ReadonlyArray<NumKey> = ['winAlpha', 'w1Alpha', 'stageBd', 'w1Bd', 'innerBd', 'hiAlpha', 'shAlpha'];

  let state: GlassState = { ...DEFAULTS };
  const toggleBtn = panel.querySelector<HTMLButtonElement>('[data-gc-toggle]');
  const resetBtn = panel.querySelector<HTMLButtonElement>('[data-gc-reset]');
  const copyBtn = panel.querySelector<HTMLButtonElement>('[data-gc-copy]');
  const syncInput = panel.querySelector<HTMLInputElement>('[data-gc-sync]');
  const outputNode = panel.querySelector<HTMLElement>('[data-gc-output]');
  const presetBtns = [...panel.querySelectorAll<HTMLButtonElement>('[data-gc-preset]')];
  const rangeInputs = new Map<NumKey, HTMLInputElement>();
  const valNodes = new Map<NumKey, HTMLElement>();

  for (const el of panel.querySelectorAll<HTMLInputElement>('[data-gc-input]')) {
    const k = el.dataset.gcInput as NumKey | undefined;
    if (k) rangeInputs.set(k, el);
  }
  for (const el of panel.querySelectorAll<HTMLElement>('[data-gc-val]')) {
    const k = el.dataset.gcVal as NumKey | undefined;
    if (k) valNodes.set(k, el);
  }

  let copyTimer = 0;

  const formatVal = (key: NumKey, num: number) => {
    if (key === 'blur' || key === 'shBlur') return `${num}px`;
    if (key === 'sat') return `${num}%`;
    return num.toFixed(2);
  };

  const applyAndRender = () => {
    if (state.syncW1) state.w1Alpha = state.winAlpha;

    stage.style.setProperty('--light-win-alpha', state.winAlpha.toFixed(2));
    stage.style.setProperty('--light-w1-alpha', state.w1Alpha.toFixed(2));
    stage.style.setProperty('--light-win-blur', `${state.blur}px`);
    stage.style.setProperty('--light-win-sat', `${state.sat}%`);
    stage.style.setProperty('--light-stage-bd-alpha', state.stageBd.toFixed(2));
    stage.style.setProperty('--light-w1-bd-alpha', state.w1Bd.toFixed(2));
    stage.style.setProperty('--light-stage-bd-inner-alpha', state.innerBd.toFixed(2));
    stage.style.setProperty('--light-win-hi-alpha', state.hiAlpha.toFixed(2));
    stage.style.setProperty('--light-win-sh-alpha', state.shAlpha.toFixed(2));
    stage.style.setProperty('--light-win-sh-blur', `${state.shBlur}px`);

    for (const [key, input] of rangeInputs) {
      input.value = String(state[key]);
      if (key === 'w1Alpha') input.disabled = state.syncW1;
      const valEl = valNodes.get(key);
      if (valEl) {
        valEl.textContent = formatVal(key, state[key]) + (key === 'w1Alpha' && state.syncW1 ? ' (同步)' : '');
      }
    }
    if (syncInput) syncInput.checked = state.syncW1;

    if (outputNode) {
      outputNode.textContent = [
        '.stage {',
        `  --stage-bd: rgba(255, 255, 255, ${state.stageBd.toFixed(2)});`,
        `  --stage-bd-inner: rgba(255, 255, 255, ${state.innerBd.toFixed(2)});`,
        '}',
        '.win {',
        `  background: rgba(255, 255, 255, ${state.winAlpha.toFixed(2)});`,
        `  backdrop-filter: blur(${state.blur}px) saturate(${state.sat}%);`,
        `  box-shadow: inset 0 1px 0 rgba(255, 255, 255, ${state.hiAlpha.toFixed(2)}), 0 0.45rem ${state.shBlur}px rgba(0, 0, 0, ${state.shAlpha.toFixed(2)});`,
        '}',
        '.stage .w1 {',
        `  background: rgba(255, 255, 255, ${state.w1Alpha.toFixed(2)});`,
        `  border-color: rgba(<preset-rgb>, ${state.w1Bd.toFixed(2)});`,
        '}',
      ].join('\n');
    }
  };

  for (const [key, input] of rangeInputs) {
    input.addEventListener('input', () => {
      state[key] = FLOAT_KEYS.includes(key) ? Number.parseFloat(input.value) : Number.parseInt(input.value, 10);
      for (const b of presetBtns) b.classList.remove('is-active');
      applyAndRender();
    });
  }

  syncInput?.addEventListener('change', () => {
    state.syncW1 = syncInput.checked;
    for (const b of presetBtns) b.classList.remove('is-active');
    applyAndRender();
  });

  for (const btn of presetBtns) {
    btn.addEventListener('click', () => {
      const name = btn.dataset.gcPreset;
      if (!name || !PRESETS[name]) return;
      state = { ...PRESETS[name] };
      for (const b of presetBtns) b.classList.toggle('is-active', b === btn);
      applyAndRender();
    });
  }

  resetBtn?.addEventListener('click', () => {
    state = { ...DEFAULTS };
    for (const b of presetBtns) b.classList.toggle('is-active', b.dataset.gcPreset === 'default');
    applyAndRender();
  });

  toggleBtn?.addEventListener('click', () => {
    const collapsed = panel.dataset.collapsed === 'true';
    panel.dataset.collapsed = collapsed ? 'false' : 'true';
    toggleBtn.textContent = collapsed ? '收起' : '调试';
    toggleBtn.setAttribute('aria-expanded', collapsed ? 'true' : 'false');
  });

  copyBtn?.addEventListener('click', async () => {
    if (!outputNode) return;
    try {
      await navigator.clipboard.writeText(outputNode.textContent ?? '');
      copyBtn.textContent = '✓ 已复制';
    } catch {
      copyBtn.textContent = '请手动复制';
    }
    window.clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => {
      copyBtn.textContent = '复制参数';
    }, 1400);
  });

  applyAndRender();
}
