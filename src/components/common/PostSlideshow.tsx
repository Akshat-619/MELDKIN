import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Images } from 'lucide-react';
import { SOCIAL_PHOTO_FRAME_CLASS } from './SocialMediaFrame';

interface PostSlideshowProps {
  images: string[];
  loading?: boolean;
  expectedCount?: number;
  alt?: string;
  compact?: boolean;
  activeIndex?: number;
  onIndexChange?: (idx: number) => void;
  overlayTopLeft?: React.ReactNode;
  className?: string;
}

export const PostSlideshow: React.FC<PostSlideshowProps> = ({
  images,
  loading = false,
  expectedCount = 1,
  alt = 'Post photo',
  compact = false,
  activeIndex,
  onIndexChange,
  overlayTopLeft,
  className = '',
}) => {
  const [internalIndex, setInternalIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const count = images.length;
  const isControlled = typeof activeIndex === 'number';
  const index = isControlled
    ? Math.max(0, Math.min(Math.max(0, count - 1), activeIndex))
    : internalIndex;

  const setIndex = (next: number | ((cur: number) => number)) => {
    const resolved = typeof next === 'function' ? next(index) : next;
    const clamped = count > 0 ? (resolved + count) % count : 0;
    if (!isControlled) setInternalIndex(clamped);
    onIndexChange?.(clamped);
  };

  useEffect(() => {
    if (!isControlled && internalIndex >= count && count > 0) {
      setInternalIndex(0);
    }
  }, [count, internalIndex, isControlled]);

  if (count === 0) {
    if (!loading) return null;
    return (
      <div
        className={`${SOCIAL_PHOTO_FRAME_CLASS(compact)} animate-pulse !bg-subtle flex items-center justify-center ${className}`}
      >
        <div className="flex items-center gap-2 text-xs font-medium text-muted">
          <Images className="w-4 h-4" />
          <span>
            Loading {expectedCount > 1 ? `${expectedCount} photos…` : 'photo…'}
          </span>
        </div>
      </div>
    );
  }

  const goPrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setIndex((i) => i - 1);
  };

  const goNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setIndex((i) => i + 1);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || count <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 40) {
      if (delta < 0) {
        setIndex((i) => i + 1);
      } else {
        setIndex((i) => i - 1);
      }
    }
  };

  // Windowed dot indicators when there are many photos (> 8)
  const maxDots = 7;
  let startDot = 0;
  if (count > maxDots) {
    startDot = Math.max(0, Math.min(count - maxDots, index - Math.floor(maxDots / 2)));
  }
  const dotIndices = Array.from(
    { length: Math.min(count, maxDots) },
    (_, offset) => startDot + offset
  );

  const currentSrc = images[index] || images[0];

  return (
    <div
      className={`${SOCIAL_PHOTO_FRAME_CLASS(compact)} group ${className}`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <img
        src={currentSrc}
        alt={count > 1 ? `${alt} ${index + 1} of ${count}` : alt}
        draggable={false}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover object-center bg-neutral-950 block"
      />

      {overlayTopLeft}

      {count > 1 && (
        <>
          <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/70 text-white text-[11px] font-mono tabular-nums backdrop-blur-sm pointer-events-none">
            {index + 1} / {count}
          </div>

          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous photo"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-md flex items-center justify-center transition-opacity sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={goNext}
            aria-label="Next photo"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-md flex items-center justify-center transition-opacity sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/45 backdrop-blur-sm">
            {dotIndices.map((dotIdx) => {
              const active = dotIdx === index;
              return (
                <button
                  key={dotIdx}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIndex(dotIdx);
                  }}
                  aria-label={`Go to photo ${dotIdx + 1}`}
                  className={`rounded-full transition-all cursor-pointer ${
                    active
                      ? 'w-2 h-2 bg-white'
                      : 'w-1.5 h-1.5 bg-white/55 hover:bg-white/85'
                  }`}
                />
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
