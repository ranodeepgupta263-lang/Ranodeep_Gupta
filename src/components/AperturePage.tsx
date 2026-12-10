import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AR_ACCESSORY_IDS,
  AR_ACCESSORY_LABELS,
  AR_CAMERAS,
  AR_CATALOG_COLUMNS,
  AR_EXTRA_ROWS,
  AR_PHOTO_IDS,
  AR_PHOTO_META,
  arImgUrl,
  type ApertureCamera,
  type PhotoKey,
} from '../utils/apertureData';
import {
  computeCameraPlacement,
  computeMotionBlur,
  computeRingGeometry,
  easeInOutCubic,
  formatEuro,
  stepAccessorySpring,
  type RingGeometry,
} from '../utils/apertureMath';
import { drawDiscCanvas, drawRingCanvas } from '../utils/apertureCanvas';
import { ApertureBench } from './ApertureBench';
import { ApertureDrawer, type DrawerAddPayload } from './ApertureDrawer';

interface AperturePageProps {
  active: boolean;
  reducedMotion: boolean;
  onNavigateHome: () => void;
  onNavigateBooks: () => void;
  onNavigateFavSong: () => void;
}

interface CartItem {
  uid: string;
  camera: ApertureCamera;
  shooterKit: boolean;
  warranty: boolean;
  price: number;
}

interface ToastState {
  id: number;
  text: string;
  thumbUrl?: string;
}

interface FlyItemState {
  id: number;
  src: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

const SCRAMBLE_CHARS = 'f/1234567890.·';
const GRAIN_SVG_URI =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E";

export function AperturePage({
  active,
  reducedMotion,
  onNavigateHome,
  onNavigateBooks,
  onNavigateFavSong,
}: AperturePageProps) {
  const scrollRootRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const discCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ringCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoBladesRef = useRef<SVGGElement | null>(null);
  const indexMarkRef = useRef<HTMLDivElement | null>(null);
  const camWrapRefs = useRef<(HTMLDivElement | null)[]>([]);
  const camImgRefs = useRef<(HTMLImageElement | null)[]>([]);
  const accImgRefs = useRef<(HTMLImageElement | null)[][]>(
    AR_CAMERAS.map(() => [null, null, null, null])
  );
  const cursorPillRef = useRef<HTMLDivElement | null>(null);
  const cartBtnRef = useRef<HTMLButtonElement | null>(null);

  // Header, copy swap, drawer, cart, toast, lightbox, flash, fly-in states
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [shownIdx, setShownIdx] = useState(0);
  const [copyPhase, setCopyPhase] = useState<'in' | 'out' | 'enter'>('in');
  const [apertureText, setApertureText] = useState(AR_CAMERAS[0].maxAperture);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [hoveredActive, setHoveredActive] = useState(false);

  const [drawerIdx, setDrawerIdx] = useState<number | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartBumping, setCartBumping] = useState(false);
  const [flashActive, setFlashActive] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [flyItem, setFlyItem] = useState<FlyItemState | null>(null);
  const [lightbox, setLightbox] = useState<{
    photoKey: PhotoKey;
    cameraName: string;
  } | null>(null);

  // Refs for 120fps physics & scroll state (zero React churn)
  const geomRef = useRef<RingGeometry>(computeRingGeometry(1440, 900));
  const heroTopRef = useRef(0);
  const segHRef = useRef(720);
  const posRef = useRef(0);
  const posSRef = useRef(0);
  const prevPosSRef = useRef(0);
  const lastDrawnRotRef = useRef(Number.NaN);
  const activeIdxRef = useRef(0);
  const hoveredActiveRef = useRef(false);
  const drawerOpenRef = useRef(false);
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  drawerOpenRef.current = drawerIdx !== null;
  hoveredActiveRef.current = hoveredActive;

  // Per-accessory spring states [6][4]
  const accSpringsRef = useRef(
    AR_CAMERAS.map((_, ci) =>
      Array.from({ length: 4 }, () => ({
        s: ci === 0 ? 1 : 0,
        v: 0,
      }))
    )
  );

  // Tween, wheel lock, drag, snap timer refs
  const scrollTweenRef = useRef<{
    startY: number;
    targetY: number;
    startTime: number;
    duration: number;
  } | null>(null);
  const wheelAccumRef = useRef(0);
  const wheelLockUntilRef = useRef(0);
  const snapTimerRef = useRef<number | null>(null);
  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startPos: 0,
    lastX: 0,
    lastTs: 0,
    vel: 0,
    moved: false,
  });
  const toastTimerRef = useRef<number | null>(null);
  const swapTimersRef = useRef<number[]>([]);
  const scrambleRafRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, thumbUrl?: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = Date.now();
    setToast({ id, text, thumbUrl });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  // Smooth scroll tween inside the Aperture Row scroll container
  const tweenScrollTo = useCallback((targetY: number, duration = 760) => {
    const scroller = scrollRootRef.current;
    if (!scroller) return;
    if (reducedMotionRef.current) {
      scrollTweenRef.current = null;
      scroller.scrollTop = targetY;
      return;
    }
    scrollTweenRef.current = {
      startY: scroller.scrollTop,
      targetY,
      startTime: performance.now(),
      duration,
    };
  }, []);

  const spinToCamera = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(AR_CAMERAS.length - 1, index));
      setHintDismissed(true);
      const targetY = heroTopRef.current + clamped * segHRef.current;
      tweenScrollTo(targetY, 760);
    },
    [tweenScrollTo]
  );

  const scrollToSection = useCallback(
    (sectionId: string) => {
      const scroller = scrollRootRef.current;
      const el = document.getElementById(sectionId);
      if (!scroller || !el) return;
      const top =
        el.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop -
        70;
      tweenScrollTo(Math.max(0, top), 820);
    },
    [tweenScrollTo]
  );

  const shownIdxRef = useRef(0);
  shownIdxRef.current = shownIdx;

  // Two-phase copy swap + 300ms aperture text scramble whenever activeIdx changes
  useEffect(() => {
    if (!active) return;

    // Aperture readout scramble (300ms)
    const targetAperture = AR_CAMERAS[activeIdx].maxAperture;
    if (scrambleRafRef.current !== null) {
      cancelAnimationFrame(scrambleRafRef.current);
    }
    if (reducedMotionRef.current) {
      setApertureText(targetAperture);
    } else {
      const start = performance.now();
      const dur = 300;
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / dur);
        if (t >= 1) {
          setApertureText(targetAperture);
          scrambleRafRef.current = null;
          return;
        }
        const locked = Math.floor(t * targetAperture.length);
        let next = '';
        for (let i = 0; i < targetAperture.length; i++) {
          if (i < locked) {
            next += targetAperture[i];
          } else {
            next +=
              SCRAMBLE_CHARS[
                Math.floor((now / 26 + i * 7) % SCRAMBLE_CHARS.length)
              ];
          }
        }
        setApertureText(next);
        scrambleRafRef.current = requestAnimationFrame(tick);
      };
      scrambleRafRef.current = requestAnimationFrame(tick);
    }

    if (activeIdx === shownIdxRef.current) {
      setCopyPhase('in');
      return;
    }

    swapTimersRef.current.forEach((id) => window.clearTimeout(id));
    swapTimersRef.current = [];

    if (reducedMotionRef.current) {
      shownIdxRef.current = activeIdx;
      setShownIdx(activeIdx);
      setCopyPhase('in');
      return;
    }

    setCopyPhase('out');
    const t1 = window.setTimeout(() => {
      shownIdxRef.current = activeIdx;
      setShownIdx(activeIdx);
      setCopyPhase('enter');
      const t2 = window.setTimeout(() => {
        setCopyPhase('in');
      }, 32);
      swapTimersRef.current.push(t2);
    }, 300);
    swapTimersRef.current.push(t1);

    return () => {
      swapTimersRef.current.forEach((id) => window.clearTimeout(id));
      swapTimersRef.current = [];
    };
  }, [active, activeIdx]);

  // Main hero loop, canvas drawing, scroll handling, keyboard navigation, and section reveal
  useEffect(() => {
    if (!active) return;

    const scroller = scrollRootRef.current;
    const heroEl = heroRef.current;
    if (!scroller || !heroEl) return;

    // Reset scroll to top on open
    scroller.scrollTop = 0;
    posRef.current = 0;
    posSRef.current = 0;
    prevPosSRef.current = 0;
    lastDrawnRotRef.current = Number.NaN;
    activeIdxRef.current = 0;
    setActiveIdx(0);
    setShownIdx(0);
    setCopyPhase('in');
    setHeaderScrolled(false);

    const resize = () => {
      const w = scroller.clientWidth || window.innerWidth;
      const h = scroller.clientHeight || window.innerHeight;
      const geom = computeRingGeometry(w, h);
      geomRef.current = geom;
      segHRef.current = 0.8 * h;
      heroEl.style.height = `${Math.round(h + (AR_CAMERAS.length - 1) * segHRef.current)}px`;
      heroTopRef.current = heroEl.offsetTop;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const discCanvas = discCanvasRef.current;
      if (discCanvas) {
        discCanvas.width = Math.round(w * dpr);
        discCanvas.height = Math.round(h * dpr);
        discCanvas.style.width = `${w}px`;
        discCanvas.style.height = `${h}px`;
        const ctx = discCanvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          drawDiscCanvas(ctx, geom);
        }
      }

      const ringCanvas = ringCanvasRef.current;
      if (ringCanvas) {
        ringCanvas.width = Math.round(w * dpr);
        ringCanvas.height = Math.round(h * dpr);
        ringCanvas.style.width = `${w}px`;
        ringCanvas.style.height = `${h}px`;
        const ctx = ringCanvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const rot = -posSRef.current * geom.DELTA;
          drawRingCanvas(ctx, geom, rot);
          lastDrawnRotRef.current = rot;
        }
      }

      // Position index mark right above top of ring
      if (indexMarkRef.current) {
        const ringTopY = geom.CY - geom.R;
        indexMarkRef.current.style.left = `${geom.CX.toFixed(1)}px`;
        indexMarkRef.current.style.top = `${Math.max(88, ringTopY - 24).toFixed(1)}px`;
      }
    };

    resize();
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        lastDrawnRotRef.current = Number.NaN;
        resize();
      });
    }
    window.addEventListener('resize', resize);

    // Reveal below-the-fold sections via IntersectionObserver
    const revealEls = Array.from(scroller.querySelectorAll('.ar-reveal'));
    const revealIo = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            revealIo.unobserve(entry.target);
          }
        }
      },
      { root: scroller, threshold: 0.08 }
    );
    revealEls.forEach((el) => revealIo.observe(el));

    const scheduleSnap = () => {
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
      }
      snapTimerRef.current = window.setTimeout(() => {
        snapTimerRef.current = null;
        if (dragRef.current.active || scrollTweenRef.current) return;
        const maxHeroScroll = (AR_CAMERAS.length - 1) * segHRef.current;
        const relY = scroller.scrollTop - heroTopRef.current;
        if (relY > 0 && relY < maxHeroScroll) {
          const nearest = Math.round(relY / segHRef.current);
          const targetY = heroTopRef.current + nearest * segHRef.current;
          if (Math.abs(scroller.scrollTop - targetY) > 2) {
            tweenScrollTo(targetY, 420);
          }
        }
      }, 170);
    };

    const onScroll = () => {
      const y = scroller.scrollTop;
      setHeaderScrolled(y > 40);
      const maxPos = AR_CAMERAS.length - 1;
      const nextPos = Math.max(
        0,
        Math.min(maxPos, (y - heroTopRef.current) / Math.max(1, segHRef.current))
      );
      posRef.current = nextPos;
      if (y > 8) setHintDismissed(true);

      const nearest = Math.round(nextPos);
      if (nearest !== activeIdxRef.current) {
        activeIdxRef.current = nearest;
        setActiveIdx(nearest);
      }

      if (!scrollTweenRef.current && !dragRef.current.active) {
        scheduleSnap();
      }
    };

    // Wheel: one gesture turns exactly one camera inside hero; scrolls naturally at ends
    const onWheel = (e: WheelEvent) => {
      if (drawerOpenRef.current) return;
      const relY = scroller.scrollTop - heroTopRef.current;
      const maxHeroScroll = (AR_CAMERAS.length - 1) * segHRef.current;
      const inHero = relY >= -4 && relY <= maxHeroScroll + 4;
      if (!inHero) return;

      const curIdx = Math.round(posRef.current);
      // Let page scroll normally past last camera down, or above first camera up
      if (curIdx === 0 && e.deltaY < 0) return;
      if (curIdx === AR_CAMERAS.length - 1 && e.deltaY > 0 && relY >= maxHeroScroll - 8) {
        return;
      }

      e.preventDefault();
      setHintDismissed(true);

      const now = performance.now();
      if (now < wheelLockUntilRef.current) return;

      wheelAccumRef.current += e.deltaY;
      if (Math.abs(wheelAccumRef.current) >= 24) {
        const dir = wheelAccumRef.current > 0 ? 1 : -1;
        wheelAccumRef.current = 0;
        const nextIdx = Math.max(
          0,
          Math.min(AR_CAMERAS.length - 1, curIdx + dir)
        );
        if (nextIdx !== curIdx) {
          wheelLockUntilRef.current = now + 620;
          spinToCamera(nextIdx);
        }
      }
    };

    // Keyboard navigation (arrows turn ring, Enter opens drawer)
    const onKeyDown = (e: KeyboardEvent) => {
      if (drawerOpenRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) {
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        const relY = scroller.scrollTop - heroTopRef.current;
        const maxHeroScroll = (AR_CAMERAS.length - 1) * segHRef.current;
        if (relY <= maxHeroScroll + 10) {
          if (activeIdxRef.current < AR_CAMERAS.length - 1) {
            e.preventDefault();
            spinToCamera(activeIdxRef.current + 1);
          }
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        const relY = scroller.scrollTop - heroTopRef.current;
        const maxHeroScroll = (AR_CAMERAS.length - 1) * segHRef.current;
        if (relY <= maxHeroScroll + 10 && activeIdxRef.current > 0) {
          e.preventDefault();
          spinToCamera(activeIdxRef.current - 1);
        }
      } else if (e.key === 'Enter') {
        const relY = scroller.scrollTop - heroTopRef.current;
        if (relY <= (AR_CAMERAS.length - 1) * segHRef.current + 20) {
          if (!target || target === document.body || target === scroller) {
            e.preventDefault();
            setDrawerIdx(activeIdxRef.current);
          }
        }
      }
    };

    scroller.addEventListener('scroll', onScroll, { passive: true });
    scroller.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);

    // 120fps rAF loop — pauses hero rendering when scrolled past hero!
    let rafId = 0;
    let lastTs = performance.now();

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      // Drive smooth scroll tween if active
      const tw = scrollTweenRef.current;
      if (tw) {
        const t = Math.min(1, (now - tw.startTime) / tw.duration);
        const eased = easeInOutCubic(t);
        scroller.scrollTop = tw.startY + (tw.targetY - tw.startY) * eased;
        if (t >= 1) {
          scrollTweenRef.current = null;
        }
      }

      // Performance rule: skip hero canvas/camera updates once hero is scrolled completely past
      const maxHeroBottom = heroTopRef.current + heroEl.offsetHeight;
      if (scroller.scrollTop > maxHeroBottom + 80) {
        return;
      }

      const geom = geomRef.current;
      const smoothAlpha = reducedMotionRef.current ? 1 : 1 - Math.exp(-dt * 11);
      prevPosSRef.current = posSRef.current;
      posSRef.current += (posRef.current - posSRef.current) * smoothAlpha;
      const velocity = (posSRef.current - prevPosSRef.current) / dt;

      // Redraw ring canvas ONLY when rotation changes
      const rot = -posSRef.current * geom.DELTA;
      if (Math.abs(rot - lastDrawnRotRef.current) > 1e-5) {
        lastDrawnRotRef.current = rot;
        const ringCanvas = ringCanvasRef.current;
        if (ringCanvas) {
          const ctx = ringCanvas.getContext('2d');
          if (ctx) {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            drawRingCanvas(ctx, geom, rot);
          }
        }
        // Rotate header brand 6-blade aperture at 3x ring rotation
        if (logoBladesRef.current) {
          const deg = ((rot * 180) / Math.PI) * 3;
          logoBladesRef.current.style.transform = `rotate(${deg.toFixed(2)}deg)`;
        }
      }

      // Quantised motion blur (only when moving)
      const blurPx = reducedMotionRef.current ? 0 : computeMotionBlur(velocity);

      // Update each camera and its 4 spring-driven accessories
      const timeSec = now * 0.001;
      for (let i = 0; i < AR_CAMERAS.length; i++) {
        const cam = AR_CAMERAS[i];
        const wrap = camWrapRefs.current[i];
        const img = camImgRefs.current[i];
        if (!wrap) continue;

        const placement = computeCameraPlacement(i, posSRef.current, geom);
        if (!placement.visible) {
          if (wrap.style.visibility !== 'hidden') {
            wrap.style.visibility = 'hidden';
          }
          continue;
        }
        if (wrap.style.visibility !== 'visible') {
          wrap.style.visibility = 'visible';
        }

        const isActiveCam = i === activeIdxRef.current;
        const hoverScale =
          isActiveCam && hoveredActiveRef.current && !dragRef.current.active
            ? 1.035
            : 1;
        const rotDeg = (placement.rotRad * 180) / Math.PI;

        wrap.style.width = `${geom.IW.toFixed(1)}px`;
        wrap.style.height = `${geom.IH.toFixed(1)}px`;
        wrap.style.transform = `translate3d(${(placement.x - geom.IW * 0.5).toFixed(2)}px, ${(placement.y - geom.IH * 0.5).toFixed(2)}px, 0) rotate(${rotDeg.toFixed(3)}deg)`;
        wrap.style.opacity = placement.opacity.toFixed(3);
        wrap.style.zIndex = String(isActiveCam ? 12 : 6 - Math.min(4, Math.round(Math.abs(placement.dist))));

        if (img) {
          const totalScale = cam.scale * hoverScale;
          img.style.transform = `scale(${totalScale.toFixed(4)})`;
          const filterStr =
            blurPx > 0
              ? `blur(${blurPx}px) drop-shadow(0 24px 26px rgba(0,0,0,.75))`
              : 'drop-shadow(0 24px 26px rgba(0,0,0,.75))';
          if (img.dataset.lastFilter !== filterStr) {
            img.dataset.lastFilter = filterStr;
            img.style.filter = filterStr;
          }
        }

        // Accessories arrive/scatter via per-accessory spring
        const springs = accSpringsRef.current[i];
        for (let ai = 0; ai < cam.accessories.length; ai++) {
          const acc = cam.accessories[ai];
          const accEl = accImgRefs.current[i]?.[ai];
          if (!accEl) continue;

          if (reducedMotionRef.current) {
            springs[ai].s = Math.max(0, 1 - Math.abs(placement.dist) * 1.15);
            springs[ai].v = 0;
          } else {
            const next = stepAccessorySpring(
              springs[ai].s,
              springs[ai].v,
              placement.dist,
              ai,
              dt
            );
            springs[ai].s = next.s;
            springs[ai].v = next.v;
          }

          const s = Math.max(0, Math.min(1.25, springs[ai].s));
          const spread = 1 + (1 - s) * 0.9;
          const swayX = reducedMotionRef.current
            ? 0
            : Math.sin(timeSec * (1.1 + ai * 0.25) + i * 2.1 + ai) * 2.5 * s;
          const swayY = reducedMotionRef.current
            ? 0
            : Math.cos(timeSec * (0.95 + ai * 0.2) + i * 1.7 + ai) * 2.2 * s;
          const ax = acc.x * geom.IW * spread + swayX;
          const ay = acc.y * geom.IW * spread + swayY;
          const spin = acc.rot + (1 - s) * 80 * acc.spinSign;
          const sizePx = acc.size * geom.IW;
          const accOpacity = Math.max(0, Math.min(1, s * 1.4));

          accEl.style.width = `${sizePx.toFixed(1)}px`;
          accEl.style.transform = `translate3d(${ax.toFixed(2)}px, ${ay.toFixed(2)}px, 0) translate(-50%, -50%) rotate(${spin.toFixed(2)}deg)`;
          accEl.style.opacity = accOpacity.toFixed(3);
        }
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      revealIo.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      scroller.removeEventListener('scroll', onScroll);
      scroller.removeEventListener('wheel', onWheel);
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
      }
      if (scrambleRafRef.current !== null) {
        cancelAnimationFrame(scrambleRafRef.current);
      }
    };
  }, [active, spinToCamera, tweenScrollTo]);

  // Dragging the lens ring scrubs pos and flings on release
  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('.ar-copy-col, .ar-dots, button, a')) return;

    scrollTweenRef.current = null;
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startPos: posRef.current,
      lastX: e.clientX,
      lastTs: performance.now(),
      vel: 0,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Follow cursor for active camera pill
    if (cursorPillRef.current && hoveredActiveRef.current) {
      cursorPillRef.current.style.transform = `translate3d(${(e.clientX + 18).toFixed(1)}px, ${(e.clientY - 18).toFixed(1)}px, 0)`;
    }

    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;

    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 6) {
      d.moved = true;
      setHintDismissed(true);
    }

    const geom = geomRef.current;
    const pxPerStep = Math.max(80, geom.RI * geom.DELTA);
    const nextPos = Math.max(
      0,
      Math.min(AR_CAMERAS.length - 1, d.startPos - dx / pxPerStep)
    );

    const now = performance.now();
    const dt = Math.max(8, now - d.lastTs) / 1000;
    d.vel = -(e.clientX - d.lastX) / pxPerStep / dt;
    d.lastX = e.clientX;
    d.lastTs = now;

    if (scrollRootRef.current) {
      scrollRootRef.current.scrollTop =
        heroTopRef.current + nextPos * segHRef.current;
    }
  };

  const handleStagePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (d.moved) {
      const fling = Math.max(-1.2, Math.min(1.2, d.vel * 0.22));
      const targetIdx = Math.max(
        0,
        Math.min(AR_CAMERAS.length - 1, Math.round(posRef.current + fling))
      );
      spinToCamera(targetIdx);
    }
  };

  const handleCameraClick = (index: number, e: ReactMouseEvent) => {
    e.stopPropagation();
    if (dragRef.current.moved) return;
    if (index === activeIdxRef.current) {
      setDrawerIdx(index);
    } else {
      spinToCamera(index);
    }
  };

  // Add to cart sequence: flash (420ms) + fly-in arc (900ms) + badge bump + close drawer + toast
  const handleAddToCart = useCallback(
    (payload: DrawerAddPayload) => {
      const { camera, shooterKit, warranty, totalPrice, sourceRect } = payload;

      // 1. White camera flash
      if (!reducedMotionRef.current) {
        setFlashActive(true);
        window.setTimeout(() => setFlashActive(false), 430);
      }

      // 2. Fly-in thumbnail arc into cart badge
      const cartRect = cartBtnRef.current?.getBoundingClientRect();
      if (!reducedMotionRef.current && sourceRect && cartRect) {
        const flyId = Date.now();
        setFlyItem({
          id: flyId,
          src: arImgUrl(camera.id, 200),
          startX: sourceRect.left + sourceRect.width * 0.5,
          startY: sourceRect.top + sourceRect.height * 0.5,
          endX: cartRect.left + cartRect.width * 0.5,
          endY: cartRect.top + cartRect.height * 0.5,
        });
        window.setTimeout(() => {
          setFlyItem((cur) => (cur?.id === flyId ? null : cur));
        }, 920);
      }

      // 3. Add item to cart & spring bump badge
      const newItem: CartItem = {
        uid: `${camera.key}-${Date.now()}`,
        camera,
        shooterKit,
        warranty,
        price: totalPrice,
      };
      setCart((prev) => [...prev, newItem]);
      setCartBumping(true);
      window.setTimeout(() => setCartBumping(false), 460);

      // 4. Close drawer shortly after button flips green & show white toast
      window.setTimeout(() => {
        setDrawerIdx(null);
        const suffix = shooterKit ? ' · shooter kit' : '';
        showToast(
          `${camera.name}${suffix} added to cart`,
          arImgUrl(camera.id, 200)
        );
      }, 480);
    },
    [showToast]
  );

  const handleRemoveCartItem = (uid: string) => {
    setCart((prev) => prev.filter((item) => item.uid !== uid));
  };

  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price, 0),
    [cart]
  );

  const shownCam = AR_CAMERAS[shownIdx];
  const progressFraction = (activeIdx + 1) / AR_CAMERAS.length;

  // Group cameras + extra rows into the 3 catalog columns
  const catalogColumns = useMemo(() => {
    return ([0, 1, 2] as const).map((colIdx) => ({
      title: AR_CATALOG_COLUMNS[colIdx],
      cameras: AR_CAMERAS.map((cam, idx) => ({ cam, idx })).filter(
        ({ cam }) => cam.col === colIdx
      ),
      extras: AR_EXTRA_ROWS.filter((row) => row.col === colIdx),
    }));
  }, []);

  return (
    <div
      className="ar-root"
      aria-hidden={!active}
      data-ar-active={active ? 'true' : 'false'}
      data-ar-cam={AR_CAMERAS[activeIdx].key}
    >
      {/* Static SVG fractal-noise grain overlay (opacity 0.05) */}
      <div
        className="ar-grain"
        style={{ backgroundImage: `url("${GRAIN_SVG_URI}")` }}
        aria-hidden="true"
      />

      {/* Fixed Header (84px -> 70px scrolled > 40px) */}
      <header className={`ar-header${headerScrolled ? ' is-scrolled' : ''}`}>
        <a
          href="#ar-hero"
          className="ar-brand"
          onClick={(e) => {
            e.preventDefault();
            tweenScrollTo(0, 700);
          }}
        >
          <span className="ar-logo-circle" aria-hidden="true">
            <svg viewBox="0 0 40 40" fill="none">
              <circle cx="20" cy="20" r="19" fill="#3d7bff" />
              <g
                ref={logoBladesRef}
                style={{ transformOrigin: '20px 20px' }}
                stroke="#0b0c0e"
                strokeWidth="1.5"
                strokeLinecap="round"
              >
                {[0, 60, 120, 180, 240, 300].map((deg) => (
                  <line
                    key={deg}
                    x1="20"
                    y1="7.5"
                    x2="28.5"
                    y2="16.5"
                    transform={`rotate(${deg} 20 20)`}
                  />
                ))}
              </g>
              <circle cx="20" cy="20" r="4.5" fill="#0b0c0e" />
            </svg>
          </span>
          <span className="ar-brand-text">
            <span className="ar-brand-name">APERTURE ROW</span>
            <span className="ar-brand-sub">VINTAGE CAMERAS · BERLIN</span>
          </span>
        </a>

        <nav className="ar-nav" aria-label="Aperture Row navigation">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
            }}
          >
            HOME
          </a>
          <a
            href="#ideal-books"
            onClick={(e) => {
              e.preventDefault();
              onNavigateBooks();
            }}
          >
            IDEAL BOOKS
          </a>
          <a
            href="#fav-song"
            onClick={(e) => {
              e.preventDefault();
              onNavigateFavSong();
            }}
          >
            FAV SONG
          </a>
          <a
            href="#ar-bench"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('ar-bench');
            }}
          >
            THE BENCH
          </a>
          <a
            href="#ar-catalog"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('ar-catalog');
            }}
          >
            CATALOG
          </a>
        </nav>

        <div className="ar-header-actions">
          <button
            type="button"
            className="ar-home-pill-mobile"
            onClick={onNavigateHome}
          >
            HOME
          </button>

          <div className="ar-cart-wrap">
            <button
              ref={cartBtnRef}
              type="button"
              className={`ar-cart-pill${cartBumping ? ' is-bumping' : ''}`}
              aria-expanded={cartOpen}
              aria-label={`Shopping cart, ${cart.length} items`}
              onClick={() => setCartOpen((o) => !o)}
            >
              <span>CART</span>
              <span className="ar-cart-badge">{cart.length}</span>
            </button>

            {cartOpen && (
              <div
                className="ar-cart-dropdown"
                role="dialog"
                aria-label="Shopping cart"
              >
                <div className="ar-cart-head">
                  <span className="ar-label">YOUR BAG ({cart.length})</span>
                  <button
                    type="button"
                    className="ar-cart-close"
                    aria-label="Close cart"
                    onClick={() => setCartOpen(false)}
                  >
                    ✕
                  </button>
                </div>

                {cart.length === 0 ? (
                  <p className="ar-cart-empty">
                    No cameras in your bag yet. Pick one from the ring or shelf.
                  </p>
                ) : (
                  <>
                    <ul className="ar-cart-list">
                      {cart.map((item) => (
                        <li key={item.uid} className="ar-cart-item">
                          <img
                            src={arImgUrl(item.camera.id, 200)}
                            alt={item.camera.name}
                            referrerPolicy="no-referrer"
                          />
                          <div className="ar-cart-item-info">
                            <span className="ar-cart-item-name">
                              {item.camera.name}
                            </span>
                            <span className="ar-cart-item-opts">
                              {item.shooterKit ? 'Shooter kit' : 'Camera only'}
                              {item.warranty ? ' · 24m warranty' : ''}
                            </span>
                            <span className="ar-cart-item-price">
                              {formatEuro(item.price)}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="ar-cart-remove"
                            aria-label={`Remove ${item.camera.name} from cart`}
                            onClick={() => handleRemoveCartItem(item.uid)}
                          >
                            ✕
                          </button>
                        </li>
                      ))}
                    </ul>

                    <div className="ar-cart-footer">
                      <div className="ar-cart-total-row">
                        <span className="ar-label">TOTAL</span>
                        <span className="ar-cart-total-num">
                          {formatEuro(cartTotal)}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="ar-cart-checkout"
                        onClick={() => {
                          setCartOpen(false);
                          showToast('Demo store — checkout is switched off');
                        }}
                      >
                        CHECKOUT
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Scrollable Page Surface */}
      <div ref={scrollRootRef} className="ar-scroll-root">
        {/* 5. HERO: Pinned Top-Down Rotating Lens Ring */}
        <section id="ar-hero" ref={heroRef} className="ar-hero">
          <div
            ref={stageRef}
            className="ar-hero-stage"
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={handleStagePointerUp}
          >
            {/* Static Disc Canvas (drawn on resize) */}
            <canvas
              ref={discCanvasRef}
              className="ar-canvas ar-canvas-disc"
              aria-hidden="true"
            />

            {/* Dynamic Ring Canvas (drawn only when rotation changes) */}
            <canvas
              ref={ringCanvasRef}
              className="ar-canvas ar-canvas-ring"
              data-testid="aperture-ring-canvas"
              aria-hidden="true"
            />

            {/* Fixed Blue Index Triangle & Scrambling Max Aperture */}
            <div ref={indexMarkRef} className="ar-index-mark" aria-hidden="true">
              <span className="ar-index-tri" />
              <span className="ar-index-fstop">{apertureText}</span>
            </div>

            {/* 6 Vintage Cameras + Scattered Accessories on Arc */}
            <div className="ar-cameras-layer">
              {AR_CAMERAS.map((cam, idx) => {
                const isCurrent = idx === activeIdx;
                return (
                  <div
                    key={cam.key}
                    ref={(el) => {
                      camWrapRefs.current[idx] = el;
                    }}
                    className={`ar-cam-slot${isCurrent ? ' is-active' : ''}${
                      isCurrent && hoveredActive ? ' is-hovered' : ''
                    }`}
                  >
                    {/* Scattered accessories */}
                    {cam.accessories.map((acc, ai) => (
                      <img
                        key={`${cam.key}-${acc.asset}-${ai}`}
                        ref={(el) => {
                          accImgRefs.current[idx][ai] = el;
                        }}
                        src={arImgUrl(AR_ACCESSORY_IDS[acc.asset], 300)}
                        alt={AR_ACCESSORY_LABELS[acc.asset]}
                        className="ar-acc-img"
                        draggable={false}
                        referrerPolicy="no-referrer"
                      />
                    ))}

                    {/* Interactive camera button */}
                    <button
                      type="button"
                      className="ar-cam-hit"
                      aria-label={
                        isCurrent
                          ? `View details for ${cam.name}`
                          : `Rotate lens ring to ${cam.name}`
                      }
                      onClick={(e) => handleCameraClick(idx, e)}
                      onMouseEnter={() => {
                        if (idx === activeIdxRef.current) setHoveredActive(true);
                      }}
                      onMouseLeave={() => {
                        if (idx === activeIdxRef.current) setHoveredActive(false);
                      }}
                    >
                      <img
                        ref={(el) => {
                          camImgRefs.current[idx] = el;
                        }}
                        src={arImgUrl(cam.id, 1000)}
                        alt={`${cam.name} — ${cam.type} (${cam.year})`}
                        className="ar-cam-img"
                        draggable={false}
                        referrerPolicy="no-referrer"
                      />

                      {/* Viewfinder reticle on active camera hover */}
                      {isCurrent && (
                        <span className="ar-reticle" aria-hidden="true">
                          <span className="ar-ret-corner tl" />
                          <span className="ar-ret-corner tr" />
                          <span className="ar-ret-corner bl" />
                          <span className="ar-ret-corner br" />
                          <span className="ar-ret-center" />
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Left shade over ring, under copy */}
            <div className="ar-left-shade" aria-hidden="true" />

            {/* Left Copy Column */}
            <div className={`ar-copy-col phase-${copyPhase}`}>
              <div className="ar-copy-index">
                <span>{String(activeIdx + 1).padStart(2, '0')}</span>
                <span className="ar-index-track" aria-hidden="true">
                  <span
                    className="ar-index-fill"
                    style={{ transform: `scaleX(${progressFraction.toFixed(4)})` }}
                  />
                </span>
                <span>{String(AR_CAMERAS.length).padStart(2, '0')}</span>
              </div>

              <div className="ar-title-mask">
                <h1 className="ar-copy-title">{shownCam.name}</h1>
              </div>

              <p className="ar-copy-sub ar-copy-stagger" style={{ '--cs': 0 } as CSSProperties}>
                {shownCam.type.toUpperCase()} · {shownCam.year}
              </p>

              <p className="ar-copy-desc ar-copy-stagger" style={{ '--cs': 1 } as CSSProperties}>
                {shownCam.description}
              </p>

              <div className="ar-copy-chips ar-copy-stagger" style={{ '--cs': 2 } as CSSProperties}>
                {shownCam.chips.map((chip) => (
                  <span key={chip} className="ar-chip">
                    {chip}
                  </span>
                ))}
              </div>

              <div className="ar-copy-buy ar-copy-stagger" style={{ '--cs': 3 } as CSSProperties}>
                <span className="ar-copy-price">{formatEuro(shownCam.price)}</span>
                <button
                  type="button"
                  className="ar-view-btn"
                  onClick={() => setDrawerIdx(activeIdx)}
                >
                  VIEW &amp; BUY →
                </button>
              </div>
            </div>

            {/* Right-edge Dot Pager */}
            <nav className="ar-dots" aria-label="Select camera on lens ring">
              {AR_CAMERAS.map((cam, idx) => (
                <button
                  key={cam.key}
                  type="button"
                  className={`ar-dot${idx === activeIdx ? ' is-active' : ''}`}
                  aria-label={`Jump to ${cam.name}`}
                  aria-current={idx === activeIdx ? 'true' : undefined}
                  onClick={() => spinToCamera(idx)}
                />
              ))}
            </nav>

            {/* Bottom-center Interaction Hint */}
            <div
              className={`ar-ring-hint${hintDismissed ? ' is-hidden' : ''}`}
              aria-hidden={hintDismissed}
            >
              ⟷ SCROLL OR DRAG TO TURN THE RING
            </div>
          </div>
        </section>

        {/* 7.1 THE BENCH */}
        <ApertureBench
          scrollRootRef={scrollRootRef}
          reducedMotion={reducedMotion}
        />

        {/* 7.2 THE CATALOG */}
        <section
          id="ar-catalog"
          className="ar-section ar-catalog ar-reveal"
          aria-labelledby="ar-catalog-heading"
        >
          <p className="ar-label">THE CATALOG</p>
          <h2 id="ar-catalog-heading" className="ar-section-h2">
            EVERYTHING
            <br />
            ON THE SHELF
          </h2>

          <div className="ar-catalog-grid">
            {catalogColumns.map((col) => (
              <div key={col.title} className="ar-catalog-col">
                <h3 className="ar-catalog-col-title">{col.title}</h3>
                <div className="ar-catalog-list">
                  {col.cameras.map(({ cam, idx }) => (
                    <button
                      key={cam.key}
                      type="button"
                      className="ar-cat-row"
                      onClick={() => setDrawerIdx(idx)}
                    >
                      <span className="ar-cat-thumb">
                        <img
                          src={arImgUrl(cam.id, 240)}
                          alt={cam.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      </span>
                      <span className="ar-cat-info">
                        <span className="ar-cat-name">{cam.name}</span>
                        <span className="ar-cat-meta">
                          {cam.type} · {cam.year}
                        </span>
                      </span>
                      <span className="ar-cat-right">
                        <span className="ar-cat-price">
                          {formatEuro(cam.price)}
                        </span>
                        <span className="ar-cat-tag is-stock">In stock</span>
                      </span>
                    </button>
                  ))}

                  {col.extras.map((extra) => (
                    <button
                      key={extra.id}
                      type="button"
                      className="ar-cat-row is-extra"
                      onClick={() =>
                        showToast(
                          `${extra.name} — we'll email you when it's back on the shelf`
                        )
                      }
                    >
                      <span className="ar-cat-thumb is-empty" aria-hidden="true">
                        <span>AR</span>
                      </span>
                      <span className="ar-cat-info">
                        <span className="ar-cat-name">{extra.name}</span>
                        <span className="ar-cat-meta">{extra.meta}</span>
                      </span>
                      <span className="ar-cat-right">
                        <span className="ar-cat-price">
                          {formatEuro(extra.price)}
                        </span>
                        <span
                          className={`ar-cat-tag${
                            extra.status === 'In stock' ? ' is-stock' : ' is-amber'
                          }`}
                        >
                          {extra.status}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 7.3 FOOTER */}
        <footer className="ar-footer ar-reveal">
          <div className="ar-footer-wordmark" aria-hidden="true">
            APERTURE ROW
          </div>
          <div className="ar-footer-bar">
            <span>© 2026 APERTURE ROW · LICHTSTRASSE 12 · BERLIN</span>
            <div className="ar-footer-links">
              <a
                href="#home"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateHome();
                }}
              >
                HOME
              </a>
              <a
                href="#ideal-books"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateBooks();
                }}
              >
                IDEAL BOOKS
              </a>
              <a
                href="#fav-song"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateFavSong();
                }}
              >
                FAV SONG
              </a>
              <a
                href="#ar-bench"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection('ar-bench');
                }}
              >
                THE BENCH
              </a>
              <a
                href="#ar-catalog"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection('ar-catalog');
                }}
              >
                CATALOG
              </a>
            </div>
          </div>
        </footer>
      </div>

      {/* Cursor-following active camera pill */}
      <div
        ref={cursorPillRef}
        className={`ar-cursor-pill${hoveredActive && drawerIdx === null ? ' is-visible' : ''}`}
        aria-hidden="true"
      >
        <span className="ar-rec-dot" />
        VIEW DETAILS
      </div>

      {/* Right-Side Detail Drawer */}
      <ApertureDrawer
        camera={drawerIdx !== null ? AR_CAMERAS[drawerIdx] : null}
        cameraIndex={drawerIdx ?? 0}
        totalCameras={AR_CAMERAS.length}
        onClose={() => setDrawerIdx(null)}
        onAddToCart={handleAddToCart}
        onOpenLightbox={(photoKey, cameraName) =>
          setLightbox({ photoKey, cameraName })
        }
      />

      {/* Film Print Lightbox */}
      {lightbox && (
        <div
          className="ar-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Sample photograph shot on ${lightbox.cameraName}`}
          onClick={() => setLightbox(null)}
        >
          <div
            className="ar-lightbox-print"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="ar-lightbox-close"
              aria-label="Close sample photograph"
              onClick={() => setLightbox(null)}
            >
              ✕
            </button>
            <img
              src={arImgUrl(AR_PHOTO_IDS[lightbox.photoKey], 1200)}
              alt={AR_PHOTO_META[lightbox.photoKey].alt}
              referrerPolicy="no-referrer"
            />
            <div className="ar-lightbox-caption">
              <span>SHOT ON {lightbox.cameraName.toUpperCase()}</span>
              <span className="ar-lightbox-edge">
                ▸ {AR_PHOTO_META[lightbox.photoKey].frameCode}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* White Camera Flash Overlay */}
      <div
        className={`ar-flash${flashActive ? ' is-flashing' : ''}`}
        aria-hidden="true"
      />

      {/* Flying Camera Thumbnail Arc to Cart Badge */}
      {flyItem && (
        <img
          key={flyItem.id}
          src={flyItem.src}
          alt=""
          aria-hidden="true"
          className="ar-fly-img"
          referrerPolicy="no-referrer"
          style={
            {
              '--fx0': `${flyItem.startX}px`,
              '--fy0': `${flyItem.startY}px`,
              '--fx1': `${flyItem.endX}px`,
              '--fy1': `${flyItem.endY}px`,
            } as CSSProperties
          }
        />
      )}

      {/* Bottom White Toast */}
      {toast && (
        <div key={toast.id} className="ar-toast" role="status" aria-live="polite">
          {toast.thumbUrl && (
            <img
              src={toast.thumbUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
            />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
