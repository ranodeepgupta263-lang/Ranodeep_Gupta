import { FOLIO_SHEET_H, FOLIO_SHEET_W, type BookCoverCell } from './folioData';

export const SPRING_K = 70;
export const SPRING_C = 12.5;
export const SPRING_SUBSTEPS = 4;

export interface CoverUvTransform {
  repeatX: number;
  repeatY: number;
  offsetX: number;
  offsetY: number;
}

export function computeCoverUv(cell: Pick<BookCoverCell, 'x' | 'y' | 'w' | 'h'>): CoverUvTransform {
  return {
    repeatX: (cell.w - 6) / FOLIO_SHEET_W,
    repeatY: (cell.h - 6) / FOLIO_SHEET_H,
    offsetX: (cell.x + 3) / FOLIO_SHEET_W,
    offsetY: 1 - (cell.y + cell.h - 3) / FOLIO_SHEET_H,
  };
}

export function computeBookGroupPos(index: number): { x: number; y: number; z: number } {
  return {
    x: 1.55 + index * -0.5,
    y: -1.12,
    z: 0.9 + index * -0.2,
  };
}

export function computeIntroDelaySec(index: number, total = 32): number {
  return 0.25 + (total - index) * 0.035;
}

export function computeWaveInfluence(
  bookScreenX: number,
  bookScreenY: number,
  pointerX: number,
  pointerY: number,
  viewportW: number,
  viewportH: number
): number {
  const s = Math.max(viewportW, viewportH) * 0.085;
  if (s <= 0) return 0;
  const dx = bookScreenX - pointerX;
  const dy = (bookScreenY - pointerY) * 0.55;
  return Math.exp(-((dx * dx + dy * dy) / (s * s)));
}

export interface SpringState {
  pos: number;
  vel: number;
}

export function stepSpringSubstepped(
  state: SpringState,
  target: number,
  dtSec: number
): SpringState {
  const cappedDt = Math.min(Math.max(0, dtSec), 0.05);
  const h = cappedDt / SPRING_SUBSTEPS;
  let pos = state.pos;
  let vel = state.vel;

  for (let s = 0; s < SPRING_SUBSTEPS; s++) {
    vel += ((target - pos) * SPRING_K - vel * SPRING_C) * h;
    pos += vel * h;
  }

  return { pos, vel };
}
