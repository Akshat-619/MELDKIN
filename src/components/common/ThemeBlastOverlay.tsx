import React from 'react';
import { createPortal } from 'react-dom';

export interface ThemeBlast {
  id: number;
  phase: 'drop' | 'blast' | 'blastFallback';
  canvas: string;
  accent: string;
}

export const BLAST_RING_SIZE = 420;
export const BLAST_SMOKE_SIZE = 320;
export const BLAST_FLASH_SIZE = 120;
export const BLAST_SPARKS_SIZE = 280;

interface ThemeBlastOverlayProps {
  blast: ThemeBlast;
}

const SPARK_CONFIG = [
  { angle: 0, dist: 118, len: 26, bright: true },
  { angle: 28, dist: 92, len: 16, bright: false },
  { angle: 58, dist: 126, len: 28, bright: true },
  { angle: 88, dist: 88, len: 14, bright: false },
  { angle: 116, dist: 114, len: 24, bright: true },
  { angle: 148, dist: 96, len: 18, bright: false },
  { angle: 182, dist: 122, len: 26, bright: true },
  { angle: 214, dist: 90, len: 15, bright: false },
  { angle: 246, dist: 124, len: 27, bright: true },
  { angle: 278, dist: 94, len: 17, bright: false },
  { angle: 310, dist: 116, len: 24, bright: true },
  { angle: 338, dist: 86, len: 14, bright: false },
];

const SMOKE_PUFFS = [
  { x: -46, y: -22, size: 128, core: 'rgba(54,48,52,0.72)' },
  { x: 42, y: -28, size: 140, core: 'rgba(48,43,46,0.68)' },
  { x: -24, y: 30, size: 124, core: 'rgba(42,38,40,0.65)' },
  { x: 34, y: 26, size: 132, core: 'rgba(58,52,55,0.64)' },
  { x: 0, y: -8, size: 156, core: 'accent' },
];

export const ThemeBlastOverlay: React.FC<ThemeBlastOverlayProps> = ({ blast }) => {
  const isFallback = blast.phase === 'blastFallback';

  const content =
    blast.phase === 'drop' ? (
      <div
        key={`drop-${blast.id}`}
        aria-hidden="true"
        className="fixed inset-0 z-[9999] pointer-events-none overflow-hidden"
      >
        {/* Dropping rocket from top-center to exact screen center */}
        <div className="theme-missile-drop absolute left-1/2 top-0 -ml-5 flex flex-col items-center will-change-transform">
          <div
            className="w-3 h-28 rounded-full opacity-95 -mb-2"
            style={{
              background: `linear-gradient(to bottom, transparent 0%, ${blast.accent} 60%, #ffffff 100%)`,
              filter: `drop-shadow(0 0 10px ${blast.accent})`,
            }}
          />
          <svg
            width="40"
            height="64"
            viewBox="0 0 40 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            style={{ filter: `drop-shadow(0 6px 16px ${blast.accent})` }}
          >
            <path d="M12 10L3 2L6 20H12V10Z" fill={blast.accent} />
            <path d="M28 10L37 2L34 20H28V10Z" fill={blast.accent} />
            <rect x="18" y="2" width="4" height="14" rx="2" fill="#1f2937" />
            <path
              d="M12 14C12 9.58172 15.5817 6 20 6C24.4183 6 28 9.58172 28 14V38L20 62L12 38V14Z"
              fill="#f8fafc"
              stroke="#0f172a"
              strokeWidth="2"
            />
            <path d="M12 36H28L20 60L12 36Z" fill={blast.accent} />
            <rect x="14" y="18" width="12" height="5" fill={blast.accent} />
            <circle cx="20" cy="29" r="3.2" fill="#0f172a" stroke="#ffffff" strokeWidth="1.5" />
          </svg>
        </div>
      </div>
    ) : (
      <div
        key={`${blast.phase}-${blast.id}`}
        aria-hidden="true"
        className={`fixed inset-0 z-[9999] pointer-events-none overflow-hidden ${
          isFallback ? '' : 'theme-blast-vt-host'
        }`}
      >
        {/* Compact faded smoke puffs clustered around the center impact */}
        <div
          className={`fixed left-1/2 top-1/2 pointer-events-none ${isFallback ? 'theme-fb-smoke' : ''}`}
          style={{
            width: BLAST_SMOKE_SIZE,
            height: BLAST_SMOKE_SIZE,
            marginLeft: -BLAST_SMOKE_SIZE / 2,
            marginTop: -BLAST_SMOKE_SIZE / 2,
            ...(isFallback ? {} : { viewTransitionName: 'meldkin-blast-smoke' }),
          }}
        >
          {SMOKE_PUFFS.map((puff, i) => (
            <div
              key={i}
              className="absolute rounded-full"
              style={{
                width: puff.size,
                height: puff.size,
                left: BLAST_SMOKE_SIZE / 2 + puff.x - puff.size / 2,
                top: BLAST_SMOKE_SIZE / 2 + puff.y - puff.size / 2,
                background: `radial-gradient(circle, ${puff.core === 'accent' ? blast.accent : puff.core} 0%, rgba(28,24,26,0.3) 56%, transparent 100%)`,
                filter: 'blur(22px)',
              }}
            />
          ))}
        </div>

        {/* Soft secondary compression echo */}
        <div
          className={`fixed left-1/2 top-1/2 rounded-full pointer-events-none ${isFallback ? 'theme-fb-echo' : ''}`}
          style={{
            width: BLAST_RING_SIZE,
            height: BLAST_RING_SIZE,
            marginLeft: -BLAST_RING_SIZE / 2,
            marginTop: -BLAST_RING_SIZE / 2,
            background: `radial-gradient(circle, transparent 84%, rgba(255,255,255,0.42) 93%, ${blast.accent} 96.5%, transparent 100%)`,
            ...(isFallback ? {} : { viewTransitionName: 'meldkin-blast-echo' }),
          }}
        />

        {/* Crisp short radial embers */}
        <div
          className={`fixed left-1/2 top-1/2 pointer-events-none ${isFallback ? 'theme-fb-spark' : ''}`}
          style={{
            width: BLAST_SPARKS_SIZE,
            height: BLAST_SPARKS_SIZE,
            marginLeft: -BLAST_SPARKS_SIZE / 2,
            marginTop: -BLAST_SPARKS_SIZE / 2,
            ...(isFallback ? {} : { viewTransitionName: 'meldkin-blast-sparks' }),
          }}
        >
          {SPARK_CONFIG.map((s) => (
            <div
              key={s.angle}
              className="absolute left-1/2 top-1/2 origin-left"
              style={{ transform: `rotate(${s.angle}deg)` }}
            >
              <div
                className="rounded-full"
                style={{
                  width: s.len,
                  height: s.bright ? 4 : 3,
                  marginTop: s.bright ? -2 : -1.5,
                  marginLeft: s.dist - s.len,
                  background: s.bright ? '#fff7ed' : blast.accent,
                  boxShadow: `0 0 10px ${blast.accent}`,
                }}
              />
            </div>
          ))}
        </div>

        {/* Main shockwave rim synced pixel-for-pixel with the expanding color reveal */}
        <div
          className={`fixed left-1/2 top-1/2 rounded-full pointer-events-none ${isFallback ? 'theme-fb-ring' : ''}`}
          style={{
            width: BLAST_RING_SIZE,
            height: BLAST_RING_SIZE,
            marginLeft: -BLAST_RING_SIZE / 2,
            marginTop: -BLAST_RING_SIZE / 2,
            background: `radial-gradient(circle, transparent 88%, rgba(255,255,255,0.18) 93%, ${blast.accent} 96.5%, rgba(255,255,255,0.85) 98.2%, transparent 100%)`,
            filter: 'blur(1.5px)',
            ...(isFallback ? {} : { viewTransitionName: 'meldkin-blast-ring' }),
          }}
        />

        {/* Tight white-hot impact flash core */}
        <div
          className={`fixed left-1/2 top-1/2 rounded-full pointer-events-none ${isFallback ? 'theme-fb-core' : ''}`}
          style={{
            width: BLAST_FLASH_SIZE,
            height: BLAST_FLASH_SIZE,
            marginLeft: -BLAST_FLASH_SIZE / 2,
            marginTop: -BLAST_FLASH_SIZE / 2,
            background: `radial-gradient(circle, rgba(255,255,255,0.98) 0%, ${blast.accent} 44%, transparent 100%)`,
            filter: 'blur(8px)',
            ...(isFallback ? {} : { viewTransitionName: 'meldkin-blast-flash' }),
          }}
        />
      </div>
    );

  if (typeof document === 'undefined') return content;
  return createPortal(content, document.body);
};
