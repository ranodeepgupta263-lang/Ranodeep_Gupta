import { useEffect, useRef, useState, type RefObject } from 'react';
import { computeIrisBladeTransform, openToFStopLabel } from '../utils/apertureMath';

interface ApertureBenchProps {
  scrollRootRef: RefObject<HTMLDivElement | null>;
  reducedMotion: boolean;
}

const IRIS_CX = 220;
const IRIS_CY = 220;
const IRIS_IR = 152;
const BEZEL_TICKS = Array.from({ length: 48 }, (_, i) => i);
const FSTOP_RING_LABELS = ['1.4', '2', '2.8', '4', '5.6', '8', '11', '16'] as const;
const BLADE_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;

export function ApertureBench({ scrollRootRef, reducedMotion }: ApertureBenchProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const irisWrapRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const bladeOuterRefs = useRef<(SVGGElement | null)[]>([]);
  const bladeInnerRefs = useRef<(SVGGElement | null)[]>([]);
  const readoutRef = useRef<HTMLDivElement | null>(null);

  const [stats, setStats] = useState({ cameras: 0, checks: 0, months: 0 });
  const statsStartedRef = useRef(false);

  // Refs for zero-churn iris animation loop
  const visibleRef = useRef(false);
  const hoveredRef = useRef(false);
  const scrollOpenRef = useRef(0.38);
  const curOpenRef = useRef(0.38);
  const lastPaintedOpenRef = useRef(-1);
  const rafRef = useRef<number | null>(null);

  const paintIris = (open: number) => {
    for (let k = 0; k < 9; k++) {
      const t = computeIrisBladeTransform(k, open, IRIS_IR);
      const outer = bladeOuterRefs.current[k];
      const inner = bladeInnerRefs.current[k];
      if (outer) {
        outer.setAttribute(
          'transform',
          `translate(${IRIS_CX} ${IRIS_CY}) rotate(${t.outerAngleDeg.toFixed(2)}) translate(0 ${(-t.ro).toFixed(2)})`
        );
      }
      if (inner) {
        inner.setAttribute('transform', `rotate(${t.innerAngleDeg.toFixed(2)})`);
      }
    }

    if (glowRef.current) {
      const scale = 0.55 + open * 0.65;
      const opacity = 0.22 + open * 0.68;
      glowRef.current.style.transform = `scale(${scale.toFixed(3)})`;
      glowRef.current.style.opacity = opacity.toFixed(3);
    }

    if (readoutRef.current) {
      const fLabel = openToFStopLabel(open);
      const suffix = hoveredRef.current || open > 0.92 ? 'WIDE OPEN' : 'HOVER TO OPEN';
      readoutRef.current.textContent = `${fLabel} · ${suffix}`;
    }
  };

  // Count-up stats over 1.6s when section scrolls into view
  useEffect(() => {
    const section = sectionRef.current;
    const root = scrollRootRef.current;
    if (!section) return;

    const triggerStats = () => {
      if (statsStartedRef.current) return;
      statsStartedRef.current = true;
      if (reducedMotion) {
        setStats({ cameras: 1240, checks: 48, months: 12 });
        return;
      }

      const start = performance.now();
      const duration = 1600;
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        setStats({
          cameras: Math.round(1240 * eased),
          checks: Math.round(48 * eased),
          months: Math.round(12 * eased),
        });
        if (t < 1) {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visibleRef.current = entry.isIntersecting;
          if (entry.isIntersecting) {
            triggerStats();
            ensureLoop();
          }
        }
      },
      { root: root ?? null, threshold: 0.12 }
    );
    io.observe(section);

    // Initial paint
    paintIris(curOpenRef.current);

    const ensureLoop = () => {
      if (rafRef.current !== null) return;
      let lastTs = performance.now();
      const loop = (now: number) => {
        rafRef.current = null;
        if (!visibleRef.current) return;

        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;

        const target = hoveredRef.current ? 1 : scrollOpenRef.current;
        const alpha = reducedMotion ? 1 : 1 - Math.exp(-dt * 9.5);
        curOpenRef.current += (target - curOpenRef.current) * alpha;

        if (Math.abs(curOpenRef.current - lastPaintedOpenRef.current) > 0.0008) {
          lastPaintedOpenRef.current = curOpenRef.current;
          paintIris(curOpenRef.current);
        }

        if (Math.abs(target - curOpenRef.current) > 0.001) {
          rafRef.current = requestAnimationFrame(loop);
        } else {
          curOpenRef.current = target;
          lastPaintedOpenRef.current = target;
          paintIris(target);
        }
      };
      rafRef.current = requestAnimationFrame(loop);
    };

    const onScroll = () => {
      if (!visibleRef.current || !sectionRef.current || !root) return;
      const rect = sectionRef.current.getBoundingClientRect();
      const vh = root.clientHeight || window.innerHeight;
      const progress = Math.max(0, Math.min(1, (vh - rect.top) / (vh + rect.height * 0.55)));
      scrollOpenRef.current = 0.12 + progress * 0.62;
      ensureLoop();
    };

    root?.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    const irisEl = irisWrapRef.current;
    const onEnter = () => {
      hoveredRef.current = true;
      ensureLoop();
    };
    const onLeave = () => {
      hoveredRef.current = false;
      ensureLoop();
    };

    irisEl?.addEventListener('mouseenter', onEnter);
    irisEl?.addEventListener('mouseleave', onLeave);
    irisEl?.addEventListener('focus', onEnter);
    irisEl?.addEventListener('blur', onLeave);

    return () => {
      io.disconnect();
      root?.removeEventListener('scroll', onScroll);
      irisEl?.removeEventListener('mouseenter', onEnter);
      irisEl?.removeEventListener('mouseleave', onLeave);
      irisEl?.removeEventListener('focus', onEnter);
      irisEl?.removeEventListener('blur', onLeave);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [scrollRootRef, reducedMotion]);

  return (
    <section
      id="ar-bench"
      ref={sectionRef}
      className="ar-section ar-bench ar-reveal"
      aria-labelledby="ar-bench-heading"
    >
      <div className="ar-bench-grid">
        <div className="ar-bench-left">
          <p className="ar-label">THE BENCH</p>
          <h2 id="ar-bench-heading" className="ar-section-h2">
            OPENED.
            <br />
            CLEANED.
            <br />
            CALIBRATED.
          </h2>
          <p className="ar-bench-copy">
            No camera leaves our bench untouched. Every body is stripped to its
            brass gear train, cleaned in ultrasonic baths, re-lubricated with
            synthetic clock oils, fitted with fresh light seals and timed across
            every shutter speed on an optical collimator before it ever reaches
            the shelf.
          </p>

          <div className="ar-bench-stats">
            <div className="ar-stat">
              <span className="ar-stat-num">
                {stats.cameras.toLocaleString('en-US')}
              </span>
              <span className="ar-stat-label">CAMERAS SERVICED</span>
            </div>
            <div className="ar-stat">
              <span className="ar-stat-num">{stats.checks}</span>
              <span className="ar-stat-label">POINT CHECK</span>
            </div>
            <div className="ar-stat">
              <span className="ar-stat-num">{stats.months}</span>
              <span className="ar-stat-label">MONTH WARRANTY</span>
            </div>
          </div>
        </div>

        <div className="ar-bench-right">
          <div
            ref={irisWrapRef}
            className="ar-iris-wrap"
            tabIndex={0}
            role="img"
            aria-label="Interactive 9-blade camera aperture iris — hover or focus to open wide"
          >
            <div ref={glowRef} className="ar-iris-glow" aria-hidden="true" />
            <svg
              className="ar-iris-svg"
              viewBox="0 0 440 440"
              fill="none"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="ar-iris-core" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#9fbcff" />
                  <stop offset="48%" stopColor="#3d7bff" />
                  <stop offset="100%" stopColor="#0a1430" />
                </radialGradient>
                <linearGradient id="ar-blade-a" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#1b1e25" />
                  <stop offset="100%" stopColor="#0e1014" />
                </linearGradient>
                <linearGradient id="ar-blade-b" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#23262f" />
                  <stop offset="100%" stopColor="#12141a" />
                </linearGradient>
                <clipPath id="ar-iris-clip">
                  <circle cx={IRIS_CX} cy={IRIS_CY} r={IRIS_IR} />
                </clipPath>
              </defs>

              {/* Outer knurled bezel */}
              <circle
                cx={IRIS_CX}
                cy={IRIS_CY}
                r="208"
                fill="#101216"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
              />
              <circle
                cx={IRIS_CX}
                cy={IRIS_CY}
                r="194"
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="1"
              />

              {/* 48 bezel knurl ticks */}
              {BEZEL_TICKS.map((tick) => {
                const rad = (tick / 48) * Math.PI * 2;
                const inner = tick % 6 === 0 ? 193 : 199;
                const outer = 207;
                return (
                  <line
                    key={tick}
                    x1={IRIS_CX + Math.cos(rad) * inner}
                    y1={IRIS_CY + Math.sin(rad) * inner}
                    x2={IRIS_CX + Math.cos(rad) * outer}
                    y2={IRIS_CY + Math.sin(rad) * outer}
                    stroke={
                      tick % 6 === 0
                        ? 'rgba(255,255,255,0.34)'
                        : 'rgba(255,255,255,0.14)'
                    }
                    strokeWidth={tick % 6 === 0 ? 1.5 : 1}
                  />
                );
              })}

              {/* F-stop ring numerals 1.4 to 16 */}
              {FSTOP_RING_LABELS.map((label, idx) => {
                const deg = -140 + idx * 40;
                const rad = (deg * Math.PI) / 180;
                const rText = 175;
                const tx = IRIS_CX + Math.cos(rad) * rText;
                const ty = IRIS_CY + Math.sin(rad) * rText;
                return (
                  <text
                    key={label}
                    x={tx}
                    y={ty}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={label === '1.4' ? '#7aa4ff' : 'rgba(238,240,243,0.52)'}
                    fontFamily="'Barlow Semi Condensed', sans-serif"
                    fontSize="11"
                    fontWeight="600"
                    letterSpacing="0.12em"
                    transform={`rotate(${deg + 90} ${tx} ${ty})`}
                  >
                    {label}
                  </text>
                );
              })}

              {/* Inner rim */}
              <circle
                cx={IRIS_CX}
                cy={IRIS_CY}
                r={IRIS_IR + 4}
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="1.5"
              />

              {/* Blue lit optical core */}
              <circle cx={IRIS_CX} cy={IRIS_CY} r={IRIS_IR} fill="url(#ar-iris-core)" />

              {/* 9 clipped half-plane blades */}
              <g clipPath="url(#ar-iris-clip)">
                {BLADE_INDICES.map((k) => (
                  <g
                    key={k}
                    ref={(el) => {
                      bladeOuterRefs.current[k] = el;
                    }}
                  >
                    <g
                      ref={(el) => {
                        bladeInnerRefs.current[k] = el;
                      }}
                    >
                      <rect
                        x="-260"
                        y="-260"
                        width="520"
                        height="260"
                        fill={k % 2 === 0 ? 'url(#ar-blade-a)' : 'url(#ar-blade-b)'}
                      />
                      <line
                        x1="-260"
                        y1="0"
                        x2="260"
                        y2="0"
                        stroke="rgba(165, 198, 255, 0.36)"
                        strokeWidth="1.25"
                      />
                    </g>
                  </g>
                ))}
              </g>
            </svg>
            <div ref={readoutRef} className="ar-iris-readout">
              f/2.8 · HOVER TO OPEN
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
