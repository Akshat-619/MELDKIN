import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  Compass,
  Heart,
  ImagePlus,
  Loader2,
  MessageSquare,
  Pause,
  Play,
  Plus,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { compressImageToDataUrl } from '../../lib/mediaUpload';
import type {
  AppRoute,
  CheckInCardTone,
  DepartmentId,
  HangoutRoom,
  SpaceCheckIn,
  UserProfile,
} from '../../types/ecosystem';
import { Avatar } from '../common/Avatar';
import { SafeImage } from '../common/SafeImage';

export interface CreateCheckInInput {
  department: DepartmentId;
  mood: string;
  note: string;
  image?: string;
  imageDataUrl?: string;
  cardTone: CheckInCardTone;
  actionLabel?: string;
  actionRoute?: 'chilling' | 'educational' | 'social' | 'professional' | 'messages';
  actionRoomId?: string;
}

interface SpaceCheckInsProps {
  user: UserProfile;
  firebaseUid?: string | null;
  checkIns: SpaceCheckIn[];
  rooms: HangoutRoom[];
  onCreateCheckIn: (input: CreateCheckInInput) => Promise<boolean> | void;
  onDeleteCheckIn: (checkInId: string) => void;
  onToggleReaction: (checkInId: string) => void;
  onOpenRoom?: (roomId: string) => void;
  onNavigate?: (route: AppRoute) => void;
  onStartMessage?: (personId: string, department: DepartmentId) => void;
  onOpenMemberProfile?: (personId: string) => void;
}

const SEEN_STORAGE_KEY = 'meldkin-seen-checkins';
const STORY_DURATION_MS = 7000;

const SPACE_META: Record<
  DepartmentId,
  {
    label: string;
    dotClass: string;
    textClass: string;
    badgeClass: string;
    icon: React.FC<{ className?: string }>;
    moods: string[];
    defaultTone: CheckInCardTone;
  }
> = {
  chilling: {
    label: 'Lounge',
    dotClass: 'bg-sky-500',
    textClass: 'text-sky-600 dark:text-sky-400',
    badgeClass: 'bg-sky-500/20 text-sky-100 border-sky-300/25',
    icon: Video,
    moods: ['Down to hang', 'Late night jam', 'Watching live', 'Gaming LFG'],
    defaultTone: 'cobalt',
  },
  educational: {
    label: 'Study',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    badgeClass: 'bg-emerald-500/20 text-emerald-100 border-emerald-300/25',
    icon: BookOpen,
    moods: ['Deep focus', 'Study desk', 'Cracked a topic', 'Need buddy'],
    defaultTone: 'sage',
  },
  social: {
    label: 'Social',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-600 dark:text-amber-400',
    badgeClass: 'bg-amber-500/20 text-amber-100 border-amber-300/25',
    icon: Compass,
    moods: ['Coffee walk', 'Small win', 'Weekend mode', 'Right now'],
    defaultTone: 'amber',
  },
  professional: {
    label: 'Work',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-600 dark:text-slate-300',
    badgeClass: 'bg-slate-400/20 text-slate-100 border-slate-200/25',
    icon: Briefcase,
    moods: ['Shipping', 'Need feedback', 'Prototype peek', 'Open to collab'],
    defaultTone: 'obsidian',
  },
};

const TONE_CLASSES: Record<CheckInCardTone, { bg: string; swatch: string; label: string }> = {
  obsidian: {
    bg: 'bg-gradient-to-br from-[#17181d] via-[#101116] to-[#1e2330]',
    swatch: 'bg-[#17181d]',
    label: 'Obsidian',
  },
  cobalt: {
    bg: 'bg-gradient-to-br from-[#17365d] via-[#0f2340] to-[#0b1729]',
    swatch: 'bg-[#17365d]',
    label: 'Cobalt',
  },
  sage: {
    bg: 'bg-gradient-to-br from-[#1c463d] via-[#13322c] to-[#0d221e]',
    swatch: 'bg-[#1c463d]',
    label: 'Sage',
  },
  amber: {
    bg: 'bg-gradient-to-br from-[#6b4118] via-[#4a2b10] to-[#2e1a0a]',
    swatch: 'bg-[#6b4118]',
    label: 'Amber',
  },
  slate: {
    bg: 'bg-gradient-to-br from-[#353d4b] via-[#232934] to-[#161a21]',
    swatch: 'bg-[#353d4b]',
    label: 'Slate',
  },
};

type FilterSpace = 'all' | DepartmentId;
type ActionPreset = 'none' | 'room' | 'educational' | 'professional' | 'messages';

function loadSeenIds(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.slice(-150).map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveSeenIds(ids: Set<string>) {
  try {
    localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify([...ids].slice(-150)));
  } catch {
    // ignore storage errors
  }
}

export const SpaceCheckIns: React.FC<SpaceCheckInsProps> = ({
  user,
  firebaseUid = null,
  checkIns,
  rooms,
  onCreateCheckIn,
  onDeleteCheckIn,
  onToggleReaction,
  onOpenRoom,
  onNavigate,
  onStartMessage,
  onOpenMemberProfile,
}) => {
  const [spaceFilter, setSpaceFilter] = useState<FilterSpace>('all');
  const [seenIds, setSeenIds] = useState<Set<string>>(() => loadSeenIds());
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [draftDept, setDraftDept] = useState<DepartmentId>('social');
  const [draftMood, setDraftMood] = useState(SPACE_META.social.moods[0]);
  const [draftNote, setDraftNote] = useState('');
  const [draftImageDataUrl, setDraftImageDataUrl] = useState<string | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [draftTone, setDraftTone] = useState<CheckInCardTone>(SPACE_META.social.defaultTone);
  const [actionPreset, setActionPreset] = useState<ActionPreset>('none');
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [composerError, setComposerError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const filteredCheckIns = useMemo(() => {
    const base =
      spaceFilter === 'all' ? checkIns : checkIns.filter((c) => c.department === spaceFilter);
    return [...base].sort((a, b) => {
      const aSeen = seenIds.has(a.id) || a.authorId === firebaseUid ? 1 : 0;
      const bSeen = seenIds.has(b.id) || b.authorId === firebaseUid ? 1 : 0;
      if (aSeen !== bSeen) return aSeen - bSeen;
      return b.createdAtMs - a.createdAtMs;
    });
  }, [checkIns, spaceFilter, seenIds, firebaseUid]);

  const activeCheckIn = viewerIndex !== null ? filteredCheckIns[viewerIndex] ?? null : null;

  const markSeen = (id: string) => {
    setSeenIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      saveSeenIds(next);
      return next;
    });
  };

  const openViewer = (index: number) => {
    const target = filteredCheckIns[index];
    if (!target) return;
    setViewerIndex(index);
    setProgress(0);
    setPaused(false);
    markSeen(target.id);
  };

  useEffect(() => {
    if (viewerIndex === null || !activeCheckIn) return;
    markSeen(activeCheckIn.id);
    setProgress(0);
  }, [viewerIndex, activeCheckIn?.id]);

  useEffect(() => {
    if (viewerIndex === null || paused || !activeCheckIn) return;
    const stepMs = 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / STORY_DURATION_MS) * 100;
        if (next >= 100) {
          if (viewerIndex < filteredCheckIns.length - 1) setViewerIndex(viewerIndex + 1);
          else setViewerIndex(null);
          return 0;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [viewerIndex, paused, activeCheckIn, filteredCheckIns.length]);

  useEffect(() => {
    if (viewerIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewerIndex(null);
      if (e.key === 'ArrowRight') {
        if (viewerIndex < filteredCheckIns.length - 1) setViewerIndex(viewerIndex + 1);
        else setViewerIndex(null);
      }
      if (e.key === 'ArrowLeft' && viewerIndex > 0) setViewerIndex(viewerIndex - 1);
      if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewerIndex, filteredCheckIns.length]);

  const handleSelectDept = (dept: DepartmentId) => {
    setDraftDept(dept);
    setDraftMood(SPACE_META[dept].moods[0]);
    setDraftTone(SPACE_META[dept].defaultTone);
    if (dept === 'chilling' && rooms.length > 0 && actionPreset === 'none') {
      setSelectedRoomId(rooms[0].id);
    }
  };

  const openComposer = () => {
    const initialDept: DepartmentId = spaceFilter === 'all' ? 'social' : spaceFilter;
    setDraftDept(initialDept);
    setDraftMood(SPACE_META[initialDept].moods[0]);
    setDraftTone(SPACE_META[initialDept].defaultTone);
    setDraftNote('');
    setDraftImageDataUrl(null);
    setActionPreset('none');
    setSelectedRoomId(rooms[0]?.id || '');
    setComposerError(null);
    setComposerOpen(true);
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setComposerError(null);
    setCompressingPhoto(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxDim: 720,
        targetMaxChars: 180_000,
      });
      setDraftImageDataUrl(dataUrl);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Could not use that photo.');
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleSaveCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNote = draftNote.trim();
    const cleanMood = draftMood.trim();
    if (!cleanNote) {
      setComposerError('Add a short note first.');
      return;
    }
    if (!cleanMood) {
      setComposerError('Pick a mood.');
      return;
    }
    setComposerError(null);
    setIsSaving(true);

    let actionLabel: string | undefined;
    let actionRoute: CreateCheckInInput['actionRoute'];
    let actionRoomId: string | undefined;

    if (actionPreset === 'room' && selectedRoomId) {
      const targetRoom = rooms.find((r) => r.id === selectedRoomId);
      actionLabel = targetRoom ? `Join ${targetRoom.title.slice(0, 20)}` : 'Join VC';
      actionRoute = 'chilling';
      actionRoomId = selectedRoomId;
    } else if (actionPreset === 'educational') {
      actionLabel = 'Open Study';
      actionRoute = 'educational';
    } else if (actionPreset === 'professional') {
      actionLabel = 'Open Work';
      actionRoute = 'professional';
    } else if (actionPreset === 'messages') {
      actionLabel = 'DM me';
      actionRoute = 'messages';
    }

    try {
      const ok = await onCreateCheckIn({
        department: draftDept,
        mood: cleanMood.slice(0, 36),
        note: cleanNote.slice(0, 280),
        imageDataUrl: draftImageDataUrl || undefined,
        cardTone: draftTone,
        actionLabel,
        actionRoute,
        actionRoomId,
      });
      if (ok === false) {
        setComposerError('Could not post check-in. Try again.');
        return;
      }
      setComposerOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRunAction = (item: SpaceCheckIn) => {
    setViewerIndex(null);
    if (item.actionRoomId && onOpenRoom) {
      onOpenRoom(item.actionRoomId);
      return;
    }
    if (item.actionRoute === 'messages' && onStartMessage && item.authorId !== firebaseUid) {
      onStartMessage(item.authorId, item.department);
      return;
    }
    if (item.actionRoute && item.actionRoute !== 'messages' && onNavigate) {
      onNavigate(item.actionRoute);
    }
  };

  return (
    <>
      <section className="px-0.5 py-0.5" aria-label="Space check-ins">
        <div className="flex items-start gap-3.5 overflow-x-auto thin-scroll px-1.5 py-2.5">
          {/* Add Story Tile */}
          <button
            type="button"
            onClick={openComposer}
            className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] cursor-pointer group"
          >
            <div className="relative w-[62px] h-[72px] rounded-[18px] p-[2.5px] bg-gradient-to-br from-sky-400/75 via-indigo-400/75 to-emerald-400/75 shadow-[0_0_16px_-3px_rgba(99,102,241,0.45)] group-hover:shadow-[0_0_22px_-2px_rgba(99,102,241,0.75)] transition-all">
              <div className="w-full h-full rounded-[15px] overflow-hidden bg-subtle flex items-center justify-center">
                {user.avatarUrl ? (
                  <SafeImage
                    src={user.avatarUrl}
                    alt={user.name}
                    className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                    fallbackClassName="hidden"
                  />
                ) : (
                  <span className="text-sm font-display font-bold text-ink">
                    {user.initials}
                  </span>
                )}
              </div>
              <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-[7px] bg-brand text-brand-fg ring-2 ring-canvas shadow-[0_0_10px_rgba(99,102,241,0.5)] flex items-center justify-center group-hover:scale-105 transition-transform">
                <Plus className="w-3 h-3" strokeWidth={2.5} />
              </span>
            </div>
            <span className="text-[11px] font-medium text-ink leading-tight truncate w-full text-center">
              You
            </span>
          </button>

          {/* Live Check-in Squircle Stories */}
          {filteredCheckIns.map((item, idx) => {
            const meta = SPACE_META[item.department];
            const isSeen = seenIds.has(item.id);
            const isMine = Boolean(firebaseUid && item.authorId === firebaseUid);
            const ringStyle =
              !isSeen && !isMine
                ? item.department === 'chilling'
                  ? 'bg-gradient-to-br from-sky-400 to-cyan-500 shadow-[0_0_16px_-2px_rgba(14,165,233,0.65)]'
                  : item.department === 'educational'
                    ? 'bg-gradient-to-br from-emerald-400 to-teal-500 shadow-[0_0_16px_-2px_rgba(16,185,129,0.65)]'
                    : item.department === 'social'
                      ? 'bg-gradient-to-br from-amber-400 to-orange-500 shadow-[0_0_16px_-2px_rgba(245,158,11,0.65)]'
                      : 'bg-gradient-to-br from-slate-300 to-slate-500 shadow-[0_0_14px_-2px_rgba(148,163,184,0.55)]'
                : 'bg-line/80';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => openViewer(idx)}
                className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] cursor-pointer group"
              >
                <div
                  className={`relative w-[62px] h-[72px] rounded-[18px] p-[2.5px] transition-all group-hover:-translate-y-0.5 ${ringStyle}`}
                >
                  <div
                    className={`w-full h-full rounded-[15px] overflow-hidden relative flex items-center justify-center ${
                      TONE_CLASSES[item.cardTone]?.bg || TONE_CLASSES.obsidian.bg
                    } ${isSeen && !isMine ? 'opacity-70 group-hover:opacity-100' : ''}`}
                  >
                    {item.image ? (
                      <SafeImage
                        src={item.image}
                        alt={item.mood}
                        className="w-full h-full object-cover"
                        fallbackClassName="hidden"
                      />
                    ) : (
                      <div className="px-1.5 text-center space-y-0.5">
                        <span className="block text-[11px] font-display font-bold text-white leading-tight line-clamp-2">
                          {item.mood}
                        </span>
                      </div>
                    )}
                    <span
                      title={meta.label}
                      className={`absolute bottom-1 right-1 w-2.5 h-2.5 rounded-[4px] ring-1 ring-black/40 ${meta.dotClass}`}
                    />
                  </div>
                </div>
                <span
                  className={`text-[11px] leading-tight truncate w-full text-center ${
                    !isSeen && !isMine ? 'font-semibold text-ink' : 'font-normal text-muted'
                  }`}
                >
                  {isMine ? 'Your note' : item.authorName.split(' ')[0]}
                </span>
              </button>
            );
          })}

          {/* Subtle filter dots on the right if there are stories or when user wants to narrow by space */}
          {checkIns.length > 0 && (
            <div className="flex flex-col items-center justify-center gap-1.5 shrink-0 pl-1 pt-2">
              <div className="flex items-center gap-1">
                {(['all', 'chilling', 'educational', 'social', 'professional'] as FilterSpace[]).map(
                  (key) => {
                    const active = spaceFilter === key;
                    const meta = key === 'all' ? null : SPACE_META[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSpaceFilter(key)}
                        title={meta ? meta.label : 'All spaces'}
                        aria-label={meta ? `Filter ${meta.label}` : 'Show all spaces'}
                        className={`h-5 px-1.5 rounded-[6px] text-[10px] font-semibold cursor-pointer transition-colors flex items-center gap-1 ${
                          active
                            ? 'bg-ink text-canvas'
                            : 'bg-subtle text-muted hover:text-ink border border-line'
                        }`}
                      >
                        {meta ? (
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                        ) : (
                          <span>All</span>
                        )}
                      </button>
                    );
                  }
                )}
              </div>
              <span className="text-[10px] text-muted">
                {spaceFilter === 'all' ? 'All spaces' : SPACE_META[spaceFilter].label}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Compact Check-in Viewer Modal */}
      {activeCheckIn && viewerIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setViewerIndex(null)}
        >
          <div
            className="relative w-full max-w-[360px] h-[min(520px,82dvh)] rounded-2xl overflow-hidden border border-white/15 flex flex-col justify-between text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`absolute inset-0 ${
                TONE_CLASSES[activeCheckIn.cardTone]?.bg || TONE_CLASSES.obsidian.bg
              }`}
            />
            {activeCheckIn.image && (
              <>
                <SafeImage
                  src={activeCheckIn.image}
                  alt={activeCheckIn.mood}
                  className="absolute inset-0 w-full h-full object-cover"
                  fallbackClassName="hidden"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/70" />
              </>
            )}

            {/* Progress + header */}
            <div className="relative z-10 p-3.5 space-y-2.5">
              <div className="flex items-center gap-1">
                {filteredCheckIns.map((c, idx) => (
                  <div key={c.id} className="h-[2px] flex-1 bg-white/25 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-white transition-all duration-100 ease-linear"
                      style={{
                        width:
                          idx < viewerIndex
                            ? '100%'
                            : idx === viewerIndex
                              ? `${progress}%`
                              : '0%',
                      }}
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={!onOpenMemberProfile || activeCheckIn.authorId === firebaseUid}
                  onClick={() => {
                    setViewerIndex(null);
                    onOpenMemberProfile?.(activeCheckIn.authorId);
                  }}
                  className="flex items-center gap-2 min-w-0 text-left enabled:cursor-pointer"
                >
                  <Avatar
                    name={activeCheckIn.authorName}
                    initials={activeCheckIn.authorInitials}
                    src={activeCheckIn.authorAvatar}
                    toneClass={activeCheckIn.authorTone}
                    size="xs"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold leading-tight truncate">
                      {activeCheckIn.authorName}
                    </p>
                    <p className="text-[10px] text-white/75 flex items-center gap-1">
                      <span>{SPACE_META[activeCheckIn.department].label}</span>
                      <span>·</span>
                      <span className="font-mono">{activeCheckIn.timeLeft} left</span>
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPaused((p) => !p)}
                    aria-label={paused ? 'Resume' : 'Pause'}
                    className="p-1.5 rounded-full hover:bg-white/15 cursor-pointer"
                  >
                    {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  </button>
                  {firebaseUid && activeCheckIn.authorId === firebaseUid && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteCheckIn(activeCheckIn.id);
                        setViewerIndex(null);
                      }}
                      aria-label="Delete check-in"
                      className="p-1.5 rounded-full hover:bg-rose-500/30 text-white/85 hover:text-rose-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewerIndex(null)}
                    aria-label="Close"
                    className="p-1.5 rounded-full hover:bg-white/15 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="relative z-10 flex-1 flex flex-col justify-end p-5 gap-2">
              <div
                className="absolute inset-y-0 left-0 w-1/4"
                onClick={() => viewerIndex > 0 && setViewerIndex(viewerIndex - 1)}
              />
              <div
                className="absolute inset-y-0 right-0 w-1/4"
                onClick={() =>
                  viewerIndex < filteredCheckIns.length - 1
                    ? setViewerIndex(viewerIndex + 1)
                    : setViewerIndex(null)
                }
              />
              <div className="pointer-events-none space-y-2">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold backdrop-blur-sm ${
                    SPACE_META[activeCheckIn.department].badgeClass
                  }`}
                >
                  {activeCheckIn.mood}
                </span>
                <p
                  className={`${
                    activeCheckIn.image ? 'text-base' : 'text-xl'
                  } font-display font-bold leading-snug text-white`}
                >
                  {activeCheckIn.note}
                </p>
              </div>
            </div>

            {/* Footer actions */}
            <div className="relative z-10 px-3.5 py-2.5 border-t border-white/15 bg-black/40 backdrop-blur-md flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onToggleReaction(activeCheckIn.id)}
                  className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-full border text-[11px] font-semibold cursor-pointer ${
                    activeCheckIn.reacted
                      ? 'bg-white text-black border-white'
                      : 'bg-white/10 text-white border-white/25 hover:bg-white/20'
                  }`}
                >
                  <Heart
                    className="w-3 h-3"
                    fill={activeCheckIn.reacted ? 'currentColor' : 'none'}
                  />
                  <span className="font-mono tabular-nums">{activeCheckIn.reactionCount}</span>
                </button>
                {firebaseUid && activeCheckIn.authorId !== firebaseUid && onStartMessage && (
                  <button
                    type="button"
                    onClick={() => {
                      setViewerIndex(null);
                      onStartMessage(activeCheckIn.authorId, activeCheckIn.department);
                    }}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-full bg-white/10 border border-white/25 text-white hover:bg-white/20 text-[11px] font-semibold cursor-pointer"
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>Reply</span>
                  </button>
                )}
              </div>

              {activeCheckIn.actionLabel && activeCheckIn.actionRoute && (
                <button
                  type="button"
                  onClick={() => handleRunAction(activeCheckIn)}
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-full bg-white text-black hover:bg-white/90 text-[11px] font-bold cursor-pointer shrink-0"
                >
                  <span>{activeCheckIn.actionLabel}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compact Composer Modal */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setComposerOpen(false)}
        >
          <form
            onSubmit={handleSaveCheckIn}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-card border border-line rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-3 border-b border-divider flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-sm text-ink">New check-in</h3>
                <p className="text-[11px] text-muted">24h status · visible to everyone signed in</p>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                aria-label="Close"
                className="p-1.5 rounded-full text-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5">
              {/* Space selector */}
              <div className="grid grid-cols-4 gap-1.5">
                {(['chilling', 'educational', 'social', 'professional'] as DepartmentId[]).map((dept) => {
                  const meta = SPACE_META[dept];
                  const active = draftDept === dept;
                  return (
                    <button
                      key={dept}
                      type="button"
                      onClick={() => handleSelectDept(dept)}
                      className={`inline-flex items-center justify-center gap-1.5 h-8 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                        active
                          ? 'bg-brand text-brand-fg border-brand'
                          : 'bg-subtle text-body border-line hover:text-ink'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Mood presets */}
              <div className="flex flex-wrap gap-1.5">
                {SPACE_META[draftDept].moods.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDraftMood(m)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                      draftMood === m
                        ? 'bg-accent-soft text-accent border-accent-line font-semibold'
                        : 'bg-subtle text-body border-line hover:text-ink'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {/* Note */}
              <textarea
                rows={2}
                maxLength={280}
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder="What are you up to right now?"
                className="w-full p-2.5 text-sm bg-input border border-line rounded-xl text-ink placeholder:text-muted focus:outline-none focus:border-line-strong resize-none"
              />

              {/* Upload optional photo */}
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handlePickPhoto}
                className="hidden"
              />
              {draftImageDataUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-line bg-subtle h-28">
                  <img
                    src={draftImageDataUrl}
                    alt="Check-in photo preview"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setDraftImageDataUrl(null)}
                    aria-label="Remove photo"
                    className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={compressingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="w-full h-9 px-3 rounded-lg border border-dashed border-line hover:border-line-strong bg-subtle/50 hover:bg-subtle flex items-center justify-center gap-1.5 text-xs font-medium text-body hover:text-ink cursor-pointer transition-colors disabled:opacity-50"
                >
                  {compressingPhoto ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                      <span>Preparing photo…</span>
                    </>
                  ) : (
                    <>
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>Upload photo (optional)</span>
                    </>
                  )}
                </button>
              )}

              {/* Tone + Action row */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  {(Object.keys(TONE_CLASSES) as CheckInCardTone[]).map((tone) => (
                    <button
                      key={tone}
                      type="button"
                      onClick={() => setDraftTone(tone)}
                      aria-label={TONE_CLASSES[tone].label}
                      className={`w-6 h-6 rounded-md cursor-pointer flex items-center justify-center ${TONE_CLASSES[tone].swatch} ${
                        draftTone === tone ? 'ring-2 ring-accent ring-offset-1 ring-offset-card' : ''
                      }`}
                    >
                      {draftTone === tone && <Check className="w-3 h-3 text-white" />}
                    </button>
                  ))}
                </div>

                <select
                  value={actionPreset}
                  onChange={(e) => setActionPreset(e.target.value as ActionPreset)}
                  className="h-8 px-2 text-xs bg-input border border-line rounded-lg text-ink focus:outline-none"
                >
                  <option value="none">No link</option>
                  <option value="room">Link Lounge VC</option>
                  <option value="educational">Link Study</option>
                  <option value="professional">Link Work</option>
                  <option value="messages">Invite DMs</option>
                </select>
              </div>

              {actionPreset === 'room' && (
                <select
                  value={selectedRoomId}
                  onChange={(e) => setSelectedRoomId(e.target.value)}
                  className="w-full h-8 px-2.5 text-xs bg-input border border-line rounded-lg text-ink focus:outline-none"
                >
                  {rooms.length === 0 && <option value="">No rooms available</option>}
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.category})
                    </option>
                  ))}
                </select>
              )}

              {composerError && (
                <p role="alert" className="text-xs text-rose-600">
                  {composerError}
                </p>
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-divider bg-subtle/40 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="h-8 px-3 text-xs font-medium text-muted hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving || !draftNote.trim()}
                className="h-8 px-3.5 rounded-full bg-brand text-brand-fg hover:bg-brand-hover disabled:opacity-45 text-xs font-bold cursor-pointer"
              >
                {isSaving ? 'Posting...' : 'Post'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
