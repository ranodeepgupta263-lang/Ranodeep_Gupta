export const RW_CANVAS_W = 1600;
export const RW_CANVAS_H = 893;

export const RW_WALL_X0 = 240;
export const RW_WALL_X1 = 1265;
export const RW_WALL_Y0 = 62;
export const RW_WALL_Y1 = 640;

export const RW_LEDGE_X0 = 420;
export const RW_LEDGE_X1 = 1226;
export const RW_LEDGE_FOOT_Y = 669;

export const RW_SPINE_W = 17.4;
export const RW_SPINE_GAP = 0.9;
export const RW_SPINE_PITCH = RW_SPINE_W + RW_SPINE_GAP; // 18.3 px

export const RW_COVER_SIZE = 120;
export const RW_COVER_GAP = 9;
export const RW_COVER_PITCH = RW_COVER_SIZE + RW_COVER_GAP; // 129 px
export const RW_COVER_FOCUS_MARGIN = 22;

export const RW_SLEEVE_SIZE = 260;

export interface RecordWallLayout {
  scale: number;
  offsetX: number;
  offsetY: number;
  visLeft: number;
  visRight: number;
  visTop: number;
  visBottom: number;
  wallLeft: number;
  wallTop: number;
  wallWidth: number;
  wallHeight: number;
  compact: boolean; // wallWidth < 700
  visibleSpineStart: number;
  visibleSpineEnd: number; // exclusive
  sleeveFinalX: number; // canvas coords (top-left of 260x260 sleeve)
  sleeveFinalY: number;
}

export function computeRecordWallLayout(
  viewportW: number,
  viewportH: number,
  totalSpines = 44
): RecordWallLayout {
  const vw = Math.max(320, viewportW);
  const vh = Math.max(320, viewportH);

  const scale = Math.max(vw / RW_CANVAS_W, vh / RW_CANVAS_H);
  const offsetX = (vw - RW_CANVAS_W * scale) / 2;
  const offsetY = (vh - RW_CANVAS_H * scale) / 2;

  const visLeft = Math.max(0, -offsetX / scale);
  const visRight = Math.min(RW_CANVAS_W, (vw - offsetX) / scale);
  const visTop = Math.max(0, -offsetY / scale);
  const visBottom = Math.min(RW_CANVAS_H, (vh - offsetY) / scale);

  const inset = 8;
  const wallLeft = Math.max(RW_WALL_X0, visLeft + inset);
  const wallRight = Math.min(RW_WALL_X1, visRight - inset);
  const wallWidth = Math.max(220, wallRight - wallLeft);

  const wallTop = Math.max(RW_WALL_Y0, visTop + inset);
  const wallBottom = Math.min(RW_WALL_Y1, visBottom - inset);
  const wallHeight = Math.max(240, wallBottom - wallTop);

  const compact = wallWidth < 700;

  // Determine which spines fit within the visible ledge bounds
  const ledgeMin = Math.max(RW_LEDGE_X0, visLeft + inset);
  const ledgeMax = Math.min(RW_LEDGE_X1, visRight - inset);

  let visibleSpineStart = totalSpines;
  let visibleSpineEnd = 0;
  for (let i = 0; i < totalSpines; i++) {
    const sx = RW_LEDGE_X0 + i * RW_SPINE_PITCH;
    const sxRight = sx + RW_SPINE_W;
    if (sx >= ledgeMin - 1 && sxRight <= ledgeMax + 1) {
      if (i < visibleSpineStart) visibleSpineStart = i;
      if (i + 1 > visibleSpineEnd) visibleSpineEnd = i + 1;
    }
  }
  if (visibleSpineStart >= visibleSpineEnd) {
    visibleSpineStart = 0;
    visibleSpineEnd = Math.min(totalSpines, Math.max(1, Math.floor((ledgeMax - ledgeMin) / RW_SPINE_PITCH)));
  }

  // Sleeve final position: 143 px below wall top, centred 30 px left of wall's centre
  const wallCenterX = wallLeft + wallWidth / 2;
  const sleeveFinalX = wallCenterX - 30 - RW_SLEEVE_SIZE / 2;
  const sleeveFinalY = wallTop + 143;

  return {
    scale,
    offsetX,
    offsetY,
    visLeft,
    visRight,
    visTop,
    visBottom,
    wallLeft,
    wallTop,
    wallWidth,
    wallHeight,
    compact,
    visibleSpineStart,
    visibleSpineEnd,
    sleeveFinalX,
    sleeveFinalY,
  };
}

/** TranslateX for the cover row so that `focusIndex` sits at the exact horizontal center of `wallWidth`. */
export function computeCoverRowTranslateX(
  focusIndex: number,
  wallWidth: number
): number {
  const focusedCenterInTrack =
    focusIndex * RW_COVER_PITCH + RW_COVER_FOCUS_MARGIN + RW_COVER_SIZE / 2;
  return wallWidth / 2 - focusedCenterInTrack;
}

/** Canvas top-left coordinates of spine `shelfIndex` (feet at y = 669). */
export function computeSpineRect(
  shelfIndex: number,
  spineHeight: number
): { x: number; y: number; width: number; height: number } {
  const x = RW_LEDGE_X0 + shelfIndex * RW_SPINE_PITCH;
  const y = RW_LEDGE_FOOT_Y - spineHeight;
  return { x, y, width: RW_SPINE_W, height: spineHeight };
}

/** Compute CSS transform delta from final sleeve box to exact spine box for unfold/fold keyframes */
export function computeUnfoldTransform(
  shelfIndex: number,
  spineHeight: number,
  sleeveFinalX: number,
  sleeveFinalY: number
): {
  fromDx: number;
  fromDy: number;
  fromSx: number;
  fromSy: number;
  midDx: number;
  midDy: number;
  midSx: number;
  midSy: number;
} {
  const spine = computeSpineRect(shelfIndex, spineHeight);
  const sleeveCenterX = sleeveFinalX + RW_SLEEVE_SIZE / 2;
  const sleeveCenterY = sleeveFinalY + RW_SLEEVE_SIZE / 2;
  const spineCenterX = spine.x + spine.width / 2;
  const spineCenterY = spine.y + spine.height / 2;

  const fromDx = spineCenterX - sleeveCenterX;
  const fromDy = spineCenterY - sleeveCenterY;
  const fromSx = spine.width / RW_SLEEVE_SIZE;
  const fromSy = spine.height / RW_SLEEVE_SIZE;

  // Midpoint: about a quarter wide and already most of its height
  const midDx = fromDx * 0.42;
  const midDy = fromDy * 0.22 - 14;
  const midSx = 0.25;
  const midSy = 0.86;

  return { fromDx, fromDy, fromSx, fromSy, midDx, midDy, midSx, midSy };
}

/** Format wall clock: 24h HH:MM and "Monday 30 November" */
export function formatWallClock(date: Date): { time: string; dateStr: string } {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const weekdays = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];
  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  const dateStr = `${weekdays[date.getDay()]} ${date.getDate()} ${months[date.getMonth()]}`;
  return { time: `${hh}:${mm}`, dateStr };
}

/** Derive deterministic musical groove parameters from shelf position (0..43) */
export function deriveGrooveParams(shelfIndex: number): {
  rootMidi: number;
  bpm: number;
  padSemitones: [number, number, number];
  scaleSemitones: [number, number, number, number, number, number];
  arpOrder: [number, number, number, number, number, number];
} {
  const roots = [48, 50, 52, 53, 55, 57, 58, 60]; // C3..C4
  const rootMidi = roots[shelfIndex % roots.length];
  const bpm = 72 + ((shelfIndex * 7) % 34); // 72..105 BPM

  const scales: readonly [number, number, number, number, number, number][] = [
    [0, 2, 4, 7, 9, 12], // Major hexatonic
    [0, 2, 3, 7, 10, 12], // Minor 9 hexatonic
    [0, 2, 5, 7, 9, 12], // Suspended Dorian
    [0, 3, 5, 7, 10, 12], // Minor pentatonic + octave
  ];
  const scaleSemitones = scales[shelfIndex % scales.length];

  const isMinor = scaleSemitones[2] === 3 || scaleSemitones[1] === 3;
  const padSemitones: [number, number, number] = isMinor ? [0, 3, 7] : [0, 4, 7];

  const orders: readonly [number, number, number, number, number, number][] = [
    [0, 2, 4, 5, 3, 1],
    [0, 1, 3, 5, 4, 2],
    [0, 3, 2, 5, 4, 1],
    [0, 4, 2, 3, 5, 1],
    [0, 2, 5, 3, 4, 1],
  ];
  const arpOrder = orders[shelfIndex % orders.length];

  return { rootMidi, bpm, padSemitones, scaleSemitones, arpOrder };
}
