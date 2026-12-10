import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  FR_BOOKS,
  FR_CATEGORIES,
  FR_THROW_TOASTS,
  frBookImgUrl,
  type FolioCategory,
  type FolioRoomBook,
} from '../utils/folioRoomData';
import {
  bookMatchesFilter,
  buildSuperellipseLut,
  computeBookDimensions,
  computeFocusTarget,
  computeGridTarget,
  normalizeText,
  sampleSuperellipseByArc,
  stepBookSprings,
  type ArcSample,
  type BookSpringState,
  type BookSpringVec,
  type FolioRoomDimensions,
} from '../utils/folioRoomMath';

interface FolioRoomPageProps {
  active: boolean;
  reducedMotion: boolean;
  onNavigateHome: () => void;
  onNavigateFavCam: () => void;
  onNavigateFavSong: () => void;
}

interface FlyCloneState {
  id: number;
  src: string;
  coverColor: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

interface ToastState {
  id: number;
  text: string;
}

function makeInitialSpring(cx: number, cy: number): BookSpringState {
  return {
    p: { x: cx, y: cy, z: -40, rx: 0, ry: 0, rz: 0, s: 0.15, o: 0, open: 0 },
    v: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 0, o: 0, open: 0 },
  };
}

function highlightMatch(text: string, query: string): ReactNode {
  const cleanQ = normalizeText(query.trim());
  if (!cleanQ) return text;
  const normText = normalizeText(text);
  const idx = normText.indexOf(cleanQ);
  if (idx === -1) return text;
  const end = idx + cleanQ.length;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="fr-mark">{text.slice(idx, end)}</mark>
      {text.slice(end)}
    </>
  );
}

export function FolioRoomPage({
  active,
  reducedMotion,
  onNavigateHome,
  onNavigateFavCam,
  onNavigateFavSong,
}: FolioRoomPageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bookRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const shadowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const shelfBtnRef = useRef<HTMLButtonElement | null>(null);
  const shelfWrapRef = useRef<HTMLDivElement | null>(null);

  // UI React states (kept strictly outside the 60fps rAF loop)
  const [mode, setMode] = useState<'orbit' | 'grid'>('orbit');
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchHiIdx, setSearchHiIdx] = useState(0);
  const [activeCategory, setActiveCategory] = useState<FolioCategory | null>(null);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [focusCoverOpen, setFocusCoverOpen] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [shelfIds, setShelfIds] = useState<string[]>([]);
  const [shelfOpen, setShelfOpen] = useState(false);
  const [shelfBumping, setShelfBumping] = useState(false);
  const [flyClone, setFlyClone] = useState<FlyCloneState | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [introEntered, setIntroEntered] = useState(false);

  // Mini inline 3D book flip state
  const [miniFlip, setMiniFlip] = useState(false);
  const [miniFrontIdx, setMiniFrontIdx] = useState(1);
  const [miniBackIdx, setMiniBackIdx] = useState(5);

  // Dimensions state for CSS variables (--w, --h, --d)
  const [dims, setDims] = useState<FolioRoomDimensions>(() =>
    computeBookDimensions(
      typeof window !== 'undefined' ? window.innerWidth : 1440,
      typeof window !== 'undefined' ? window.innerHeight : 900
    )
  );

  // Order permutation for shuffle via mini book click
  const orderRef = useRef<number[]>(FR_BOOKS.map((_, i) => i));

  // Active books based on search & category
  const activeMask = useMemo(
    () => FR_BOOKS.map((b) => bookMatchesFilter(b, query, activeCategory)),
    [query, activeCategory]
  );

  const searchResults = useMemo(() => {
    const q = query.trim();
    if (!q) return [] as FolioRoomBook[];
    return FR_BOOKS.filter((b) => bookMatchesFilter(b, q, null));
  }, [query]);

  // Physics refs synced from React state (read inside rAF without re-creating loop)
  const stateRef = useRef({
    active,
    reducedMotion,
    mode,
    activeMask,
    focusedIndex,
    focusCoverOpen,
    hoveredIndex,
    dims,
  });
  stateRef.current = {
    active,
    reducedMotion,
    mode,
    activeMask,
    focusedIndex,
    focusCoverOpen,
    hoveredIndex,
    dims,
  };

  const lutRef = useRef<ArcSample[]>(
    buildSuperellipseLut(
      dims.ringCx,
      dims.ringCy,
      dims.ringRx,
      dims.ringRy,
      720
    )
  );

  const springsRef = useRef<BookSpringState[]>(
    FR_BOOKS.map(() => makeInitialSpring(dims.vw * 0.5, dims.vh * 0.48))
  );

  const physRef = useRef({
    phase: 0,
    phaseV: 0,
    elapsed: 0,
    activatedAt: 0,
    hasEnteredOnce: false,
    mx: 0.5,
    my: 0.5,
    px: -9999,
    py: -9999,
    pointerInside: false,
    // Book drag state
    dragBookIdx: -1,
    dragPointerId: -1,
    dragStartX: 0,
    dragStartY: 0,
    dragLastX: 0,
    dragLastY: 0,
    dragX: 0,
    dragY: 0,
    dragVx: 0,
    dragVy: 0,
    dragMoved: false,
    // Stage orbit spin drag state
    stageDragging: false,
    stagePointerId: -1,
    stageLastX: 0,
  });

  const toastTimerRef = useRef<number | null>(null);
  const focusOpenTimerRef = useRef<number | null>(null);
  const flyTimerRef = useRef<number | null>(null);
  const throwCountRef = useRef(0);

  const showToast = useCallback((text: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now() + Math.random(), text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  // Recompute dimensions & superellipse LUT on resize
  useEffect(() => {
    const updateDims = () => {
      const next = computeBookDimensions(window.innerWidth, window.innerHeight);
      setDims(next);
      lutRef.current = buildSuperellipseLut(
        next.ringCx,
        next.ringCy,
        next.ringRx,
        next.ringRy,
        720
      );
    };
    updateDims();
    window.addEventListener('resize', updateDims);
    return () => window.removeEventListener('resize', updateDims);
  }, []);

  // Trigger staggered intro burst when page becomes active
  useEffect(() => {
    if (!active) return;
    const p = physRef.current;
    if (!p.hasEnteredOnce) {
      p.hasEnteredOnce = true;
      p.activatedAt = performance.now();
      const d = stateRef.current.dims;
      springsRef.current = FR_BOOKS.map(() =>
        makeInitialSpring(d.vw * 0.5, d.vh * 0.46)
      );
      requestAnimationFrame(() => setIntroEntered(true));
    }
  }, [active]);

  // Inline mini 3D book flip every 2.6s when active & not reduced-motion
  useEffect(() => {
    if (!active || reducedMotion) return;
    let flipState = false;
    let cursor = 2;
    const id = window.setInterval(() => {
      flipState = !flipState;
      setMiniFlip(flipState);
      window.setTimeout(() => {
        cursor = (cursor + 1) % FR_BOOKS.length;
        if (flipState) {
          setMiniFrontIdx(cursor);
        } else {
          setMiniBackIdx(cursor);
        }
      }, 420);
    }, 2600);
    return () => window.clearInterval(id);
  }, [active, reducedMotion]);

  // Open cover 650ms after entering focus view (0ms if reducedMotion)
  useEffect(() => {
    if (focusOpenTimerRef.current !== null) {
      window.clearTimeout(focusOpenTimerRef.current);
      focusOpenTimerRef.current = null;
    }
    if (focusedIndex === null) {
      setFocusCoverOpen(false);
      return;
    }
    if (reducedMotion) {
      setFocusCoverOpen(true);
      return;
    }
    setFocusCoverOpen(false);
    focusOpenTimerRef.current = window.setTimeout(() => {
      setFocusCoverOpen(true);
      focusOpenTimerRef.current = null;
    }, 650);
    return () => {
      if (focusOpenTimerRef.current !== null) {
        window.clearTimeout(focusOpenTimerRef.current);
      }
    };
  }, [focusedIndex, reducedMotion]);

  // Inject playful spring kicks when toggling between Orbit and Grid
  const toggleMode = useCallback((nextMode: 'orbit' | 'grid') => {
    setMode((prev) => {
      if (prev === nextMode) return prev;
      springsRef.current.forEach((sp, i) => {
        const dir = i % 2 === 0 ? 1 : -1;
        sp.v.rz += dir * (160 + (i % 4) * 35);
        sp.v.z += 220 + (i % 3) * 60;
      });
      return nextMode;
    });
    setFocusedIndex(null);
  }, []);

  // Open a specific book in Focus view
  const openBookFocus = useCallback((index: number) => {
    setSearchFocused(false);
    setShelfOpen(false);
    setHoveredIndex(null);
    setFocusedIndex(index);
  }, []);

  // Step prev/next book in Focus view
  const stepFocusBook = useCallback((delta: number) => {
    setFocusedIndex((prev) => {
      if (prev === null) return null;
      const orderedActive = orderRef.current.filter(
        (idx) => stateRef.current.activeMask[idx]
      );
      const pool = orderedActive.length > 0 ? orderedActive : orderRef.current;
      const curPos = pool.indexOf(prev);
      const nextPos =
        curPos === -1
          ? 0
          : (curPos + delta + pool.length) % pool.length;
      return pool[nextPos];
    });
  }, []);

  // Shuffle orbit order via inline mini book click
  const handleShuffleRing = useCallback(() => {
    const arr = [...orderRef.current];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    orderRef.current = arr;
    springsRef.current.forEach((sp, i) => {
      sp.v.z += 260;
      sp.v.rz += (i % 2 === 0 ? 1 : -1) * 180;
    });
    physRef.current.phaseV += 0.14;
    showToast('Shelf shuffled');
  }, [showToast]);

  // Add/toggle focused book on "My Shelf" with curved flying cover animation
  const handleAddToShelf = useCallback(
    (book: FolioRoomBook) => {
      const alreadySaved = shelfIds.includes(book.id);
      if (alreadySaved) {
        setShelfOpen(true);
        return;
      }

      const commitSave = () => {
        setShelfIds((prev) =>
          prev.includes(book.id) ? prev : [book.id, ...prev]
        );
        setShelfBumping(true);
        window.setTimeout(() => setShelfBumping(false), 380);
      };

      if (reducedMotion) {
        commitSave();
        showToast(`Saved “${book.title}” to My Shelf`);
        return;
      }

      const bookEl = bookRefs.current[book.index];
      const shelfEl = shelfBtnRef.current;
      if (bookEl && shelfEl) {
        const bRect = bookEl.getBoundingClientRect();
        const sRect = shelfEl.getBoundingClientRect();
        setFlyClone({
          id: Date.now(),
          src: frBookImgUrl(book.id, 300),
          coverColor: book.coverColor,
          startX: bRect.left + bRect.width * 0.5,
          startY: bRect.top + bRect.height * 0.5,
          endX: sRect.left + sRect.width * 0.5,
          endY: sRect.top + sRect.height * 0.5,
        });
        if (flyTimerRef.current !== null) {
          window.clearTimeout(flyTimerRef.current);
        }
        flyTimerRef.current = window.setTimeout(() => {
          setFlyClone(null);
          commitSave();
          flyTimerRef.current = null;
        }, 880);
      } else {
        commitSave();
      }
      showToast(`Added “${book.title}” to My Shelf`);
    },
    [shelfIds, reducedMotion, showToast]
  );

  // Close dropdowns on outside pointerdown
  useEffect(() => {
    if (!active) return;
    const onDocDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (searchWrapRef.current && !searchWrapRef.current.contains(target)) {
        setSearchFocused(false);
      }
      if (shelfWrapRef.current && !shelfWrapRef.current.contains(target)) {
        setShelfOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDocDown);
    return () => document.removeEventListener('pointerdown', onDocDown);
  }, [active]);

  // Global keyboard shortcuts when Folio Room is active: '/', Escape, ArrowLeft/Right
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if (e.key === '/' && !inInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
        return;
      }

      if (e.key === 'Escape') {
        if (shelfOpen) {
          setShelfOpen(false);
          return;
        }
        if (searchFocused) {
          setSearchFocused(false);
          searchInputRef.current?.blur();
          return;
        }
        if (focusedIndex !== null) {
          setFocusedIndex(null);
          return;
        }
      }

      if (focusedIndex !== null && !inInput) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          stepFocusBook(1);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          stepFocusBook(-1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, focusedIndex, searchFocused, shelfOpen, stepFocusBook]);

  // Wheel on stage spins orbit ring
  useEffect(() => {
    if (!active) return;
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (
        stateRef.current.mode !== 'orbit' ||
        stateRef.current.focusedIndex !== null
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target?.closest('.fr-search-drop, .fr-shelf-drop')) return;
      e.preventDefault();
      const delta =
        Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      physRef.current.phaseV += delta * 0.00009;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [active]);

  // Single 60fps requestAnimationFrame spring-physics loop (paused when !active)
  useEffect(() => {
    if (!active) return;
    let rafId = 0;
    let lastTs = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.033, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const s = stateRef.current;
      const p = physRef.current;
      const d = s.dims;
      const lut = lutRef.current;
      const springs = springsRef.current;
      const order = orderRef.current;

      p.elapsed += dt;
      const sinceEnter = (now - p.activatedAt) / 1000;

      // Orbit drift & momentum decay
      if (
        s.mode === 'orbit' &&
        s.focusedIndex === null &&
        !s.reducedMotion
      ) {
        if (!p.stageDragging && p.dragBookIdx === -1) {
          p.phase += 0.035 * dt;
        }
        p.phase += p.phaseV;
        p.phaseV *= Math.pow(0.93, dt * 60);
        if (Math.abs(p.phaseV) < 1e-6) p.phaseV = 0;
      }

      // Compute active order slots
      const activeIndices: number[] = [];
      for (let k = 0; k < order.length; k++) {
        const bi = order[k];
        if (s.activeMask[bi]) {
          activeIndices.push(bi);
        }
      }
      const activeCount = activeIndices.length;
      const slotMap = new Int8Array(FR_BOOKS.length).fill(-1);
      for (let slot = 0; slot < activeCount; slot++) {
        slotMap[activeIndices[slot]] = slot;
      }

      const focusTarget =
        s.focusedIndex !== null ? computeFocusTarget(d) : null;

      // Update each book's target & integrate springs
      const depthOrder: { i: number; z: number }[] = [];

      for (let i = 0; i < FR_BOOKS.length; i++) {
        const book = FR_BOOKS[i];
        const sp = springs[i];
        const slot = slotMap[i];
        const isBookActive = slot !== -1;

        // Staggered intro gate (.25s + i * .07s)
        const introReady =
          s.reducedMotion || sinceEnter >= 0.25 + i * 0.07;

        let target: BookSpringVec;

        if (!introReady) {
          target = {
            x: d.vw * 0.5,
            y: d.vh * 0.46,
            z: -40,
            rx: 0,
            ry: 0,
            rz: book.baseTilt,
            s: 0.15,
            o: 0,
            open: 0,
          };
        } else if (s.focusedIndex !== null) {
          if (i === s.focusedIndex && focusTarget) {
            target = {
              x: focusTarget.x,
              y: focusTarget.y,
              z: 120,
              rx: s.reducedMotion ? 0 : (p.my - 0.5) * -6,
              ry: s.reducedMotion ? -12 : -12 + (p.mx - 0.5) * 10,
              rz: 0,
              s: focusTarget.s,
              o: 1,
              open: s.focusCoverOpen ? 0.92 : 0.12,
            };
          } else {
            // Fly radially outward and fade out
            const dx = sp.p.x - d.vw * 0.5;
            const dy = sp.p.y - d.vh * 0.5;
            const len = Math.max(1, Math.hypot(dx, dy));
            const ux = len > 4 ? dx / len : Math.cos((i / 12) * Math.PI * 2);
            const uy = len > 4 ? dy / len : Math.sin((i / 12) * Math.PI * 2);
            target = {
              x: d.vw * 0.5 + ux * d.vw * 0.78,
              y: d.vh * 0.5 + uy * d.vh * 0.78,
              z: -160,
              rx: 0,
              ry: 0,
              rz: book.baseTilt * 1.4,
              s: 0.72,
              o: 0,
              open: 0,
            };
          }
        } else if (!isBookActive) {
          // Filtered out: fall below screen rotating & fading
          target = {
            x: sp.p.x,
            y: d.vh + d.bh * 1.2,
            z: -120,
            rx: 18,
            ry: 0,
            rz: book.baseTilt * 2.4,
            s: 0.76,
            o: 0,
            open: 0,
          };
        } else if (p.dragBookIdx === i && p.dragMoved) {
          // Dragged by pointer
          target = {
            x: p.dragX,
            y: p.dragY,
            z: 110,
            rx: Math.max(-28, Math.min(28, -p.dragVy * 3)),
            ry: Math.max(-32, Math.min(32, p.dragVx * 3)),
            rz: Math.max(-42, Math.min(42, book.baseTilt + p.dragVx * 2.2)),
            s: 1.1,
            o: 1,
            open: 0.04,
          };
        } else if (s.mode === 'grid') {
          const g = computeGridTarget(slot, activeCount, d);
          const isHovered = s.hoveredIndex === i && p.dragBookIdx === -1;
          target = {
            x: g.x,
            y: g.y,
            z: isHovered ? 64 : 0,
            rx: s.reducedMotion ? 0 : (p.my - 0.5) * -10,
            ry: s.reducedMotion ? 0 : (p.mx - 0.5) * 14,
            rz: 0,
            s: isHovered ? g.s * 1.07 : g.s,
            o: 1,
            open: isHovered ? 0.06 : 0,
          };
        } else {
          // Orbit mode on 720-point arc-length-parameterized superellipse
          const u = slot / Math.max(1, activeCount) + p.phase / (Math.PI * 2);
          const pt = sampleSuperellipseByArc(lut, u);
          let tx = pt.x;
          let ty = pt.y;
          let ts = 1;

          // Top clearance: books crossing near top-center rise up to clear wordmark/search and shrink 25%
          const distFromCenterX = Math.abs(tx - d.vw * 0.5);
          if (ty < d.vh * 0.48 && distFromCenterX < d.vw * 0.2) {
            const norm = 1 - distFromCenterX / (d.vw * 0.2);
            const smooth = norm * norm * (3 - 2 * norm);
            ty -= (0.17 * d.vh + 0.35 * d.bh) * smooth;
            ts *= 1 - 0.25 * smooth;
          }

          // Depth parallax
          const depth = 0.6 + book.seed * 0.8;
          if (!s.reducedMotion) {
            tx += (p.mx - 0.5) * -38 * depth;
            ty += (p.my - 0.5) * -26 * depth;
          }

          // Gentle ambient bob + sway
          const bob = s.reducedMotion
            ? 0
            : Math.sin(p.elapsed * 0.7 + i * 1.7) * 5;
          const sway = s.reducedMotion
            ? 0
            : Math.cos(p.elapsed * 0.55 + i * 1.3) * 1.6;
          ty += bob;

          const isHovered = s.hoveredIndex === i && p.dragBookIdx === -1;

          // Cursor repel for nearby non-hovered books
          if (!isHovered && !s.reducedMotion && p.pointerInside) {
            const dx = tx - p.px;
            const dy = ty - p.py;
            const dist = Math.hypot(dx, dy);
            const repelR = 1.25 * d.bw;
            if (dist > 1 && dist < repelR) {
              const f = 1 - dist / repelR;
              const push = f * f * 0.35 * d.bw;
              tx += (dx / dist) * push;
              ty += (dy / dist) * push;
            }
          }

          const baseRz = book.baseTilt + sway;
          target = {
            x: tx,
            y: ty,
            z: isHovered ? 70 : (depth - 1) * 18,
            rx: s.reducedMotion ? 0 : (p.my - 0.5) * -16,
            ry: s.reducedMotion ? 0 : (p.mx - 0.5) * 22,
            rz: isHovered ? baseRz * 0.45 : baseRz,
            s: isHovered ? ts * 1.07 : ts,
            o: 1,
            open: isHovered ? 0.06 : 0,
          };
        }

        stepBookSprings(sp, target, dt, s.reducedMotion);

        const sortZ =
          s.focusedIndex === i
            ? 999
            : p.dragBookIdx === i
              ? 888
              : sp.p.z;
        depthOrder.push({ i, z: sortZ });
      }

      // Sort z-indices by depth
      depthOrder.sort((a, b) => a.z - b.z);
      for (let rank = 0; rank < depthOrder.length; rank++) {
        const idx = depthOrder[rank].i;
        const sp = springs[idx];
        const bookEl = bookRefs.current[idx];
        const shadowEl = shadowRefs.current[idx];

        const bx = sp.p.x - d.bw * 0.5;
        const by = sp.p.y - d.bh * 0.5;
        const clampedO = Math.max(0, Math.min(1, sp.p.o));
        const clampedOpen = Math.max(0, Math.min(1, sp.p.open));

        if (bookEl) {
          bookEl.style.transform = `translate3d(${bx.toFixed(2)}px, ${by.toFixed(2)}px, ${sp.p.z.toFixed(2)}px) rotateX(${sp.p.rx.toFixed(2)}deg) rotateY(${sp.p.ry.toFixed(2)}deg) rotateZ(${sp.p.rz.toFixed(2)}deg) scale(${sp.p.s.toFixed(4)})`;
          bookEl.style.opacity = clampedO.toFixed(3);
          bookEl.style.zIndex = String(20 + rank);
          bookEl.style.setProperty('--open', clampedOpen.toFixed(4));
          // Moving 115deg soft-light specular sheen responds to ry tilt
          const gx = Math.max(-70, Math.min(70, sp.p.ry * 2.2));
          bookEl.style.setProperty('--gx', `${gx.toFixed(1)}%`);
        }

        if (shadowEl) {
          const lift = Math.max(0, sp.p.z + 20);
          const shX = bx + 10 + lift * 0.12;
          const shY = by + 18 + lift * 0.22;
          const shScale = sp.p.s * (0.94 + lift * 0.0008);
          const shOp = clampedO * Math.max(0.25, 1 - lift * 0.003);
          shadowEl.style.transform = `translate3d(${shX.toFixed(2)}px, ${shY.toFixed(2)}px, 0) rotateZ(${sp.p.rz.toFixed(2)}deg) scale(${shScale.toFixed(4)})`;
          shadowEl.style.opacity = shOp.toFixed(3);
          shadowEl.style.zIndex = String(2 + rank);
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [active]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (focusOpenTimerRef.current !== null) window.clearTimeout(focusOpenTimerRef.current);
      if (flyTimerRef.current !== null) window.clearTimeout(flyTimerRef.current);
    };
  }, []);

  // Stage pointer handlers (cursor tilt/parallax/repel, empty-stage orbit drag, book drag-to-throw)
  const handleStagePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const p = physRef.current;
      const d = stateRef.current.dims;
      p.px = e.clientX;
      p.py = e.clientY;
      p.mx = Math.max(0, Math.min(1, e.clientX / Math.max(1, d.vw)));
      p.my = Math.max(0, Math.min(1, e.clientY / Math.max(1, d.vh)));
      p.pointerInside = true;

      if (tooltipRef.current) {
        tooltipRef.current.style.transform = `translate3d(${(e.clientX + 16).toFixed(1)}px, ${(e.clientY + 18).toFixed(1)}px, 0)`;
      }

      // Active book drag
      if (p.dragBookIdx !== -1 && e.pointerId === p.dragPointerId) {
        const dist = Math.hypot(
          e.clientX - p.dragStartX,
          e.clientY - p.dragStartY
        );
        if (dist >= 6) {
          p.dragMoved = true;
        }
        if (p.dragMoved) {
          p.dragVx = (e.clientX - p.dragLastX) * 0.75 + p.dragVx * 0.25;
          p.dragVy = (e.clientY - p.dragLastY) * 0.75 + p.dragVy * 0.25;
          p.dragX = e.clientX;
          p.dragY = e.clientY;
          p.dragLastX = e.clientX;
          p.dragLastY = e.clientY;
        }
        return;
      }

      // Active stage background spin drag
      if (p.stageDragging && e.pointerId === p.stagePointerId) {
        const dx = e.clientX - p.stageLastX;
        p.stageLastX = e.clientX;
        p.phaseV = dx * 0.0032;
      }
    },
    []
  );

  const handleStagePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const target = e.target as HTMLElement | null;
      // Ignore clicks on UI controls or books
      if (
        target?.closest(
          '.fr-book, .fr-topbar, .fr-hero-actions, .fr-focus-panel, .fr-focus-close, .fr-focus-nav, .fr-mode-switch'
        )
      ) {
        return;
      }

      // Clicking backdrop in Focus view closes Focus view
      if (stateRef.current.focusedIndex !== null) {
        setFocusedIndex(null);
        return;
      }

      if (stateRef.current.mode === 'orbit') {
        const p = physRef.current;
        p.stageDragging = true;
        p.stagePointerId = e.pointerId;
        p.stageLastX = e.clientX;
      }
    },
    []
  );

  const handleStagePointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const p = physRef.current;

      if (p.dragBookIdx !== -1 && e.pointerId === p.dragPointerId) {
        const idx = p.dragBookIdx;
        const wasDrag = p.dragMoved;
        const vx = p.dragVx;
        const vy = p.dragVy;
        p.dragBookIdx = -1;
        p.dragPointerId = -1;
        p.dragMoved = false;

        if (wasDrag) {
          const sp = springsRef.current[idx];
          if (sp) {
            sp.v.x = vx * 60;
            sp.v.y = vy * 60;
            sp.v.rz += vx * 12;
          }
          const msg =
            FR_THROW_TOASTS[throwCountRef.current % FR_THROW_TOASTS.length];
          throwCountRef.current += 1;
          showToast(msg);
        } else {
          openBookFocus(idx);
        }
        return;
      }

      if (p.stageDragging && e.pointerId === p.stagePointerId) {
        p.stageDragging = false;
        p.stagePointerId = -1;
      }
    },
    [openBookFocus, showToast]
  );

  const handleStagePointerLeave = useCallback(() => {
    const p = physRef.current;
    p.pointerInside = false;
    p.mx = 0.5;
    p.my = 0.5;
    p.stageDragging = false;
    setHoveredIndex(null);
  }, []);

  const handleBookPointerDown = useCallback(
    (index: number, e: ReactPointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.stopPropagation();

      if (stateRef.current.focusedIndex !== null) {
        if (stateRef.current.focusedIndex === index) {
          setFocusCoverOpen((prev) => !prev);
        }
        return;
      }

      const p = physRef.current;
      p.dragBookIdx = index;
      p.dragPointerId = e.pointerId;
      p.dragStartX = e.clientX;
      p.dragStartY = e.clientY;
      p.dragLastX = e.clientX;
      p.dragLastY = e.clientY;
      p.dragX = e.clientX;
      p.dragY = e.clientY;
      p.dragVx = 0;
      p.dragVy = 0;
      p.dragMoved = false;
    },
    []
  );

  // Keyboard activation on a book button (Enter / Space)
  const handleBookKeyDown = useCallback(
    (index: number, e: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (stateRef.current.focusedIndex === index) {
          setFocusCoverOpen((prev) => !prev);
        } else {
          openBookFocus(index);
        }
      }
    },
    [openBookFocus]
  );

  // Search input keyboard navigation
  const handleSearchKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSearchHiIdx((i) =>
          searchResults.length > 0 ? (i + 1) % searchResults.length : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSearchHiIdx((i) =>
          searchResults.length > 0
            ? (i - 1 + searchResults.length) % searchResults.length
            : 0
        );
      } else if (e.key === 'Enter' && searchResults.length > 0) {
        e.preventDefault();
        const picked = searchResults[searchHiIdx] ?? searchResults[0];
        if (picked) openBookFocus(picked.index);
      } else if (e.key === 'Escape') {
        setSearchFocused(false);
        searchInputRef.current?.blur();
      }
    },
    [searchResults, searchHiIdx, openBookFocus]
  );

  const focusedBook = focusedIndex !== null ? FR_BOOKS[focusedIndex] : null;
  const hoveredBook =
    hoveredIndex !== null && focusedIndex === null
      ? FR_BOOKS[hoveredIndex]
      : null;

  const shelfBooks = useMemo(
    () =>
      shelfIds
        .map((id) => FR_BOOKS.find((b) => b.id === id))
        .filter((b): b is FolioRoomBook => Boolean(b)),
    [shelfIds]
  );

  const activeCount = activeMask.filter(Boolean).length;

  return (
    <section
      className={`fr-root${reducedMotion ? ' fr-reduced' : ''}${
        introEntered ? ' is-entered' : ''
      }${mode === 'grid' ? ' is-grid' : ''}${
        focusedIndex !== null ? ' is-focus' : ''
      }`}
      aria-label="Folio Room digital design-book library"
      aria-hidden={!active}
      data-fr-active={active ? 'true' : 'false'}
      data-fr-mode={mode}
      data-fr-focus={focusedBook ? focusedBook.title : ''}
      data-fr-shelf-count={String(shelfIds.length)}
      style={
        {
          '--w': `${dims.bw.toFixed(1)}px`,
          '--h': `${dims.bh.toFixed(1)}px`,
          '--d': `${dims.d.toFixed(1)}px`,
        } as CSSProperties
      }
    >
      {/* Interactive 3D Stage */}
      <div
        ref={stageRef}
        className="fr-stage"
        onPointerMove={handleStagePointerMove}
        onPointerDown={handleStagePointerDown}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerUp}
        onPointerLeave={handleStagePointerLeave}
      >
        {/* Top Bar */}
        <header className="fr-topbar">
          <div className="fr-top-left">
            <nav className="fr-site-nav" aria-label="Site navigation">
              <button type="button" onClick={onNavigateHome}>
                HOME
              </button>
              <span aria-hidden="true">/</span>
              <button type="button" onClick={onNavigateFavSong}>
                FAV SONG
              </button>
              <span aria-hidden="true">/</span>
              <button type="button" onClick={onNavigateFavCam}>
                FAV CAM
              </button>
            </nav>
            <div className="fr-counter">2,400 books · 186 curators</div>
          </div>

          <div className="fr-top-center">
            <button
              type="button"
              className="fr-wordmark"
              aria-label="Folio Room — reset view"
              onClick={() => {
                setFocusedIndex(null);
                setActiveCategory(null);
                setQuery('');
                toggleMode('orbit');
              }}
            >
              <span>Folio</span>
              <span>Room</span>
            </button>

            {/* Search Pill & Dropdown */}
            <div ref={searchWrapRef} className="fr-search-wrap">
              <div className="fr-search-pill">
                <svg
                  className="fr-search-ico"
                  viewBox="0 0 18 18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="8" cy="8" r="5.5" />
                  <path d="M12.2 12.2 16 16" />
                </svg>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  placeholder="Search 2,400 design books"
                  aria-label="Search 2,400 design books"
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSearchHiIdx(0);
                    setSearchFocused(true);
                  }}
                  onKeyDown={handleSearchKeyDown}
                />
                {query ? (
                  <button
                    type="button"
                    className="fr-search-clear"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery('');
                      setSearchHiIdx(0);
                      searchInputRef.current?.focus();
                    }}
                  >
                    ×
                  </button>
                ) : (
                  <kbd className="fr-search-kbd" aria-hidden="true">
                    /
                  </kbd>
                )}
              </div>

              {searchFocused && query.trim().length > 0 && (
                <div
                  className="fr-search-drop"
                  role="listbox"
                  aria-label="Search results"
                >
                  {searchResults.length === 0 ? (
                    <div className="fr-search-empty">
                      No books match “{query.trim()}”
                    </div>
                  ) : (
                    searchResults.map((book, rIdx) => (
                      <button
                        key={book.id}
                        type="button"
                        role="option"
                        aria-selected={rIdx === searchHiIdx}
                        className={`fr-search-item${
                          rIdx === searchHiIdx ? ' is-hi' : ''
                        }`}
                        onMouseEnter={() => setSearchHiIdx(rIdx)}
                        onClick={() => openBookFocus(book.index)}
                      >
                        <span
                          className="fr-search-thumb"
                          style={{ backgroundColor: book.coverColor }}
                        >
                          <img
                            src={frBookImgUrl(book.id, 120)}
                            alt=""
                            referrerPolicy="no-referrer"
                          />
                        </span>
                        <span className="fr-search-meta">
                          <span className="fr-search-title">
                            {highlightMatch(book.title, query)}
                          </span>
                          <span className="fr-search-sub">
                            {highlightMatch(book.author, query)} ·{' '}
                            {highlightMatch(book.category, query)}
                          </span>
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div ref={shelfWrapRef} className="fr-top-right">
            <button
              ref={shelfBtnRef}
              type="button"
              className={`fr-shelf-pill${shelfBumping ? ' is-bumping' : ''}`}
              aria-expanded={shelfOpen}
              aria-label={`My Shelf, ${shelfIds.length} saved books`}
              onClick={() => setShelfOpen((o) => !o)}
            >
              <svg
                className="fr-shelf-ico"
                viewBox="0 0 18 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 2.8h8.5a1.5 1.5 0 0 1 1.5 1.5v11l-4.5-2.6L5 15.3V4.3A1.5 1.5 0 0 0 4 2.8Z" />
              </svg>
              <span>My Shelf</span>
              {shelfIds.length > 0 && (
                <span className="fr-shelf-count">{shelfIds.length}</span>
              )}
            </button>

            {shelfOpen && (
              <div
                className="fr-shelf-drop"
                role="dialog"
                aria-label="My Shelf saved books"
              >
                <div className="fr-shelf-head">
                  <span>MY SHELF ({shelfBooks.length})</span>
                  <button
                    type="button"
                    className="fr-shelf-close"
                    aria-label="Close My Shelf"
                    onClick={() => setShelfOpen(false)}
                  >
                    ×
                  </button>
                </div>
                {shelfBooks.length === 0 ? (
                  <p className="fr-shelf-empty">
                    Your shelf is empty. Open any book to save it here.
                  </p>
                ) : (
                  <ul className="fr-shelf-list">
                    {shelfBooks.map((book) => (
                      <li key={book.id} className="fr-shelf-row">
                        <button
                          type="button"
                          className="fr-shelf-open"
                          onClick={() => openBookFocus(book.index)}
                        >
                          <span
                            className="fr-shelf-thumb"
                            style={{ backgroundColor: book.coverColor }}
                          >
                            <img
                              src={frBookImgUrl(book.id, 200)}
                              alt={book.title}
                              referrerPolicy="no-referrer"
                            />
                          </span>
                          <span className="fr-shelf-info">
                            <span className="fr-shelf-title">{book.title}</span>
                            <span className="fr-shelf-author">
                              {book.author}
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          className="fr-shelf-remove"
                          aria-label={`Remove ${book.title} from My Shelf`}
                          onClick={() =>
                            setShelfIds((prev) =>
                              prev.filter((id) => id !== book.id)
                            )
                          }
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Centre Hero Copy */}
        <div className="fr-hero">
          <h1 className="fr-headline">
            <span className="fr-line-mask">
              <span className="fr-line">One Shelf for</span>
            </span>
            <span className="fr-line-mask">
              <span className="fr-line fr-line-2">
                <span>Every</span>
                <button
                  type="button"
                  className={`fr-mini-book${miniFlip ? ' is-flipped' : ''}`}
                  aria-label="Shuffle orbiting books"
                  title="Shuffle shelf"
                  onClick={handleShuffleRing}
                >
                  <span className="fr-mini-inner">
                    <span
                      className="fr-mini-face fr-mini-front"
                      style={{
                        backgroundColor: FR_BOOKS[miniFrontIdx].coverColor,
                      }}
                    >
                      <img
                        src={frBookImgUrl(FR_BOOKS[miniFrontIdx].id, 160)}
                        alt=""
                        draggable={false}
                        referrerPolicy="no-referrer"
                      />
                    </span>
                    <span
                      className="fr-mini-face fr-mini-back"
                      style={{
                        backgroundColor: FR_BOOKS[miniBackIdx].coverColor,
                      }}
                    >
                      <img
                        src={frBookImgUrl(FR_BOOKS[miniBackIdx].id, 160)}
                        alt=""
                        draggable={false}
                        referrerPolicy="no-referrer"
                      />
                    </span>
                  </span>
                </button>
                <span>Curious Mind.</span>
              </span>
            </span>
          </h1>

          <p className="fr-subline">
            A digital library of design books for curious creatives.
          </p>

          <div className="fr-hero-actions">
            <button
              type="button"
              className="fr-cta"
              onClick={() => toggleMode(mode === 'orbit' ? 'grid' : 'orbit')}
            >
              <span>
                {mode === 'orbit' ? 'View Collections' : 'Back to Orbit'}
              </span>
              <svg
                className="fr-cta-arrow"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3.5 8h9" />
                <path d="M8.5 3.5 13 8l-4.5 4.5" />
              </svg>
            </button>

            <div className="fr-chips" role="group" aria-label="Filter by category">
              {FR_CATEGORIES.map((cat) => {
                const isSelected = activeCategory === cat;
                const count = FR_BOOKS.filter((b) => b.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`fr-chip${isSelected ? ' is-active' : ''}`}
                    aria-pressed={isSelected}
                    onClick={() =>
                      setActiveCategory((prev) => (prev === cat ? null : cat))
                    }
                  >
                    <span>{cat}</span>
                    <span className="fr-chip-count">{count}</span>
                  </button>
                );
              })}
            </div>

            {activeCount === 0 && (
              <p className="fr-empty-stage" role="status">
                No books match this filter.
              </p>
            )}
          </div>
        </div>

        {/* 12 Separate Blurred Floor Shadows */}
        <div className="fr-shadows" aria-hidden="true">
          {FR_BOOKS.map((book, i) => (
            <div
              key={`sh-${book.id}`}
              ref={(el) => {
                shadowRefs.current[i] = el;
              }}
              className="fr-shadow"
            />
          ))}
        </div>

        {/* 12 Pure CSS-3D Hardcover Books */}
        <div className="fr-books" data-testid="fr-books">
          {FR_BOOKS.map((book, i) => {
            const isBookActive = activeMask[i];
            const isHiddenInFocus =
              focusedIndex !== null && focusedIndex !== i;
            return (
              <button
                key={book.id}
                ref={(el) => {
                  bookRefs.current[i] = el;
                }}
                type="button"
                className={`fr-book${focusedIndex === i ? ' is-focused' : ''}`}
                aria-label={`${book.title} by ${book.author} (${book.category})`}
                tabIndex={isBookActive && !isHiddenInFocus ? 0 : -1}
                style={
                  {
                    '--cover': book.coverColor,
                    '--spine': book.spineColor,
                    '--endpaper': book.endpaperColor,
                    pointerEvents:
                      isBookActive && !isHiddenInFocus ? 'auto' : 'none',
                  } as CSSProperties
                }
                onPointerDown={(e) => handleBookPointerDown(i, e)}
                onKeyDown={(e) => handleBookKeyDown(i, e)}
                onPointerEnter={() => {
                  if (focusedIndex === null && isBookActive) {
                    setHoveredIndex(i);
                  }
                }}
                onPointerLeave={() => {
                  setHoveredIndex((prev) => (prev === i ? null : prev));
                }}
              >
                <span className="fr-book-3d" aria-hidden="true">
                  {/* Back cover */}
                  <span className="fr-face fr-back" />
                  {/* Spine */}
                  <span className="fr-face fr-spine" />
                  {/* Page edges */}
                  <span className="fr-face fr-edge-fore" />
                  <span className="fr-face fr-edge-top" />
                  <span className="fr-face fr-edge-bottom" />

                  {/* First interior page (visible when cover opens) */}
                  <span className="fr-face fr-page1">
                    <span className="fr-p1-cat">{book.category}</span>
                    <span className="fr-p1-title">{book.title}</span>
                    <span className="fr-p1-rule" />
                    <span className="fr-p1-note">{book.note}</span>
                    <span className="fr-p1-foot">
                      <span>{book.author}</span>
                      <span>{book.year}</span>
                    </span>
                  </span>

                  {/* Hinged front cover + inside endpaper */}
                  <span className="fr-cover">
                    <span className="fr-cover-front">
                      <img
                        src={frBookImgUrl(book.id, 900)}
                        alt=""
                        draggable={false}
                        referrerPolicy="no-referrer"
                      />
                      <span className="fr-crease" />
                      <span className="fr-sheen" />
                    </span>
                    <span className="fr-cover-inside" />
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Focus View Chrome (Close, Side Panel, Prev/Next) */}
        {focusedBook && (
          <>
            <button
              type="button"
              className="fr-focus-close"
              aria-label="Close book focus view"
              onClick={() => setFocusedIndex(null)}
            >
              ×
            </button>

            <aside
              key={focusedBook.id}
              className="fr-focus-panel"
              aria-label={`Details for ${focusedBook.title}`}
            >
              <div className="fr-fp-cat fr-stagger-1">
                {focusedBook.category} · {focusedBook.year}
              </div>
              <h2 className="fr-fp-title fr-stagger-2">{focusedBook.title}</h2>
              <div className="fr-fp-author fr-stagger-3">
                by {focusedBook.author}
              </div>

              <div className="fr-fp-meta fr-stagger-4">
                <div>
                  <span className="fr-fp-k">Pages</span>
                  <span className="fr-fp-v">{focusedBook.pages}</span>
                </div>
                <div>
                  <span className="fr-fp-k">Edition</span>
                  <span className="fr-fp-v">1st Hardcover</span>
                </div>
                <div>
                  <span className="fr-fp-k">Curator score</span>
                  <span className="fr-fp-v">
                    {focusedBook.score.toFixed(1)} / 5
                  </span>
                </div>
              </div>

              <p className="fr-fp-note fr-stagger-5">{focusedBook.note}</p>

              <div className="fr-fp-btns fr-stagger-6">
                <button
                  type="button"
                  className="fr-btn-secondary"
                  onClick={() => setFocusCoverOpen((o) => !o)}
                >
                  {focusCoverOpen ? 'Close sample' : 'Read sample'}
                </button>
                <button
                  type="button"
                  className={`fr-btn-primary${
                    shelfIds.includes(focusedBook.id) ? ' is-saved' : ''
                  }`}
                  onClick={() => handleAddToShelf(focusedBook)}
                >
                  {shelfIds.includes(focusedBook.id)
                    ? 'On your shelf ✓'
                    : 'Add to shelf'}
                </button>
              </div>
            </aside>

            <div className="fr-focus-nav" aria-label="Browse books">
              <button
                type="button"
                aria-label="Previous book"
                onClick={() => stepFocusBook(-1)}
              >
                ←
              </button>
              <button
                type="button"
                aria-label="Next book"
                onClick={() => stepFocusBook(1)}
              >
                →
              </button>
            </div>
          </>
        )}

        {/* Bottom Controls */}
        <div className="fr-bottom-hint">
          Drag to throw · Scroll to spin · Click to open
        </div>

        <div className="fr-mode-switch" role="group" aria-label="Layout mode">
          <button
            type="button"
            className={mode === 'orbit' ? 'is-active' : undefined}
            aria-pressed={mode === 'orbit'}
            onClick={() => toggleMode('orbit')}
          >
            Orbit
          </button>
          <button
            type="button"
            className={mode === 'grid' ? 'is-active' : undefined}
            aria-pressed={mode === 'grid'}
            onClick={() => toggleMode('grid')}
          >
            Grid
          </button>
        </div>

        {/* Hover Black Pill Cursor Tooltip */}
        <div
          ref={tooltipRef}
          className={`fr-tooltip${hoveredBook ? ' is-visible' : ''}`}
          aria-hidden="true"
        >
          {hoveredBook && (
            <>
              <span className="fr-tt-title">{hoveredBook.title}</span>
              <span className="fr-tt-dot">·</span>
              <span className="fr-tt-author">{hoveredBook.author}</span>
            </>
          )}
        </div>

        {/* Flying Cover Clone to My Shelf */}
        {flyClone && (
          <div
            key={flyClone.id}
            className="fr-fly-clone"
            aria-hidden="true"
            style={
              {
                backgroundColor: flyClone.coverColor,
                '--fx0': `${flyClone.startX}px`,
                '--fy0': `${flyClone.startY}px`,
                '--fx1': `${flyClone.endX}px`,
                '--fy1': `${flyClone.endY}px`,
              } as CSSProperties
            }
          >
            <img
              src={flyClone.src}
              alt=""
              referrerPolicy="no-referrer"
            />
          </div>
        )}

        {/* Bottom-Center Black Pill Toast */}
        {toast && (
          <div
            key={toast.id}
            className="fr-toast"
            role="status"
            aria-live="polite"
          >
            {toast.text}
          </div>
        )}
      </div>
    </section>
  );
}
