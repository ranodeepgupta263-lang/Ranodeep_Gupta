import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AR_ACCESSORY_IDS,
  AR_CAMERAS,
  AR_EXTRA_ROWS,
  AR_PHOTO_IDS,
  arImgUrl,
} from './apertureData';
import {
  computeCameraPlacement,
  computeIrisBladeTransform,
  computeKitAddOn,
  computeMotionBlur,
  computeRingGeometry,
  formatEuro,
  getDefaultVisitDate,
  openToFStopLabel,
  stepAccessorySpring,
} from './apertureMath';

test('Aperture Row data defines 6 cameras, 8 accessories, 4 photos, and 4 extra catalog rows', () => {
  assert.equal(AR_CAMERAS.length, 6);
  assert.equal(Object.keys(AR_ACCESSORY_IDS).length, 8);
  assert.equal(Object.keys(AR_PHOTO_IDS).length, 4);
  assert.equal(AR_EXTRA_ROWS.length, 4);

  for (const cam of AR_CAMERAS) {
    assert.equal(cam.specs.length, 6);
    assert.equal(cam.chips.length, 3);
    assert.equal(cam.condition.length, 3);
    assert.equal(cam.shots.length, 3);
    assert.equal(cam.accessories.length, 4);
    const url = arImgUrl(cam.id, 1000);
    assert.ok(url.startsWith('https://images.higgs.ai/?default=1&output=webp&url='));
    assert.ok(url.includes('&w=1000&q=85'));
  }
});

test('computeRingGeometry follows desktop and mobile specifications', () => {
  const d = computeRingGeometry(1440, 900);
  assert.equal(d.isMobile, false);
  assert.ok(Math.abs(d.R - 1.45 * 1440) < 1e-6);
  assert.ok(Math.abs(d.CX - 0.6 * 1440) < 1e-6);
  assert.ok(Math.abs(d.CY - (0.29 * 900 + d.R)) < 1e-6);
  assert.ok(Math.abs(d.RI - (d.R - 0.27 * 900)) < 1e-6);
  assert.ok(Math.abs(d.IH - d.IW * 0.672) < 1e-6);

  const m = computeRingGeometry(390, 844);
  assert.equal(m.isMobile, true);
  assert.ok(Math.abs(m.R - 1.5 * 390) < 1e-6);
  assert.ok(Math.abs(m.CX - 0.5 * 390) < 1e-6);
  assert.ok(Math.abs(m.IW - 0.74 * 390) < 1e-6);
});

test('computeCameraPlacement centers active camera at -90deg and hides items beyond 1.9 steps', () => {
  const geom = computeRingGeometry(1440, 900);
  const center = computeCameraPlacement(2, 2, geom);
  assert.equal(center.visible, true);
  assert.equal(center.opacity, 1);
  assert.ok(Math.abs(center.x - geom.CX) < 1e-6);
  assert.ok(Math.abs(center.y - (geom.CY - geom.RI)) < 1e-6);

  const neighbour = computeCameraPlacement(3, 2, geom);
  assert.equal(neighbour.visible, true);
  assert.ok(neighbour.x > geom.CX);
  assert.ok(Math.abs(neighbour.opacity - 0.5) < 1e-6);

  const far = computeCameraPlacement(4, 2, geom);
  assert.equal(far.visible, false);
});

test('computeMotionBlur quantises to 0.5px and caps at 7px', () => {
  assert.equal(computeMotionBlur(0), 0);
  assert.equal(computeMotionBlur(0.5), 1.5);
  assert.equal(computeMotionBlur(10), 7);
});

test('stepAccessorySpring converges toward 1 when active and toward 0 when away', () => {
  let s = 0;
  let v = 0;
  for (let i = 0; i < 180; i++) {
    const next = stepAccessorySpring(s, v, 0, 0, 1 / 60);
    s = next.s;
    v = next.v;
  }
  assert.ok(Math.abs(s - 1) < 0.02);

  for (let i = 0; i < 180; i++) {
    const next = stepAccessorySpring(s, v, 1.5, 0, 1 / 60);
    s = next.s;
    v = next.v;
  }
  assert.ok(Math.abs(s) < 0.02);
});

test('computeKitAddOn computes 7% + 20 rounded to nearest 5 and formats Euro', () => {
  assert.equal(computeKitAddOn(890), 80); // 62.3 + 20 = 82.3 -> 80
  assert.equal(computeKitAddOn(1150), 100); // 80.5 + 20 = 100.5 -> 100
  assert.equal(computeKitAddOn(280), 40); // 19.6 + 20 = 39.6 -> 40
  assert.equal(formatEuro(1150), '1,150 €');
});

test('9-blade iris blade transform opens smoothly and maps f-stops', () => {
  const closed = computeIrisBladeTransform(0, 0, 160);
  assert.equal(closed.ro, 14);
  assert.equal(closed.twistDeg, 34);

  const wide = computeIrisBladeTransform(0, 1, 160);
  assert.equal(wide.ro, 144);
  assert.equal(wide.twistDeg, 0);

  assert.equal(openToFStopLabel(0), 'f/16');
  assert.equal(openToFStopLabel(1), 'f/1.4');
});

test('getDefaultVisitDate returns 2 days from reference date', () => {
  const date = getDefaultVisitDate(new Date('2026-12-08T10:00:00Z'));
  assert.equal(date, '2026-12-10');
});
