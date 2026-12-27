import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  type Timestamp,
} from 'firebase/firestore';
import {
  AlertCircle,
  ExternalLink,
  LogOut,
  MessageSquare,
  MicOff,
  Monitor,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  Shuffle,
  Sparkles,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { formatShortClock, sendRoomMessageDoc } from '../../lib/meldkinDb';
import { useWebRTC } from '../../hooks/useWebRTC';
import type { HangoutRoom, UserProfile } from '../../types/ecosystem';
import { Avatar } from '../common/Avatar';
import { MediaStreamTile } from '../common/MediaStreamTile';
import { DeviceCheckModal } from '../common/DeviceCheckModal';

interface StudyChatMessage {
  id: string;
  authorId: string;
  authorName: string;
  authorInitials: string;
  authorTone: string;
  authorAvatar?: string;
  text: string;
  time: string;
  createdAtMs: number;
}

interface FloatingReaction {
  id: string;
  emoji: string;
  name: string;
}

interface StudyServerPanelProps {
  user: UserProfile;
  firebaseUid: string | null;
  studyRooms: HangoutRoom[];
  activeRoomId: string | null;
  focusClock?: string;
  focusRunning?: boolean;
  onJoinRoom: (roomId: string) => void;
  onLeaveRoom: (roomId: string) => void;
  onCreateRoom?: (payload: {
    title: string;
    description: string;
    vibe: string;
    capacity: number;
  }) => void;
  onOpenMemberProfile?: (personId: string) => void;
}

const SILENT_REACTIONS = ['👋', '🔥', '☕', '✅', '✨'] as const;

const ROOM_ACCENTS: Record<string, string> = {
  'study-silent-library': 'from-emerald-500/20 via-teal-500/10 to-transparent border-emerald-500/25',
  'study-pomodoro-50': 'from-sky-500/20 via-indigo-500/10 to-transparent border-sky-500/25',
  'study-deep-work': 'from-amber-500/20 via-orange-500/10 to-transparent border-amber-500/25',
  'study-exam-cram': 'from-rose-500/20 via-pink-500/10 to-transparent border-rose-500/25',
  'study-code-lab': 'from-violet-500/20 via-indigo-500/10 to-transparent border-violet-500/25',
  'study-night-owls': 'from-slate-400/20 via-slate-600/10 to-transparent border-slate-400/25',
};

const toMs = (ts: unknown): number => {
  if (ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
};

export const StudyServerPanel: React.FC<StudyServerPanelProps> = ({
  user,
  firebaseUid,
  studyRooms,
  activeRoomId,
  focusClock,
  focusRunning = false,
  onJoinRoom,
  onLeaveRoom,
  onCreateRoom,
  onOpenMemberProfile,
}) => {
  const activeStudyRoom = useMemo(
    () => studyRooms.find((r) => r.id === activeRoomId) ?? null,
    [studyRooms, activeRoomId]
  );

  const isJoinedInStudy = Boolean(activeStudyRoom && activeRoomId && !activeRoomId.startsWith('pending-'));

  const webrtc = useWebRTC({
    roomId: isJoinedInStudy ? activeRoomId : null,
    selfUid: firebaseUid,
    allowVideo: true,
    allowScreenShare: true,
    muteOnJoin: true,
    isRoomHost: false,
    audioDisabled: true,
  });

  const [pinnedUid, setPinnedUid] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(true);
  const [messages, setMessages] = useState<StudyChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [goalBanner, setGoalBanner] = useState('');
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newRoomTitle, setNewRoomTitle] = useState('');
  const [newRoomDesc, setNewRoomDesc] = useState('');
  const [newRoomVibe, setNewRoomVibe] = useState('Silent focus · Cams optional');
  const [newRoomCapacity, setNewRoomCapacity] = useState(12);
  const [deviceTestOpen, setDeviceTestOpen] = useState(false);
  const seenReactionIdsRef = useRef<Set<string>>(new Set());
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Reset UI state when leaving room
  useEffect(() => {
    if (!isJoinedInStudy) {
      setPinnedUid(null);
      setMessages([]);
      setFloatingReactions([]);
      seenReactionIdsRef.current.clear();
    }
  }, [isJoinedInStudy]);

  // Live silent room chat
  useEffect(() => {
    if (!isJoinedInStudy || !activeRoomId || !firebaseUid) return;
    let isFirstSnapshot = true;

    const unsub = onSnapshot(
      query(collection(db, 'rooms', activeRoomId, 'messages'), limit(80)),
      (snap) => {
        const list: StudyChatMessage[] = [];
        snap.forEach((d) => {
          const data = d.data();
          const text = String(data.text || '');
          list.push({
            id: d.id,
            authorId: String(data.authorId || ''),
            authorName: String(data.authorName || 'Student'),
            authorInitials: String(data.authorInitials || 'ST'),
            authorTone: String(data.authorTone || 'bg-slate-800 text-white'),
            authorAvatar: data.authorAvatar ? String(data.authorAvatar) : undefined,
            text,
            time: formatShortClock(data.createdAt as Timestamp | null),
            createdAtMs: toMs(data.createdAt),
          });

          // Float new silent single-emoji reactions briefly on stage
          if (
            !isFirstSnapshot &&
            !seenReactionIdsRef.current.has(d.id) &&
            SILENT_REACTIONS.includes(text.trim() as (typeof SILENT_REACTIONS)[number])
          ) {
            seenReactionIdsRef.current.add(d.id);
            const reactionId = `${d.id}-${Date.now()}`;
            setFloatingReactions((prev) => [
              ...prev.slice(-6),
              {
                id: reactionId,
                emoji: text.trim(),
                name: String(data.authorName || 'Student').split(' ')[0],
              },
            ]);
            window.setTimeout(() => {
              setFloatingReactions((prev) => prev.filter((item) => item.id !== reactionId));
            }, 3000);
          }
        });
        isFirstSnapshot = false;
        list.sort((a, b) => a.createdAtMs - b.createdAtMs);
        setMessages(list);
      },
      (err) => {
        if (err && typeof err === 'object' && 'code' in err && err.code === 'permission-denied') {
          return;
        }
        console.warn('Study chat listener warning:', err);
      }
    );

    return () => unsub();
  }, [isJoinedInStudy, activeRoomId, firebaseUid]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const totalStudying = useMemo(
    () => studyRooms.reduce((sum, r) => sum + r.participants, 0),
    [studyRooms]
  );

  const handleJoinRandomDesk = () => {
    const openRooms = studyRooms.filter((r) => r.participants < r.capacity);
    const pool = openRooms.length > 0 ? openRooms : studyRooms;
    if (pool.length === 0) return;
    // Prefer rooms with active students so random learners meet each other
    const active = pool.filter((r) => r.participants > 0 && r.id !== activeRoomId);
    const source = active.length > 0 ? active : pool.filter((r) => r.id !== activeRoomId);
    const pickPool = source.length > 0 ? source : pool;
    const chosen = pickPool[Math.floor(Math.random() * pickPool.length)];
    onJoinRoom(chosen.id);
  };

  const handleSendChat = async (e?: React.FormEvent, customText?: string) => {
    e?.preventDefault();
    if (!activeRoomId || !firebaseUid || !isJoinedInStudy) return;
    const text = (customText ?? chatDraft).trim();
    if (!text) return;
    if (!customText) setChatDraft('');
    await sendRoomMessageDoc(activeRoomId, firebaseUid, user, text).catch(() => {});
  };

  const handleSetGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const g = goalBanner.trim();
    if (!g) return;
    await handleSendChat(undefined, `Goal: ${g}`);
    setGoalBanner('');
  };

  // Ensure self always appears in the video tile list immediately
  const tiles = useMemo(() => {
    if (!isJoinedInStudy || !firebaseUid) return [];
    const others = webrtc.liveMembers.filter((m) => m.uid !== firebaseUid);
    const selfStream = webrtc.screenSharing ? webrtc.screenStream : webrtc.localStream;
    const selfVideoActive = webrtc.screenSharing || webrtc.cameraOn;
    const selfTile = {
      uid: firebaseUid,
      name: `${user.name} (You)`,
      rawName: user.name,
      initials: user.initials,
      avatarTone: 'bg-emerald-800 text-white',
      avatarUrl: user.avatarUrl || undefined,
      stream: selfVideoActive ? selfStream : null,
      videoOn: selfVideoActive,
      sharingScreen: webrtc.screenSharing,
      isSelf: true,
    };
    const remoteTiles = others.map((m) => {
      const st = webrtc.remoteStreams[m.uid] ?? null;
      const hasVideoTrack = Boolean(
        st?.getVideoTracks().some((t) => t.readyState === 'live')
      );
      const hasLiveUnmutedVideo = Boolean(
        st?.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted)
      );
      return {
        uid: m.uid,
        name: m.name,
        rawName: m.name,
        initials: m.initials,
        avatarTone: m.avatarTone,
        avatarUrl: m.avatarUrl,
        stream: st,
        videoOn: hasVideoTrack && (m.videoOn || m.sharingScreen || hasLiveUnmutedVideo),
        sharingScreen: m.sharingScreen,
        isSelf: false,
      };
    });
    return [selfTile, ...remoteTiles];
  }, [isJoinedInStudy, firebaseUid, webrtc, webrtc.mediaTick, user]);

  const pinnedTile = useMemo(
    () => (pinnedUid ? tiles.find((t) => t.uid === pinnedUid) ?? null : null),
    [pinnedUid, tiles]
  );

  // ─── LIVE SILENT STUDY ROOM STAGE ─────────────────────────────────────
  if (isJoinedInStudy && activeStudyRoom) {
    const gridTiles = pinnedTile ? tiles.filter((t) => t.uid !== pinnedTile.uid) : tiles;

    return (
      <section className="rounded-2xl border border-line bg-[#0d1015] text-white overflow-hidden shadow-xl">
        {/* Top Room Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-white/[0.03]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display font-bold text-sm sm:text-base text-white truncate">
                  {activeStudyRoom.title}
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-400/30 text-[10px] font-semibold text-rose-200 uppercase tracking-wide">
                  <MicOff className="w-2.5 h-2.5" />
                  Silent · Always muted
                </span>
              </div>
              <p className="text-[11px] text-white/60 flex items-center gap-2 tabular-nums">
                <span>{tiles.length} studying now</span>
                <span>·</span>
                <span>Cams interactive · Click any tile to pin</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {focusClock && (
              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/8 border border-white/12 text-xs font-mono tabular-nums text-white/90">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    focusRunning ? 'bg-emerald-400 animate-pulse' : 'bg-white/40'
                  }`}
                />
                <span>{focusClock}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setDeviceTestOpen(true)}
              title="Test camera, speakers & mic"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg text-xs font-semibold border border-white/10 bg-white/5 text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Test</span>
            </button>
            <button
              type="button"
              onClick={() => setChatOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                chatOpen
                  ? 'bg-white/15 border-white/25 text-white'
                  : 'bg-white/5 border-white/10 text-white/75 hover:text-white'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Chat</span>
            </button>
            <button
              type="button"
              onClick={() => onLeaveRoom(activeStudyRoom.id)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold bg-rose-500/20 border border-rose-400/35 text-rose-100 hover:bg-rose-500/30 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Leave</span>
            </button>
          </div>
        </div>

        <DeviceCheckModal
          open={deviceTestOpen}
          onClose={() => setDeviceTestOpen(false)}
          defaultTab="camera"
          silentRoomNote
        />

        {/* Camera or Sync Error Banner */}
        {(webrtc.mediaError || webrtc.syncError) && (
          <div className="px-4 py-2.5 bg-amber-500/15 border-b border-amber-400/25 flex items-center justify-between gap-3 text-xs text-amber-100">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-300" />
              <span className="truncate">{webrtc.syncError || webrtc.mediaError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {webrtc.mediaErrorIsPolicy && typeof window !== 'undefined' && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold"
                >
                  <ExternalLink className="w-3 h-3" />
                  New tab
                </a>
              )}
              <button
                type="button"
                onClick={webrtc.clearError}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Main Stage: Camera Grid + Silent Chat Sidebar */}
        <div className="flex flex-col lg:flex-row min-h-[420px]">
          <div className="relative flex-1 p-3 sm:p-4 flex flex-col gap-3 min-w-0">
            {/* Floating Silent Reactions */}
            {floatingReactions.length > 0 && (
              <div className="pointer-events-none absolute bottom-5 left-5 z-20 flex flex-col gap-1.5">
                {floatingReactions.map((item) => (
                  <div
                    key={item.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/70 border border-white/15 backdrop-blur-md text-xs text-white animate-bounce"
                  >
                    <span className="text-sm">{item.emoji}</span>
                    <span className="font-medium text-white/85">{item.name}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Spotlight / Pinned Camera */}
            {pinnedTile && (
              <div className="relative rounded-2xl overflow-hidden border border-emerald-400/40 bg-[#151a22] aspect-video max-h-[380px] w-full group">
                {pinnedTile.stream && pinnedTile.videoOn ? (
                  <MediaStreamTile
                    stream={pinnedTile.stream}
                    videoOnly
                    mirror={pinnedTile.isSelf && !pinnedTile.sharingScreen}
                    fit={pinnedTile.sharingScreen ? 'contain' : 'cover'}
                    className="w-full h-full"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-3">
                    <Avatar
                      name={pinnedTile.rawName}
                      initials={pinnedTile.initials}
                      src={pinnedTile.avatarUrl}
                      toneClass={pinnedTile.avatarTone}
                      size="lg"
                    />
                    <p className="text-sm font-medium text-white/70">Camera off</p>
                  </div>
                )}
                <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-sm text-[11px] font-semibold text-white">
                  <Pin className="w-3 h-3 text-emerald-400" />
                  <span>Pinned</span>
                </div>
                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-sm text-xs font-medium text-white">
                    <MicOff className="w-3 h-3 text-rose-300" />
                    <span className="truncate">{pinnedTile.name}</span>
                    {pinnedTile.sharingScreen && (
                      <span className="text-[10px] text-emerald-300 font-mono">· Screen</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPinnedUid(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/70 hover:bg-black text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <PinOff className="w-3 h-3" />
                    <span>Unpin</span>
                  </button>
                </div>
              </div>
            )}

            {/* Interactive Student Camera Grid */}
            <div
              className={`grid gap-2.5 ${
                pinnedTile
                  ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
                  : gridTiles.length <= 1
                    ? 'grid-cols-1 max-w-xl mx-auto w-full'
                    : gridTiles.length === 2
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : 'grid-cols-2 md:grid-cols-3'
              }`}
            >
              {gridTiles.map((tile) => {
                const hasLiveVideo = Boolean(tile.stream && tile.videoOn);
                const peerState = !tile.isSelf ? webrtc.peerStates[tile.uid] : undefined;
                const isPeerFailed = peerState === 'failed';
                const isPeerDisconnected = peerState === 'disconnected';
                return (
                  <div
                    key={tile.uid}
                    role="button"
                    tabIndex={0}
                    onClick={() => setPinnedUid(tile.uid)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setPinnedUid(tile.uid);
                      }
                    }}
                    className="relative rounded-2xl overflow-hidden border border-white/10 hover:border-emerald-400/60 bg-[#151a22] aspect-video w-full text-left transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-emerald-400/60"
                  >
                    {hasLiveVideo ? (
                      <MediaStreamTile
                        stream={tile.stream}
                        videoOnly
                        mirror={tile.isSelf && !tile.sharingScreen}
                        fit={tile.sharingScreen ? 'contain' : 'cover'}
                        className="w-full h-full"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-white/[0.04] to-transparent">
                        <Avatar
                          name={tile.rawName}
                          initials={tile.initials}
                          src={tile.avatarUrl}
                          toneClass={tile.avatarTone}
                          size={pinnedTile ? 'sm' : 'md'}
                        />
                        {!pinnedTile && (
                          <span className="text-[11px] text-white/50">
                            {tile.isSelf
                              ? 'Turn cam on below'
                              : isPeerFailed
                                ? 'Could not connect video'
                                : isPeerDisconnected
                                  ? 'Reconnecting...'
                                  : 'Studying quietly'}
                          </span>
                        )}
                        {!tile.isSelf && (isPeerFailed || isPeerDisconnected) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              webrtc.retryPeer(tile.uid);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-[10px] font-semibold text-white cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Retry</span>
                          </button>
                        )}
                      </div>
                    )}

                    <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-semibold inline-flex items-center gap-1">
                      <Pin className="w-2.5 h-2.5" />
                      Pin
                    </div>

                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1.5">
                      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-sm text-[11px] font-medium text-white max-w-full">
                        <MicOff className="w-2.5 h-2.5 text-rose-300 shrink-0" />
                        <span className="truncate">{tile.name}</span>
                      </div>
                      {tile.sharingScreen && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/80 text-[9px] font-mono font-bold uppercase text-black shrink-0">
                          Live
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {tiles.length === 1 && (
              <p className="text-center text-xs text-white/50 pt-1">
                You&apos;re holding this desk open. Any student who joins Study Server will appear here muted with interactive cams.
              </p>
            )}
          </div>

          {/* Right Silent Study Chat Sidebar */}
          {chatOpen && (
            <aside className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l border-white/10 bg-black/25 flex flex-col max-h-[420px] lg:max-h-none">
              <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between">
                <span className="text-xs font-semibold text-white/90">Silent desk chat</span>
                <span className="text-[10px] font-mono text-white/50">{messages.length}</span>
              </div>

              <form
                onSubmit={handleSetGoal}
                className="px-3 py-2 border-b border-white/10 flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={goalBanner}
                  onChange={(e) => setGoalBanner(e.target.value)}
                  placeholder="Share study goal…"
                  className="flex-1 min-w-0 h-7 px-2.5 rounded-md bg-white/8 border border-white/10 text-[11px] text-white placeholder:text-white/40 focus:outline-none focus:border-emerald-400/50"
                />
                <button
                  type="submit"
                  disabled={!goalBanner.trim()}
                  className="h-7 px-2 rounded-md bg-emerald-500/20 border border-emerald-400/30 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-40 cursor-pointer"
                >
                  Post
                </button>
              </form>

              <div className="flex-1 overflow-y-auto thin-scroll p-3 space-y-2.5 min-h-[180px]">
                {messages.length === 0 ? (
                  <p className="text-[11px] text-white/45 text-center py-6 leading-relaxed">
                    Drop what you&apos;re studying or send a silent 👋 to greet others.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isReaction = SILENT_REACTIONS.includes(
                      msg.text.trim() as (typeof SILENT_REACTIONS)[number]
                    );
                    const isMine = msg.authorId === firebaseUid;
                    return (
                      <div key={msg.id} className="flex items-start gap-2 text-xs">
                        <button
                          type="button"
                          disabled={isMine || !onOpenMemberProfile || !msg.authorId}
                          onClick={() => msg.authorId && onOpenMemberProfile?.(msg.authorId)}
                          className="shrink-0 enabled:cursor-pointer"
                        >
                          <Avatar
                            name={msg.authorName}
                            initials={msg.authorInitials}
                            src={msg.authorAvatar}
                            toneClass={msg.authorTone}
                            size="xs"
                          />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-1.5">
                            <span className="font-semibold text-white/90 truncate text-[11px]">
                              {isMine ? 'You' : msg.authorName.split(' ')[0]}
                            </span>
                            <span className="text-[9px] text-white/40 font-mono shrink-0">
                              {msg.time}
                            </span>
                          </div>
                          <p
                            className={
                              isReaction
                                ? 'text-lg leading-none mt-0.5'
                                : 'text-white/75 leading-snug break-words text-[11px] mt-0.5'
                            }
                          >
                            {msg.text}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={(e) => handleSendChat(e)}
                className="p-2.5 border-t border-white/10 flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder="Type quietly…"
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-white/8 border border-white/12 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-emerald-400/50"
                />
                <button
                  type="submit"
                  disabled={!chatDraft.trim()}
                  aria-label="Send message"
                  className="h-8 w-8 rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-40 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </aside>
          )}
        </div>

        {/* Bottom Control Dock */}
        <div className="px-4 py-3 border-t border-white/10 bg-white/[0.03] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Permanently Locked Mute Indicator */}
            <div
              title="Microphones are permanently muted in the Study Server"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs font-semibold select-none"
            >
              <MicOff className="w-3.5 h-3.5" />
              <span>Mic locked</span>
            </div>

            <button
              type="button"
              onClick={() => webrtc.toggleCamera()}
              className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                webrtc.cameraOn
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  : 'bg-white/10 hover:bg-white/15 border border-white/15 text-white'
              }`}
            >
              {webrtc.cameraOn ? (
                <>
                  <Video className="w-3.5 h-3.5" />
                  <span>Cam on</span>
                </>
              ) : (
                <>
                  <VideoOff className="w-3.5 h-3.5" />
                  <span>Turn cam on</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => webrtc.toggleScreenShare()}
              className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                webrtc.screenSharing
                  ? 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                  : 'bg-white/10 hover:bg-white/15 border border-white/15 text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>{webrtc.screenSharing ? 'Sharing' : 'Share notes'}</span>
            </button>
          </div>

          {/* Silent Reaction Buttons */}
          <div className="flex items-center gap-1">
            {SILENT_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleSendChat(undefined, emoji)}
                title={`Send silent ${emoji}`}
                className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/18 border border-white/10 flex items-center justify-center text-sm transition-transform active:scale-90 cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const handleSubmitCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newRoomTitle.trim();
    if (!title || !onCreateRoom) return;
    onCreateRoom({
      title,
      description: newRoomDesc.trim(),
      vibe: newRoomVibe.trim(),
      capacity: newRoomCapacity,
    });
    setNewRoomTitle('');
    setNewRoomDesc('');
    setNewRoomVibe('Silent focus · Cams optional');
    setNewRoomCapacity(12);
    setShowCreateModal(false);
  };

  // ─── STUDY SERVER ROOM DIRECTORY ──────────────────────────────────────
  return (
    <section className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-card border border-line rounded-xl px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display font-bold text-sm sm:text-base text-ink">
              Study Server
            </h2>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-subtle border border-line text-[10px] font-semibold text-muted uppercase tracking-wide">
              <MicOff className="w-2.5 h-2.5 text-rose-500" />
              Always muted
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-muted tabular-nums">
              <Users className="w-3 h-3 text-emerald-500" />
              {totalStudying} live
            </span>
          </div>
          <p className="text-[11px] text-muted mt-0.5">
            Join a silent-cam desk or start your own room with classmates.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setDeviceTestOpen(true)}
            className="inline-flex items-center gap-1 h-8 px-2.5 sm:px-3 rounded-lg border border-line bg-card hover:bg-subtle text-ink text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Test devices</span>
          </button>
          {onCreateRoom && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-line bg-card hover:bg-subtle text-ink text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create room</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleJoinRandomDesk}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-brand text-brand-fg hover:bg-brand-hover text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Random desk</span>
          </button>
        </div>
      </div>

      {/* Compact Study Room Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {studyRooms.map((room) => {
          const isFull = room.participants >= room.capacity;
          const isCustom = !room.isPermanent;
          const accent =
            ROOM_ACCENTS[room.id] ||
            'from-cyan-500/15 via-indigo-500/5 to-transparent border-cyan-500/25';
          return (
            <article
              key={room.id}
              className={`rounded-xl border bg-card bg-gradient-to-br ${accent} p-3 flex flex-col justify-between gap-2.5 transition-colors hover:border-line-strong`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-muted">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        room.participants > 0
                          ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.75)]'
                          : 'bg-line-strong'
                      }`}
                    />
                    {room.participants > 0 ? `${room.participants} studying` : 'Open'}
                    {isCustom && (
                      <span className="ml-0.5 px-1 py-px rounded bg-subtle text-[9px] font-semibold uppercase tracking-wide text-accent">
                        Custom
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] font-mono text-muted tabular-nums">
                    {room.participants}/{room.capacity}
                  </span>
                </div>

                <h3 className="font-display font-bold text-sm text-ink leading-tight truncate">
                  {room.title}
                </h3>
                <p className="text-[11px] text-body/85 leading-snug line-clamp-1">
                  {room.description}
                </p>
              </div>

              <div className="pt-2 border-t border-divider/60 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[10px] text-muted min-w-0">
                  <Sparkles className="w-2.5 h-2.5 text-accent shrink-0" />
                  <span className="truncate">{room.vibe || 'Mics muted'}</span>
                </span>
                <button
                  type="button"
                  disabled={isFull}
                  onClick={() => onJoinRoom(room.id)}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-brand text-brand-fg hover:bg-brand-hover disabled:opacity-45 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                >
                  <Video className="w-3 h-3" />
                  <span>{isFull ? 'Full' : 'Join'}</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Create Silent Study Room Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-line bg-card shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-line flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-sm text-ink">
                  Create silent study room
                </h3>
                <p className="text-[11px] text-muted flex items-center gap-1 mt-0.5">
                  <MicOff className="w-2.5 h-2.5 text-rose-500" />
                  Microphones stay muted for everyone
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitCreateRoom} className="p-4 space-y-3">
              <div className="space-y-1">
                <label htmlFor="study-room-title" className="text-xs font-semibold text-ink">
                  Room name
                </label>
                <input
                  id="study-room-title"
                  type="text"
                  required
                  maxLength={60}
                  value={newRoomTitle}
                  onChange={(e) => setNewRoomTitle(e.target.value)}
                  placeholder="e.g. Organic Chem Sprint"
                  className="w-full h-9 px-3 rounded-lg border border-line bg-input text-xs text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="study-room-vibe" className="text-xs font-semibold text-ink">
                    Vibe / pace
                  </label>
                  <select
                    id="study-room-vibe"
                    value={newRoomVibe}
                    onChange={(e) => setNewRoomVibe(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-line bg-input text-xs text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                  >
                    <option value="Silent focus · Cams optional">Silent focus</option>
                    <option value="Pomodoro 25/5">Pomodoro 25/5</option>
                    <option value="Pomodoro 50/10">Pomodoro 50/10</option>
                    <option value="Cam-on accountability">Cam-on sprint</option>
                    <option value="Exam prep · No chat">Exam prep</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="study-room-cap" className="text-xs font-semibold text-ink">
                    Max seats
                  </label>
                  <select
                    id="study-room-cap"
                    value={newRoomCapacity}
                    onChange={(e) => setNewRoomCapacity(Number(e.target.value))}
                    className="w-full h-9 px-2.5 rounded-lg border border-line bg-input text-xs text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                  >
                    {[4, 6, 8, 12, 16, 20, 24].map((n) => (
                      <option key={n} value={n}>
                        {n} students
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="study-room-desc" className="text-xs font-semibold text-ink">
                  Short note <span className="text-muted font-normal">(optional)</span>
                </label>
                <input
                  id="study-room-desc"
                  type="text"
                  maxLength={120}
                  value={newRoomDesc}
                  onChange={(e) => setNewRoomDesc(e.target.value)}
                  placeholder="What are you studying?"
                  className="w-full h-9 px-3 rounded-lg border border-line bg-input text-xs text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="h-8 px-3.5 rounded-lg border border-line text-xs font-semibold text-body hover:text-ink hover:bg-subtle cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newRoomTitle.trim()}
                  className="h-8 px-4 rounded-lg bg-brand text-brand-fg hover:bg-brand-hover disabled:opacity-45 text-xs font-semibold cursor-pointer"
                >
                  Create &amp; join
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DeviceCheckModal
        open={deviceTestOpen}
        onClose={() => setDeviceTestOpen(false)}
        defaultTab="camera"
        silentRoomNote
      />
    </section>
  );
};
