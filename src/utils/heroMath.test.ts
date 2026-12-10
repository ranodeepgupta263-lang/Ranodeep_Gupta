import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLayout, frameToViewport, stepParallax, viewportToFrame } from './layout';
import { hitTestKitPiece } from './hitTest';
import { edgeWeight, generateContourSvg, getContourDataUri } from './contour';
import { frameToTrailCoords } from './webglTrail';
import { NAV_ITEMS } from './constants';

test('desktop 1440x900 computes exact Tier L layout', () => {
  const m = computeLayout(1440, 900);
  assert.equal(m.tier, 'L');
  assert.equal(m.s, 1);
  assert.equal(m.fx, 0);
  assert.equal(m.fy, 0);
  assert.equal(m.k, 1);
  assert.equal(m.wmFont, 326);
  assert.equal(m.wmLeft, 70);
  assert.equal(m.wmTop, 96);
  assert.equal(m.hideTags, false);
});

test('ultrawide 2560x1080 crops bottom (fy=0) in Tier L', () => {
  const m = computeLayout(2560, 1080);
  assert.equal(m.tier, 'L');
  assert.ok(Math.abs(m.s - 2560 / 1440) < 1e-6);
  assert.equal(m.fx, 0);
  assert.equal(m.fy, 0);
  assert.ok(Math.abs(m.k - 1080 / 900) < 1e-6);
});

test('1024x768 anchors frame to bottom in Tier L', () => {
  const m = computeLayout(1024, 768);
  assert.equal(m.tier, 'L');
  assert.ok(Math.abs(m.s - 1024 / 1440) < 1e-6);
  assert.equal(m.fx, 0);
  assert.ok(Math.abs(m.fy - (768 - 900 * m.s)) < 1e-6);
  assert.ok(m.fy > 0);
});

test('568x320 short landscape selects Tier S, places model right, hides tags', () => {
  const m = computeLayout(568, 320);
  assert.equal(m.tier, 'S');
  assert.ok(Math.abs(m.s - 320 / 900) < 1e-6);
  assert.equal(m.fy, 0);
  assert.ok(m.colw >= 190 && m.colw <= 330);
  assert.equal(m.hideTags, true);
  assert.equal(m.wrapHint, true);
});

test('320x568 phone portrait selects Tier P, hides tags, wraps hint', () => {
  const m = computeLayout(320, 568, 95, 68);
  assert.equal(m.tier, 'P');
  assert.equal(m.hideTags, true);
  assert.equal(m.wrapHint, true);
  assert.ok(m.s > 0.25 && m.s < 0.6);
  assert.ok(Math.abs(m.fy - (568 - 900 * m.s)) < 1e-6);
});

test('768x1024 tablet portrait selects Tier P and keeps tags visible', () => {
  const m = computeLayout(768, 1024, 120, 64);
  assert.equal(m.tier, 'P');
  assert.equal(m.hideTags, false);
  assert.equal(m.wrapHint, false);
  assert.ok(m.wmFont > 150 && m.wmFont <= 326);
});

test('viewportToFrame and frameToViewport are inverses', () => {
  const m = computeLayout(768, 1024);
  const frame = viewportToFrame(384, 600, m);
  const vp = frameToViewport(frame.x, frame.y, m);
  assert.ok(Math.abs(vp.x - 384) < 1e-6);
  assert.ok(Math.abs(vp.y - 600) < 1e-6);
});

test('hitTestKitPiece resolves all 5 pieces with first-match-wins priority', () => {
  // Visor overlaps with hood ellipse; visor must win
  assert.equal(hitTestKitPiece(705, 250)?.name, 'RAIN VISOR');
  // Filter mask overlaps with hood ellipse bottom; mask must win
  assert.equal(hitTestKitPiece(705, 360)?.name, 'FILTER MASK');
  // Top of hood outside visor/mask rects
  assert.equal(hitTestKitPiece(705, 140)?.name, 'STORM HOOD');
  // Dry sling bag body & strap
  assert.equal(hitTestKitPiece(750, 720)?.name, 'DRY SLING');
  assert.equal(hitTestKitPiece(560, 520)?.name, 'DRY SLING');
  // Taped shell outside sling
  assert.equal(hitTestKitPiece(420, 620)?.name, 'TAPED SHELL');
  assert.equal(hitTestKitPiece(980, 650)?.name, 'TAPED SHELL');
  // Background areas return null
  assert.equal(hitTestKitPiece(100, 100), null);
  assert.equal(hitTestKitPiece(1350, 200), null);
});

test('parallax exponential damping converges smoothly toward target', () => {
  let c = 0;
  for (let i = 0; i < 40; i++) {
    c = stepParallax(c, 1, 16);
  }
  // 640ms elapsed -> ~1 - e^(-640/220) ≈ 0.945
  assert.ok(c > 0.9 && c < 0.99);
});

test('trail coordinates map frame space to 360x239 buffer accurately', () => {
  const topLeft = frameToTrailCoords(0, -28);
  assert.equal(topLeft.x, 0);
  assert.equal(topLeft.y, 0);

  const bottomRight = frameToTrailCoords(1440, 928);
  assert.equal(bottomRight.x, 360);
  assert.equal(bottomRight.y, 239);
});

test('contour SVG generator creates 4 opacity layers, empty center, and valid data URI', () => {
  assert.equal(edgeWeight(720, 450), 0);
  assert.ok(edgeWeight(20, 450) > 0.8);

  const svg = generateContourSvg();
  assert.ok(svg.includes('viewBox="0 0 1440 900"'));
  assert.ok(svg.includes('stroke="#9AA0A6"'));
  assert.ok(svg.includes('stroke-opacity="0.18"'));
  assert.ok(svg.includes('stroke-opacity="0.36"'));
  assert.ok(svg.includes('stroke-opacity="0.55"'));
  assert.ok(svg.includes('stroke-opacity="0.75"'));
  assert.ok(svg.includes('M'));

  const uri = getContourDataUri();
  assert.ok(uri.startsWith('data:image/svg+xml;base64,'));
});

test('primary menu bar defines HOME, IDEAL BOOKS, FAV CAM, FAV SONG, JOURNEY, and CONTACT actions', () => {
  assert.deepEqual(
    NAV_ITEMS.map((item) => item.label),
    ['Home', 'Ideal Books', 'Fav Cam', 'Fav Song', 'Journey', 'Contact']
  );
  assert.equal(NAV_ITEMS[0].action, 'page-home');
  assert.equal(NAV_ITEMS[1].action, 'page-books');
  assert.equal(NAV_ITEMS[1].title, 'FOLIO ROOM');
  assert.equal(NAV_ITEMS[2].action, 'page-favcam');
  assert.equal(NAV_ITEMS[3].action, 'page-favsong');
  assert.equal(NAV_ITEMS[3].title, 'RECORD WALL');
  assert.equal(NAV_ITEMS[4].action, 'spec');
  assert.equal(NAV_ITEMS[5].action, 'spec');
});
