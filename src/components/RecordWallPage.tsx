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
  RW_AVATAR_URL,
  RW_ILLUSTRATED,
  RW_INITIAL_FOCUS_INDEX,
  RW_ROOM_PHOTO_URL,
  RW_SHELF,
  type VinylRecord,
} from '../utils/recordWallData';
import {
  RW_CANVAS_H,
  RW_COVER_PITCH,
  RW_LEDGE_FOOT_Y,
  RW_LEDGE_X0,
  RW_SPINE_PITCH,
  RW_SPINE_W,
  computeCoverRowTranslateX,
  computeRecordWallLayout,
  computeUnfoldTransform,
  formatWallClock,
  type RecordWallLayout,
} from '../utils/recordWallMath';
import { RecordWallAudioEngine } from '../utils/recordWallAudio';
import { PlainSleeveSvg } from './PlainSleeveSvg';

interface RecordWallPageProps {
  active: boolean;
  reducedMotion: boolean;
  onNavigateHome: () => void;
  onNavigateBooks: () => void;
  onNavigateFavCam: () => void;
}

type PullPhase = 'idle' | 'unfolding' | 'open' | 'closing-retract' | 'closing-fold';

export function RecordWallPage({
  active,
  reducedMotion,
  onNavigateHome,
  onNavigateBooks,
  onNavigateFavCam,
}: RecordWallPageProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<RecordWallAudioEngine | null>(null);
  const timersRef = useRef<number[]>([]);
  const wheelLockUntilRef = useRef<number>(0);

  const [viewport, setViewport] = useState(() => ({
    vw: typeof window !== 'undefined' ? window.innerWidth : 1440,
    vh: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));

  const [clock, setClock] = useState(() => formatWallClock(new Date()));
  const [bellMuted, setBellMuted] = useState(false);

  // Wall view focused cover (0..11; starts on 6th cover: index 5)
  const [focusIdx, setFocusIdx] = useState<number>(RW_INITIAL_FOCUS_INDEX);
  const [dragDeltaX, setDragDeltaX] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // Shelf view pulled record state
  const [pulledShelfIdx, setPulledShelfIdx] = useState<number | null>(null);
  const [pullPhase, setPullPhase] = useState<PullPhase>('idle');
  const [pullKey, setPullKey] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [hoveredSpineIdx, setHoveredSpineIdx] = useState<number | null>(null);

  const dragStateRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startFocus: RW_INITIAL_FOCUS_INDEX,
    moved: false,
  });

  const layout: RecordWallLayout = useMemo(
    () => computeRecordWallLayout(viewport.vw, viewport.vh, RW_SHELF.length),
    [viewport.vw, viewport.vh]
  );

  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  const pulledShelfIdxRef = useRef(pulledShelfIdx);
  pulledShelfIdxRef.current = pulledShelfIdx;

  const focusIdxRef = useRef(focusIdx);
  focusIdxRef.current = focusIdx;

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const clearAnimTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const stopAudio = useCallback(() => {
    audioRef.current?.stop();
    setIsPlaying(false);
  }, []);

  // Initialize audio engine once and dispose on unmount
  useEffect(() => {
    audioRef.current = new RecordWallAudioEngine();
    return () => {
      clearAnimTimers();
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, [clearAnimTimers]);

  // Stop playback whenever user navigates away from Record Wall page
  useEffect(() => {
    if (!active) {
      stopAudio();
    }
  }, [active, stopAudio]);

  // Viewport resize listener
  useEffect(() => {
    const onResize = () => {
      setViewport({ vw: window.innerWidth, vh: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Live wall clock refreshed every 15 seconds
  useEffect(() => {
    const update = () => setClock(formatWallClock(new Date()));
    update();
    const id = window.setInterval(update, 15000);
    return () => window.clearInterval(id);
  }, []);

  const pullRecord = useCallback(
    (shelfIndex: number) => {
      const clamped = Math.max(0, Math.min(RW_SHELF.length - 1, shelfIndex));
      clearAnimTimers();
      stopAudio();

      // Sync wall focus index if this is one of the 12 illustrated records
      const rec = RW_SHELF[clamped];
      if (rec.illustratedIndex !== null) {
        setFocusIdx(rec.illustratedIndex);
      }

      setPulledShelfIdx(clamped);
      setPullKey((k) => k + 1);

      if (reducedMotionRef.current) {
        setPullPhase('open');
        return;
      }

      setPullPhase('unfolding');
      const t = window.setTimeout(() => {
        setPullPhase('open');
      }, 820);
      timersRef.current.push(t);
    },
    [clearAnimTimers, stopAudio]
  );

  const putRecordBack = useCallback(() => {
    if (pulledShelfIdxRef.current === null) return;
    clearAnimTimers();
    stopAudio();

    if (reducedMotionRef.current) {
      setPulledShelfIdx(null);
      setPullPhase('idle');
      return;
    }

    setPullPhase('closing-retract');
    const t1 = window.setTimeout(() => {
      setPullPhase('closing-fold');
      const t2 = window.setTimeout(() => {
        setPulledShelfIdx(null);
        setPullPhase('idle');
      }, 520);
      timersRef.current.push(t2);
    }, 220);
    timersRef.current.push(t1);
  }, [clearAnimTimers, stopAudio]);

  const togglePlayback = useCallback(() => {
    const shelfIdx = pulledShelfIdxRef.current;
    if (shelfIdx === null) return;
    if (isPlayingRef.current) {
      audioRef.current?.stop();
      setIsPlaying(false);
    } else {
      audioRef.current?.start(shelfIdx);
      setIsPlaying(true);
    }
  }, []);

  const stepShelfRecord = useCallback(
    (dir: -1 | 1) => {
      const current = pulledShelfIdxRef.current;
      if (current === null) return;
      const { visibleSpineStart, visibleSpineEnd } = layoutRef.current;
      const minIdx = visibleSpineStart;
      const maxIdx = Math.max(minIdx, visibleSpineEnd - 1);
      let next = current + dir;
      if (next < minIdx) next = maxIdx;
      if (next > maxIdx) next = minIdx;
      if (next !== current) {
        pullRecord(next);
      }
    },
    [pullRecord]
  );

  // Keyboard navigation: Left/Right arrows, Space, Escape
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        return;
      }

      const isShelfOut = pulledShelfIdxRef.current !== null;

      if (e.key === 'Escape' && isShelfOut) {
        e.preventDefault();
        putRecordBack();
        return;
      }

      if (e.key === ' ' && isShelfOut) {
        // Avoid double-toggle when a focused button handles Space natively
        if (target?.tagName === 'BUTTON') return;
        e.preventDefault();
        togglePlayback();
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (isShelfOut) {
          stepShelfRecord(-1);
        } else {
          setFocusIdx((i) => Math.max(0, i - 1));
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (isShelfOut) {
          stepShelfRecord(1);
        } else {
          setFocusIdx((i) => Math.min(RW_ILLUSTRATED.length - 1, i + 1));
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, putRecordBack, stepShelfRecord, togglePlayback]);

  // Wheel / trackpad browsing on cover row (one step per gesture)
  useEffect(() => {
    if (!active) return;
    const el = rootRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      if (pulledShelfIdxRef.current !== null) return;
      const dominant =
        Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(dominant) < 10) return;

      e.preventDefault();
      const now = performance.now();
      if (now < wheelLockUntilRef.current) return;
      wheelLockUntilRef.current = now + 260;

      const dir = dominant > 0 ? 1 : -1;
      setFocusIdx((prev) =>
        Math.max(0, Math.min(RW_ILLUSTRATED.length - 1, prev + dir))
      );
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [active]);

  // Cover row drag handlers (129 canvas px per cover)
  const handleCoverPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (pulledShelfIdxRef.current !== null) return;

    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startFocus: focusIdxRef.current,
      moved: false,
    };
    setDragDeltaX(0);
  };

  const handleCoverPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dxCanvas = (e.clientX - d.startX) / Math.max(0.1, layoutRef.current.scale);
    if (!d.moved && Math.abs(dxCanvas) > 6) {
      d.moved = true;
      setIsDragging(true);
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }
    if (d.moved) {
      setDragDeltaX(dxCanvas);
    }
  };

  const handleCoverPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const dxCanvas = (e.clientX - d.startX) / Math.max(0.1, layoutRef.current.scale);
    setDragDeltaX(0);

    if (d.moved) {
      const steps = Math.round(-dxCanvas / RW_COVER_PITCH);
      const next = Math.max(
        0,
        Math.min(RW_ILLUSTRATED.length - 1, d.startFocus + steps)
      );
      setFocusIdx(next);
    }
  };

  const handleCoverClick = (illIdx: number) => {
    if (dragStateRef.current.moved) {
      dragStateRef.current.moved = false;
      return;
    }
    if (illIdx === focusIdx) {
      pullRecord(RW_ILLUSTRATED[illIdx].shelfIndex);
    } else {
      setFocusIdx(illIdx);
    }
  };

  const pulledRecord: VinylRecord | null =
    pulledShelfIdx !== null ? RW_SHELF[pulledShelfIdx] : null;
  const isShelfMode = pulledRecord !== null && pullPhase !== 'idle';
  const showOpenAccessories = pullPhase === 'open';

  const visibleSpines = useMemo(
    () => RW_SHELF.slice(layout.visibleSpineStart, layout.visibleSpineEnd),
    [layout.visibleSpineStart, layout.visibleSpineEnd]
  );

  const coverTrackTranslateX =
    computeCoverRowTranslateX(focusIdx, layout.wallWidth) + dragDeltaX;

  const unfoldStyle = useMemo(() => {
    if (!pulledRecord) return undefined;
    const t = computeUnfoldTransform(
      pulledRecord.shelfIndex,
      pulledRecord.spineHeight,
      layout.sleeveFinalX,
      layout.sleeveFinalY
    );
    return {
      left: `${layout.sleeveFinalX}px`,
      top: `${layout.sleeveFinalY}px`,
      '--from-dx': `${t.fromDx.toFixed(2)}px`,
      '--from-dy': `${t.fromDy.toFixed(2)}px`,
      '--from-sx': t.fromSx.toFixed(4),
      '--from-sy': t.fromSy.toFixed(4),
      '--mid-dx': `${t.midDx.toFixed(2)}px`,
      '--mid-dy': `${t.midDy.toFixed(2)}px`,
      '--mid-sx': t.midSx.toFixed(4),
      '--mid-sy': t.midSy.toFixed(4),
    } as CSSProperties;
  }, [pulledRecord, layout.sleeveFinalX, layout.sleeveFinalY]);

  const focusedCover = RW_ILLUSTRATED[focusIdx];

  return (
    <section
      ref={rootRef}
      className={`rw-root${reducedMotion ? ' rw-reduced' : ''}`}
      aria-label="Record Wall interactive living-room music shelf"
      aria-hidden={!active}
      data-rw-active={active ? 'true' : 'false'}
      data-rw-mode={isShelfMode ? 'shelf' : 'wall'}
      data-rw-playing={isPlaying ? 'true' : 'false'}
      data-rw-compact={layout.compact ? 'true' : 'false'}
    >
      {/* Subtle viewport-corner page links (keeps the living-room wall 100% pure) */}
      <nav className="rw-site-nav" aria-label="Site navigation">
        <button type="button" onClick={onNavigateHome}>
          HOME
        </button>
        <span aria-hidden="true">/</span>
        <button type="button" onClick={onNavigateBooks}>
          IDEAL BOOKS
        </button>
        <span aria-hidden="true">/</span>
        <button type="button" onClick={onNavigateFavCam}>
          FAV CAM
        </button>
      </nav>

      {/* Fixed 1600×893 design canvas uniformly scaled to cover viewport */}
      <div
        className="rw-canvas"
        style={{
          transform: `translate3d(${layout.offsetX.toFixed(2)}px, ${layout.offsetY.toFixed(2)}px, 0) scale(${layout.scale.toFixed(5)})`,
        }}
      >
        <img
          src={RW_ROOM_PHOTO_URL}
          alt="Minimalist white living room with a low vinyl ledge, lounge chair, coffee table, and sideboard turntable"
          className="rw-room-photo"
          draggable={false}
          referrerPolicy="no-referrer"
        />

        {/* Projected smart-home music interface locked to the visible white wall */}
        <div
          className={`rw-wall${layout.compact ? ' is-compact' : ''}`}
          style={{
            left: `${layout.wallLeft.toFixed(1)}px`,
            top: `${layout.wallTop.toFixed(1)}px`,
            width: `${layout.wallWidth.toFixed(1)}px`,
            height: `${layout.wallHeight.toFixed(1)}px`,
          }}
        >
          {/* Wall Header */}
          <header className="rw-header">
            <div className="rw-user">
              <img
                src={RW_AVATAR_URL}
                alt="Michael"
                className="rw-avatar"
                draggable={false}
                referrerPolicy="no-referrer"
              />
              <div className="rw-user-meta">
                <span className="rw-user-name">Michael</span>
                <button
                  type="button"
                  className="rw-logout-btn"
                  onClick={onNavigateHome}
                >
                  ⇥&nbsp;&nbsp;Logout
                </button>
              </div>
            </div>

            <div className="rw-header-right">
              {!layout.compact && (
                <div className="rw-weather">
                  <svg
                    className="rw-weather-icon"
                    viewBox="0 0 28 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="19" cy="8" r="3.4" />
                    <path d="M19 2.2v1.3M24.2 8h1.3M22.8 4.2l-.9.9M15.2 4.2l.9.9" />
                    <path d="M8.2 19.5h9.6a3.4 3.4 0 0 0 .5-6.75 4.8 4.8 0 0 0-9.2-1.15A3.9 3.9 0 0 0 8.2 19.5Z" />
                  </svg>
                  <div className="rw-weather-text">
                    <span className="rw-weather-temp">18°C</span>
                    <span className="rw-weather-desc">Little bit cloudy</span>
                  </div>
                </div>
              )}

              <div className="rw-clock" aria-label="Current time and date">
                <span className="rw-clock-time">{clock.time}</span>
                <span className="rw-clock-date">{clock.dateStr}</span>
              </div>

              {!layout.compact && (
                <>
                  <span className="rw-header-rule" aria-hidden="true" />
                  <button
                    type="button"
                    className={`rw-bell-btn${bellMuted ? ' is-muted' : ''}`}
                    aria-label={
                      bellMuted
                        ? 'Unmute room alerts'
                        : 'Mute room alerts'
                    }
                    aria-pressed={bellMuted}
                    onClick={() => setBellMuted((m) => !m)}
                  >
                    <svg
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M15 7.5a5 5 0 1 0-10 0c0 4.5-2 5.75-2 5.75h14s-2-1.25-2-5.75Z" />
                      <path d="M8.5 16a1.7 1.7 0 0 0 3 0" />
                      {bellMuted && <line x1="3" y1="3" x2="17" y2="17" />}
                    </svg>
                  </button>
                </>
              )}
            </div>
          </header>

          {/* View Toggle: Wall / Shelf */}
          <div className="rw-toggle" role="group" aria-label="View mode">
            <button
              type="button"
              className={`rw-toggle-btn${!isShelfMode ? ' is-active' : ''}`}
              aria-pressed={!isShelfMode}
              onClick={putRecordBack}
            >
              Wall
            </button>
            <button
              type="button"
              className={`rw-toggle-btn${isShelfMode ? ' is-active' : ''}`}
              aria-pressed={isShelfMode}
              onClick={() => {
                if (!isShelfMode) {
                  pullRecord(RW_ILLUSTRATED[focusIdx].shelfIndex);
                }
              }}
            >
              Shelf
            </button>
          </div>

          {/* Wall View: 12-cover horizontal strip */}
          <div
            className={`rw-cover-row${isShelfMode ? ' is-hidden' : ''}${
              isDragging ? ' is-dragging' : ''
            }`}
            onPointerDown={handleCoverPointerDown}
            onPointerMove={handleCoverPointerMove}
            onPointerUp={handleCoverPointerUp}
            onPointerCancel={handleCoverPointerUp}
          >
            <div
              className="rw-cover-track"
              style={{
                transform: `translate3d(${coverTrackTranslateX.toFixed(2)}px, 0, 0)`,
              }}
            >
              {RW_ILLUSTRATED.map((rec, idx) => {
                const isFocused = idx === focusIdx;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    className={`rw-cover-item${isFocused ? ' is-focused' : ''}`}
                    aria-label={
                      isFocused
                        ? `Pull ${rec.title} by ${rec.artist}`
                        : `Focus ${rec.title} by ${rec.artist}`
                    }
                    aria-current={isFocused ? 'true' : undefined}
                    onClick={() => handleCoverClick(idx)}
                  >
                    <span className="rw-cover-art">
                      <img
                        src={rec.coverUrl}
                        alt={rec.coverAlt}
                        draggable={false}
                        referrerPolicy="no-referrer"
                      />
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Centred caption directly under the focused cover */}
            <div className="rw-cover-caption" aria-live="polite">
              <span className="rw-cap-artist">{focusedCover.artist}</span>
              <span className="rw-cap-title">{focusedCover.title}</span>
              <span className="rw-cap-year">{focusedCover.year}</span>
            </div>
          </div>

          {/* Shelf View: Title Block (bottom-left of wall above spines) */}
          {pulledRecord && (
            <div
              className={`rw-title-block${showOpenAccessories ? ' is-visible' : ''}`}
            >
              <div className="rw-tb-artist">{pulledRecord.artist}</div>
              <h1 className="rw-tb-title">{pulledRecord.title}</h1>
              <div className="rw-tb-meta">
                {pulledRecord.grade} · LP · €{pulledRecord.price} ·{' '}
                {pulledRecord.year}
              </div>
            </div>
          )}

          {/* Shelf View: Frosted White Player Card (bottom-right of wall) */}
          {pulledRecord && (
            <div
              className={`rw-player${showOpenAccessories ? ' is-visible' : ''}${
                layout.compact ? ' is-compact' : ''
              }`}
              role="region"
              aria-label="Turntable playback controls"
            >
              {!layout.compact && (
                <>
                  <div className="rw-player-thumb">
                    {pulledRecord.coverUrl ? (
                      <img
                        src={pulledRecord.coverUrl}
                        alt={pulledRecord.coverAlt}
                        draggable={false}
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <PlainSleeveSvg record={pulledRecord} compactThumb />
                    )}
                  </div>
                  <div className="rw-player-info">
                    <div className="rw-player-line1">
                      {pulledRecord.title} · {pulledRecord.artist}
                    </div>
                    <div className="rw-player-line2">
                      {pulledRecord.firstTrack}
                    </div>
                  </div>
                  <div
                    className={`rw-eq${isPlaying ? ' is-playing' : ''}`}
                    aria-hidden="true"
                  >
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                </>
              )}

              <div className="rw-player-btns">
                <button
                  type="button"
                  className="rw-pbtn"
                  aria-label="Previous record"
                  onClick={() => stepShelfRecord(-1)}
                >
                  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <rect x="2.5" y="3.5" width="1.8" height="9" rx="0.5" />
                    <path d="M12.5 3.6a.6.6 0 0 1 .9.52v7.76a.6.6 0 0 1-.9.52L5.6 8.52a.6.6 0 0 1 0-1.04l6.9-3.88Z" />
                  </svg>
                </button>

                <button
                  type="button"
                  className="rw-pbtn rw-pbtn-play"
                  aria-label={isPlaying ? 'Pause record' : 'Play record'}
                  aria-pressed={isPlaying}
                  onClick={togglePlayback}
                >
                  {isPlaying ? (
                    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                      <rect x="4" y="3" width="3" height="10" rx="0.7" />
                      <rect x="9" y="3" width="3" height="10" rx="0.7" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                      <path d="M4.6 3.2a.65.65 0 0 1 .98-.56l8.2 4.8a.65.65 0 0 1 0 1.12l-8.2 4.8a.65.65 0 0 1-.98-.56V3.2Z" />
                    </svg>
                  )}
                </button>

                <button
                  type="button"
                  className="rw-pbtn"
                  aria-label="Next record"
                  onClick={() => stepShelfRecord(1)}
                >
                  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <rect x="11.7" y="3.5" width="1.8" height="9" rx="0.5" />
                    <path d="M3.5 3.6a.6.6 0 0 0-.9.52v7.76a.6.6 0 0 0 .9.52l6.9-3.88a.6.6 0 0 0 0-1.04L3.5 3.6Z" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          {/* Low centered hint (hidden while a record is out) */}
          <div
            className={`rw-hint${isShelfMode ? ' is-hidden' : ''}`}
            aria-hidden={isShelfMode}
          >
            Pull a record from the shelf
          </div>
        </div>

        {/* Pulled Record Assembly (positioned in canvas space so unfold rises cleanly from spine at y=669) */}
        {pulledRecord && unfoldStyle && (
          <div
            key={pullKey}
            className={`rw-pulled-stage phase-${pullPhase}`}
            style={unfoldStyle}
          >
            {/* 236px Vinyl Disc sliding 128px right from behind sleeve */}
            <button
              type="button"
              className={`rw-vinyl-btn${showOpenAccessories ? ' is-out' : ''}`}
              aria-label="Play record"
              aria-pressed={isPlaying}
              onClick={togglePlayback}
            >
              <span
                className={`rw-vinyl-disc${isPlaying ? ' is-spinning' : ''}`}
              >
                <span className="rw-vinyl-sheen" aria-hidden="true" />
                <span
                  className="rw-vinyl-label"
                  style={{ backgroundColor: pulledRecord.color }}
                  aria-hidden="true"
                >
                  <span
                    className="rw-vinyl-label-ring"
                    style={{
                      borderColor: pulledRecord.isLightSpine
                        ? 'rgba(23,24,28,0.28)'
                        : 'rgba(246,243,236,0.34)',
                    }}
                  />
                  <span className="rw-vinyl-spindle" />
                </span>
              </span>
            </button>

            {/* Tonearm fading in to the right of the disc */}
            <div
              className={`rw-tonearm${showOpenAccessories ? ' is-visible' : ''}${
                isPlaying ? ' is-playing' : ''
              }`}
              aria-hidden="true"
            >
              <span className="rw-ta-pivot" />
              <span className="rw-ta-arm">
                <span className="rw-ta-rod" />
                <span className="rw-ta-headshell" />
              </span>
            </div>

            {/* 260×260 Unfolding Sleeve */}
            <button
              type="button"
              className={`rw-sleeve-btn phase-${pullPhase}`}
              aria-label="Put the record back"
              onClick={putRecordBack}
            >
              {pulledRecord.coverUrl ? (
                <img
                  src={pulledRecord.coverUrl}
                  alt={pulledRecord.coverAlt}
                  className="rw-sleeve-img"
                  draggable={false}
                  referrerPolicy="no-referrer"
                />
              ) : (
                <PlainSleeveSvg record={pulledRecord} />
              )}
            </button>
          </div>
        )}

        {/* The Shelf: 44 spines standing on the low white ledge (feet at y ≈ 669) */}
        <div
          className="rw-shelf"
          role="region"
          aria-label="Vinyl record shelf"
          style={{
            bottom: `${RW_CANVAS_H - RW_LEDGE_FOOT_Y}px`,
          }}
        >
          {/* Soft blurred contact shadow under the visible spines */}
          <div
            className="rw-shelf-shadow"
            style={{
              left: `${RW_LEDGE_X0 + layout.visibleSpineStart * RW_SPINE_PITCH - 4}px`,
              width: `${
                visibleSpines.length * RW_SPINE_PITCH + 8
              }px`,
            }}
            aria-hidden="true"
          />

          {visibleSpines.map((rec) => {
            const isPulled = pulledShelfIdx === rec.shelfIndex;
            const isHovered = hoveredSpineIdx === rec.shelfIndex;
            const leftPx = RW_LEDGE_X0 + rec.shelfIndex * RW_SPINE_PITCH;

            return (
              <div
                key={rec.id}
                className="rw-spine-slot"
                style={{
                  left: `${leftPx.toFixed(1)}px`,
                  width: `${RW_SPINE_W}px`,
                  height: `${rec.spineHeight}px`,
                  zIndex: isHovered ? 30 : isPulled ? 18 : 5,
                }}
              >
                <button
                  type="button"
                  className={`rw-spine${isPulled ? ' is-pulled' : ''}${
                    rec.isLightSpine ? ' is-light' : ' is-dark'
                  }`}
                  aria-label={`${rec.title} by ${rec.artist}`}
                  aria-pressed={isPulled}
                  style={
                    {
                      backgroundColor: rec.color,
                      '--lean': `${rec.leanDeg}deg`,
                    } as CSSProperties
                  }
                  onMouseEnter={() => setHoveredSpineIdx(rec.shelfIndex)}
                  onMouseLeave={() =>
                    setHoveredSpineIdx((cur) =>
                      cur === rec.shelfIndex ? null : cur
                    )
                  }
                  onFocus={() => setHoveredSpineIdx(rec.shelfIndex)}
                  onBlur={() =>
                    setHoveredSpineIdx((cur) =>
                      cur === rec.shelfIndex ? null : cur
                    )
                  }
                  onClick={() => {
                    if (isPulled) {
                      putRecordBack();
                    } else {
                      pullRecord(rec.shelfIndex);
                    }
                  }}
                >
                  <span className="rw-spine-text">
                    <span className="rw-spine-title">{rec.title}</span>
                    <span className="rw-spine-artist">{rec.artist}</span>
                  </span>
                  <span className="rw-spine-glyph" aria-hidden="true">
                    <span className="rw-spine-glyph-dot" />
                  </span>
                </button>

                {/* Hover / keyboard focus tooltip */}
                {isHovered && !isPulled && (
                  <div className="rw-tooltip" role="tooltip">
                    <span className="rw-tt-title">{rec.title}</span>
                    <span className="rw-tt-artist">{rec.artist}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
