import type { VinylRecord } from '../utils/recordWallData';

interface PlainSleeveSvgProps {
  record: VinylRecord;
  compactThumb?: boolean;
}

/**
 * Drawn square graphic sleeve for the 32 plain albums:
 * - Own colour ground
 * - Artist name in bold caps top-left
 * - Year in mono top-right
 * - Title in bold bottom-left
 * - One of 5 motifs in a slightly lighter or darker shade:
 *   rings | stripes | sun | dots | bars
 */
export function PlainSleeveSvg({ record, compactThumb = false }: PlainSleeveSvgProps) {
  const fg = record.isLightSpine ? '#17181c' : '#f6f3ec';
  const motifFill = record.isLightSpine
    ? 'rgba(23, 24, 28, 0.13)'
    : 'rgba(255, 255, 255, 0.16)';
  const motifStroke = record.isLightSpine
    ? 'rgba(23, 24, 28, 0.17)'
    : 'rgba(255, 255, 255, 0.2)';
  const motif = record.motif ?? 'rings';
  const clipId = `rw-plain-clip-${record.id}${compactThumb ? '-t' : ''}`;

  return (
    <svg
      viewBox="0 0 260 260"
      className="rw-plain-sleeve-svg"
      role="img"
      aria-label={record.coverAlt}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="0" y="0" width="260" height="260" />
        </clipPath>
      </defs>

      <rect x="0" y="0" width="260" height="260" fill={record.color} />

      {/* Subtle paper grain / edge sheen */}
      <rect
        x="0"
        y="0"
        width="260"
        height="260"
        fill="none"
        stroke={record.isLightSpine ? 'rgba(23,24,28,0.08)' : 'rgba(255,255,255,0.1)'}
        strokeWidth="2"
      />

      {/* Graphic motif */}
      <g clipPath={`url(#${clipId})`}>
        {motif === 'rings' && (
          <g fill="none" stroke={motifStroke} strokeWidth="6">
            {[26, 48, 70, 92, 114].map((r) => (
              <circle key={r} cx="144" cy="126" r={r} />
            ))}
          </g>
        )}

        {motif === 'stripes' && (
          <g fill={motifFill} transform="rotate(-28 130 130)">
            {[-90, -54, -18, 18, 54, 90, 126, 162, 198, 234, 270].map((x) => (
              <rect key={x} x={x} y="-60" width="16" height="380" />
            ))}
          </g>
        )}

        {motif === 'sun' && (
          <g>
            <circle cx="136" cy="116" r="52" fill={motifFill} />
            <rect x="0" y="148" width="260" height="44" fill={motifStroke} />
            <rect x="0" y="196" width="260" height="10" fill={motifFill} />
          </g>
        )}

        {motif === 'dots' && (
          <g fill={motifFill}>
            {[0, 1, 2, 3, 4].map((row) =>
              [0, 1, 2, 3, 4].map((col) => {
                const dist = Math.hypot(row - 2, col - 2);
                const r = Math.max(3.5, 13.5 - dist * 3.1);
                return (
                  <circle
                    key={`${row}-${col}`}
                    cx={48 + col * 41}
                    cy={56 + row * 34}
                    r={r.toFixed(1)}
                  />
                );
              })
            )}
          </g>
        )}

        {motif === 'bars' && (
          <g fill={motifFill}>
            {[36, 72, 108, 60, 124, 94, 48, 112, 78, 40].map((h, idx) => (
              <rect
                key={idx}
                x={32 + idx * 20.5}
                y={130 - h / 2}
                width="11"
                height={h}
                rx="5.5"
              />
            ))}
          </g>
        )}
      </g>

      {/* Typography (omitted on tiny 40px thumbnail for crispness) */}
      {!compactThumb && (
        <>
          <text
            x="18"
            y="29"
            fill={fg}
            fontFamily="'Manrope', 'Helvetica Neue', Arial, sans-serif"
            fontSize="11.5"
            fontWeight="800"
            letterSpacing="0.08em"
          >
            {record.artist.toUpperCase()}
          </text>

          <text
            x="242"
            y="29"
            textAnchor="end"
            fill={fg}
            fillOpacity="0.72"
            fontFamily="'JetBrains Mono', ui-monospace, Menlo, monospace"
            fontSize="10.5"
            fontWeight="500"
          >
            {record.year}
          </text>

          <text
            x="18"
            y="238"
            fill={fg}
            fontFamily="'Manrope', 'Helvetica Neue', Arial, sans-serif"
            fontSize="21"
            fontWeight="800"
            letterSpacing="-0.03em"
          >
            {record.title}
          </text>
        </>
      )}
    </svg>
  );
}
