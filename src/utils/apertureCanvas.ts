import type { RingGeometry } from './apertureMath';

const RIM_TEXT =
  'APERTURE ROW · BERLIN · VINTAGE CAMERAS · SERVICED BY HAND · ';
const FOCUS_TEXT =
  '∞   10   5   3   2   1.5   1 m   ·   1.4   2   2.8   4   5.6   8   11   16   ·   ';

function computeVisibleAngleBounds(geom: RingGeometry, radius: number): [number, number] {
  const { w, CX, CY } = geom;
  const maxDx = Math.max(CX, w - CX) + 120;
  const sinHalf = Math.min(0.98, maxDx / Math.max(1, radius));
  const halfSpan = Math.asin(sinHalf) + 0.08;
  // Also make sure arc covers down to bottom of viewport if needed
  const topAngle = -Math.PI / 2;
  void CY;
  return [topAngle - halfSpan, topAngle + halfSpan];
}

export function drawDiscCanvas(
  ctx: CanvasRenderingContext2D,
  geom: RingGeometry
): void {
  const { w, h, R, CX, CY } = geom;
  ctx.clearRect(0, 0, w, h);

  // Outer blue glow above the disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(CX, CY, R, 0, Math.PI * 2);
  ctx.shadowColor = 'rgba(61, 123, 255, 0.28)';
  ctx.shadowBlur = 120;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = -30;
  const grad = ctx.createRadialGradient(CX, CY - R * 0.55, R * 0.1, CX, CY, R);
  grad.addColorStop(0, '#15161a');
  grad.addColorStop(1, '#111216');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Clip inside disc for machining grooves & top specular sweep
  ctx.save();
  ctx.beginPath();
  ctx.arc(CX, CY, R, 0, Math.PI * 2);
  ctx.clip();

  // Fixed white light sweep at top of disc
  const sweep = ctx.createRadialGradient(CX, CY - R + 24, 12, CX, CY - R + 24, R * 0.42);
  sweep.addColorStop(0, 'rgba(255, 255, 255, 0.075)');
  sweep.addColorStop(0.5, 'rgba(122, 164, 255, 0.03)');
  sweep.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sweep;
  ctx.fillRect(0, 0, w, h);

  // Machining grooves every 4.5px on the visible upper half
  const [aMin, aMax] = computeVisibleAngleBounds(geom, R);
  const minVisibleR = Math.max(80, CY - h - 40);
  ctx.lineWidth = 1;
  let grooveIdx = 0;
  for (let r = R - 110; r >= minVisibleR; r -= 4.5) {
    const alpha = 0.018 + (grooveIdx % 3) * 0.006;
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(CX, CY, r, aMin, aMax);
    ctx.stroke();
    grooveIdx++;
  }

  ctx.restore();

  // Two rim hairlines
  const [rimMin, rimMax] = computeVisibleAngleBounds(geom, R);
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.arc(CX, CY, R - 0.5, rimMin, rimMax);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.beginPath();
  ctx.arc(CX, CY, R - 16, rimMin, rimMax);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.beginPath();
  ctx.arc(CX, CY, R - 112, rimMin, rimMax);
  ctx.stroke();
  ctx.restore();
}

function drawArcTextBand(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  rotation: number,
  aMin: number,
  aMax: number,
  font: string,
  fillStyle: string,
  trackingPx: number
): void {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = fillStyle;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width + trackingPx);
  const totalWidth = widths.reduce((sum, w) => sum + w, 0);
  if (totalWidth <= 0 || radius <= 0) {
    ctx.restore();
    return;
  }

  const repeatAngle = totalWidth / radius;
  const startOffset = aMin - rotation;
  const startRepeat = Math.floor(startOffset / repeatAngle) * repeatAngle;
  const endOffset = aMax - rotation;

  for (let base = startRepeat; base <= endOffset; base += repeatAngle) {
    let cursorAngle = base;
    for (let i = 0; i < chars.length; i++) {
      const charAngle = widths[i] / radius;
      const midAngle = cursorAngle + charAngle * 0.5 + rotation;
      cursorAngle += charAngle;

      if (midAngle < aMin - 0.03 || midAngle > aMax + 0.03) continue;
      const ch = chars[i];
      if (ch === ' ') continue;

      const x = cx + Math.cos(midAngle) * radius;
      const y = cy + Math.sin(midAngle) * radius;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(midAngle + Math.PI / 2);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }
  }
  ctx.restore();
}

export function drawRingCanvas(
  ctx: CanvasRenderingContext2D,
  geom: RingGeometry,
  rotation: number
): void {
  const { w, h, R, CX, CY } = geom;
  ctx.clearRect(0, 0, w, h);

  const [aMin, aMax] = computeVisibleAngleBounds(geom, R);

  // 1. Knurled edge: radial line every 4.8px of arc, from R-1 to R-14, #26282d
  const knurlStep = 4.8 / R;
  const firstKnurl = Math.floor((aMin - rotation) / knurlStep) * knurlStep + rotation;
  ctx.save();
  ctx.strokeStyle = '#26282d';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let a = firstKnurl; a <= aMax; a += knurlStep) {
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    ctx.moveTo(CX + cos * (R - 1), CY + sin * (R - 1));
    ctx.lineTo(CX + cos * (R - 14), CY + sin * (R - 14));
  }
  ctx.stroke();
  ctx.restore();

  // 2. Tick scale: every 1 deg from R-20 to R-27, longer (to R-34) every 5 deg
  const degRad = Math.PI / 180;
  const startDeg = Math.floor((aMin - rotation) / degRad);
  const endDeg = Math.ceil((aMax - rotation) / degRad);

  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  for (let d = startDeg; d <= endDeg; d++) {
    if (d % 5 === 0) continue;
    const a = d * degRad + rotation;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    ctx.moveTo(CX + cos * (R - 20), CY + sin * (R - 20));
    ctx.lineTo(CX + cos * (R - 27), CY + sin * (R - 27));
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (let d = startDeg; d <= endDeg; d++) {
    if (d % 5 !== 0) continue;
    const a = d * degRad + rotation;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    ctx.moveTo(CX + cos * (R - 20), CY + sin * (R - 20));
    ctx.lineTo(CX + cos * (R - 34), CY + sin * (R - 34));
  }
  ctx.stroke();
  ctx.restore();

  // 3. Engraved rim text along R-58
  const rimFontSize = Math.max(13, Math.round(w * 0.0125));
  drawArcTextBand(
    ctx,
    RIM_TEXT,
    CX,
    CY,
    R - 58,
    rotation,
    aMin,
    aMax,
    `600 ${rimFontSize}px "Barlow Condensed", sans-serif`,
    'rgba(255, 255, 255, 0.24)',
    rimFontSize * 0.42
  );

  // 4. Blue focus/aperture scale along R-96
  const scaleFontSize = Math.max(11, Math.round(w * 0.0095));
  drawArcTextBand(
    ctx,
    FOCUS_TEXT,
    CX,
    CY,
    R - 96,
    rotation,
    aMin,
    aMax,
    `600 ${scaleFontSize}px "Barlow Semi Condensed", sans-serif`,
    'rgba(122, 164, 255, 0.34)',
    scaleFontSize * 0.14
  );
}
