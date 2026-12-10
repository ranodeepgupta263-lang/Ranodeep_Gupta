import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ALL_FOLIO_COVERS,
  FOLIO_BOOK_ORDER,
  FOLIO_SHEET_A_URL,
  FOLIO_SHEET_B_URL,
} from './folioData';
import {
  computeBookGroupPos,
  computeCoverUv,
  computeIntroDelaySec,
  computeWaveInfluence,
  stepSpringSubstepped,
  type SpringState,
} from './folioMath';

interface BookEntry {
  index: number;
  group: THREE.Group;
  mesh: THREE.Mesh;
  springY: SpringState;
  springZ: SpringState;
  introDelay: number;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createPageEdgeTexture(
  orientation: 'horizontal' | 'vertical',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#efe7d6';
    ctx.fillRect(0, 0, size, size);

    // Deterministic 1px brown lines every 2px with alpha 0.05..0.17
    let seed = orientation === 'horizontal' ? 1337 : 7331;
    const nextRand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let pos = 0; pos < size; pos += 2) {
      const alpha = 0.05 + nextRand() * 0.12;
      ctx.fillStyle = `rgba(96, 70, 44, ${alpha.toFixed(3)})`;
      if (orientation === 'horizontal') {
        ctx.fillRect(0, pos, size, 1);
      } else {
        ctx.fillRect(pos, 0, 1, size);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Cache loaded sheet images across page transitions so re-entering Folio is instant
const imageCache = new Map<string, Promise<HTMLImageElement>>();

export function preloadFolioSheets(): Promise<[HTMLImageElement, HTMLImageElement]> {
  const load = (url: string) => {
    const existing = imageCache.get(url);
    if (existing) return existing;
    const p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = (err) => reject(err);
      img.src = url;
    });
    imageCache.set(url, p);
    return p;
  };
  return Promise.all([load(FOLIO_SHEET_A_URL), load(FOLIO_SHEET_B_URL)]);
}

// Pre-allocated scratch vectors (zero GC in render loop)
const _proj = new THREE.Vector3();
const _pFront = new THREE.Vector3();
const _pBack = new THREE.Vector3();

export class FolioBooksScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private reducedMotion: boolean;

  private envTarget: THREE.WebGLRenderTarget;
  private geometry: THREE.BoxGeometry;
  private pageHorizTex: THREE.CanvasTexture;
  private pageVertTex: THREE.CanvasTexture;
  private foreEdgeMat: THREE.MeshStandardMaterial;
  private topBottomMat: THREE.MeshStandardMaterial;
  private ownedMaterials: THREE.Material[] = [];
  private ownedTextures: THREE.Texture[] = [];
  private books: BookEntry[] = [];

  private width = 1440;
  private height = 900;
  private startPerf = performance.now();
  private lastPerf = performance.now();
  private frameHandle = 0;
  private isTimeoutHandle = false;
  private disposed = false;
  private readyCallback?: () => void;

  // Pointer & idle tracking
  private pointerX = -9999;
  private pointerY = -9999;
  private pointerActive = false;
  private lastPointerMovePerf = 0;
  private isCoarsePointer = false;

  constructor(
    container: HTMLElement,
    options: { reducedMotion: boolean; onReady?: () => void }
  ) {
    this.container = container;
    this.reducedMotion = options.reducedMotion;
    this.readyCallback = options.onReady;
    this.isSoftwareGl = detectSoftwareGl();
    this.isCoarsePointer =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(pointer: coarse)').matches);

    this.width = container.clientWidth || window.innerWidth;
    this.height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(this.width, this.height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'folio-canvas');
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    // RoomEnvironment studio reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    this.envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = this.envTarget.texture;
    scene.environmentIntensity = 0.55;
    roomEnv.dispose();
    pmrem.dispose();

    // Lighting rig: warm key, cool rim, subtle ambient
    const keyLight = new THREE.DirectionalLight(0xfff3e4, 2.4);
    keyLight.position.set(-4, 6, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbfd2ff, 1.1);
    rimLight.position.set(6, 3, -4);
    scene.add(rimLight);

    const ambient = new THREE.AmbientLight(0xffffff, 0.12);
    scene.add(ambient);

    // Camera
    const fov = this.computeFov(this.width, this.height);
    const camera = new THREE.PerspectiveCamera(
      fov,
      this.width / Math.max(1, this.height),
      0.1,
      100
    );
    camera.position.set(3.6, 2.15, 7.4);
    camera.lookAt(-1.4, 0.05, -0.6);
    camera.updateMatrixWorld();
    this.camera = camera;

    // Shared geometry & page edge materials
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    this.geometry = new THREE.BoxGeometry(1, 1.5, 0.2);
    this.pageHorizTex = createPageEdgeTexture('horizontal', maxAniso);
    this.pageVertTex = createPageEdgeTexture('vertical', maxAniso);

    this.foreEdgeMat = new THREE.MeshStandardMaterial({
      map: this.pageHorizTex,
      roughness: 0.9,
    });
    this.topBottomMat = new THREE.MeshStandardMaterial({
      map: this.pageVertTex,
      roughness: 0.9,
    });

    this.attachEvents();
    this.initBooks(maxAniso);
  }

  private computeFov(w: number, h: number): number {
    return w < h || w <= 760 ? 40 : 19.5;
  }

  private async initBooks(maxAniso: number): Promise<void> {
    let imgA: HTMLImageElement | null = null;
    let imgB: HTMLImageElement | null = null;
    try {
      [imgA, imgB] = await preloadFolioSheets();
    } catch {
      // Proceed with spine-colored covers if network fails
    }

    if (this.disposed) return;

    const baseTexA = imgA ? new THREE.Texture(imgA) : null;
    const baseTexB = imgB ? new THREE.Texture(imgB) : null;
    if (baseTexA) {
      baseTexA.colorSpace = THREE.SRGBColorSpace;
      baseTexA.needsUpdate = true;
      this.ownedTextures.push(baseTexA);
    }
    if (baseTexB) {
      baseTexB.colorSpace = THREE.SRGBColorSpace;
      baseTexB.needsUpdate = true;
      this.ownedTextures.push(baseTexB);
    }

    const startY = this.reducedMotion ? 0 : -3;

    FOLIO_BOOK_ORDER.forEach((coverIndex, i) => {
      const cell = ALL_FOLIO_COVERS[coverIndex];
      const spineColor = new THREE.Color(cell.spine).multiplyScalar(0.62);

      const sourceTex = cell.sheet === 'A' ? baseTexA : baseTexB;
      let coverTex: THREE.Texture | null = null;
      if (sourceTex) {
        coverTex = sourceTex.clone();
        const uv = computeCoverUv(cell);
        coverTex.colorSpace = THREE.SRGBColorSpace;
        coverTex.anisotropy = maxAniso;
        coverTex.wrapS = THREE.ClampToEdgeWrapping;
        coverTex.wrapT = THREE.ClampToEdgeWrapping;
        coverTex.repeat.set(uv.repeatX, uv.repeatY);
        coverTex.offset.set(uv.offsetX, uv.offsetY);
        coverTex.needsUpdate = true;
        this.ownedTextures.push(coverTex);
      }

      const spineMat = new THREE.MeshPhysicalMaterial({
        color: spineColor,
        roughness: 0.55,
        clearcoat: 0.3,
      });

      const coverMat = new THREE.MeshPhysicalMaterial({
        map: coverTex,
        color: coverTex ? 0xffffff : new THREE.Color(cell.spine),
        roughness: 0.42,
        clearcoat: 0.55,
        clearcoatRoughness: 0.35,
      });

      const backMat = new THREE.MeshStandardMaterial({
        color: spineColor,
        roughness: 0.6,
      });

      this.ownedMaterials.push(spineMat, coverMat, backMat);

      // Face order: +x (fore-edge), -x (spine), +y (top), -y (bottom), +z (cover), -z (back)
      const materials = [
        this.foreEdgeMat,
        spineMat,
        this.topBottomMat,
        this.topBottomMat,
        coverMat,
        backMat,
      ];

      const group = new THREE.Group();
      const pos = computeBookGroupPos(i);
      group.position.set(pos.x, pos.y, pos.z);
      group.rotation.y = 0.32;

      const mesh = new THREE.Mesh(this.geometry, materials);
      mesh.position.set(0, startY, 0);
      group.add(mesh);
      this.scene.add(group);

      this.books.push({
        index: i,
        group,
        mesh,
        springY: { pos: startY, vel: 0 },
        springZ: { pos: 0, vel: 0 },
        introDelay: computeIntroDelaySec(i, FOLIO_BOOK_ORDER.length),
      });
    });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.startPerf = performance.now();
    this.lastPerf = this.startPerf;
    this.readyCallback?.();

    // Render first frame and start loop (unless reduced motion -> static settled render)
    this.renderer.render(this.scene, this.camera);
    if (!this.reducedMotion) {
      this.scheduleNext();
    }
  }

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const rect = this.container.getBoundingClientRect();
    this.pointerX = e.clientX - rect.left;
    this.pointerY = e.clientY - rect.top;
    this.pointerActive = true;
    this.lastPointerMovePerf = performance.now();
  };

  private onPointerLeave = () => {
    this.pointerActive = false;
  };

  private onWindowBlur = () => {
    this.pointerActive = false;
  };

  private onResize = () => {
    if (this.disposed) return;
    this.width = this.container.clientWidth || window.innerWidth;
    this.height = this.container.clientHeight || window.innerHeight;
    this.camera.fov = this.computeFov(this.width, this.height);
    this.camera.aspect = this.width / Math.max(1, this.height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    if (this.reducedMotion) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private attachEvents(): void {
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    document.addEventListener('pointerleave', this.onPointerLeave);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('resize', this.onResize);
  }

  private projectBookPoint(group: THREE.Group, yOffset: number, out: THREE.Vector3): void {
    out.set(0, yOffset, 0);
    group.localToWorld(out);
    out.project(this.camera);
    out.x = (out.x * 0.5 + 0.5) * this.width;
    out.y = (-out.y * 0.5 + 0.5) * this.height;
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastPerf) / 1000);
    this.lastPerf = now;
    const elapsed = (now - this.startPerf) / 1000;

    // Determine effective pointer (live cursor vs touch/idle virtual sweep)
    const idleElapsed =
      this.lastPointerMovePerf > 0
        ? (now - this.lastPointerMovePerf) / 1000
        : elapsed;
    const useVirtualSweep =
      this.isCoarsePointer || (!this.pointerActive && idleElapsed > 4) || idleElapsed > 4;

    let activeX = this.pointerX;
    let activeY = this.pointerY;
    let hasWave = this.pointerActive;

    if (useVirtualSweep && this.books.length >= 30) {
      this.projectBookPoint(this.books[29].group, 0.1, _pBack);
      this.projectBookPoint(this.books[1].group, 0.1, _pFront);
      const u = (Math.sin(elapsed * 0.45) + 1) * 0.5;
      activeX = _pBack.x + (_pFront.x - _pBack.x) * u;
      activeY = _pBack.y + (_pFront.y - _pBack.y) * u;
      hasWave = true;
    }

    for (let i = 0; i < this.books.length; i++) {
      const b = this.books[i];
      let targetY = -3;
      let targetZ = 0;

      if (elapsed > b.introDelay) {
        let lift = 0;
        if (hasWave) {
          // Project point (0, 0.1, 0) of book mesh in world space
          _proj.set(0, 0.1, 0);
          b.mesh.localToWorld(_proj);
          _proj.project(this.camera);
          const sx = (_proj.x * 0.5 + 0.5) * this.width;
          const sy = (-_proj.y * 0.5 + 0.5) * this.height;
          const inf = computeWaveInfluence(sx, sy, activeX, activeY, this.width, this.height);
          lift = 0.78 * inf;
        }
        targetY = lift;
        targetZ = lift * 0.35;
      }

      b.springY = stepSpringSubstepped(b.springY, targetY, rawDt);
      b.springZ = stepSpringSubstepped(b.springZ, targetZ, rawDt);

      b.mesh.position.y = b.springY.pos;
      b.mesh.position.z = b.springZ.pos;
      b.mesh.rotation.x = -b.springY.vel * 0.012;
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNext();
  };

  private scheduleNext(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.isTimeoutHandle = false;
      this.frameHandle = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.isTimeoutHandle = true;
          this.frameHandle = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.isTimeoutHandle = true;
          this.frameHandle = window.setTimeout(cb, 80);
        }
      };
      this.isTimeoutHandle = true;
      this.frameHandle = window.setTimeout(poll, 5);
    } else {
      this.isTimeoutHandle = true;
      this.frameHandle = window.setTimeout(cb, 80);
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.isTimeoutHandle) {
      clearTimeout(this.frameHandle);
    } else {
      cancelAnimationFrame(this.frameHandle);
    }

    window.removeEventListener('pointermove', this.onPointerMove);
    document.removeEventListener('pointerleave', this.onPointerLeave);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('resize', this.onResize);

    this.geometry.dispose();
    this.foreEdgeMat.dispose();
    this.topBottomMat.dispose();
    this.pageHorizTex.dispose();
    this.pageVertTex.dispose();
    this.ownedMaterials.forEach((m) => m.dispose());
    this.ownedTextures.forEach((t) => t.dispose());
    this.envTarget.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
