import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_FOLIO_COVERS,
  FOLIO_BOOK_ORDER,
  FOLIO_SHEET_H,
  FOLIO_SHEET_W,
  SHEET_A_CELLS,
  SHEET_B_CELLS,
} from './folioData';
import {
  computeBookGroupPos,
  computeCoverUv,
  computeIntroDelaySec,
  computeWaveInfluence,
  stepSpringSubstepped,
} from './folioMath';

test('Folio cover data has 18 Sheet A cells, 18 Sheet B cells, and 32 unique ordered indices', () => {
  assert.equal(SHEET_A_CELLS.length, 18);
  assert.equal(SHEET_B_CELLS.length, 18);
  assert.equal(ALL_FOLIO_COVERS.length, 36);
  assert.equal(FOLIO_BOOK_ORDER.length, 32);
  assert.equal(new Set(FOLIO_BOOK_ORDER).size, 32);
  for (const idx of FOLIO_BOOK_ORDER) {
    assert.ok(idx >= 0 && idx < 36);
  }
});

test('computeCoverUv trims 3px gutter on every side accurately', () => {
  const c0 = SHEET_A_CELLS[0]; // 6, 0, 386, 575
  const uv = computeCoverUv(c0);
  assert.ok(Math.abs(uv.repeatX - 380 / FOLIO_SHEET_W) < 1e-6);
  assert.ok(Math.abs(uv.repeatY - 569 / FOLIO_SHEET_H) < 1e-6);
  assert.ok(Math.abs(uv.offsetX - 9 / FOLIO_SHEET_W) < 1e-6);
  assert.ok(Math.abs(uv.offsetY - (1 - 572 / FOLIO_SHEET_H)) < 1e-6);
});

test('book group positions step diagonally from bottom-right toward back-left', () => {
  const front = computeBookGroupPos(0);
  const back = computeBookGroupPos(31);
  assert.equal(front.x, 1.55);
  assert.equal(front.y, -1.12);
  assert.equal(front.z, 0.9);
  assert.ok(Math.abs(back.x - (1.55 - 31 * 0.5)) < 1e-6);
  assert.ok(Math.abs(back.z - (0.9 - 31 * 0.2)) < 1e-6);
});

test('intro rises from back (i=31) to front (i=0)', () => {
  assert.ok(computeIntroDelaySec(31) < computeIntroDelaySec(0));
  assert.ok(Math.abs(computeIntroDelaySec(31) - (0.25 + 0.035)) < 1e-6);
  assert.ok(Math.abs(computeIntroDelaySec(0) - (0.25 + 32 * 0.035)) < 1e-6);
});

test('pointer wave peaks at 1 on exact hit and falls off smoothly with distance', () => {
  const peak = computeWaveInfluence(700, 600, 700, 600, 1440, 900);
  const mid = computeWaveInfluence(820, 600, 700, 600, 1440, 900);
  const far = computeWaveInfluence(1300, 600, 700, 600, 1440, 900);
  assert.equal(peak, 1);
  assert.ok(mid > 0.2 && mid < 0.6);
  assert.ok(far < 0.001);
});

test('sub-stepped spring settles smoothly from -3 to 0 without exploding', () => {
  let st = { pos: -3, vel: 0 };
  for (let i = 0; i < 120; i++) {
    st = stepSpringSubstepped(st, 0, 1 / 60);
  }
  assert.ok(Math.abs(st.pos) < 0.01);
  assert.ok(Math.abs(st.vel) < 0.05);
});
