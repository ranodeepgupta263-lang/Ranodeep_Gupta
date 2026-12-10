import type { CSSProperties, RefObject } from 'react';

interface WordmarkProps {
  wmRef: RefObject<HTMLDivElement | null>;
  g1Ref: RefObject<HTMLDivElement | null>;
  g2Ref: RefObject<HTMLDivElement | null>;
  showSlices: boolean;
  g1Revealed: boolean;
  g2Revealed: boolean;
}

const SLICE_CONFIG = [
  { sx: '-92px', sd: '0ms' },
  { sx: '118px', sd: '28ms' },
  { sx: '-64px', sd: '52ms' },
  { sx: '126px', sd: '18ms' },
  { sx: '-108px', sd: '44ms' },
  { sx: '54px', sd: '64ms' },
] as const;

export function Wordmark({
  wmRef,
  g1Ref,
  g2Ref,
  showSlices,
  g1Revealed,
  g2Revealed,
}: WordmarkProps) {
  return (
    <div id="wm" ref={wmRef} aria-hidden="true">
      <span className="band">MONS</span>

      {showSlices &&
        SLICE_CONFIG.map((cfg, j) => {
          const topPct = (j * 100) / 6;
          const bottomPct = ((5 - j) * 100) / 6;
          return (
            <span
              key={j}
              className="slice"
              style={
                {
                  clipPath: `inset(${topPct.toFixed(3)}% 0 ${bottomPct.toFixed(3)}% 0)`,
                  '--sx': cfg.sx,
                  '--sd': cfg.sd,
                } as CSSProperties
              }
            >
              MONS
            </span>
          );
        })}

      <div
        ref={g1Ref}
        className={`glass glass-1 rv${g1Revealed ? ' rv-in' : ''}`}
        style={{ '--rvy': '8px' } as CSSProperties}
      />

      <div
        ref={g2Ref}
        className={`glass glass-2 rv${g2Revealed ? ' rv-in' : ''}`}
        style={{ '--rvy': '8px' } as CSSProperties}
      >
        <svg
          className="glass-2-chamfer"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
        >
          <line
            x1="0"
            y1="11.5"
            x2="11.5"
            y2="0"
            stroke="rgba(255,255,255,0.88)"
            strokeWidth="1.4"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="glass-2-hatch" />
      </div>
    </div>
  );
}
