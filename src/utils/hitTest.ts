import { KIT_PIECES, type KitPiece } from './constants';

function inRect(
  x: number,
  y: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number
): boolean {
  return x >= x0 && x <= x1 && y >= y0 && y <= y1;
}

function inEllipse(
  x: number,
  y: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number
): boolean {
  const nx = (x - cx) / rx;
  const ny = (y - cy) / ry;
  return nx * nx + ny * ny <= 1;
}

/**
 * Hit-tests frame coordinates (0..1440, 0..900) against the 5 kit pieces.
 * First match wins per specification order:
 * 1. RAIN VISOR
 * 2. FILTER MASK
 * 3. STORM HOOD
 * 4. DRY SLING
 * 5. TAPED SHELL
 */
export function hitTestKitPiece(frameX: number, frameY: number): KitPiece | null {
  // 1. RAIN VISOR: rect x 592–818, y 200–300
  if (inRect(frameX, frameY, 592, 818, 200, 300)) {
    return KIT_PIECES[0];
  }

  // 2. FILTER MASK: rect x 624–792, y 300–420
  if (inRect(frameX, frameY, 624, 792, 300, 420)) {
    return KIT_PIECES[1];
  }

  // 3. STORM HOOD: ellipse centre (705, 235), radii 150×180
  if (inEllipse(frameX, frameY, 705, 235, 150, 180)) {
    return KIT_PIECES[2];
  }

  // 4. DRY SLING: bag x 585–915, y 590–900, plus strap x 505–640, y 470–640
  if (
    inRect(frameX, frameY, 585, 915, 590, 900) ||
    inRect(frameX, frameY, 505, 640, 470, 640)
  ) {
    return KIT_PIECES[3];
  }

  // 5. TAPED SHELL: y > 420, x 270–1125, inside ellipse centre (697, 930), radii 440×520
  if (
    frameY > 420 &&
    frameX >= 270 &&
    frameX <= 1125 &&
    inEllipse(frameX, frameY, 697, 930, 440, 520)
  ) {
    return KIT_PIECES[4];
  }

  return null;
}

export function getKitPieceById(id: KitPiece['id']): KitPiece {
  return KIT_PIECES.find((p) => p.id === id) ?? KIT_PIECES[0];
}
