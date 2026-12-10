import { FRAME_H, FRAME_W } from './constants';

export type LayoutTier = 'L' | 'S' | 'P';

export interface LayoutMetrics {
  tier: LayoutTier;
  s: number;
  fx: number;
  fy: number;
  k: number;
  colw: number;
  wmFont: number;
  wmLeft: number;
  wmTop: number;
  clx: number;
  crx: number;
  tagx: number;
  hideTags: boolean;
  wrapHint: boolean;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function computeLayout(
  vw: number,
  vh: number,
  cardH = 110,
  hintH = 64
): LayoutMetrics {
  const safeVw = Math.max(1, vw);
  const safeVh = Math.max(1, vh);
  const aspect = safeVw / safeVh;

  let tier: LayoutTier;
  if (aspect < 1.05) {
    tier = 'P';
  } else if (safeVh < 560) {
    tier = 'S';
  } else {
    tier = 'L';
  }

  let s: number;
  let fx: number;
  let fy: number;
  let k: number;
  let colw = 0;

  if (tier === 'L') {
    s = safeVw / FRAME_W;
    fx = 0;
    fy = aspect > 1.6 ? 0 : safeVh - FRAME_H * s;
    k = Math.min(safeVw / FRAME_W, safeVh / FRAME_H);
  } else if (tier === 'S') {
    s = safeVh / FRAME_H;
    fx = 0.64 * safeVw - 700 * s;
    fy = 0;
    k = s;
    colw = clamp(fx + 300 * s - 32, 190, 330);
  } else {
    const stackBottom = 64 + cardH + 10 + hintH + 12;
    const availH = Math.max(140, safeVh - stackBottom);
    s = Math.min(safeVw / 420, availH / 780, (safeVw / 900) * 1.9);
    fx = safeVw / 2 - 705 * s;
    fy = safeVh - FRAME_H * s;
    k = Math.min(1, safeVw / 900);
  }

  let wmFont = 326;
  let wmLeft = 70;
  let wmTop = 96;
  let clx = 0;
  let crx = 0;
  let tagx = 0;

  if (tier === 'S' || tier === 'P') {
    const colR = tier === 'S' ? 16 + colw : 0;
    const winL = (colR - fx) / s;
    const winR = (safeVw - fx) / s;
    const padF = 20 / s;
    const innerL = winL + padF;
    const innerR = winR - padF;
    const avail = Math.max(80, innerR - innerL);

    wmFont = 326 * Math.min(1, avail / 1280);
    const inkW = (wmFont / 326) * 1280;
    const centerWin = (innerL + innerR) / 2;
    wmLeft = centerWin - inkW / 2 - 0.0755 * wmFont;
    wmTop = 131 - 0.107 * wmFont;

    clx = -fx / s;
    crx = winR - FRAME_W;
    tagx = Math.max(0, (colR - fx) / s + 16 / s - 255);
  }

  const hideTags = (tier === 'P' && safeVw < 640) || (tier === 'S' && safeVw < 700);
  const wrapHint = safeVw < 420 || tier === 'S';

  return {
    tier,
    s,
    fx,
    fy,
    k,
    colw,
    wmFont,
    wmLeft,
    wmTop,
    clx,
    crx,
    tagx,
    hideTags,
    wrapHint,
  };
}

export function viewportToFrame(
  clientX: number,
  clientY: number,
  layout: Pick<LayoutMetrics, 'fx' | 'fy' | 's'>
): { x: number; y: number } {
  return {
    x: (clientX - layout.fx) / layout.s,
    y: (clientY - layout.fy) / layout.s,
  };
}

export function frameToViewport(
  frameX: number,
  frameY: number,
  layout: Pick<LayoutMetrics, 'fx' | 'fy' | 's'>
): { x: number; y: number } {
  return {
    x: layout.fx + frameX * layout.s,
    y: layout.fy + frameY * layout.s,
  };
}

export function stepParallax(
  current: number,
  target: number,
  dtMs: number
): number {
  const alpha = 1 - Math.exp(-Math.max(0, dtMs) / 220);
  return current + (target - current) * alpha;
}
