import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FR_BOOKS,
  FR_CATEGORIES,
  FR_THROW_TOASTS,
  frBookImgUrl,
} from './folioRoomData';
import {
  FR_SPRING_D,
  FR_SPRING_K,
  bookMatchesFilter,
  buildSuperellipseLut,
  computeBookDimensions,
  computeFocusTarget,
  computeGridTarget,
  normalizeText,
  sampleSuperellipseByArc,
  stepBookSprings,
  type BookSpringState,
  type BookSpringVec,
} from './folioRoomMath';

test('catalog defines all 12 Folio Room books with 3 per category and valid Higgsfield proxy URLs', () => {
  assert.equal(FR_BOOKS.length, 12);
  assert.deepEqual(FR_CATEGORIES, ['Typography', 'Branding', 'Posters', 'Layout']);

  for (const cat of FR_CATEGORIES) {
    const count = FR_BOOKS.filter((b) => b.category === cat).length;
    assert.equal(count, 3, `Expected 3 books in ${cat}`);
  }

  assert.equal(FR_BOOKS[0].title, 'GRID');
  assert.equal(FR_BOOKS[1].title, 'LOUD');
  assert.equal(FR_BOOKS[11].title, 'Signal & Noise');
  assert.equal(FR_THROW_TOASTS.length, 3);

  const url = frBookImgUrl(FR_BOOKS[0].id, 900);
  assert.ok(url.startsWith('https://images.higgs.ai/?default=1&output=webp&url='));
  assert.ok(url.includes('&w=900&q=85'));
  assert.ok(url.includes(encodeURIComponent(FR_BOOKS[0].id)));

  for (const b of FR_BOOKS) {
    assert.ok(b.seed >= 0 && b.seed <= 1);
    assert.ok(b.pages > 100);
    assert.ok(b.score >= 4.0 && b.score <= 5.0);
  }
});

test('computeBookDimensions matches desktop clamp and phone (<760px) breakpoints', () => {
  const d1440 = computeBookDimensions(1440, 900);
  assert.equal(d1440.isPhone, false);
  assert.ok(Math.abs(d1440.bw - 1440 * 0.128) < 1e-6);
  assert.ok(Math.abs(d1440.bh - d1440.bw * 1.327) < 1e-6);
  assert.ok(Math.abs(d1440.d - d1440.bw * 0.085) < 1e-6);
  assert.ok(Math.abs(d1440.ringRx - 0.42 * 1440) < 1e-6);
  assert.ok(Math.abs(d1440.ringRy - 0.43 * 900) < 1e-6);
  assert.ok(Math.abs(d1440.ringCy - 0.53 * 900) < 1e-6);

  const dWide = computeBookDimensions(2400, 1200);
  assert.equal(dWide.bw, 230);

  const dPhone = computeBookDimensions(390, 844);
  assert.equal(dPhone.isPhone, true);
  assert.ok(Math.abs(dPhone.bw - 390 * 0.24) < 1e-6);
  assert.ok(Math.abs(dPhone.ringRx - 0.56 * 390) < 1e-6);
  assert.ok(Math.abs(dPhone.ringRy - 0.44 * 844) < 1e-6);
});

test('720-sample superellipse arc-length lookup spaces 12 books evenly around rounded rectangle', () => {
  const lut = buildSuperellipseLut(720, 477, 604.8, 387, 720);
  assert.equal(lut.length, 721);
  assert.equal(lut[0].s, 0);
  assert.ok(Math.abs(lut[720].s - 1) < 1e-9);

  const pts = Array.from({ length: 12 }, (_, i) =>
    sampleSuperellipseByArc(lut, i / 12)
  );
  const segLens: number[] = [];
  for (let i = 0; i < 12; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % 12];
    segLens.push(Math.hypot(b.x - a.x, b.y - a.y));
  }
  const minSeg = Math.min(...segLens);
  const maxSeg = Math.max(...segLens);
  // Chords along rounded corners vs straights stay closely balanced
  assert.ok(maxSeg / minSeg < 1.35);

  // Wrapping negative and >1 arc lengths matches base domain
  const p0 = sampleSuperellipseByArc(lut, 0.25);
  const pNeg = sampleSuperellipseByArc(lut, -0.75);
  const pOver = sampleSuperellipseByArc(lut, 1.25);
  assert.ok(Math.hypot(p0.x - pNeg.x, p0.y - pNeg.y) < 1e-6);
  assert.ok(Math.hypot(p0.x - pOver.x, p0.y - pOver.y) < 1e-6);
});

test('4-substep spring solver converges cleanly and supports instant reduced-motion snapping', () => {
  assert.equal(FR_SPRING_K.x, 120);
  assert.equal(FR_SPRING_K.open, 110);
  assert.equal(FR_SPRING_D.s, 21);

  const state: BookSpringState = {
    p: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 0.15, o: 0, open: 0 },
    v: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 0, o: 0, open: 0 },
  };
  const target: BookSpringVec = {
    x: 400,
    y: 300,
    z: 120,
    rx: -5,
    ry: -12,
    rz: 0,
    s: 1.4,
    o: 1,
    open: 0.92,
  };

  for (let frame = 0; frame < 180; frame++) {
    stepBookSprings(state, target, 1 / 60, false);
  }
  assert.ok(Math.abs(state.p.x - 400) < 0.5);
  assert.ok(Math.abs(state.p.open - 0.92) < 0.01);

  // Instant mode snaps in one call
  const instantState: BookSpringState = {
    p: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 0.15, o: 0, open: 0 },
    v: { x: 100, y: -50, z: 20, rx: 5, ry: 5, rz: 5, s: 1, o: 1, open: 1 },
  };
  stepBookSprings(instantState, target, 1 / 60, true);
  assert.deepEqual(instantState.p, target);
  assert.equal(instantState.v.x, 0);
});

test('accent-insensitive search and category filters match title, author, and category', () => {
  assert.equal(normalizeText('Édition Typé'), 'edition type');

  const typeWeather = FR_BOOKS.find((b) => b.title === 'Type Weather')!;
  const loud = FR_BOOKS.find((b) => b.title === 'LOUD')!;

  assert.equal(bookMatchesFilter(typeWeather, 'tÿpe', null), true);
  assert.equal(bookMatchesFilter(typeWeather, 'kowal', null), true);
  assert.equal(bookMatchesFilter(typeWeather, 'typography', null), true);
  assert.equal(bookMatchesFilter(typeWeather, 'type', 'Posters'), false);
  assert.equal(bookMatchesFilter(loud, 'marco', 'Posters'), true);
  assert.equal(bookMatchesFilter(loud, '', 'Posters'), true);
});

test('grid and focus targets compute balanced desktop and mobile coordinates', () => {
  const desktop = computeBookDimensions(1440, 900);
  const g0 = computeGridTarget(0, 12, desktop);
  const g5 = computeGridTarget(5, 12, desktop);
  const g6 = computeGridTarget(6, 12, desktop);
  assert.ok(g0.x < g5.x);
  assert.ok(Math.abs(g0.y - g5.y) < 1e-6);
  assert.ok(g6.y > g0.y);
  assert.ok(Math.abs((g0.x + g5.x) / 2 - 720) < 1e-6);

  const focusDesktop = computeFocusTarget(desktop);
  assert.ok(focusDesktop.x < desktop.vw * 0.53);
  assert.equal(focusDesktop.y, desktop.vh * 0.5);
  assert.ok(focusDesktop.s > 1 && focusDesktop.s <= 1.6);

  const phone = computeBookDimensions(390, 844);
  const focusPhone = computeFocusTarget(phone);
  assert.equal(focusPhone.x, 195);
  assert.ok(Math.abs(focusPhone.y - 844 * 0.34) < 1e-6);
});
