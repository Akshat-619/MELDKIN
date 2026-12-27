import React from 'react';
import { formatVideoDuration } from '../../lib/mediaUpload';

/**
 * Dedicated fixed aspect frames for Social media posts & composer previews.
 * Photos use a 4:5 portrait frame; videos use a taller, narrower 9:16 frame.
 * Frames are strictly locked (no expand/minimize/fullscreen controls) so
 * previews match the published feed exactly.
 */
export const SOCIAL_PHOTO_FRAME_LABEL = '4:5';
export const SOCIAL_VIDEO_FRAME_LABEL = '9:16';

export const SOCIAL_PHOTO_FRAME_CLASS = (compact = false) =>
  `relative w-full ${
    compact ? 'max-w-[240px]' : 'max-w-[460px]'
  } mx-auto aspect-[4/5] overflow-hidden rounded-2xl border border-line bg-neutral-950 select-none`;

export const SOCIAL_VIDEO_FRAME_CLASS = (compact = false) =>
  `relative w-full ${
    compact ? 'max-w-[180px]' : 'max-w-[320px]'
  } mx-auto aspect-[9/16] overflow-hidden rounded-2xl border border-line bg-neutral-950 select-none`;

interface SocialPhotoFrameProps {
  compact?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const SocialPhotoFrame: React.FC<SocialPhotoFrameProps> = ({
  compact = false,
  className = '',
  children,
}) => {
  return (
    <div className={`${SOCIAL_PHOTO_FRAME_CLASS(compact)} ${className}`}>
      {children}
    </div>
  );
};

interface SocialVideoFrameProps {
  src: string;
  duration?: number;
  maxDurationLabel?: string;
  compact?: boolean;
  className?: string;
  overlayTopRight?: React.ReactNode;
}

export const SocialVideoFrame: React.FC<SocialVideoFrameProps> = ({
  src,
  duration,
  maxDurationLabel,
  compact = false,
  className = '',
  overlayTopRight,
}) => {
  const showDuration = typeof duration === 'number' && duration > 0;

  return (
    <div className={`${SOCIAL_VIDEO_FRAME_CLASS(compact)} ${className}`}>
      <video
        src={src}
        controls
        playsInline
        preload="metadata"
        controlsList="nofullscreen nodownload noplaybackrate"
        disablePictureInPicture
        className="w-full h-full object-cover object-center bg-neutral-950 block"
      />
      {showDuration && (
        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/70 text-white text-[11px] font-mono tabular-nums backdrop-blur-sm pointer-events-none">
          {formatVideoDuration(duration)}
          {maxDurationLabel ? ` / ${maxDurationLabel}` : ''}
        </span>
      )}
      {overlayTopRight}
    </div>
  );
};
