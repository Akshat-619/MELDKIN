import React, { useEffect, useRef } from 'react';

interface MediaStreamTileProps {
  stream: MediaStream | null;
  muted?: boolean;
  mirror?: boolean;
  fit?: 'cover' | 'contain';
  className?: string;
  /**
   * When true, renders ONLY video (always muted) so a dedicated RemoteAudioSink
   * handles audio playback cleanly without autoplay conflicts.
   */
  videoOnly?: boolean;
  onAudioBlocked?: (blocked: boolean) => void;
}

export const MediaStreamTile: React.FC<MediaStreamTileProps> = ({
  stream,
  muted = false,
  mirror = false,
  fit = 'cover',
  className = '',
  videoOnly = false,
  onAudioBlocked,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    let removeUnlock: (() => void) | null = null;
    const effectiveMuted = videoOnly ? true : muted;

    const tryPlay = () => {
      if (!el.srcObject) return;
      el.muted = effectiveMuted;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.then(() => {
          if (!effectiveMuted) onAudioBlocked?.(false);
        }).catch(() => {
          if (!effectiveMuted) {
            onAudioBlocked?.(true);
            el.muted = true;
            el.play().catch(() => {});
            if (removeUnlock) removeUnlock();
            const unlock = () => {
              removeUnlock = null;
              el.muted = effectiveMuted;
              el.play()
                .then(() => onAudioBlocked?.(false))
                .catch(() => {});
            };
            removeUnlock = () => {
              document.removeEventListener('pointerdown', unlock);
              document.removeEventListener('keydown', unlock);
            };
            document.addEventListener('pointerdown', unlock, { once: true });
            document.addEventListener('keydown', unlock, { once: true });
          }
        });
      }
    };

    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }

    if (stream) {
      tryPlay();
      const handleTrackChange = () => tryPlay();
      stream.addEventListener('addtrack', handleTrackChange);
      stream.addEventListener('removetrack', handleTrackChange);
      return () => {
        if (removeUnlock) removeUnlock();
        stream.removeEventListener('addtrack', handleTrackChange);
        stream.removeEventListener('removetrack', handleTrackChange);
      };
    }

    return () => {
      if (removeUnlock) removeUnlock();
    };
  }, [stream, muted, videoOnly, onAudioBlocked]);

  if (!stream) return null;

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={videoOnly ? true : muted}
      className={`${fit === 'contain' ? 'object-contain' : 'object-cover'} ${
        mirror ? 'scale-x-[-1]' : ''
      } ${className}`}
    />
  );
};

interface RemoteAudioSinkProps {
  stream: MediaStream | null;
  muted?: boolean;
  /** Increment to force an immediate replay attempt from a user gesture button. */
  unlockSignal?: number;
  onBlockedChange?: (blocked: boolean) => void;
}

/**
 * Dedicated hidden <audio> element for WebRTC remote voice tracks.
 * Separating audio from <video> guarantees remote voice plays reliably
 * even when cameras are off, hidden, or re-rendering.
 */
export const RemoteAudioSink: React.FC<RemoteAudioSinkProps> = ({
  stream,
  muted = false,
  unlockSignal = 0,
  onBlockedChange,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const onBlockedRef = useRef(onBlockedChange);
  onBlockedRef.current = onBlockedChange;

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    let removeUnlock: (() => void) | null = null;
    let cancelled = false;

    const tryPlay = () => {
      if (cancelled || !stream) return;
      el.muted = muted;
      el.volume = 1;
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) return;

      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (!cancelled) onBlockedRef.current?.(false);
        }).catch(() => {
          if (cancelled || muted) return;
          onBlockedRef.current?.(true);
          if (removeUnlock) removeUnlock();
          const unlock = () => {
            removeUnlock = null;
            if (cancelled) return;
            el.muted = muted;
            el.volume = 1;
            el.play()
              .then(() => {
                if (!cancelled) onBlockedRef.current?.(false);
              })
              .catch(() => {});
          };
          removeUnlock = () => {
            document.removeEventListener('pointerdown', unlock);
            document.removeEventListener('keydown', unlock);
          };
          document.addEventListener('pointerdown', unlock, { once: true });
          document.addEventListener('keydown', unlock, { once: true });
        });
      }
    };

    if (stream) {
      let boundAudioKey = '';
      const syncAudioTracks = () => {
        if (cancelled) return;
        const nextAudio = stream.getAudioTracks().filter((t) => t.readyState !== 'ended');
        const nextKey = nextAudio.map((t) => t.id).sort().join('|');
        if (nextKey !== boundAudioKey) {
          boundAudioKey = nextKey;
          el.srcObject = nextAudio.length > 0 ? new MediaStream(nextAudio) : null;
        }
        el.muted = muted;
        el.volume = 1;
        if (!muted && nextAudio.length > 0) tryPlay();
      };

      syncAudioTracks();

      const onTrackEvent = () => syncAudioTracks();
      const attachedTracks = stream.getAudioTracks();
      stream.addEventListener('addtrack', onTrackEvent);
      stream.addEventListener('removetrack', onTrackEvent);
      attachedTracks.forEach((t) => t.addEventListener('unmute', onTrackEvent));

      return () => {
        cancelled = true;
        if (removeUnlock) removeUnlock();
        stream.removeEventListener('addtrack', onTrackEvent);
        stream.removeEventListener('removetrack', onTrackEvent);
        attachedTracks.forEach((t) => t.removeEventListener('unmute', onTrackEvent));
      };
    }

    el.srcObject = null;
    onBlockedRef.current?.(false);
    return () => {
      cancelled = true;
      if (removeUnlock) removeUnlock();
    };
  }, [stream, muted, unlockSignal]);

  if (!stream) return null;

  return <audio ref={audioRef} autoPlay playsInline muted={muted} />;
};
