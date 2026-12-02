// Static fixed-position non-repeating random square-tile background for article reading pages.
// Renders once on load, resize, and theme toggle (zero animation loop, 0% idle CPU, zero periodic tiling).
// Tiles sit inside each 20px cell with a symmetric 1px margin (2px gap between adjacent tiles),
// so adjacent tile-gap centerlines fall exactly on x = 20*c and y = 20*r, matching ambient-grid.

const CELL = 20;
const TILE = 18;
const HALF_GAP = (CELL - TILE) / 2;

const hash2d = (x: number, y: number, seed: number): number => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
};

function initArticleFixedTileBg() {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-article-fixed-tile]');
  if (!canvas || canvas.dataset.initialized === '1') return;
  canvas.dataset.initialized = '1';

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  // Fresh random seed per page visit so no two visits or regions repeat periodically
  const seed = (Math.random() * 0x7fffffff) | 0;

  interface TilePalette {
    baseColor: string;
    baseAlpha: number;
    tier1Alpha: number;
    tier2Alpha: number;
    tier3Alpha: number;
  }

  const readNum = (style: CSSStyleDeclaration, name: string, fallback: number): number => {
    const n = Number.parseFloat(style.getPropertyValue(name));
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };

  const syncPalette = (): TilePalette => {
    const isDark = document.documentElement.dataset.theme === 'dark';
    const style = getComputedStyle(canvas);
    const strength = readNum(style, '--article-tile-strength', 1);
    const rawRgb = style.getPropertyValue('--article-tile-rgb').trim();
    const baseColor = rawRgb || (isDark ? '255, 255, 255' : '18, 18, 23');
    return {
      baseColor,
      baseAlpha: readNum(style, '--article-tile-base', isDark ? 0.012 : 0.011) * strength,
      tier1Alpha: readNum(style, '--article-tile-tier1', isDark ? 0.017 : 0.015) * strength,
      tier2Alpha: readNum(style, '--article-tile-tier2', isDark ? 0.022 : 0.018) * strength,
      tier3Alpha: readNum(style, '--article-tile-tier3', isDark ? 0.026 : 0.021) * strength,
    };
  };

  let palette = syncPalette();

  const draw = () => {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.ceil(rect.width));
    const height = Math.max(1, Math.ceil(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const { baseColor, baseAlpha, tier1Alpha, tier2Alpha, tier3Alpha } = palette;

    const cols = Math.ceil(width / CELL);
    const rows = Math.ceil(height / CELL);

    // Base micro-tile matrix centered inside each CELL so gap centerlines sit on 20*c / 20*r
    ctx.fillStyle = `rgba(${baseColor}, ${baseAlpha})`;
    for (let r = 0; r < rows; r += 1) {
      const y = r * CELL + HALF_GAP;
      for (let c = 0; c < cols; c += 1) {
        ctx.fillRect(c * CELL + HALF_GAP, y, TILE, TILE);
      }
    }

    // Sparse non-repeating organic accent tiles across 3 subtle brightness tiers
    const tier1: Array<[number, number]> = [];
    const tier2: Array<[number, number]> = [];
    const tier3: Array<[number, number]> = [];

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const h = hash2d(c, r, seed);
        if (h < 0.008) {
          tier3.push([c * CELL + HALF_GAP, r * CELL + HALF_GAP]);
        } else if (h < 0.024) {
          tier2.push([c * CELL + HALF_GAP, r * CELL + HALF_GAP]);
        } else if (h < 0.052) {
          tier1.push([c * CELL + HALF_GAP, r * CELL + HALF_GAP]);
        }
      }
    }

    const paintTier = (cells: Array<[number, number]>, alpha: number) => {
      if (!cells.length) return;
      ctx.fillStyle = `rgba(${baseColor}, ${alpha})`;
      for (let i = 0; i < cells.length; i += 1) {
        ctx.fillRect(cells[i][0], cells[i][1], TILE, TILE);
      }
    };

    paintTier(tier1, tier1Alpha);
    paintTier(tier2, tier2Alpha);
    paintTier(tier3, tier3Alpha);
  };

  const refreshAndDraw = () => {
    palette = syncPalette();
    draw();
  };

  const themeObserver = new MutationObserver(refreshAndDraw);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(refreshAndDraw).observe(canvas);
  } else {
    window.addEventListener('resize', refreshAndDraw, { passive: true });
  }

  draw();
}

initArticleFixedTileBg();
