import { FRAME_H, FRAME_W } from './constants';
import { clamp } from './layout';

/**
 * Deterministic 2D hash returning [0, 1).
 */
function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);

  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);

  const ab = a + (b - a) * fx;
  const cd = c + (d - c) * fx;
  return ab + (cd - ab) * fy;
}

function fieldValue(x: number, y: number): number {
  const n1 = valueNoise2D(x / 260, y / 260, 11);
  const n2 = valueNoise2D(x / 120, y / 120, 29);
  const n3 = valueNoise2D(x / 55, y / 55, 53);
  return n1 * 0.65 + n2 * 0.25 + n3 * 0.1;
}

export function edgeWeight(x: number, y: number): number {
  const dx = (x - FRAME_W / 2) / (FRAME_W / 2);
  const dy = (y - FRAME_H / 2) / (FRAME_H / 2);
  return clamp((Math.max(Math.abs(dx) * 1.05, Math.abs(dy) * 0.6) - 0.35) / 0.5, 0, 1);
}

function interp(
  x1: number,
  y1: number,
  v1: number,
  x2: number,
  y2: number,
  v2: number,
  iso: number
): [number, number] {
  const denom = v2 - v1;
  const t = Math.abs(denom) < 1e-6 ? 0.5 : clamp((iso - v1) / denom, 0, 1);
  return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
}

// Marching squares edge pairs per 4-bit corner mask (TL=8, TR=4, BR=2, BL=1)
// Edges: 0=top (TL-TR), 1=right (TR-BR), 2=bottom (BL-BR), 3=left (TL-BL)
const MS_TABLE: readonly (readonly [number, number][])[] = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[0, 1]],
  [[0, 3], [2, 1]],
  [[0, 2]],
  [[0, 3]],
  [[0, 3]],
  [[0, 2]],
  [[0, 1], [3, 2]],
  [[0, 1]],
  [[3, 1]],
  [[2, 1]],
  [[3, 2]],
  [],
];

const OPACITY_LEVELS = [0.18, 0.36, 0.55, 0.75] as const;

export function generateContourSvg(): string {
  const step = 12;
  const cols = Math.floor(FRAME_W / step);
  const rows = Math.floor(FRAME_H / step);

  // Precompute scalar field on grid
  const grid = new Float32Array((cols + 1) * (rows + 1));
  for (let j = 0; j <= rows; j++) {
    const y = j * step;
    const rowOff = j * (cols + 1);
    for (let i = 0; i <= cols; i++) {
      grid[rowOff + i] = fieldValue(i * step, y);
    }
  }

  const groups: string[][] = [[], [], [], []];

  // Iso levels from 0.30 to 0.80 in steps of 0.03
  const isoLevels: number[] = [];
  for (let idx = 0; idx <= 16; idx++) {
    isoLevels.push(0.3 + idx * 0.03);
  }
  isoLevels.push(0.8);

  const fmt = (n: number) => (Math.round(n * 10) / 10).toString();

  for (let isoIdx = 0; isoIdx < isoLevels.length; isoIdx++) {
    const iso = isoLevels[isoIdx];
    for (let j = 0; j < rows; j++) {
      const y0 = j * step;
      const y1 = y0 + step;
      const r0 = j * (cols + 1);
      const r1 = (j + 1) * (cols + 1);

      for (let i = 0; i < cols; i++) {
        const x0 = i * step;
        const x1 = x0 + step;

        const vTL = grid[r0 + i];
        const vTR = grid[r0 + i + 1];
        const vBR = grid[r1 + i + 1];
        const vBL = grid[r1 + i];

        const mask =
          (vTL >= iso ? 8 : 0) |
          (vTR >= iso ? 4 : 0) |
          (vBR >= iso ? 2 : 0) |
          (vBL >= iso ? 1 : 0);

        const segs = MS_TABLE[mask];
        if (segs.length === 0) continue;

        const cx = x0 + step * 0.5;
        const cy = y0 + step * 0.5;
        const w = edgeWeight(cx, cy);
        if (w <= 0.05) continue;

        // Increase line density toward edges by thinning inner iso levels
        if (w < 0.3 && isoIdx % 3 !== 0) continue;
        if (w < 0.6 && isoIdx % 2 !== 0) continue;

        const edgePoint = (e: number): [number, number] => {
          switch (e) {
            case 0:
              return interp(x0, y0, vTL, x1, y0, vTR, iso);
            case 1:
              return interp(x1, y0, vTR, x1, y1, vBR, iso);
            case 2:
              return interp(x0, y1, vBL, x1, y1, vBR, iso);
            default:
              return interp(x0, y0, vTL, x0, y1, vBL, iso);
          }
        };

        const bucket = w < 0.28 ? 0 : w < 0.52 ? 1 : w < 0.76 ? 2 : 3;
        for (let s = 0; s < segs.length; s++) {
          const [eA, eB] = segs[s];
          const [ax, ay] = edgePoint(eA);
          const [bx, by] = edgePoint(eB);
          groups[bucket].push(`M${fmt(ax)} ${fmt(ay)}L${fmt(bx)} ${fmt(by)}`);
        }
      }
    }
  }

  const groupMarkup = OPACITY_LEVELS.map((opacity, idx) => {
    const d = groups[idx].join('');
    return `<g stroke-opacity="${opacity}"><path d="${d}"/></g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FRAME_W} ${FRAME_H}" preserveAspectRatio="none" fill="none" stroke="#9AA0A6" stroke-width="1" stroke-linecap="round">${groupMarkup}</svg>`;
}

let cachedDataUri: string | null = null;

export function getContourDataUri(): string {
  if (cachedDataUri) return cachedDataUri;
  const svg = generateContourSvg();
  const base64 =
    typeof btoa === 'function'
      ? btoa(unescape(encodeURIComponent(svg)))
      : Buffer.from(svg, 'utf-8').toString('base64');
  cachedDataUri = `data:image/svg+xml;base64,${base64}`;
  return cachedDataUri;
}
