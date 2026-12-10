import { useMemo } from 'react';
import type { CSSProperties } from 'react';

interface LoaderProps {
  visible: boolean;
  barPhase: 0 | 1 | 2;
  wiping: boolean;
}

const LETTERS = ['M', 'O', 'N', 'S'] as const;

export function Loader({ visible, barPhase, wiping }: LoaderProps) {
  // 10 horizontal strips with deterministic-looking staggered random delays (0..170ms)
  const strips = useMemo(
    () =>
      Array.from({ length: 10 }, (_, idx) => ({
        idx,
        dir: idx % 2 === 0 ? '-104%' : '104%',
        delay: `${Math.round(((idx * 67 + 23) % 10) * 18.8)}ms`,
      })),
    []
  );

  if (!visible) return null;

  return (
    <div id="ld" className={wiping ? 'wipe' : undefined} aria-hidden="true">
      <div className="ld-strips">
        {strips.map((s) => (
          <div
            key={s.idx}
            className="ld-strip"
            style={
              {
                '--ld-dir': s.dir,
                '--ld-delay': s.delay,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <div className="ld-word">
        {LETTERS.map((ch, idx) => (
          <span
            key={idx}
            className={idx === 0 ? 'ld-char ld-char-first' : 'ld-char'}
            style={{ '--cd': `${40 + idx * 70}ms` } as CSSProperties}
          >
            {idx === 0 && <span className="ld-ghost">{ch}</span>}
            {ch}
          </span>
        ))}
      </div>

      <div
        className={`ld-bar${barPhase === 1 ? ' phase-1' : barPhase === 2 ? ' phase-2' : ''}`}
      />
    </div>
  );
}
