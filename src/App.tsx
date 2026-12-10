import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  FRAME_H,
  FRAME_W,
  LAYER_A_URL,
  LAYER_B_URL,
  MODEL_ALT_TEXT,
  NAV_ITEMS,
  PARALLAX_DEPTHS,
} from './utils/constants';
import { getContourDataUri } from './utils/contour';
import { getKitPieceById, hitTestKitPiece } from './utils/hitTest';
import {
  computeLayout,
  frameToViewport,
  stepParallax,
  viewportToFrame,
  type LayoutMetrics,
} from './utils/layout';
import { UnmaskTrailRenderer } from './utils/webglTrail';
import { Loader } from './components/Loader';
import { Wordmark } from './components/Wordmark';
import { SpecOverlay, type ActiveSpec } from './components/SpecOverlay';
import { RecordWallPage } from './components/RecordWallPage';
import { AperturePage } from './components/AperturePage';
import { FolioRoomPage } from './components/FolioRoomPage';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function getReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const page = params.get('page');
  return (
    params.get('autostart') === '1' ||
    page === 'books' ||
    page === 'idealbooks' ||
    page === 'folio' ||
    page === 'recordwall' ||
    page === 'favcam' ||
    page === 'favsong' ||
    page === 'folioroom'
  );
}

function getInitialPage(): 0 | 1 | 2 | 3 {
  if (typeof window === 'undefined') return 0;
  const params = new URLSearchParams(window.location.search);
  const page = params.get('page');
  if (
    page === 'books' ||
    page === 'idealbooks' ||
    page === 'folioroom' ||
    page === 'folio' ||
    window.location.hash === '#ideal-books' ||
    window.location.hash === '#folio-room' ||
    window.location.hash === '#folio'
  ) {
    return 3;
  }
  if (page === 'favcam' || window.location.hash === '#fav-cam') {
    return 2;
  }
  if (
    page === 'favsong' ||
    page === 'recordwall' ||
    window.location.hash === '#fav-song' ||
    window.location.hash === '#record-wall'
  ) {
    return 1;
  }
  return 0;
}

export default function App() {
  const contourUri = useMemo(() => getContourDataUri(), []);

  const [activePage, setActivePage] = useState<0 | 1 | 2 | 3>(getInitialPage);
  const [reducedMotion, setReducedMotion] = useState<boolean>(getReducedMotion);
  const [viewport, setViewport] = useState<{ vw: number; vh: number }>(() => ({
    vw: typeof window !== 'undefined' ? window.innerWidth : FRAME_W,
    vh: typeof window !== 'undefined' ? window.innerHeight : FRAME_H,
  }));
  const [layout, setLayout] = useState<LayoutMetrics>(() =>
    computeLayout(
      typeof window !== 'undefined' ? window.innerWidth : FRAME_W,
      typeof window !== 'undefined' ? window.innerHeight : FRAME_H
    )
  );

  // Opening sequence states
  const skipIntro = reducedMotion || getAutostart();
  const [loaderVisible, setLoaderVisible] = useState<boolean>(!skipIntro);
  const [barPhase, setBarPhase] = useState<0 | 1 | 2>(0);
  const [wiping, setWiping] = useState<boolean>(false);
  const [showSlices, setShowSlices] = useState<boolean>(!skipIntro);
  const [revealMask, setRevealMask] = useState<number>(skipIntro ? 0x3ff : 0);
  const [glReady, setGlReady] = useState<boolean>(false);
  const [stageReady, setStageReady] = useState<boolean>(skipIntro);

  // Interaction states
  const [activeSpec, setActiveSpec] = useState<ActiveSpec | null>(null);

  // Refs for DOM elements & zero-rerender loops
  const stageRef = useRef<HTMLDivElement | null>(null);
  const texRef = useRef<HTMLDivElement | null>(null);
  const chevTRRef = useRef<HTMLDivElement | null>(null);
  const chevLRef = useRef<HTMLDivElement | null>(null);
  const wmRef = useRef<HTMLDivElement | null>(null);
  const g1Ref = useRef<HTMLDivElement | null>(null);
  const g2Ref = useRef<HTMLDivElement | null>(null);
  const decoRef = useRef<SVGSVGElement | null>(null);
  const tagsRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  const hintRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const rendererRef = useRef<UnmaskTrailRenderer | null>(null);
  const layoutRef = useRef<LayoutMetrics>(layout);
  layoutRef.current = layout;

  const reducedMotionRef = useRef<boolean>(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  const activePageRef = useRef<0 | 1 | 2 | 3>(activePage);
  activePageRef.current = activePage;

  const lastScrollNavRef = useRef<number>(0);
  const touchSwipeRef = useRef<{ y: number; active: boolean }>({ y: 0, active: false });

  // Parallax loop state (mutated inside rAF, no React state churn)
  const parallaxRef = useRef({
    cx: 0,
    cy: 0,
    tx: 0,
    ty: 0,
    rafId: null as number | null,
    lastTs: 0,
  });

  // Pointer gesture tracking for touch/click disambiguation
  const pointerStateRef = useRef({
    down: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    moved: false,
  });

  // Track prefers-reduced-motion changes
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Recompute layout on viewport resize or card/hint height changes
  const recomputeLayout = useCallback(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardH = cardRef.current ? cardRef.current.getBoundingClientRect().height : 110;
    const hintH = hintRef.current ? hintRef.current.getBoundingClientRect().height : 64;
    const next = computeLayout(vw, vh, cardH, hintH);

    setViewport({ vw, vh });
    setLayout(next);

    const root = document.documentElement;
    root.style.setProperty('--s', String(next.s));
    root.style.setProperty('--fx', `${next.fx}px`);
    root.style.setProperty('--fy', `${next.fy}px`);
    root.style.setProperty('--k', String(next.k));
    root.style.setProperty('--colw', `${next.colw}px`);
    root.style.setProperty('--clx', `${next.clx}px`);
    root.style.setProperty('--crx', `${next.crx}px`);
    root.style.setProperty('--tagx', `${next.tagx}px`);
    root.style.setProperty('--wm-size', `${next.wmFont}px`);
    root.style.setProperty('--wm-left', `${next.wmLeft}px`);
    root.style.setProperty('--wm-top', `${next.wmTop}px`);
    root.style.setProperty('--card-h', `${Math.round(cardH)}px`);
    const hintTop = 64 + cardH + 10;
    const hudClipY =
      next.tier === 'P' ? Math.max(0, (hintTop - next.fy) / next.s) : 0;
    root.style.setProperty('--hud-clip-y', `${hudClipY.toFixed(1)}px`);

    rendererRef.current?.resize(next.s);
  }, []);

  useEffect(() => {
    recomputeLayout();
    const raf = requestAnimationFrame(recomputeLayout);
    const onResize = () => recomputeLayout();
    window.addEventListener('resize', onResize);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => recomputeLayout());
      if (cardRef.current) ro.observe(cardRef.current);
      if (hintRef.current) ro.observe(hintRef.current);
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
    };
  }, [recomputeLayout]);

  // Apply parallax transforms directly to DOM nodes
  const applyParallax = useCallback((cx: number, cy: number) => {
    const k = layoutRef.current.k;
    const setTranslate = (el: HTMLElement | SVGElement | null, depth: number) => {
      if (!el) return;
      const x = -cx * depth;
      const y = -cy * depth * 0.7;
      el.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
    };

    setTranslate(chevTRRef.current, PARALLAX_DEPTHS.chevrons);
    setTranslate(chevLRef.current, PARALLAX_DEPTHS.chevrons);
    setTranslate(tagsRef.current, PARALLAX_DEPTHS.tags);
    setTranslate(decoRef.current, PARALLAX_DEPTHS.deco);
    setTranslate(wmRef.current, PARALLAX_DEPTHS.wordmark);
    setTranslate(g1Ref.current, PARALLAX_DEPTHS.glass);
    setTranslate(g2Ref.current, PARALLAX_DEPTHS.glass);
    setTranslate(texRef.current, PARALLAX_DEPTHS.texture * k);
    setTranslate(cardRef.current, PARALLAX_DEPTHS.hud * k);
    setTranslate(hintRef.current, PARALLAX_DEPTHS.hud * k);
  }, []);

  const ensureParallaxLoop = useCallback(() => {
    const p = parallaxRef.current;
    if (p.rafId !== null || reducedMotionRef.current) return;
    p.lastTs = performance.now();

    const step = (now: number) => {
      p.rafId = null;
      if (reducedMotionRef.current) {
        p.cx = 0;
        p.cy = 0;
        applyParallax(0, 0);
        return;
      }

      const dt = Math.min(80, Math.max(1, now - p.lastTs));
      p.lastTs = now;

      p.cx = stepParallax(p.cx, p.tx, dt);
      p.cy = stepParallax(p.cy, p.ty, dt);

      const done =
        Math.abs(p.cx - p.tx) < 0.0008 && Math.abs(p.cy - p.ty) < 0.0008;
      if (done) {
        p.cx = p.tx;
        p.cy = p.ty;
        applyParallax(p.cx, p.cy);
        return;
      }

      applyParallax(p.cx, p.cy);
      p.rafId = requestAnimationFrame(step);
    };

    p.rafId = requestAnimationFrame(step);
  }, [applyParallax]);

  useEffect(() => {
    if (reducedMotion) {
      const p = parallaxRef.current;
      p.tx = 0;
      p.ty = 0;
      p.cx = 0;
      p.cy = 0;
      applyParallax(0, 0);
      if (rendererRef.current) {
        rendererRef.current.dispose();
        rendererRef.current = null;
        setGlReady(false);
      }
    }
  }, [reducedMotion, applyParallax]);

  // Opening sequence + asset preloading + WebGL setup
  useEffect(() => {
    let cancelled = false;
    const timers: number[] = [];
    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!cancelled) fn();
      }, ms);
      timers.push(id);
    };

    const htmlEl = document.documentElement;
    const autostart = getAutostart();
    const isReduced = getReducedMotion();

    const finishImmediately = () => {
      htmlEl.classList.add('done');
      htmlEl.classList.add('wm-solid');
      setLoaderVisible(false);
      setShowSlices(false);
      setRevealMask(0x3ff);
      setStageReady(true);
    };

    if (isReduced || autostart) {
      finishImmediately();
    } else {
      // Trigger phase 1 of red loading bar on next frame
      requestAnimationFrame(() => {
        if (!cancelled) setBarPhase(1);
      });
    }

    // 5s failsafe forces .done and removes loader if loading stalls
    const failsafeId = window.setTimeout(() => {
      if (!cancelled) {
        finishImmediately();
      }
    }, 5000);
    timers.push(failsafeId);

    const minDelay = isReduced || autostart ? Promise.resolve() : new Promise<void>((r) => setTimeout(r, 420));
    const fontsReady =
      typeof document !== 'undefined' && document.fonts
        ? Promise.race([
            document.fonts.ready,
            new Promise((r) => setTimeout(r, 2500)),
          ])
        : Promise.resolve();

    const imgsPromise = Promise.all([
      loadImage(LAYER_A_URL),
      loadImage(LAYER_B_URL),
    ]);

    Promise.all([imgsPromise, fontsReady, minDelay])
      .then(([[imgA, imgB]]) => {
        if (cancelled) return;

        // Build WebGL renderer unless reduced motion
        if (!getReducedMotion() && canvasRef.current) {
          try {
            const renderer = new UnmaskTrailRenderer(canvasRef.current, imgA, imgB);
            renderer.resize(layoutRef.current.s);
            rendererRef.current = renderer;
            setGlReady(true);
          } catch {
            // Fallback to masked <img> silently if WebGL is unavailable
            setGlReady(false);
          }
        }

        if (isReduced || autostart) {
          finishImmediately();
          return;
        }

        // Complete loading bar 0.8 -> 1 in 90ms
        setBarPhase(2);

        // T = ready + 90ms: slice-glitch wipe begins
        schedule(() => {
          setWiping(true);

          // T + 60ms: 6 wordmark slices enter
          schedule(() => {
            htmlEl.classList.add('anim-wm-slices');
          }, 60);

          // T + 120ms: model fades in from brightness(1.9) contrast(.6)
          schedule(() => {
            htmlEl.classList.add('anim-model');
          }, 120);

          // T + 180ms: left chevron slides in
          schedule(() => {
            htmlEl.classList.add('anim-chev-l');
          }, 180);

          // T + 240ms: right chevron slides in
          schedule(() => {
            htmlEl.classList.add('anim-chev-r');
          }, 240);

          // T + 360 + i*55ms: HUD settles in exact order:
          // 0:logo, 1:nav, 2:deco, 3:g1, 4:g2, 5:tag1, 6:tag2, 7:brackets, 8:card, 9:hint
          for (let i = 0; i < 10; i++) {
            schedule(() => {
              setRevealMask((prev) => prev | (1 << i));
            }, 360 + i * 55);
          }

          // T + 440ms: solid wordmark appears
          schedule(() => {
            htmlEl.classList.add('wm-solid');
          }, 440);

          // T + 520ms: slices removed
          schedule(() => {
            setShowSlices(false);
          }, 520);

          // T + 700ms: loader removed
          schedule(() => {
            setLoaderVisible(false);
            setStageReady(true);
          }, 700);

          // Finalize .done after HUD finishes settling
          schedule(() => {
            htmlEl.classList.add('done');
          }, 1450);
        }, 90);
      })
      .catch(() => {
        if (!cancelled) {
          finishImmediately();
        }
      });

    return () => {
      cancelled = true;
      timers.forEach((id) => clearTimeout(id));
      if (parallaxRef.current.rafId !== null) {
        cancelAnimationFrame(parallaxRef.current.rafId);
        parallaxRef.current.rafId = null;
      }
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Smooth scroll / swipe / keyboard / menu navigation between pages
  const goToPage = useCallback((next: 0 | 1 | 2 | 3, immediate = false) => {
    const now = performance.now();
    if (next === activePageRef.current) return;
    if (!immediate && now - lastScrollNavRef.current < 650) return;
    lastScrollNavRef.current = now;
    setActiveSpec(null);
    setActivePage(next);
  }, []);

  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (loaderVisible || activePageRef.current !== 0) return;
      if (e.deltaY > 18) {
        e.preventDefault();
        goToPage(1);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && activePageRef.current === 0) {
        setActiveSpec(null);
        return;
      }
      if (loaderVisible || activePageRef.current >= 2) return;
      if ((e.key === 'ArrowDown' || e.key === 'PageDown') && activePageRef.current === 0) {
        e.preventDefault();
        goToPage(1);
      } else if (e.key === 'PageUp' && activePageRef.current === 1) {
        e.preventDefault();
        goToPage(0);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (activePageRef.current !== 0 || e.touches.length !== 1) return;
      touchSwipeRef.current = { y: e.touches[0].clientY, active: true };
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!touchSwipeRef.current.active || loaderVisible || activePageRef.current !== 0) return;
      touchSwipeRef.current.active = false;
      const endY = e.changedTouches[0]?.clientY;
      if (typeof endY !== 'number') return;
      const deltaY = touchSwipeRef.current.y - endY;
      if (deltaY > 60 && activePageRef.current === 0) {
        goToPage(1);
      }
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [goToPage, loaderVisible]);

  const updateParallaxTarget = useCallback(
    (clientX: number, clientY: number) => {
      if (reducedMotionRef.current) return;
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const tx = Math.max(-1, Math.min(1, (clientX / vw) * 2 - 1));
      const ty = Math.max(-1, Math.min(1, (clientY / vh) * 2 - 1));
      parallaxRef.current.tx = tx;
      parallaxRef.current.ty = ty;
      ensureParallaxLoop();
    },
    [ensureParallaxLoop]
  );

  const resetParallaxTarget = useCallback(() => {
    parallaxRef.current.tx = 0;
    parallaxRef.current.ty = 0;
    ensureParallaxLoop();
  }, [ensureParallaxLoop]);

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const isMouse = e.pointerType === 'mouse';
      const isPressed = pointerStateRef.current.down;

      if (isMouse || isPressed) {
        updateParallaxTarget(e.clientX, e.clientY);
      }

      if (isPressed) {
        const dist = Math.hypot(
          e.clientX - pointerStateRef.current.startX,
          e.clientY - pointerStateRef.current.startY
        );
        if (dist > 8) {
          pointerStateRef.current.moved = true;
        }
      }

      const framePt = viewportToFrame(e.clientX, e.clientY, layoutRef.current);

      // Stamp WebGL unmask trail (mouse always; touch/pen while pressed)
      if (!reducedMotionRef.current && (isMouse || isPressed)) {
        rendererRef.current?.stampAtFrame(framePt.x, framePt.y);
      }
    },
    [updateParallaxTarget]
  );

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('#spec, .hud-nav, .hud-logo, .kit-tag')) {
        return;
      }

      pointerStateRef.current = {
        down: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
      };

      if (e.pointerType !== 'mouse') {
        rendererRef.current?.resetStroke();
        updateParallaxTarget(e.clientX, e.clientY);
        if (!reducedMotionRef.current) {
          const framePt = viewportToFrame(e.clientX, e.clientY, layoutRef.current);
          rendererRef.current?.stampAtFrame(framePt.x, framePt.y);
        }
      }
    },
    [updateParallaxTarget]
  );

  const handlePointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const ps = pointerStateRef.current;
      const wasClick = ps.down && !ps.moved;
      ps.down = false;
      ps.pointerId = -1;

      if (e.pointerType !== 'mouse') {
        rendererRef.current?.resetStroke();
        resetParallaxTarget();
      }

      if (!wasClick) return;

      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('#spec, .hud-nav, .hud-logo, .kit-tag')) {
        return;
      }

      const framePt = viewportToFrame(e.clientX, e.clientY, layoutRef.current);
      const hit = hitTestKitPiece(framePt.x, framePt.y);
      if (hit) {
        setActiveSpec({
          id: hit.id,
          title: hit.name,
          specs: hit.specs,
          clickX: e.clientX,
          clickY: e.clientY,
        });
      } else {
        setActiveSpec(null);
      }
    },
    [resetParallaxTarget]
  );

  const handlePointerLeave = useCallback(() => {
    pointerStateRef.current.down = false;
    rendererRef.current?.resetStroke();
    resetParallaxTarget();
  }, [resetParallaxTarget]);

  const handlePointerCancel = useCallback(() => {
    pointerStateRef.current.down = false;
    rendererRef.current?.resetStroke();
    resetParallaxTarget();
  }, [resetParallaxTarget]);

  const openKitSpecFromTag = useCallback(
    (pieceId: 'hood' | 'shell', e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const piece = getKitPieceById(pieceId);
      const rect = e.currentTarget.getBoundingClientRect();
      setActiveSpec({
        id: piece.id,
        title: piece.name,
        specs: piece.specs,
        clickX: rect.right,
        clickY: rect.top + rect.height / 2,
      });
    },
    []
  );

  const handleNavClick = useCallback(
    (item: (typeof NAV_ITEMS)[number], e: React.MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault();
      e.stopPropagation();

      if (item.action === 'page-home') {
        setActiveSpec(null);
        goToPage(0, true);
        return;
      }

      if (item.action === 'page-books') {
        setActiveSpec(null);
        goToPage(3, true);
        return;
      }

      if (item.action === 'page-favcam') {
        setActiveSpec(null);
        goToPage(2, true);
        return;
      }

      if (item.action === 'page-favsong') {
        setActiveSpec(null);
        goToPage(1, true);
        return;
      }

      const rect = e.currentTarget.getBoundingClientRect();
      setActiveSpec((prev) =>
        prev?.id === `nav-${item.id}`
          ? null
          : {
              id: `nav-${item.id}`,
              title: item.title,
              specs: item.specs,
              clickX: rect.left + rect.width / 2,
              clickY: rect.bottom + 96,
            }
      );
    },
    [goToPage]
  );

  const isRevealed = (idx: number) => (revealMask & (1 << idx)) !== 0;

  // Exposed interactive focus button for keyboard accessibility on kit pieces
  const openPieceByKeyboard = useCallback((pieceId: 'visor' | 'mask' | 'hood' | 'sling' | 'shell') => {
    const piece = getKitPieceById(pieceId);
    const vp = frameToViewport(piece.anchorFrame.x, piece.anchorFrame.y, layoutRef.current);
    setActiveSpec({
      id: piece.id,
      title: piece.name,
      specs: piece.specs,
      clickX: vp.x,
      clickY: vp.y,
    });
  }, []);

  const stageClasses = [
    `tier-${layout.tier}`,
    layout.hideTags ? 'hide-tags' : '',
    layout.wrapHint ? 'wrap-hint' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className="page-deck"
      data-page={
        activePage === 0
          ? 'mons'
          : activePage === 1
            ? 'favsong'
            : activePage === 2
              ? 'favcam'
              : 'idealbooks'
      }
    >
      <div
        className={`page-slide page-slide-mons${activePage !== 0 ? ' is-above' : ''}`}
      >
        <main
          id="stage"
          ref={stageRef}
          className={stageClasses}
          aria-label="MONS rain shell hero"
          aria-hidden={activePage !== 0}
          data-state={stageReady ? 'ready' : 'loading'}
          data-gl={glReady ? 'true' : 'false'}
          data-tier={layout.tier}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          onPointerCancel={handlePointerCancel}
        >
      {/* 5.1 Contour texture */}
      <div
        ref={texRef}
        className="tex"
        style={{ backgroundImage: `url("${contourUri}")` }}
        aria-hidden="true"
      />

      {/* 1440x900 Design Frame */}
      <div id="frame">
        {/* 5.2 Chevrons (behind wordmark) */}
        <div id="chevTR-clip" className="chev-wrap" aria-hidden="true">
          <div id="chevTR-wrap" className="chev-wrap">
            <div ref={chevTRRef} className="chev-wrap">
              <div className="chev-wrap chev-slide chev-slide-r">
                <svg id="chevTR" className="chev-svg" viewBox="0 0 1440 900">
                  <polygon points="560,-400 723,-400 1515,195 1352,195" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        <div id="chevL-wrap" className="chev-wrap" aria-hidden="true">
          <div ref={chevLRef} className="chev-wrap">
            <div className="chev-wrap chev-slide chev-slide-l">
              <svg id="chevL" className="chev-svg" viewBox="0 0 1440 900">
                <polygon points="-54,462 101,462 281,642 281,660 -60,926 -60,792 134,636" />
              </svg>
            </div>
          </div>
        </div>

        {/* 5.3 Wordmark + Frosted Glass Panels */}
        <Wordmark
          wmRef={wmRef}
          g1Ref={g1Ref}
          g2Ref={g2Ref}
          showSlices={showSlices}
          g1Revealed={isRevealed(3)}
          g2Revealed={isRevealed(4)}
        />

        {/* 5.4 Model (masked img fallback + WebGL unmask canvas) */}
        <div id="model" className={glReady ? 'gl' : undefined}>
          <img
            src={LAYER_A_URL}
            crossOrigin="anonymous"
            alt={MODEL_ALT_TEXT}
            draggable={false}
          />
          <canvas
            ref={canvasRef}
            data-testid="unmask-canvas"
            aria-hidden="true"
          />
        </div>

        {/* 5.5 Decorative SVG (leader lines, hairline, 3 crosshairs) */}
        <svg
          id="deco"
          ref={decoRef}
          className={`rv${isRevealed(2) ? ' rv-in' : ''}`}
          style={{ '--rvy': '8px' } as CSSProperties}
          viewBox="0 0 1440 900"
          fill="none"
          stroke="#4D4A4E"
          strokeWidth="1"
          aria-hidden="true"
        >
          <g className="leader-group" strokeOpacity="0.75">
            <path d="M403 411 H447 L527 448" vectorEffect="non-scaling-stroke" />
            <path d="M430 465 H462 L498 486" vectorEffect="non-scaling-stroke" />
          </g>
          <line
            x1="282"
            y1="626"
            x2="462"
            y2="497"
            strokeOpacity="0.55"
            vectorEffect="non-scaling-stroke"
          />
          {[
            [265, 83],
            [980, 433],
            [1188, 578],
          ].map(([cx, cy]) => (
            <g key={`${cx}-${cy}`} strokeWidth="1.2" strokeOpacity="0.8">
              <circle cx={cx} cy={cy} r="7" vectorEffect="non-scaling-stroke" />
              <line
                x1={cx - 13}
                y1={cy}
                x2={cx + 13}
                y2={cy}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={cx}
                y1={cy - 13}
                x2={cx}
                y2={cy + 13}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ))}
        </svg>

        {/* 5.6 Kit tags + L-shaped corner brackets */}
        <div id="tags" ref={tagsRef}>
          <div className="tags-shift">
            <button
              type="button"
              className={`kit-tag kit-tag-1 rv${isRevealed(5) ? ' rv-in' : ''}`}
              style={{ '--rvy': '8px' } as CSSProperties}
              aria-label="Inspect TRK 01 Storm Hood specifications"
              onClick={(e) => openKitSpecFromTag('hood', e)}
            >
              TRK 01 / HOOD
            </button>

            <button
              type="button"
              className={`kit-tag kit-tag-2 rv${isRevealed(6) ? ' rv-in' : ''}`}
              style={{ '--rvy': '8px' } as CSSProperties}
              aria-label="Inspect TRK 02 Shell and Sling specifications"
              onClick={(e) => openKitSpecFromTag('shell', e)}
            >
              TRK 02 / SHELL + SLING
            </button>

            <div
              className={`tag-brackets rv${isRevealed(7) ? ' rv-in' : ''}`}
              style={{ '--rvy': '8px' } as CSSProperties}
              aria-hidden="true"
            >
              <span className="bracket bracket-tl" style={{ left: 281, top: 393 }} />
              <span className="bracket bracket-br" style={{ left: 396, top: 419 }} />
              <span className="bracket bracket-tl" style={{ left: 255, top: 447 }} />
              <span className="bracket bracket-br" style={{ left: 423, top: 473 }} />
            </div>
          </div>
        </div>
      </div>

      {/* 5.7 Viewport HUD: Logo & Nav */}
      <header>
        <a
          href="./"
          className={`hud-logo rv${isRevealed(0) ? ' rv-in' : ''}`}
          style={{ '--rvy': '8px' } as CSSProperties}
          aria-label="MONS home"
          onClick={(e) => {
            e.preventDefault();
            setActiveSpec(null);
          }}
        >
          <span className="logo-bar" aria-hidden="true" />
          <span className="logo-bar" aria-hidden="true" />
          <span className="logo-bar" aria-hidden="true" />
        </a>

        <nav
          className={`hud-nav rv rv-fade-only${isRevealed(1) ? ' rv-in' : ''}`}
          aria-label="Primary navigation"
        >
          {NAV_ITEMS.map((item) => {
            const isCurrent =
              (item.id === 'home' && activePage === 0) ||
              (item.id === 'ideal-books' && activePage === 3) ||
              (item.id === 'fav-cam' && activePage === 2) ||
              (item.id === 'fav-song' && activePage === 1);
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                className={isCurrent ? 'is-active' : undefined}
                aria-current={isCurrent ? 'page' : undefined}
                onClick={(e) => handleNavClick(item, e)}
              >
                {item.label}
              </a>
            );
          })}
        </nav>
      </header>

      {/* Keyboard-accessible hidden skip controls for all 5 kit hotspots */}
      <div className="sr-only" role="region" aria-label="Inspectable kit pieces">
        <button type="button" onClick={() => openPieceByKeyboard('visor')}>
          Inspect Rain Visor
        </button>
        <button type="button" onClick={() => openPieceByKeyboard('mask')}>
          Inspect Filter Mask
        </button>
        <button type="button" onClick={() => openPieceByKeyboard('hood')}>
          Inspect Storm Hood
        </button>
        <button type="button" onClick={() => openPieceByKeyboard('sling')}>
          Inspect Dry Sling
        </button>
        <button type="button" onClick={() => openPieceByKeyboard('shell')}>
          Inspect Taped Shell
        </button>
      </div>

      {/* 5.8 Copy card (bottom-right on L, top-left col on S, top on P) */}
      <section
        ref={cardRef}
        className={`card rv${isRevealed(8) ? ' rv-in' : ''}`}
        style={{ '--rvy': '14px' } as CSSProperties}
        aria-label="Product overview"
      >
        {/* Crisp 1px white border including 14px chamfers */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            border: '1px solid rgba(255, 255, 255, 0.85)',
            pointerEvents: 'none',
          }}
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 15 15"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 15,
            height: 15,
            pointerEvents: 'none',
          }}
        >
          <line x1="0" y1="14.5" x2="14.5" y2="0" stroke="rgba(255,255,255,0.9)" strokeWidth="1.4" />
        </svg>
        <svg
          aria-hidden="true"
          viewBox="0 0 15 15"
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: 15,
            height: 15,
            pointerEvents: 'none',
          }}
        >
          <line x1="0.5" y1="15" x2="15" y2="0.5" stroke="rgba(255,255,255,0.9)" strokeWidth="1.4" />
        </svg>

        <svg
          className="card-cross"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#4D4A4E"
          strokeWidth="1.15"
          strokeOpacity="0.75"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="5.5" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <line x1="12" y1="2" x2="12" y2="22" />
        </svg>

        <p className="card-eyebrow">Monsoon Commuter</p>
        <h1 className="card-headline">
          Built for the downpour.
          <br />
          Worn every day.
        </h1>
      </section>

      {/* 5.9 Hint panel (bottom-left on L/S, stacked under card on P) */}
      <div
        ref={hintRef}
        className={`hint rv${isRevealed(9) ? ' rv-in' : ''}`}
        style={{ '--rvy': '14px' } as CSSProperties}
      >
        <span className="hint-hatch" aria-hidden="true" />
        <div className="hint-line">Hover to unmask / click a piece to view</div>
        <div className="hint-line">
          <button
            type="button"
            className="hint-scroll-btn"
            aria-label="Scroll to Record Wall page"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              goToPage(1);
            }}
          >
            Scroll ↓
          </button>
        </div>
      </div>

      {/* 5.10 Spec card */}
      <SpecOverlay
        activeSpec={activeSpec}
        viewport={viewport}
        onCloseSpec={() => setActiveSpec(null)}
      />
        </main>
      </div>

      {/* Page 2: Record Wall living-room vinyl shelf (Fav Song) */}
      <div
        className={`page-slide page-slide-folio${
          activePage === 0 ? ' is-below' : activePage > 1 ? ' is-above' : ''
        }`}
      >
        <RecordWallPage
          active={activePage === 1}
          reducedMotion={reducedMotion}
          onNavigateHome={() => goToPage(0, true)}
          onNavigateBooks={() => goToPage(3, true)}
          onNavigateFavCam={() => goToPage(2, true)}
        />
      </div>

      {/* Page 3: APERTURE ROW vintage camera shop (Fav Cam) */}
      <div
        className={`page-slide page-slide-favcam${
          activePage < 2 ? ' is-below' : activePage > 2 ? ' is-above' : ''
        }`}
      >
        <AperturePage
          active={activePage === 2}
          reducedMotion={reducedMotion}
          onNavigateHome={() => goToPage(0, true)}
          onNavigateBooks={() => goToPage(3, true)}
          onNavigateFavSong={() => goToPage(1, true)}
        />
      </div>

      {/* Page 4: FOLIO ROOM 3D book-orbit hero (Ideal Books) */}
      <div
        className={`page-slide page-slide-favsong${activePage !== 3 ? ' is-below' : ''}`}
      >
        <FolioRoomPage
          active={activePage === 3}
          reducedMotion={reducedMotion}
          onNavigateHome={() => goToPage(0, true)}
          onNavigateFavCam={() => goToPage(2, true)}
          onNavigateFavSong={() => goToPage(1, true)}
        />
      </div>

      {/* 7. Opening sequence loader */}
      <Loader visible={loaderVisible} barPhase={barPhase} wiping={wiping} />
    </div>
  );
}
