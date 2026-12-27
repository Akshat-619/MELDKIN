import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Film,
  Image as ImageIcon,
  Loader2,
  Smile,
  Sparkles,
  X,
} from 'lucide-react';
import {
  compressImageToDataUrl,
  formatVideoDuration,
  readVideoDuration,
  uploadVideoToStorage,
  validateVideoFile,
} from '../../lib/mediaUpload';
import type { ChatMediaAttachment, ChatMediaType } from '../../lib/meldkinDb';
import {
  CHAT_STICKERS,
  ChatStickerBadge,
  STICKER_PACK_META,
  buildStickerUrl,
  getStickerByUrl,
  type ChatStickerDef,
} from './chatStickers';

const EMOJI_TABS: Array<{ id: string; label: string; emojis: string[] }> = [
  {
    id: 'faces',
    label: 'Faces',
    emojis: [
      '😀', '😂', '🤣', '😅', '😊', '😍', '🥰', '😎',
      '🤩', '🥳', '🤔', '🤨', '😴', '🤯', '😭', '😤',
      '😱', '🤭', '🫠', '🫡', '😬', '🙄', '😇', '🤠',
      '🥺', '😈', '💀', '👻', '🤡', '🥶', '🥵', '🤓',
    ],
  },
  {
    id: 'hands',
    label: 'Hands',
    emojis: [
      '👍', '👎', '👏', '🙌', '🙏', '🤝', '✌️', '🤞',
      '🤟', '🤘', '👌', '🤌', '🤙', '💪', '👀', '🫶',
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍',
      '🔥', '✨', '💯', '⭐', '💥', '⚡', '💫', '🎉',
    ],
  },
  {
    id: 'vibes',
    label: 'Vibes',
    emojis: [
      '☕', '🧋', '🍕', '🍿', '🎧', '🎵', '🎶', '🎸',
      '🎹', '🥁', '🎤', '🎙️', '🎬', '📺', '🎮', '🕹️',
      '🏆', '🎯', '🚀', '🌙', '☀️', '🌈', '🌊', '🌿',
      '📸', '💡', '📌', '✅', '❌', '⏳', '💬', '🔊',
    ],
  },
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read file.'));
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

export interface ChatComposerExtrasProps {
  firebaseUid: string | null;
  disabled?: boolean;
  compact?: boolean;
  onInsertEmoji: (emoji: string) => void;
  onAttach: (attachment: ChatMediaAttachment) => void;
  onSendStickerInstant?: (attachment: ChatMediaAttachment) => void;
  onNotify?: (tone: 'success' | 'info' | 'error', message: string) => void;
  onUploadStateChange?: (uploading: boolean, progress: number) => void;
}

type OpenPopover = 'emoji' | 'sticker' | 'gif' | null;

export const ChatComposerExtras: React.FC<ChatComposerExtrasProps> = ({
  firebaseUid,
  disabled = false,
  compact = false,
  onInsertEmoji,
  onAttach,
  onSendStickerInstant,
  onNotify,
  onUploadStateChange,
}) => {
  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);
  const [emojiTab, setEmojiTab] = useState<string>('faces');
  const [stickerPack, setStickerPack] = useState<ChatStickerDef['pack']>('vibes');
  const [gifUrlInput, setGifUrlInput] = useState('');
  const [gifError, setGifError] = useState<string | null>(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [compressingPhoto, setCompressingPhoto] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const gifInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!openPopover) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPopover(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [openPopover]);

  const busy = disabled || uploadingVideo || compressingPhoto;

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCompressingPhoto(true);
    try {
      const isGif = file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');
      if (isGif && file.size <= 240_000) {
        const dataUrl = await readFileAsDataUrl(file);
        if (dataUrl.length <= 360_000) {
          onAttach({
            mediaType: 'gif',
            mediaUrl: dataUrl,
            mediaCaption: file.name.slice(0, 60),
          });
          setOpenPopover(null);
          return;
        }
      }

      const dataUrl = await compressImageToDataUrl(file, {
        maxDim: 1080,
        targetMaxChars: 320_000,
      });
      onAttach({
        mediaType: 'image',
        mediaUrl: dataUrl,
        mediaCaption: file.name.slice(0, 60),
      });
      if (isGif) {
        onNotify?.('info', 'GIF was larger than 240 KB, so it was attached as a photo.');
      }
      setOpenPopover(null);
    } catch (err) {
      onNotify?.('error', err instanceof Error ? err.message : 'Could not attach image.');
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleGifFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'image/gif' && !file.name.toLowerCase().endsWith('.gif')) {
      setGifError('Pick a .gif file or paste an https:// GIF link.');
      return;
    }
    if (file.size > 240_000) {
      setGifError('GIF file must be 240 KB or smaller to stay animated, or paste an https:// link.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (dataUrl.length > 360_000) {
        setGifError('This GIF is too large to attach directly. Paste an https:// GIF link instead.');
        return;
      }
      setGifError(null);
      onAttach({
        mediaType: 'gif',
        mediaUrl: dataUrl,
        mediaCaption: file.name.slice(0, 60),
      });
      setOpenPopover(null);
    } catch {
      setGifError('Could not read GIF file.');
    }
  };

  const handleVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!firebaseUid) {
      onNotify?.('error', 'Sign in to upload videos.');
      return;
    }

    setUploadingVideo(true);
    onUploadStateChange?.(true, 0);
    try {
      const durationSec = await readVideoDuration(file);
      validateVideoFile(file, durationSec);
      const url = await uploadVideoToStorage(firebaseUid, file, (pct) => {
        onUploadStateChange?.(true, pct);
      });
      onAttach({
        mediaType: 'video',
        mediaUrl: url,
        mediaCaption: file.name.slice(0, 60),
        videoDuration: Math.round(durationSec),
      });
      setOpenPopover(null);
    } catch (err) {
      onNotify?.('error', err instanceof Error ? err.message : 'Could not upload video.');
    } finally {
      setUploadingVideo(false);
      onUploadStateChange?.(false, 0);
    }
  };

  const handleAttachGifUrl = () => {
    const trimmed = gifUrlInput.trim();
    if (!isSafeHttpsUrl(trimmed)) {
      setGifError('Enter a valid https:// GIF link.');
      return;
    }
    setGifError(null);
    onAttach({
      mediaType: 'gif',
      mediaUrl: trimmed,
      mediaCaption: 'GIF',
    });
    setGifUrlInput('');
    setOpenPopover(null);
  };

  const handlePickSticker = (sticker: ChatStickerDef) => {
    const payload: ChatMediaAttachment = {
      mediaType: 'sticker',
      mediaUrl: buildStickerUrl(sticker.id),
      mediaCaption: sticker.label,
    };
    setOpenPopover(null);
    if (onSendStickerInstant) {
      onSendStickerInstant(payload);
    } else {
      onAttach(payload);
    }
  };

  const btnSize = compact ? 'h-7 w-7' : 'h-8 w-8';
  const iconSize = compact ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const activeEmojiList = EMOJI_TABS.find((t) => t.id === emojiTab)?.emojis || EMOJI_TABS[0].emojis;
  const activeStickers = CHAT_STICKERS.filter((s) => s.pack === stickerPack);

  return (
    <div ref={containerRef} className="relative flex items-center gap-0.5 shrink-0">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoFile}
      />
      <input
        ref={gifInputRef}
        type="file"
        accept="image/gif"
        className="hidden"
        onChange={handleGifFile}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={handleVideoFile}
      />

      <button
        type="button"
        disabled={busy}
        onClick={() => photoInputRef.current?.click()}
        title="Add photo"
        aria-label="Add photo"
        className={`${btnSize} rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer disabled:opacity-40`}
      >
        {compressingPhoto ? (
          <Loader2 className={`${iconSize} animate-spin`} />
        ) : (
          <ImageIcon className={iconSize} />
        )}
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={() => videoInputRef.current?.click()}
        title="Add video"
        aria-label="Add video"
        className={`${btnSize} rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer disabled:opacity-40`}
      >
        {uploadingVideo ? (
          <Loader2 className={`${iconSize} animate-spin`} />
        ) : (
          <Film className={iconSize} />
        )}
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setGifError(null);
          setOpenPopover((cur) => (cur === 'gif' ? null : 'gif'));
        }}
        title="Add GIF"
        aria-label="Add GIF"
        className={`${compact ? 'h-7 px-1.5 text-[10px]' : 'h-8 px-2 text-[11px]'} rounded-full font-mono font-bold tracking-tight flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 ${
          openPopover === 'gif'
            ? 'bg-ink text-canvas'
            : 'text-muted hover:text-ink hover:bg-surface-hover'
        }`}
      >
        GIF
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={() => setOpenPopover((cur) => (cur === 'sticker' ? null : 'sticker'))}
        title="Send sticker"
        aria-label="Send sticker"
        className={`${btnSize} rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 ${
          openPopover === 'sticker'
            ? 'bg-ink text-canvas'
            : 'text-muted hover:text-ink hover:bg-surface-hover'
        }`}
      >
        <Sparkles className={iconSize} />
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={() => setOpenPopover((cur) => (cur === 'emoji' ? null : 'emoji'))}
        title="Add emoji"
        aria-label="Add emoji"
        className={`${btnSize} rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 ${
          openPopover === 'emoji'
            ? 'bg-ink text-canvas'
            : 'text-muted hover:text-ink hover:bg-surface-hover'
        }`}
      >
        <Smile className={iconSize} />
      </button>

      {/* EMOJI POPOVER */}
      {openPopover === 'emoji' && (
        <div
          className={`absolute bottom-full mb-2.5 z-40 ${
            compact
              ? 'left-0 w-[min(256px,calc(100vw-3rem))]'
              : 'left-0 w-[min(292px,calc(100vw-2.5rem))]'
          } bg-card border border-line rounded-2xl shadow-2xl overflow-hidden`}
        >
          <div className="px-2.5 pt-2.5 pb-1.5 border-b border-divider flex items-center gap-1">
            {EMOJI_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setEmojiTab(t.id)}
                className={`flex-1 py-1 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                  emojiTab === t.id
                    ? 'bg-ink text-canvas'
                    : 'text-muted hover:text-ink hover:bg-subtle'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="p-2 grid grid-cols-8 gap-0.5 max-h-[210px] overflow-y-auto thin-scroll">
            {activeEmojiList.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onInsertEmoji(emoji)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-lg hover:bg-surface-hover transition-colors cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* STICKER POPOVER */}
      {openPopover === 'sticker' && (
        <div
          className={`absolute bottom-full mb-2.5 z-40 ${
            compact
              ? 'left-0 w-[min(264px,calc(100vw-3rem))]'
              : 'left-0 w-[min(312px,calc(100vw-2.5rem))]'
          } bg-card border border-line rounded-2xl shadow-2xl overflow-hidden`}
        >
          <div className="px-2.5 pt-2.5 pb-1.5 border-b border-divider flex items-center gap-1 overflow-x-auto thin-scroll">
            {STICKER_PACK_META.map((pack) => (
              <button
                key={pack.id}
                type="button"
                onClick={() => setStickerPack(pack.id)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  stickerPack === pack.id
                    ? 'bg-ink text-canvas'
                    : 'text-muted hover:text-ink hover:bg-subtle'
                }`}
              >
                {pack.label}
              </button>
            ))}
          </div>
          <div className="p-3 grid grid-cols-2 gap-2.5 place-items-center max-h-[240px] overflow-y-auto thin-scroll">
            {activeStickers.map((sticker) => (
              <button
                key={sticker.id}
                type="button"
                onClick={() => handlePickSticker(sticker)}
                className="p-1.5 rounded-2xl hover:bg-subtle transition-colors cursor-pointer"
                title={`Send ${sticker.label}`}
              >
                <ChatStickerBadge sticker={sticker} size={compact ? 'sm' : 'md'} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* GIF POPOVER */}
      {openPopover === 'gif' && (
        <div
          className={`absolute bottom-full mb-2.5 z-40 ${
            compact
              ? 'left-0 w-[min(264px,calc(100vw-3rem))]'
              : 'left-0 w-[min(310px,calc(100vw-2.5rem))]'
          } bg-card border border-line rounded-2xl shadow-2xl p-3 space-y-2.5`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink">Attach GIF</span>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              aria-label="Close GIF panel"
              className="p-0.5 text-muted hover:text-ink cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-2">
            <input
              type="url"
              value={gifUrlInput}
              onChange={(e) => {
                setGifUrlInput(e.target.value);
                setGifError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  handleAttachGifUrl();
                }
              }}
              placeholder="https://... .gif"
              aria-label="GIF URL"
              className="w-full h-9 px-3 text-xs bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
            />
            {gifUrlInput.trim() && isSafeHttpsUrl(gifUrlInput) && (
              <div className="rounded-xl overflow-hidden border border-divider bg-subtle max-h-32 flex items-center justify-center">
                <img
                  src={gifUrlInput.trim()}
                  alt="GIF preview"
                  className="max-h-32 w-auto object-contain"
                />
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAttachGifUrl}
                disabled={!gifUrlInput.trim()}
                className="flex-1 h-8 rounded-lg bg-brand text-brand-fg text-xs font-semibold hover:bg-brand-hover disabled:opacity-40 cursor-pointer"
              >
                Attach link
              </button>
              <button
                type="button"
                onClick={() => gifInputRef.current?.click()}
                className="h-8 px-3 rounded-lg border border-line bg-subtle text-xs font-semibold text-ink hover:bg-surface-hover cursor-pointer whitespace-nowrap"
              >
                Upload .gif
              </button>
            </div>
          </div>
          {gifError && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400 leading-snug">{gifError}</p>
          )}
          <p className="text-[10px] text-muted leading-snug">
            Upload animated .gif files up to 240 KB, or paste any direct https:// GIF link.
          </p>
        </div>
      )}
    </div>
  );
};

export const ChatAttachmentPreview: React.FC<{
  attachment: ChatMediaAttachment | null;
  uploading?: boolean;
  uploadProgress?: number;
  onRemove: () => void;
}> = ({ attachment, uploading = false, uploadProgress = 0, onRemove }) => {
  if (!attachment && !uploading) return null;

  if (uploading) {
    return (
      <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-line bg-subtle/80 text-xs">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-ink shrink-0" />
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-ink">Uploading video...</span>
            <span className="font-mono text-muted tabular-nums">{uploadProgress}%</span>
          </div>
          <div className="h-1 rounded-full bg-line overflow-hidden">
            <div
              className="h-full bg-ink transition-all duration-150"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  if (!attachment) return null;
  const sticker = attachment.mediaType === 'sticker' ? getStickerByUrl(attachment.mediaUrl) : null;

  return (
    <div className="inline-flex items-center gap-2.5 p-1.5 pr-2.5 rounded-xl border border-line bg-subtle max-w-full">
      {sticker ? (
        <ChatStickerBadge sticker={sticker} size="sm" />
      ) : attachment.mediaType === 'video' ? (
        <div className="relative h-12 w-16 rounded-lg overflow-hidden bg-neutral-900 flex items-center justify-center shrink-0">
          <Film className="w-4 h-4 text-white/85" />
          {typeof attachment.videoDuration === 'number' && (
            <span className="absolute bottom-0.5 right-1 text-[9px] font-mono text-white bg-black/70 px-1 rounded">
              {formatVideoDuration(attachment.videoDuration)}
            </span>
          )}
        </div>
      ) : (
        <div className="relative h-12 w-12 rounded-lg overflow-hidden bg-neutral-900/10 shrink-0">
          <img
            src={attachment.mediaUrl}
            alt={attachment.mediaCaption || 'Attachment'}
            className="h-full w-full object-cover"
          />
          {attachment.mediaType === 'gif' && (
            <span className="absolute bottom-0.5 left-0.5 text-[8px] font-mono font-bold bg-black/75 text-white px-1 rounded">
              GIF
            </span>
          )}
        </div>
      )}
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-ink capitalize">
          {attachment.mediaType === 'gif' ? 'GIF' : attachment.mediaType}
        </p>
        {attachment.mediaCaption && (
          <p className="text-[10px] text-muted truncate max-w-[160px]">{attachment.mediaCaption}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label="Remove attachment"
        className="p-1 rounded-full text-muted hover:text-ink hover:bg-surface-hover cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

export const ChatMediaBubble: React.FC<{
  mediaType?: ChatMediaType;
  mediaUrl?: string;
  mediaCaption?: string;
  videoDuration?: number;
  compact?: boolean;
}> = ({ mediaType, mediaUrl, mediaCaption, videoDuration, compact = false }) => {
  const [lightboxOpen, setLightboxOpen] = useState(false);

  if (!mediaType || !mediaUrl) return null;

  if (mediaType === 'sticker') {
    const sticker = getStickerByUrl(mediaUrl);
    if (!sticker) return null;
    return (
      <div className="pt-1 pb-0.5">
        <ChatStickerBadge sticker={sticker} size={compact ? 'sm' : 'md'} />
      </div>
    );
  }

  if (mediaType === 'video') {
    return (
      <div className="pt-1 max-w-full">
        <div
          className={`relative rounded-xl overflow-hidden border border-line bg-black w-full ${
            compact ? 'max-w-[min(220px,100%)]' : 'max-w-[min(340px,100%)]'
          }`}
        >
          <video
            src={mediaUrl}
            controls
            preload="metadata"
            playsInline
            className={`w-full ${compact ? 'max-h-[180px]' : 'max-h-[260px]'} object-contain bg-black`}
          />
          {typeof videoDuration === 'number' && videoDuration > 0 && (
            <span className="pointer-events-none absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white tabular-nums">
              {formatVideoDuration(videoDuration)}
            </span>
          )}
        </div>
      </div>
    );
  }

  // Photo or GIF
  return (
    <>
      <div className="pt-1 max-w-full">
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          className={`group/media relative block rounded-xl overflow-hidden border border-line bg-subtle cursor-zoom-in max-w-full ${
            compact ? 'w-[min(210px,100%)]' : 'w-[min(320px,100%)]'
          }`}
        >
          <img
            src={mediaUrl}
            alt={mediaCaption || (mediaType === 'gif' ? 'Shared GIF' : 'Shared photo')}
            loading="lazy"
            className={`w-full h-auto ${
              compact ? 'max-h-[180px]' : 'max-h-[280px]'
            } object-cover transition-transform duration-200 group-hover/media:scale-[1.02]`}
          />
          {mediaType === 'gif' && (
            <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-mono font-bold tracking-wider backdrop-blur-sm">
              GIF
            </span>
          )}
        </button>
      </div>

      {lightboxOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setLightboxOpen(false)}
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close preview"
              className="fixed top-4 right-4 h-10 w-10 rounded-full bg-white/15 border border-white/25 text-white flex items-center justify-center hover:bg-white/25 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={mediaUrl}
              alt={mediaCaption || 'Preview'}
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[88vh] rounded-2xl object-contain shadow-2xl"
            />
          </div>,
          document.body
        )}
    </>
  );
};
