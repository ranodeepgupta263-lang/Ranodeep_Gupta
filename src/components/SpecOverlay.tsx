import type { CSSProperties } from 'react';

export interface ActiveSpec {
  id: string;
  title: string;
  specs: [string, string, string];
  clickX: number;
  clickY: number;
}

interface SpecOverlayProps {
  activeSpec: ActiveSpec | null;
  viewport: { vw: number; vh: number };
  onCloseSpec: () => void;
}

export function SpecOverlay({
  activeSpec,
  viewport,
  onCloseSpec,
}: SpecOverlayProps) {
  const isCompact = viewport.vw < 640;

  let specStyle: CSSProperties = {};
  if (activeSpec) {
    if (isCompact) {
      specStyle = {
        left: '50%',
        bottom: '16px',
        top: 'auto',
        marginLeft: `-${Math.min(260, viewport.vw - 32) / 2}px`,
      };
    } else {
      const cardW = 260;
      const estH = 178;
      const pad = 16;

      let left = activeSpec.clickX + 20;
      if (left + cardW > viewport.vw - pad) {
        left = activeSpec.clickX - cardW - 20;
      }
      left = Math.max(pad, Math.min(viewport.vw - cardW - pad, left));

      let top = activeSpec.clickY - estH / 2;
      top = Math.max(pad, Math.min(viewport.vh - estH - pad, top));

      specStyle = {
        left: `${Math.round(left)}px`,
        top: `${Math.round(top)}px`,
      };
    }
  }

  return (
    <aside
      id="spec"
      role="dialog"
      aria-modal="false"
      aria-label={activeSpec ? `${activeSpec.title} specifications` : 'Kit specifications'}
      aria-hidden={!activeSpec}
      className={activeSpec ? 'open' : undefined}
      style={specStyle}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {activeSpec && (
        <>
          <div className="spec-head">
            <div className="spec-title-wrap">
              <span className="spec-sq" aria-hidden="true" />
              <h2 className="spec-title">{activeSpec.title}</h2>
            </div>
            <button
              type="button"
              className="spec-close"
              aria-label="Close specifications"
              onClick={onCloseSpec}
            >
              ×
            </button>
          </div>
          <ul className="spec-list">
            {activeSpec.specs.map((line, i) => (
              <li key={i} className="spec-item">
                {line}
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}
