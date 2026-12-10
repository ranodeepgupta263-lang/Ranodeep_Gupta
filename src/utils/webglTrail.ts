import { FRAME_W, MODEL_H, MODEL_TOP, TRAIL_H, TRAIL_W } from './constants';

const VERTEX_SHADER_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `
precision mediump float;

uniform sampler2D uLayerA;
uniform sampler2D uLayerB;
uniform sampler2D uTrail;
uniform vec2 uUvScaleA;
uniform vec2 uUvScaleB;
uniform float uTime;

varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

void main() {
  vec2 uvA = (vUv - 0.5) * uUvScaleA + 0.5;
  vec2 uvB = (vUv - 0.5) * uUvScaleB + 0.5;
  vec4 colA = texture2D(uLayerA, clamp(uvA, 0.0, 1.0));
  vec4 colB = texture2D(uLayerB, clamp(uvB, 0.0, 1.0));

  float maxA = max(colA.a, colB.a);
  if (maxA < 0.002) {
    gl_FragColor = vec4(0.0);
    return;
  }

  float nz =
    vnoise(vUv * vec2(14.0, 9.3) + uTime * vec2(0.35, -0.2)) * 0.55 +
    vnoise(vUv * vec2(34.0, 22.0) - uTime * 0.5) * 0.45;

  float tSample = texture2D(uTrail, vUv).r;
  float tr = tSample + (nz - 0.5) * 0.16;

  float m = smoothstep(0.40, 0.47, tr);
  vec3 rgb = mix(colA.rgb, colB.rgb, m);
  float outA = mix(colA.a, colB.a, m);

  vec2 dPx = vec2(1.6 / 360.0, 1.6 / 239.0);
  float gx =
    texture2D(uTrail, vUv + vec2(dPx.x, 0.0)).r -
    texture2D(uTrail, vUv - vec2(dPx.x, 0.0)).r;
  float gy =
    texture2D(uTrail, vUv + vec2(0.0, dPx.y)).r -
    texture2D(uTrail, vUv - vec2(0.0, dPx.y)).r;
  float grad = length(vec2(gx, gy));
  float edge = smoothstep(0.012, 0.07, grad);

  float glow = edge * (1.0 - smoothstep(0.0, 0.2, abs(tr - 0.43)));
  float line = edge * smoothstep(0.405, 0.43, tr) * (1.0 - smoothstep(0.43, 0.455, tr));

  vec3 red = vec3(0.878, 0.192, 0.247);
  rgb = mix(rgb, red, glow * 0.78);
  rgb = mix(rgb, vec3(1.0, 0.86, 0.87), line * 0.9);
  rgb += red * glow * glow * 0.25;

  float rimA = max(outA, max(glow * 0.85, line) * maxA);
  gl_FragColor = vec4(rgb * rimA, rimA);
}
`;

export function frameToTrailCoords(frameX: number, frameY: number): { x: number; y: number } {
  return {
    x: (frameX / FRAME_W) * TRAIL_W,
    y: ((frameY - MODEL_TOP) / MODEL_H) * TRAIL_H,
  };
}

export class UnmaskTrailRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private texA: WebGLTexture;
  private texB: WebGLTexture;
  private texTrail: WebGLTexture;
  private uTimeLoc: WebGLUniformLocation | null;
  private buffer: WebGLBuffer;

  private trailCanvas: HTMLCanvasElement;
  private trailCtx: CanvasRenderingContext2D;

  private lastTrailPt: { x: number; y: number } | null = null;
  private energy = 0;
  private rafId: number | null = null;
  private lastTs = 0;
  private startTs = performance.now();
  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    imgA: HTMLImageElement,
    imgB: HTMLImageElement
  ) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      throw new Error('WebGL unavailable');
    }
    this.gl = gl;

    const vs = this.compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    const program = gl.createProgram();
    if (!program) throw new Error('Failed to create WebGL program');
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const err = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(`Program link failed: ${err}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.program = program;
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    if (!buffer) throw new Error('Failed to create quad buffer');
    this.buffer = buffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    // Offscreen trail canvas 360x239
    this.trailCanvas = document.createElement('canvas');
    this.trailCanvas.width = TRAIL_W;
    this.trailCanvas.height = TRAIL_H;
    const trailCtx = this.trailCanvas.getContext('2d');
    if (!trailCtx) throw new Error('2D trail canvas unavailable');
    this.trailCtx = trailCtx;
    this.clearTrail();

    this.texA = this.createTexture(imgA, 0);
    this.texB = this.createTexture(imgB, 1);
    this.texTrail = this.createTexture(this.trailCanvas, 2);

    gl.uniform1i(gl.getUniformLocation(program, 'uLayerA'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'uLayerB'), 1);
    gl.uniform1i(gl.getUniformLocation(program, 'uTrail'), 2);

    // Compute object-fit: cover UV scale for both layers inside 1440x956 model box
    const boxAspect = FRAME_W / MODEL_H;
    const computeCoverScale = (img: HTMLImageElement): [number, number] => {
      const imgAspect =
        img.naturalWidth > 0 && img.naturalHeight > 0
          ? img.naturalWidth / img.naturalHeight
          : boxAspect;
      return [
        imgAspect > boxAspect ? boxAspect / imgAspect : 1.0,
        imgAspect < boxAspect ? imgAspect / boxAspect : 1.0,
      ];
    };
    const [scaleAx, scaleAy] = computeCoverScale(imgA);
    const [scaleBx, scaleBy] = computeCoverScale(imgB);
    gl.uniform2f(gl.getUniformLocation(program, 'uUvScaleA'), scaleAx, scaleAy);
    gl.uniform2f(gl.getUniformLocation(program, 'uUvScaleB'), scaleBx, scaleBy);

    this.uTimeLoc = gl.getUniformLocation(program, 'uTime');

    gl.clearColor(0, 0, 0, 0);
    this.render(0);
  }

  private compileShader(type: number, source: string): WebGLShader {
    const { gl } = this;
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Failed to create shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`Shader compile error: ${info}`);
    }
    return shader;
  }

  private createTexture(
    source: HTMLImageElement | HTMLCanvasElement,
    unit: number
  ): WebGLTexture {
    const { gl } = this;
    const tex = gl.createTexture();
    if (!tex) throw new Error('Failed to create texture');
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    return tex;
  }

  public resize(frameScale: number): void {
    if (this.disposed) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.max(
      320,
      Math.min(2048, Math.round(FRAME_W * frameScale * dpr))
    );
    const targetH = Math.max(212, Math.round((targetW * MODEL_H) / FRAME_W));

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.gl.viewport(0, 0, targetW, targetH);
      this.render((performance.now() - this.startTs) / 1000);
    }
  }

  public resetStroke(): void {
    this.lastTrailPt = null;
  }

  public stampAtFrame(frameX: number, frameY: number): void {
    if (this.disposed) return;
    const pt = frameToTrailCoords(frameX, frameY);

    // Ignore pointers well outside model bounds
    if (pt.x < -40 || pt.x > TRAIL_W + 40 || pt.y < -40 || pt.y > TRAIL_H + 40) {
      this.lastTrailPt = null;
      return;
    }

    const prev = this.lastTrailPt;
    if (!prev) {
      this.drawBlob(pt.x, pt.y, 24);
    } else {
      const dx = pt.x - prev.x;
      const dy = pt.y - prev.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 70) {
        // Jump > 70 trail px starts a new trail instead of streaking
        this.drawBlob(pt.x, pt.y, 24);
      } else {
        const radius = 24 + 10 * Math.min(1, dist / 18);
        const step = Math.max(2, radius * 0.25);
        const steps = Math.max(1, Math.ceil(dist / step));
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          this.drawBlob(prev.x + dx * t, prev.y + dy * t, radius);
        }
      }
    }

    this.lastTrailPt = pt;
    this.energy = 1;
    if (this.rafId === null) {
      this.render((performance.now() - this.startTs) / 1000);
    }
    this.ensureLoop();
  }

  private drawBlob(x: number, y: number, r: number): void {
    const ctx = this.trailCtx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private clearTrail(): void {
    const ctx = this.trailCtx;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, TRAIL_W, TRAIL_H);
  }

  private ensureLoop(): void {
    if (this.rafId !== null || this.disposed) return;
    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    this.rafId = null;
    if (this.disposed) return;

    const dt = Math.min(100, Math.max(1, now - this.lastTs));
    this.lastTs = now;

    // Exponential decay ~0.85s time constant
    const decayAlpha = 1 - Math.pow(0.05, dt / 850);
    const ctx = this.trailCtx;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(0,0,0,${decayAlpha.toFixed(4)})`;
    ctx.fillRect(0, 0, TRAIL_W, TRAIL_H);
    ctx.restore();

    this.energy *= Math.pow(0.05, dt / 900);

    if (this.energy <= 0.004) {
      this.energy = 0;
      this.clearTrail();
      this.render((now - this.startTs) / 1000);
      return;
    }

    this.render((now - this.startTs) / 1000);
    this.rafId = requestAnimationFrame(this.tick);
  };

  private render(timeSec: number): void {
    const { gl } = this;
    gl.useProgram(this.program);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.texTrail);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.trailCanvas
    );

    if (this.uTimeLoc) {
      gl.uniform1f(this.uTimeLoc, timeSec);
    }

    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  public getEnergy(): number {
    return this.energy;
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    const { gl } = this;
    gl.deleteTexture(this.texA);
    gl.deleteTexture(this.texB);
    gl.deleteTexture(this.texTrail);
    gl.deleteBuffer(this.buffer);
    gl.deleteProgram(this.program);
  }
}
