export interface RingGeometry {
  w: number;
  h: number;
  isMobile: boolean;
  R: number;
  CX: number;
  CY: number;
  RI: number;
  IW: number;
  IH: number;
  DELTA: number;
}

export function computeRingGeometry(w: number, h: number): RingGeometry {
  const safeW = Math.max(320, w);
  const safeH = Math.max(320, h);
  const isMobile = safeW < 860;

  if (isMobile) {
    const R = 1.5 * safeW;
    const CX = 0.5 * safeW;
    const CY = 0.5 * safeH + R;
    const IW = 0.74 * safeW;
    const IH = IW * 0.672;
    const RI = R - 0.2 * safeH;
    const DELTA = (0.92 * safeW) / RI;
    return { w: safeW, h: safeH, isMobile, R, CX, CY, RI, IW, IH, DELTA };
  }

  const R = 1.45 * safeW;
  const CX = 0.6 * safeW;
  const CY = 0.29 * safeH + R;
  const IW = 0.31 * safeW;
  const IH = IW * 0.672;
  const RI = R - 0.27 * safeH;
  const DELTA = (0.47 * safeW) / RI;
  return { w: safeW, h: safeH, isMobile, R, CX, CY, RI, IW, IH, DELTA };
}

export interface CameraArcPlacement {
  dist: number;
  angleRad: number;
  rotRad: number;
  x: number;
  y: number;
  opacity: number;
  visible: boolean;
}

export function computeCameraPlacement(
  index: number,
  posS: number,
  geom: RingGeometry
): CameraArcPlacement {
  const dist = index - posS;
  const rotRad = dist * geom.DELTA;
  const angleRad = -Math.PI / 2 + rotRad;
  const x = geom.CX + Math.cos(angleRad) * geom.RI;
  const y = geom.CY + Math.sin(angleRad) * geom.RI;
  const opacity = 1 - Math.min(0.62, Math.abs(dist) * 0.5);
  const visible = Math.abs(dist) <= 1.9;
  return { dist, angleRad, rotRad, x, y, opacity, visible };
}

export function computeMotionBlur(velocity: number): number {
  const raw = Math.min(7, Math.abs(velocity) * 2.6);
  return Math.round(raw * 2) / 2;
}

export function stepAccessorySpring(
  s: number,
  v: number,
  dist: number,
  idx: number,
  dt: number
): { s: number; v: number } {
  const safeDt = Math.min(0.04, Math.max(0.001, dt));
  const target = Math.max(0, 1 - Math.abs(dist) * 1.15);
  const k = Math.max(24, 90 - idx * 12);
  const c = 13;
  const a = (target - s) * k - v * c;
  const nextV = v + a * safeDt;
  const nextS = s + nextV * safeDt;
  return { s: nextS, v: nextV };
}

export function computeKitAddOn(price: number): number {
  return Math.round((price * 0.07 + 20) / 5) * 5;
}

export function formatEuro(amount: number): string {
  return `${Math.round(amount).toLocaleString('en-US')} €`;
}

export interface IrisBladeTransform {
  ro: number;
  twistDeg: number;
  outerAngleDeg: number;
  innerAngleDeg: number;
}

export function computeIrisBladeTransform(
  k: number,
  open: number,
  innerRadius: number
): IrisBladeTransform {
  const clamped = Math.max(0, Math.min(1, open));
  const ro = 14 + clamped * (innerRadius - 30);
  const twistDeg = (1 - clamped) * 34;
  const outerAngleDeg = (k / 9) * 360 + twistDeg;
  const innerAngleDeg = -twistDeg * 1.6;
  return { ro, twistDeg, outerAngleDeg, innerAngleDeg };
}

const F_STOPS = [16, 11, 8, 5.6, 4, 2.8, 2, 1.4] as const;

export function openToFStopLabel(open: number): string {
  const clamped = Math.max(0, Math.min(1, open));
  const idx = Math.round(clamped * (F_STOPS.length - 1));
  return `f/${F_STOPS[idx]}`;
}

export function getDefaultVisitDate(now = new Date()): string {
  const target = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}
