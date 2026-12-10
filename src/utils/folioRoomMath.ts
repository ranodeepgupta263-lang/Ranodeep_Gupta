import type { FolioCategory, FolioRoomBook } from './folioRoomData';

export interface BookSpringVec {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  s: number;
  o: number;
  open: number;
}

export interface BookSpringState {
  p: BookSpringVec;
  v: BookSpringVec;
}

export const FR_SPRING_K: Readonly<BookSpringVec> = {
  x: 120,
  y: 120,
  z: 140,
  rx: 160,
  ry: 160,
  rz: 120,
  s: 170,
  o: 90,
  open: 110,
};

export const FR_SPRING_D: Readonly<BookSpringVec> = {
  x: 17,
  y: 17,
  z: 20,
  rx: 18,
  ry: 18,
  rz: 15,
  s: 21,
  o: 19,
  open: 20,
};

const SPRING_KEYS: readonly (keyof BookSpringVec)[] = [
  'x',
  'y',
  'z',
  'rx',
  'ry',
  'rz',
  's',
  'o',
  'open',
];

export interface FolioRoomDimensions {
  vw: number;
  vh: number;
  isPhone: boolean;
  bw: number;
  bh: number;
  d: number;
  ringRx: number;
  ringRy: number;
  ringCx: number;
  ringCy: number;
}

export function computeBookDimensions(
  vw: number,
  vh: number
): FolioRoomDimensions {
  const w = Math.max(320, vw);
  const h = Math.max(320, vh);
  const isPhone = w < 760;
  const bw = isPhone
    ? Math.min(0.24 * w, 112)
    : Math.max(130, Math.min(230, 0.128 * w));
  const bh = bw * 1.327;
  const d = bw * 0.085;
  const ringRx = (isPhone ? 0.56 : 0.42) * w;
  const ringRy = (isPhone ? 0.44 : 0.43) * h;
  const ringCx = w * 0.5;
  const ringCy = h * 0.53;
  return { vw: w, vh: h, isPhone, bw, bh, d, ringRx, ringRy, ringCx, ringCy };
}

export interface ArcSample {
  x: number;
  y: number;
  s: number; // normalized arc length in [0, 1]
}

/**
 * Sample a superellipse with exponent 0.5 per axis (rounded rectangle)
 * at 720 points and build an arc-length-parameterized lookup table.
 */
export function buildSuperellipseLut(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  samples = 720
): ArcSample[] {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= samples; i++) {
    const theta = (i / samples) * Math.PI * 2;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const x = cx + rx * Math.sign(c) * Math.sqrt(Math.abs(c));
    const y = cy + ry * Math.sign(s) * Math.sqrt(Math.abs(s));
    pts.push({ x, y });
  }

  const cumLen = new Float64Array(samples + 1);
  let total = 0;
  for (let i = 1; i <= samples; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    cumLen[i] = total;
  }

  const invTotal = total > 0 ? 1 / total : 1;
  return pts.map((pt, i) => ({
    x: pt.x,
    y: pt.y,
    s: cumLen[i] * invTotal,
  }));
}

/** Sample a point at normalized arc-length fraction `u` (wrapped to [0, 1)). */
export function sampleSuperellipseByArc(
  lut: readonly ArcSample[],
  u: number
): { x: number; y: number } {
  const wrapped = ((u % 1) + 1) % 1;
  let lo = 0;
  let hi = lut.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (lut[mid].s <= wrapped) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const a = lut[lo];
  const b = lut[hi];
  const span = Math.max(1e-8, b.s - a.s);
  const t = (wrapped - a.s) / span;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

/**
 * Integrate a book's 9-channel spring state with 4 substeps per frame (dt capped at 0.033).
 */
export function stepBookSprings(
  state: BookSpringState,
  target: Readonly<BookSpringVec>,
  dt: number,
  instant = false
): void {
  if (instant) {
    for (const k of SPRING_KEYS) {
      state.p[k] = target[k];
      state.v[k] = 0;
    }
    return;
  }

  const clampedDt = Math.min(0.033, Math.max(0.001, dt));
  const subDt = clampedDt / 4;

  for (let step = 0; step < 4; step++) {
    for (const k of SPRING_KEYS) {
      const disp = target[k] - state.p[k];
      const accel = FR_SPRING_K[k] * disp - FR_SPRING_D[k] * state.v[k];
      state.v[k] += accel * subDt;
      state.p[k] += state.v[k] * subDt;
    }
  }
}

/** Accent-insensitive normalization for search matching */
export function normalizeText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function bookMatchesFilter(
  book: FolioRoomBook,
  query: string,
  category: FolioCategory | null
): boolean {
  if (category && book.category !== category) {
    return false;
  }
  const q = normalizeText(query.trim());
  if (!q) return true;
  return (
    normalizeText(book.title).includes(q) ||
    normalizeText(book.author).includes(q) ||
    normalizeText(book.category).includes(q)
  );
}

/** Compute centered grid position for active book `slotIndex` of `activeCount` */
export function computeGridTarget(
  slotIndex: number,
  activeCount: number,
  dims: FolioRoomDimensions
): { x: number; y: number; s: number } {
  const cols = dims.isPhone ? 3 : 6;
  const scale = Math.min(0.78, (0.24 * dims.vh) / dims.bh);
  const cellW = dims.bw * scale * 1.24;
  const cellH = dims.bh * scale * 1.22;

  const rows = Math.max(1, Math.ceil(activeCount / cols));
  const row = Math.floor(slotIndex / cols);
  const col = slotIndex % cols;
  const colsInRow =
    row === rows - 1 ? activeCount - row * cols : cols;

  const rowWidth = (colsInRow - 1) * cellW;
  const totalHeight = (rows - 1) * cellH;
  const centerY = dims.vh * 0.66;

  const x = dims.vw * 0.5 - rowWidth * 0.5 + col * cellW;
  const y = centerY - totalHeight * 0.5 + row * cellH;
  return { x, y, s: scale };
}

/** Compute focus target for the selected book on desktop vs phone (<760px) */
export function computeFocusTarget(dims: FolioRoomDimensions): {
  x: number;
  y: number;
  s: number;
} {
  if (dims.isPhone) {
    const s = Math.min(1.18, (0.34 * dims.vh) / dims.bh);
    return { x: dims.vw * 0.5, y: dims.vh * 0.34, s };
  }
  const s = Math.min(1.6, (0.56 * dims.vh) / dims.bh);
  const x = Math.max(
    dims.bw * s * 1.5 + 30,
    0.53 * dims.vw - (dims.bw * s) / 2 - 24
  );
  // Clamp gracefully if viewport is medium-narrow so book never collides with left 57% panel
  const maxSafeX = 0.53 * dims.vw - (dims.bw * s) / 2 - 16;
  const finalX = x > maxSafeX ? Math.max(dims.bw * s * 0.55 + 24, maxSafeX) : x;
  return { x: finalX, y: dims.vh * 0.5, s };
}
