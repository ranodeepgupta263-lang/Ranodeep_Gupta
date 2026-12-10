import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RW_AVATAR_URL,
  RW_ILLUSTRATED,
  RW_INITIAL_FOCUS_INDEX,
  RW_ROOM_PHOTO_URL,
  RW_SHELF,
  hexLuminance,
} from './recordWallData';
import {
  RW_COVER_PITCH,
  RW_LEDGE_FOOT_Y,
  RW_LEDGE_X0,
  RW_SPINE_PITCH,
  computeCoverRowTranslateX,
  computeRecordWallLayout,
  computeSpineRect,
  computeUnfoldTransform,
  deriveGrooveParams,
  formatWallClock,
} from './recordWallMath';

test('Record Wall catalog has 44 spines: 12 illustrated interleaved with 32 plain albums', () => {
  assert.equal(RW_SHELF.length, 44);
  assert.equal(RW_ILLUSTRATED.length, 12);
  assert.equal(RW_INITIAL_FOCUS_INDEX, 5);
  assert.equal(RW_ILLUSTRATED[5].title, 'Profile in Grey');
  assert.equal(RW_ILLUSTRATED[5].artist, 'Imani Rhodes');
  assert.ok(RW_ROOM_PHOTO_URL.includes('images.higgs.ai'));
  assert.ok(RW_AVATAR_URL.includes('images.higgs.ai'));

  // Verify interleaving: 3 plain after 1st & 2nd, 2 plain after every 3rd illustrated
  const expectedIllustratedPositions = [0, 4, 8, 11, 15, 19, 22, 26, 30, 33, 37, 41];
  const actualIllustratedPositions = RW_SHELF.filter((r) => r.illustratedIndex !== null).map(
    (r) => r.shelfIndex
  );
  assert.deepEqual(actualIllustratedPositions, expectedIllustratedPositions);

  // Verify spine heights 101..111 and leans within ±0.85 deg
  for (const rec of RW_SHELF) {
    assert.ok(rec.spineHeight >= 101 && rec.spineHeight <= 111);
    assert.ok(Math.abs(rec.leanDeg) <= 0.85);
    assert.ok(rec.price >= 14 && rec.price <= 36);
  }

  // Verify luminance contrast classification
  assert.equal(hexLuminance('#f2d312') > 0.34, true); // yellow -> dark ink
  assert.equal(hexLuminance('#18181a') > 0.34, false); // near black -> cream ink
});

test('computeRecordWallLayout covers viewport uniformly and switches to compact below 700px visible wall', () => {
  const desktop = computeRecordWallLayout(1440, 900);
  assert.equal(desktop.compact, false);
  assert.equal(desktop.wallLeft, 240);
  assert.equal(desktop.wallWidth, 1025);
  assert.equal(desktop.visibleSpineStart, 0);
  assert.equal(desktop.visibleSpineEnd, 44);

  const mobile = computeRecordWallLayout(390, 844);
  assert.equal(mobile.compact, true);
  assert.ok(mobile.wallWidth < 700);
  assert.ok(mobile.visibleSpineEnd - mobile.visibleSpineStart < 44);
  assert.ok(mobile.visibleSpineEnd - mobile.visibleSpineStart >= 18);
});

test('cover row centering places focused cover exactly at horizontal center of wall', () => {
  const wallWidth = 1025;
  const tx0 = computeCoverRowTranslateX(0, wallWidth);
  const tx5 = computeCoverRowTranslateX(5, wallWidth);
  // Stepping by 5 covers shifts track left by exactly 5 * 129px
  assert.equal(tx0 - tx5, 5 * RW_COVER_PITCH);
  // Center of cover 5 in track = 5*129 + 22 + 60 = 727
  assert.equal(tx5 + 727, wallWidth / 2);
});

test('spine rect and unfold transform start exactly over the clicked spine', () => {
  const layout = computeRecordWallLayout(1440, 900);
  const spine = computeSpineRect(10, 106);
  assert.ok(Math.abs(spine.x - (RW_LEDGE_X0 + 10 * RW_SPINE_PITCH)) < 1e-6);
  assert.equal(spine.y, RW_LEDGE_FOOT_Y - 106);

  const unfold = computeUnfoldTransform(10, 106, layout.sleeveFinalX, layout.sleeveFinalY);
  assert.ok(Math.abs(unfold.fromSx - 17.4 / 260) < 1e-6);
  assert.ok(Math.abs(unfold.fromSy - 106 / 260) < 1e-6);
  assert.equal(unfold.midSx, 0.25);
  assert.ok(unfold.midSy > 0.8);
});

test('formatWallClock formats 24h HH:MM and Weekday Day Month', () => {
  const d = new Date(2026, 10, 30, 9, 5, 0); // Monday 30 November 2026 09:05
  const formatted = formatWallClock(d);
  assert.equal(formatted.time, '09:05');
  assert.equal(formatted.dateStr, 'Monday 30 November');
});

test('deriveGrooveParams generates deterministic, distinct parameters across shelf positions', () => {
  const g0 = deriveGrooveParams(0);
  const g1 = deriveGrooveParams(1);
  const g7 = deriveGrooveParams(7);
  assert.equal(g0.scaleSemitones.length, 6);
  assert.equal(g0.padSemitones.length, 3);
  assert.notEqual(g0.rootMidi, g1.rootMidi);
  assert.notEqual(g0.bpm, g7.bpm);
});
