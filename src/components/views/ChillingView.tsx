import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  AudioLines,
  Bookmark,
  Check,
  Copy,
  Crown,
  Disc3,
  Film,
  Gavel,
  Globe,
  Hash,
  HeadphoneOff,
  Headphones,
  Laugh,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  Moon,
  Pencil,
  PhoneOff,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  Shield,
  Skull,
  SlidersHorizontal,
  Trash2,
  Tv,
  UserMinus,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { MEDIA_ASSETS } from '../../data/seedData';
import { useWebRTC, type LiveSeatMember } from '../../hooks/useWebRTC';
import { db } from '../../lib/firebase';
import {
  DEFAULT_ROOM_SETTINGS,
  deleteRoomMessageDoc,
  formatShortClock,
  hostRemoveRoomMember,
  sendRoomMessageDoc,
  sendRoomSoundEventDoc,
  updateRoomMessageDoc,
  updateRoomSeatState,
  type ChatMediaAttachment,
  type ChatMediaType,
} from '../../lib/meldkinDb';
import {
  SOUNDBOARD_CATEGORIES,
  SOUNDBOARD_SOUNDS,
  getSoundboardItem,
  isValidSoundboardId,
  loadSoundboardMuted,
  loadSoundboardVolume,
  playSoundboardSfx,
  saveSoundboardMuted,
  saveSoundboardVolume,
  type SoundboardCategory,
  type SoundboardSoundId,
} from '../../lib/soundboard';
import type {
  CasualCommunity,
  EntertainmentPick,
  GamingSquad,
  HangoutRoom,
  PersonProfile,
  RoomAccessMode,
  RoomSettings,
  UserProfile,
} from '../../types/ecosystem';
import { Avatar } from '../common/Avatar';
import { MediaStreamTile, RemoteAudioSink } from '../common/MediaStreamTile';
import { DeviceCheckModal } from '../common/DeviceCheckModal';
import { SafeImage } from '../common/SafeImage';
import {
  ChatAttachmentPreview,
  ChatComposerExtras,
  ChatMediaBubble,
} from '../common/ChatComposerExtras';
import { LoungeBoardChat } from '../chilling/LoungeBoardChat';

interface ChillingViewProps {
  user: UserProfile;
  firebaseUid?: string | null;
  rooms: HangoutRoom[];
  liveRoomIds?: string[];
  squads: GamingSquad[];
  entertainment: EntertainmentPick[];
  communities: CasualCommunity[];
  people: PersonProfile[];
  onToggleRoom: (roomId: string) => void;
  onCreateRoom: (
    payload: Pick<HangoutRoom, 'title' | 'category' | 'capacity' | 'description' | 'vibe' | 'settings'>
  ) => HangoutRoom;
  onUpdateRoom: (roomId: string, updates: Partial<HangoutRoom>) => void;
  onDeleteRoom: (roomId: string) => void;
  onToggleSquad: (squadId: string) => void;
  onToggleEntertainmentSave: (pickId: string) => void;
  onToggleCommunity: (communityId: string) => void;
  onToggleConnect: (personId: string) => void;
  onStartMessage: (personId: string) => void;
  onNotify?: (tone: 'success' | 'error' | 'info', message: string) => void;
  onOpenMemberProfile?: (personId: string) => void;
}

type MainViewMode = 'voice' | 'board' | 'squads' | 'shelf' | 'clubs';
type SidePanelTab = 'chat' | 'members' | 'soundboard';

interface SoundEventToast {
  id: string;
  senderName: string;
  soundLabel: string;
  category: SoundboardCategory;
}

interface LiveMessage {
  id: string;
  authorId: string;
  authorName: string;
  authorInitials: string;
  authorAvatar?: string;
  authorTone: string;
  text: string;
  mediaType?: ChatMediaType;
  mediaUrl?: string;
  mediaCaption?: string;
  videoDuration?: number;
  timestamp: string;
  createdAtMs: number;
  edited?: boolean;
}

const ROOM_CATEGORIES: HangoutRoom['category'][] = [
  'Conversation',
  'Late Night',
  'Music & Audio',
  'Watch Party',
];

const DEFAULT_SETTINGS: RoomSettings = { ...DEFAULT_ROOM_SETTINGS };

function toMillis(ts: unknown): number {
  if (ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

function getCategoryIcon(category: HangoutRoom['category']) {
  if (category === 'Late Night') return Moon;
  if (category === 'Music & Audio') return Disc3;
  if (category === 'Watch Party') return Tv;
  return Volume2;
}

export const ChillingView: React.FC<ChillingViewProps> = ({
  user,
  firebaseUid = null,
  rooms,
  liveRoomIds = [],
  squads,
  entertainment,
  communities,
  people,
  onToggleRoom,
  onCreateRoom,
  onUpdateRoom,
  onDeleteRoom,
  onToggleSquad,
  onToggleEntertainmentSave,
  onToggleCommunity,
  onToggleConnect,
  onStartMessage,
  onNotify,
  onOpenMemberProfile,
}) => {
  const [viewMode, setViewMode] = useState<MainViewMode>('voice');
  const [sideTab, setSideTab] = useState<SidePanelTab>('chat');
  const [sideOpen, setSideOpen] = useState(true);
  const [copiedRoomId, setCopiedRoomId] = useState<string | null>(null);

  // Live Firestore chat state
  const [roomMessages, setRoomMessages] = useState<LiveMessage[]>([]);
  const [roomChatDraft, setRoomChatDraft] = useState('');
  const [roomPendingAttachment, setRoomPendingAttachment] = useState<ChatMediaAttachment | null>(null);
  const [roomUploadingMedia, setRoomUploadingMedia] = useState(false);
  const [roomUploadProgress, setRoomUploadProgress] = useState(0);
  const [editingRoomMsgId, setEditingRoomMsgId] = useState<string | null>(null);
  const [editingRoomMsgText, setEditingRoomMsgText] = useState('');
  const [pinnedUid, setPinnedUid] = useState<string | null>(null);
  const [callSeconds, setCallSeconds] = useState(0);
  const [audioBlockedByPeer, setAudioBlockedByPeer] = useState<Record<string, boolean>>({});
  const [audioUnlockSignal, setAudioUnlockSignal] = useState(0);
  const [deviceTestOpen, setDeviceTestOpen] = useState(false);
  const lastRoomMsgAtRef = useRef<number>(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const roomChatInputRef = useRef<HTMLInputElement | null>(null);

  // Live Soundboard state
  const [soundCategory, setSoundCategory] = useState<SoundboardCategory>('funny');
  const [soundboardMuted, setSoundboardMuted] = useState<boolean>(() => loadSoundboardMuted());
  const [soundboardVolume, setSoundboardVolume] = useState<number>(() => loadSoundboardVolume());
  const [soundCooldownUntil, setSoundCooldownUntil] = useState<number>(0);
  const [activeSoundPadId, setActiveSoundPadId] = useState<SoundboardSoundId | null>(null);
  const [soundToast, setSoundToast] = useState<SoundEventToast | null>(null);
  const [scareFlash, setScareFlash] = useState<boolean>(false);
  const soundToastTimerRef = useRef<number | null>(null);
  const scareFlashTimerRef = useRef<number | null>(null);
  const soundActiveTimerRef = useRef<number | null>(null);
  const soundCooldownTimerRef = useRef<number | null>(null);
  const seenSoundEventIdsRef = useRef<Set<string>>(new Set());
  const soundEventsReadyRef = useRef<boolean>(false);
  const soundboardMutedRef = useRef<boolean>(soundboardMuted);
  const soundboardVolumeRef = useRef<number>(soundboardVolume);
  const rtcDeafenedRef = useRef<boolean>(false);

  // Create room modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<HangoutRoom['category']>('Conversation');
  const [newCapacity, setNewCapacity] = useState(10);
  const [newDescription, setNewDescription] = useState('');
  const [newVibe, setNewVibe] = useState('');
  const [newAccess, setNewAccess] = useState<RoomAccessMode>('open');
  const [newAllowVideo, setNewAllowVideo] = useState(true);
  const [newAllowScreen, setNewAllowScreen] = useState(true);
  const [newMuteOnJoin, setNewMuteOnJoin] = useState(false);
  const [newSlowChat, setNewSlowChat] = useState(false);

  // Host settings drawer state
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editVibe, setEditVibe] = useState('');
  const [editCapacity, setEditCapacity] = useState(10);
  const [editSettings, setEditSettings] = useState<RoomSettings>(DEFAULT_SETTINGS);

  const activeJoinedRoom = useMemo(
    () => rooms.find((r) => r.joined) || null,
    [rooms]
  );

  const permanentRooms = useMemo(
    () => rooms.filter((r) => Boolean(r.isPermanent)),
    [rooms]
  );

  const customRooms = useMemo(
    () => rooms.filter((r) => !r.isPermanent),
    [rooms]
  );

  // Live lobby member previews (ground truth from rooms/{id}/members so cards show who is inside)
  type LobbyMemberPreview = {
    uid: string;
    name: string;
    initials: string;
    avatarTone: string;
    avatarUrl?: string;
  };
  const [lobbyMembersByRoom, setLobbyMembersByRoom] = useState<Record<string, LobbyMemberPreview[]>>({});
  const [loadedLobbyRoomIds, setLoadedLobbyRoomIds] = useState<Set<string>>(() => new Set());
  const [refreshingLobby, setRefreshingLobby] = useState(false);
  const [lobbyRefreshNonce, setLobbyRefreshNonce] = useState(0);

  const liveRoomsSignature = useMemo(() => {
    const idSet = new Set(liveRoomIds);
    return rooms
      .filter((r) => idSet.has(r.id))
      .map((r) => `${r.id}:${r.participants}`)
      .sort()
      .join('|');
  }, [liveRoomIds, rooms]);

  useEffect(() => {
    if (!firebaseUid || activeJoinedRoom || viewMode !== 'voice') return;
    if (liveRoomIds.length === 0) {
      setLobbyMembersByRoom({});
      setLoadedLobbyRoomIds(new Set());
      return;
    }
    let cancelled = false;
    setRefreshingLobby(true);

    Promise.all(
      liveRoomIds.slice(0, 16).map(async (roomId) => {
        try {
          const snap = await getDocs(
            query(collection(db, 'rooms', roomId, 'members'), limit(12))
          );
          const list: LobbyMemberPreview[] = [];
          snap.forEach((d) => {
            const data = d.data();
            list.push({
              uid: String(data.uid || d.id),
              name: String(data.name || 'Member'),
              initials: String(data.initials || 'MK'),
              avatarTone: String(data.avatarTone || 'bg-slate-800 text-white'),
              avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
            });
          });
          return { roomId, list, ok: true } as const;
        } catch {
          return { roomId, list: [] as LobbyMemberPreview[], ok: false } as const;
        }
      })
    )
      .then((entries) => {
        if (cancelled) return;
        const map: Record<string, LobbyMemberPreview[]> = {};
        const loaded = new Set<string>();
        entries.forEach(({ roomId, list, ok }) => {
          if (ok) loaded.add(roomId);
          if (list.length > 0) map[roomId] = [...list];
        });
        setLobbyMembersByRoom(map);
        setLoadedLobbyRoomIds(loaded);
      })
      .finally(() => {
        if (!cancelled) setRefreshingLobby(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUid, Boolean(activeJoinedRoom), viewMode, liveRoomsSignature, lobbyRefreshNonce]);

  const getDisplayRoomCount = (room: HangoutRoom) => {
    const livePreview = lobbyMembersByRoom[room.id] || [];
    if (loadedLobbyRoomIds.has(room.id) && livePreview.length < 12) {
      return livePreview.length;
    }
    return Math.max(room.participants, livePreview.length);
  };

  const livePeopleInLounge = useMemo(() => {
    const roomById = new Map(rooms.map((r) => [r.id, r]));
    const seen = new Set<string>();
    const list: Array<LobbyMemberPreview & { roomId: string; roomTitle: string; roomLocked: boolean; roomFull: boolean; isRoomAdmin: boolean }> = [];
    Object.entries(lobbyMembersByRoom).forEach(([roomId, members]) => {
      const room = roomById.get(roomId);
      if (!room) return;
      const roomLocked = room.settings?.access === 'locked';
      const roomCount = loadedLobbyRoomIds.has(roomId) && members.length < 12
        ? members.length
        : Math.max(room.participants, members.length);
      const roomFull = roomCount >= room.capacity && !room.joined;
      members.forEach((m) => {
        if (seen.has(m.uid)) return;
        seen.add(m.uid);
        list.push({
          ...m,
          roomId,
          roomTitle: room.title,
          roomLocked,
          roomFull,
          isRoomAdmin: Boolean(room.isAdmin),
        });
      });
    });
    return list;
  }, [lobbyMembersByRoom, loadedLobbyRoomIds, rooms]);

  const effectiveRoomSettings: RoomSettings = useMemo(
    () => ({
      ...DEFAULT_SETTINGS,
      ...(activeJoinedRoom?.settings || {}),
    }),
    [activeJoinedRoom]
  );

  const isHost = Boolean(activeJoinedRoom?.isAdmin);

  // Real WebRTC media, mic, camera, screen share & live seat signaling
  const rtc = useWebRTC({
    roomId: activeJoinedRoom?.id ?? null,
    selfUid: firebaseUid,
    allowVideo: effectiveRoomSettings.allowVideo,
    allowScreenShare: effectiveRoomSettings.allowScreenShare,
    muteOnJoin: effectiveRoomSettings.muteOnJoin,
    isRoomHost: isHost,
  });

  // Drop blocked-audio flags when peers leave or room exits
  useEffect(() => {
    if (!activeJoinedRoom) {
      setAudioBlockedByPeer({});
      return;
    }
    setAudioBlockedByPeer((prev) => {
      const activeIds = new Set(Object.keys(rtc.remoteStreams));
      let changed = false;
      const next: Record<string, boolean> = {};
      Object.entries(prev).forEach(([id, blocked]) => {
        if (activeIds.has(id) && blocked) {
          next[id] = true;
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [activeJoinedRoom, rtc.remoteStreams]);

  const anyAudioBlocked =
    !rtc.deafened && Object.values(audioBlockedByPeer).some(Boolean);
  // Touch mediaTick so video-unmute events trigger live track checks immediately
  void rtc.mediaTick;

  useEffect(() => {
    soundboardMutedRef.current = soundboardMuted;
    saveSoundboardMuted(soundboardMuted);
  }, [soundboardMuted]);

  useEffect(() => {
    soundboardVolumeRef.current = soundboardVolume;
    saveSoundboardVolume(soundboardVolume);
  }, [soundboardVolume]);

  useEffect(() => {
    rtcDeafenedRef.current = rtc.deafened;
  }, [rtc.deafened]);

  useEffect(() => {
    return () => {
      if (soundToastTimerRef.current) window.clearTimeout(soundToastTimerRef.current);
      if (scareFlashTimerRef.current) window.clearTimeout(scareFlashTimerRef.current);
      if (soundActiveTimerRef.current) window.clearTimeout(soundActiveTimerRef.current);
      if (soundCooldownTimerRef.current) window.clearTimeout(soundCooldownTimerRef.current);
    };
  }, []);

  // Switch back to voice stage when joining a room
  useEffect(() => {
    if (activeJoinedRoom && viewMode === 'board') {
      // keep board if user explicitly picked it
    }
  }, [activeJoinedRoom, viewMode]);

  // Sync host settings form when opening drawer
  useEffect(() => {
    if (activeJoinedRoom && showSettingsDrawer) {
      setEditTitle(activeJoinedRoom.title);
      setEditDesc(activeJoinedRoom.description);
      setEditVibe(activeJoinedRoom.vibe || '');
      setEditCapacity(activeJoinedRoom.capacity);
      setEditSettings({ ...DEFAULT_SETTINGS, ...(activeJoinedRoom.settings || {}) });
      setConfirmDelete(false);
    }
  }, [activeJoinedRoom, showSettingsDrawer]);

  // Close modal / host drawer with Escape
  useEffect(() => {
    if (!showCreateModal && !showSettingsDrawer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCreateModal(false);
        setShowSettingsDrawer(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCreateModal, showSettingsDrawer]);

  // Live Firestore room messages subscription
  useEffect(() => {
    const roomId = activeJoinedRoom?.id;
    if (!roomId || roomId.startsWith('pending-') || !firebaseUid) {
      setRoomMessages([]);
      return;
    }

    const unsub: Unsubscribe = onSnapshot(
      query(collection(db, 'rooms', roomId, 'messages'), limit(80)),
      (snap) => {
        const list: LiveMessage[] = [];
        snap.forEach((d) => {
          const data = d.data();
          list.push({
            id: d.id,
            authorId: String(data.authorId || ''),
            authorName: String(data.authorName || 'Member'),
            authorInitials: String(data.authorInitials || 'MK'),
            authorAvatar: typeof data.authorAvatar === 'string' ? data.authorAvatar : undefined,
            authorTone: String(data.authorTone || 'bg-slate-800 text-white'),
            text: String(data.text || ''),
            mediaType:
              data.mediaType === 'image' ||
              data.mediaType === 'video' ||
              data.mediaType === 'gif' ||
              data.mediaType === 'sticker'
                ? data.mediaType
                : undefined,
            mediaUrl: typeof data.mediaUrl === 'string' ? data.mediaUrl : undefined,
            mediaCaption: typeof data.mediaCaption === 'string' ? data.mediaCaption : undefined,
            videoDuration: typeof data.videoDuration === 'number' ? data.videoDuration : undefined,
            timestamp: formatShortClock(data.createdAt as Timestamp | null),
            createdAtMs: toMillis(data.createdAt),
            edited: Boolean(data.editedAt),
          });
        });
        list.sort((a, b) => a.createdAtMs - b.createdAtMs);
        setRoomMessages(list);
      },
      (err) => {
        console.warn('Room chat listener error:', err);
      }
    );

    return () => unsub();
  }, [activeJoinedRoom?.id, firebaseUid]);

  // Call elapsed timer while inside a room
  useEffect(() => {
    setCallSeconds(0);
    setPinnedUid(null);
    setRoomPendingAttachment(null);
    if (!activeJoinedRoom?.id) return;
    const id = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeJoinedRoom?.id]);

  const triggerScareFlash = () => {
    setScareFlash(true);
    if (scareFlashTimerRef.current) window.clearTimeout(scareFlashTimerRef.current);
    scareFlashTimerRef.current = window.setTimeout(() => {
      setScareFlash(false);
    }, 520);
  };

  const showSoundToast = (toast: SoundEventToast) => {
    setSoundToast(toast);
    if (soundToastTimerRef.current) window.clearTimeout(soundToastTimerRef.current);
    soundToastTimerRef.current = window.setTimeout(() => {
      setSoundToast((prev) => (prev?.id === toast.id ? null : prev));
    }, 2800);
  };

  // Live Firestore room soundboard events subscription
  useEffect(() => {
    const roomId = activeJoinedRoom?.id;
    seenSoundEventIdsRef.current = new Set();
    soundEventsReadyRef.current = false;
    setSoundToast(null);

    if (!roomId || roomId.startsWith('pending-') || !firebaseUid) {
      return;
    }

    const joinedAtMs = Date.now();
    const unsub: Unsubscribe = onSnapshot(
      query(
        collection(db, 'rooms', roomId, 'soundEvents'),
        orderBy('createdAt', 'desc'),
        limit(12)
      ),
      (snap) => {
        if (!soundEventsReadyRef.current) {
          snap.forEach((d) => seenSoundEventIdsRef.current.add(d.id));
          soundEventsReadyRef.current = true;
          return;
        }

        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const docId = change.doc.id;
          if (seenSoundEventIdsRef.current.has(docId)) return;
          seenSoundEventIdsRef.current.add(docId);

          const data = change.doc.data();
          const soundIdRaw = String(data.soundId || '');
          if (!isValidSoundboardId(soundIdRaw)) return;
          const item = getSoundboardItem(soundIdRaw);
          if (!item) return;

          const createdMs = data.createdAt ? toMillis(data.createdAt) : Date.now();
          if (createdMs < joinedAtMs - 8000) return;

          const senderId = String(data.senderId || '');
          const senderName = String(data.senderName || 'Someone');

          showSoundToast({
            id: docId,
            senderName: senderId === firebaseUid ? 'You' : senderName,
            soundLabel: item.label,
            category: item.category,
          });

          // Sender already plays instantly on click for zero latency
          if (
            senderId !== firebaseUid &&
            !soundboardMutedRef.current &&
            !rtcDeafenedRef.current
          ) {
            playSoundboardSfx(item.id, soundboardVolumeRef.current);
            if (item.category === 'jumpscare') {
              triggerScareFlash();
            }
          }
        });
      },
      (err) => {
        console.warn('Room soundboard listener error:', err);
      }
    );

    return () => unsub();
  }, [activeJoinedRoom?.id, firebaseUid]);

  const handleTriggerSoundboard = async (soundId: SoundboardSoundId) => {
    const roomId = activeJoinedRoom?.id;
    if (!roomId) return;
    const now = Date.now();
    if (now < soundCooldownUntil) return;

    const item = getSoundboardItem(soundId);
    if (!item) return;

    const cooldownEnd = now + 1400;
    setSoundCooldownUntil(cooldownEnd);
    setActiveSoundPadId(soundId);
    if (soundActiveTimerRef.current) window.clearTimeout(soundActiveTimerRef.current);
    soundActiveTimerRef.current = window.setTimeout(() => {
      setActiveSoundPadId((prev) => (prev === soundId ? null : prev));
    }, 620);
    if (soundCooldownTimerRef.current) window.clearTimeout(soundCooldownTimerRef.current);
    soundCooldownTimerRef.current = window.setTimeout(() => {
      setSoundCooldownUntil(0);
    }, 1420);

    // Play locally immediately on user gesture
    if (!soundboardMuted && !rtc.deafened) {
      playSoundboardSfx(soundId, soundboardVolume);
      if (item.category === 'jumpscare') {
        triggerScareFlash();
      }
    }

    // Immediate local toast feedback
    showSoundToast({
      id: `local-${now}-${soundId}`,
      senderName: 'You',
      soundLabel: item.label,
      category: item.category,
    });

    if (firebaseUid && !roomId.startsWith('pending-')) {
      try {
        await sendRoomSoundEventDoc(roomId, firebaseUid, user, soundId);
      } catch (err) {
        onNotify?.(
          'error',
          err instanceof Error ? err.message : 'Could not broadcast sound to room.'
        );
      }
    }
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [roomMessages.length, activeJoinedRoom?.id]);

  // Merge self into seat list if Firestore snapshot hasn't arrived yet
  const seats: LiveSeatMember[] = useMemo(() => {
    if (!activeJoinedRoom) return [];
    if (!firebaseUid) return [];
    const hasSelf = rtc.liveMembers.some((m) => m.uid === firebaseUid);
    if (hasSelf) return rtc.liveMembers;
    return [
      {
        uid: firebaseUid,
        name: user.name,
        initials: user.initials,
        avatarTone: 'bg-teal-800 text-white',
        avatarUrl: user.avatarUrl || undefined,
        muted: rtc.micMuted || !rtc.micActive,
        deafened: rtc.deafened,
        videoOn: rtc.cameraOn,
        sharingScreen: rtc.screenSharing,
      },
      ...rtc.liveMembers,
    ];
  }, [activeJoinedRoom, firebaseUid, rtc, user]);

  const remoteMembers = useMemo(
    () => seats.filter((m) => m.uid !== firebaseUid),
    [seats, firebaseUid]
  );

  const remoteStreamCount = useMemo(
    () => Object.keys(rtc.remoteStreams).length,
    [rtc.remoteStreams]
  );

  const chillingPeople = useMemo(
    () => people.filter((p) => p.departments.includes('chilling')),
    [people]
  );

  const resolveAvatar = (authorId: string, stored?: string) => {
    if (stored) return stored;
    if (authorId && authorId === firebaseUid) return user.avatarUrl || undefined;
    return people.find((p) => p.id === authorId)?.avatarUrl;
  };

  const handleCopyInvite = async (roomId: string) => {
    const cleanId = roomId.replace(/^pending-/, '');
    const url = `${window.location.origin}/lounge?room=${encodeURIComponent(cleanId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedRoomId(roomId);
      onNotify?.('success', 'Invite link copied to clipboard.');
      setTimeout(() => setCopiedRoomId((cur) => (cur === roomId ? null : cur)), 2200);
    } catch {
      onNotify?.('error', 'Could not copy link. Copy the address bar URL manually.');
    }
  };

  const sendRoomChatPayload = async (
    textRaw: string,
    attachment?: ChatMediaAttachment,
    clearComposer = true
  ) => {
    const text = textRaw.trim();
    if (!activeJoinedRoom || !firebaseUid || (!text && !attachment)) return;
    if (activeJoinedRoom.id.startsWith('pending-')) return;
    if (effectiveRoomSettings.slowChat && !isHost) {
      const elapsed = Date.now() - lastRoomMsgAtRef.current;
      if (elapsed < 5000) {
        const waitSec = Math.ceil((5000 - elapsed) / 1000);
        onNotify?.('info', `Slow chat is on. Wait ${waitSec}s before sending again.`);
        return;
      }
    }
    if (clearComposer) {
      setRoomChatDraft('');
      setRoomPendingAttachment(null);
    }
    try {
      await sendRoomMessageDoc(activeJoinedRoom.id, firebaseUid, user, text, attachment);
      lastRoomMsgAtRef.current = Date.now();
    } catch {
      if (clearComposer) {
        setRoomChatDraft(text);
        if (attachment) setRoomPendingAttachment(attachment);
      }
      onNotify?.('error', 'Could not send message. Your draft has been kept.');
    }
  };

  const handleSendRoomChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (roomUploadingMedia) return;
    await sendRoomChatPayload(roomChatDraft, roomPendingAttachment || undefined, true);
  };

  const handleInsertRoomEmoji = (emoji: string) => {
    setRoomChatDraft((prev) => `${prev}${emoji}`.slice(0, 1000));
    window.requestAnimationFrame(() => roomChatInputRef.current?.focus());
  };

  const handleSaveRoomMsgEdit = async (msgId: string) => {
    if (!activeJoinedRoom || !editingRoomMsgText.trim()) return;
    try {
      await updateRoomMessageDoc(activeJoinedRoom.id, msgId, editingRoomMsgText.trim());
      setEditingRoomMsgId(null);
      setEditingRoomMsgText('');
    } catch {
      onNotify?.('error', 'Could not update message.');
    }
  };

  const handleDeleteRoomMsg = async (msgId: string) => {
    if (!activeJoinedRoom) return;
    try {
      await deleteRoomMessageDoc(activeJoinedRoom.id, msgId);
    } catch {
      onNotify?.('error', 'Could not delete message.');
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onCreateRoom({
      title: newTitle.trim(),
      category: newCategory,
      capacity: Math.min(50, Math.max(2, Number(newCapacity) || 10)),
      description: newDescription.trim() || 'Open live room for conversation, video, and screen sharing.',
      vibe: newVibe.trim() || undefined,
      settings: {
        access: newAccess,
        allowVideo: newAllowVideo,
        allowScreenShare: newAllowScreen,
        muteOnJoin: newMuteOnJoin,
        slowChat: newSlowChat,
      },
    });
    setShowCreateModal(false);
    setViewMode('voice');
    setNewTitle('');
    setNewDescription('');
    setNewVibe('');
    setNewCapacity(10);
    setNewCategory('Conversation');
    setNewAccess('open');
    setNewAllowVideo(true);
    setNewAllowScreen(true);
    setNewMuteOnJoin(false);
    setNewSlowChat(false);
  };

  const handleSaveHostSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeJoinedRoom || !isHost) return;
    const minCap = Math.max(2, seats.length);
    const clampedCap = Math.min(50, Math.max(minCap, Number(editCapacity) || activeJoinedRoom.capacity));
    onUpdateRoom(activeJoinedRoom.id, {
      title: editTitle.trim() || activeJoinedRoom.title,
      description: editDesc.trim(),
      vibe: editVibe.trim() || undefined,
      capacity: clampedCap,
      settings: editSettings,
    });
    setShowSettingsDrawer(false);
  };

  const handleHostMuteToggle = async (member: LiveSeatMember) => {
    if (!activeJoinedRoom || !isHost) return;
    try {
      await updateRoomSeatState(activeJoinedRoom.id, member.uid, { muted: !member.muted });
    } catch {
      onNotify?.('error', 'Could not update participant mute state.');
    }
  };

  const handleHostRemoveMember = async (memberUid: string) => {
    if (!activeJoinedRoom || !isHost || !firebaseUid || memberUid === firebaseUid) return;
    try {
      await hostRemoveRoomMember(
        activeJoinedRoom.id,
        firebaseUid,
        user,
        memberUid,
        activeJoinedRoom.title
      );
      onNotify?.('success', 'Participant removed from room.');
    } catch {
      onNotify?.('error', 'Could not remove participant.');
    }
  };

  const handleLeaveRoom = () => {
    if (!activeJoinedRoom) return;
    rtc.leaveMedia();
    setShowSettingsDrawer(false);
    onToggleRoom(activeJoinedRoom.id);
  };

  const firstJoinableRoom = useMemo(
    () =>
      rooms.find((r) => {
        const locked = r.settings?.access === 'locked' && !r.isAdmin;
        const full = r.participants >= r.capacity && !r.joined && !r.isAdmin;
        return !locked && !full;
      }) || null,
    [rooms]
  );

  const renderRailRoomItem = (room: HangoutRoom) => {
    const Icon = getCategoryIcon(room.category);
    const active = room.joined;
    const displayCount = getDisplayRoomCount(room);
    const locked = room.settings?.access === 'locked';
    const isFull = displayCount >= room.capacity && !active;
    const blocked = (locked && !room.isAdmin && !active) || (isFull && !room.isAdmin);
    return (
      <div
        key={room.id}
        className={`px-4 py-3.5 space-y-2 transition-colors ${
          active ? 'bg-subtle' : 'hover:bg-surface-hover'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5">
              <Icon className="w-3.5 h-3.5 text-accent shrink-0" />
              <p className="text-sm font-semibold text-ink truncate">{room.title}</p>
              {locked && <Lock className="w-3 h-3 text-muted shrink-0" />}
            </div>
            <p className="text-[11px] text-muted truncate">
              {room.category}
              {room.isPermanent ? ' · Always open' : ` · ${room.host}`}
              {room.isAdmin && !room.isPermanent ? ' · Host' : ''}
            </p>
          </div>
          <span className="text-[11px] font-mono text-muted tabular-nums shrink-0">
            {displayCount}/{room.capacity}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted truncate">
            {room.settings?.allowVideo !== false ? 'Video' : 'Audio'}
            {room.settings?.allowScreenShare !== false ? ' · Screen' : ''}
          </span>
          <button
            type="button"
            disabled={blocked}
            onClick={() => onToggleRoom(room.id)}
            className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors shrink-0 ${
              blocked
                ? 'border border-line bg-subtle text-muted cursor-not-allowed'
                : active
                  ? 'border border-line-strong bg-card text-ink hover:bg-subtle cursor-pointer'
                  : 'bg-brand text-brand-fg hover:bg-brand-hover cursor-pointer'
            }`}
          >
            {active ? 'Leave' : locked && !room.isAdmin ? 'Locked' : isFull ? 'Full' : 'Join'}
          </button>
        </div>
      </div>
    );
  };

  const renderLobbyRoomCard = (room: HangoutRoom, index = 0) => {
    const Icon = getCategoryIcon(room.category);
    const livePreview = lobbyMembersByRoom[room.id] || [];
    const displayCount = getDisplayRoomCount(room);
    const locked = room.settings?.access === 'locked';
    const isFull = displayCount >= room.capacity && !room.joined;
    const blocked = (locked && !room.isAdmin && !room.joined) || (isFull && !room.isAdmin);
    const radiusClass = index % 2 === 0 ? 'rounded-[28px]' : 'rounded-2xl';
    const firstNames = livePreview
      .slice(0, 2)
      .map((m) => m.name.split(' ')[0])
      .filter(Boolean);
    const occupancyLabel =
      livePreview.length > 0
        ? livePreview.length === 1
          ? `${firstNames[0]} is inside`
          : livePreview.length === 2
            ? `${firstNames.join(' & ')} inside`
            : `${firstNames[0]} + ${livePreview.length - 1} inside`
        : room.isPermanent
          ? displayCount === 0
            ? 'Open anytime'
            : `${displayCount} inside`
          : `Hosted by ${room.host}`;

    return (
      <article
        key={room.id}
        className={`bg-card border ${
          displayCount > 0 ? 'border-emerald-500/40' : 'border-line'
        } ${radiusClass} p-5 flex flex-col justify-between gap-4 h-full hover:border-line-strong transition-colors`}
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs text-muted min-w-0">
              {displayCount > 0 ? (
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              ) : (
                <Icon className="w-3.5 h-3.5 text-accent shrink-0" />
              )}
              <span className="truncate">{room.category}</span>
              {locked && <Lock className="w-3 h-3 text-muted shrink-0" />}
            </div>
            <span
              className={`text-[11px] font-mono tabular-nums shrink-0 ${
                displayCount > 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-muted'
              }`}
            >
              {displayCount}/{room.capacity}
            </span>
          </div>

          <h3 className="font-display font-bold text-lg tracking-[-0.02em] text-ink leading-snug">
            {room.title}
          </h3>
          <p className="text-xs sm:text-sm text-body leading-relaxed line-clamp-2">
            {room.description}
          </p>
        </div>

        <div className="mt-auto pt-3 border-t border-divider flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {livePreview.length > 0 && (
              <div className="flex items-center -space-x-2 shrink-0">
                {livePreview.slice(0, 3).map((m) => (
                  <div key={m.uid} className="rounded-full ring-2 ring-card">
                    <Avatar
                      name={m.name}
                      initials={m.initials}
                      src={m.avatarUrl}
                      toneClass={m.avatarTone}
                      size="xs"
                    />
                  </div>
                ))}
              </div>
            )}
            <span className="text-xs text-muted truncate">{occupancyLabel}</span>
          </div>
          <button
            type="button"
            disabled={blocked}
            onClick={() => onToggleRoom(room.id)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors shrink-0 ${
              blocked
                ? 'border border-line bg-subtle text-muted cursor-not-allowed'
                : 'bg-brand text-brand-fg hover:bg-brand-hover cursor-pointer'
            }`}
          >
            {locked && !room.isAdmin ? 'Locked' : isFull ? 'Full' : 'Join'}
          </button>
        </div>
      </article>
    );
  };

  const totalStageTiles = 1 + remoteMembers.length;
  const gridColsClass =
    totalStageTiles <= 1
      ? 'grid-cols-1 max-w-4xl mx-auto'
      : totalStageTiles === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : totalStageTiles <= 4
          ? 'grid-cols-1 sm:grid-cols-2'
          : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3';

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6 sm:space-y-7">
      {/* Persistent remote voice audio sinks stay mounted even when switching tabs */}
      {activeJoinedRoom &&
        Object.entries(rtc.remoteStreams).map(([peerUid, stream]) => (
          <RemoteAudioSink
            key={`audio-${peerUid}`}
            stream={stream}
            muted={rtc.deafened}
            unlockSignal={audioUnlockSignal}
            onBlockedChange={(blocked) =>
              setAudioBlockedByPeer((prev) =>
                prev[peerUid] === blocked ? prev : { ...prev, [peerUid]: blocked }
              )
            }
          />
        ))}
      {activeJoinedRoom && anyAudioBlocked && viewMode !== 'voice' && (
        <button
          type="button"
          onClick={() => setAudioUnlockSignal((n) => n + 1)}
          className="fixed bottom-4 left-4 z-50 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#04140d] text-xs font-semibold shadow-xl cursor-pointer"
        >
          <Volume2 className="w-4 h-4" />
          <span>Enable voice audio</span>
        </button>
      )}
      {/* Clean Box-Free Editorial Header */}
      <DeviceCheckModal
        open={deviceTestOpen}
        onClose={() => setDeviceTestOpen(false)}
      />
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-line pb-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-accent inline-flex items-center gap-1.5">
            <Headphones className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Lounge</span>
          </p>
          <h1 className="font-display font-semibold text-3xl sm:text-4xl lg:text-[2.5rem] tracking-[-0.024em] leading-[1.06] text-ink balance-text">
            Live rooms &amp; lounge
          </h1>
          <p className="text-sm text-body max-w-2xl">
            Drop into voice, camera, and screen-share rooms, connect with members, or browse squads and picks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 self-start lg:self-auto max-w-full">
          <nav
            className="flex max-w-full items-center gap-5 overflow-x-auto thin-scroll"
            aria-label="Lounge sections"
          >
            {(
              [
                ['voice', 'Rooms'],
                ['board', 'Chat'],
                ['squads', 'Squads'],
                ['shelf', 'Media shelf'],
                ['clubs', 'Clubs'],
              ] as const
            ).map(([id, label]) => {
              const active = viewMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setViewMode(id)}
                  className={`relative py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    active
                      ? 'text-ink border-ink'
                      : 'text-muted hover:text-ink border-transparent'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setDeviceTestOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-line bg-card text-ink rounded-full hover:bg-subtle transition-colors whitespace-nowrap cursor-pointer shrink-0"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Test devices</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="soft-lift inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-full hover:bg-brand-hover transition-colors whitespace-nowrap cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New room</span>
          </button>
        </div>
      </header>

      {/* ===================================================================== */}
      {/* VOICE / VIDEO / SCREEN SHARE ROOM WORKSPACE                           */}
      {/* ===================================================================== */}
      {viewMode === 'voice' && activeJoinedRoom && (() => {
        const callHours = Math.floor(callSeconds / 3600);
        const callMins = Math.floor((callSeconds % 3600) / 60);
        const callSecs = callSeconds % 60;
        const formattedCallTime =
          callHours > 0
            ? `${callHours}:${callMins.toString().padStart(2, '0')}:${callSecs.toString().padStart(2, '0')}`
            : `${callMins.toString().padStart(2, '0')}:${callSecs.toString().padStart(2, '0')}`;

        const validPinnedUid =
          pinnedUid && (pinnedUid === firebaseUid || remoteMembers.some((m) => m.uid === pinnedUid))
            ? pinnedUid
            : null;
        const spotlightRemote = validPinnedUid && validPinnedUid !== firebaseUid
          ? remoteMembers.find((m) => m.uid === validPinnedUid) || null
          : null;
        const screenShareRemote = remoteMembers.find((m) => {
          const st = rtc.remoteStreams[m.uid];
          return (
            m.sharingScreen &&
            st?.getVideoTracks().some((t) => t.readyState === 'live')
          );
        }) || null;

        const hasLocalScreen = Boolean(rtc.screenSharing && rtc.screenStream);
        const heroRemote = spotlightRemote || (!hasLocalScreen ? screenShareRemote : null);
        const isSpotlightMode = hasLocalScreen || Boolean(heroRemote) || validPinnedUid === firebaseUid;
        const speakingPulse = Math.min(1, rtc.audioLevel * 1.4);

        const renderSelfTile = (sizeMode: 'hero' | 'strip' | 'grid') => {
          const isSpeakingNow = rtc.isSpeaking && !rtc.micMuted && rtc.micActive;
          const isPinned = validPinnedUid === firebaseUid;
          const heightCls =
            sizeMode === 'strip'
              ? 'w-[148px] sm:w-[172px] shrink-0 aspect-video rounded-2xl'
              : sizeMode === 'hero'
                ? 'w-full h-full min-h-[260px] rounded-[24px]'
                : totalStageTiles === 1
                  ? 'w-full max-w-[660px] mx-auto aspect-[16/10] sm:aspect-video rounded-[26px]'
                  : 'aspect-video rounded-[22px]';

          return (
            <div
              key="self-tile"
              className={`group/tile relative overflow-hidden border transition-all duration-200 bg-gradient-to-br from-[#161922] via-[#11131b] to-[#0b0d13] ${heightCls} ${
                isSpeakingNow
                  ? 'border-emerald-400/80 shadow-[0_0_32px_rgba(16,185,129,0.28)]'
                  : 'border-white/12 hover:border-white/25'
              }`}
            >
              {rtc.cameraOn && rtc.localStream ? (
                <MediaStreamTile
                  stream={rtc.localStream}
                  muted
                  mirror
                  className="w-full h-full"
                />
              ) : (
                <div className="relative w-full h-full flex flex-col items-center justify-center p-4 overflow-hidden">
                  {/* Ambient radial aura reacting to live voice */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 transition-opacity duration-150"
                    style={{
                      background: isSpeakingNow
                        ? `radial-gradient(circle at 50% 45%, rgba(16,185,129,${0.18 + speakingPulse * 0.22}) 0%, rgba(15,23,42,0) 64%)`
                        : 'radial-gradient(circle at 50% 45%, rgba(148,163,184,0.12) 0%, rgba(15,23,42,0) 60%)',
                    }}
                  />
                  {/* Concentric animated speaking halo */}
                  <div className="relative flex items-center justify-center">
                    {isSpeakingNow && (
                      <>
                        <span
                          aria-hidden="true"
                          className="absolute rounded-full border border-emerald-400/45 transition-transform duration-100"
                          style={{
                            width: sizeMode === 'strip' ? '72px' : '118px',
                            height: sizeMode === 'strip' ? '72px' : '118px',
                            transform: `scale(${1 + speakingPulse * 0.28})`,
                            opacity: 0.4 + speakingPulse * 0.4,
                          }}
                        />
                        <span
                          aria-hidden="true"
                          className="absolute rounded-full bg-emerald-400/15 transition-transform duration-100"
                          style={{
                            width: sizeMode === 'strip' ? '64px' : '106px',
                            height: sizeMode === 'strip' ? '64px' : '106px',
                            transform: `scale(${1 + speakingPulse * 0.16})`,
                          }}
                        />
                      </>
                    )}
                    <div
                      className={`relative rounded-full ring-2 transition-all duration-150 ${
                        isSpeakingNow
                          ? 'ring-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.5)]'
                          : 'ring-white/15'
                      }`}
                    >
                      <Avatar
                        name={user.name}
                        initials={user.initials}
                        src={user.avatarUrl}
                        toneClass="bg-neutral-800 text-white"
                        size={sizeMode === 'strip' ? 'md' : 'xl'}
                      />
                    </div>
                  </div>
                  {sizeMode !== 'strip' && (
                    <div className="relative mt-4 text-center space-y-1">
                      <p className="text-sm font-display font-semibold text-white tracking-[-0.01em]">
                        {user.name}
                        <span className="text-white/50 font-sans font-normal text-xs ml-1.5">You</span>
                      </p>
                      <p className="text-[11px] text-white/55">
                        {rtc.cameraOn
                          ? 'Starting camera...'
                          : isSpeakingNow
                            ? 'Speaking live'
                            : rtc.micActive && !rtc.micMuted
                              ? 'Mic live · Camera off'
                              : 'Muted · Camera off'}
                      </p>
                      {totalStageTiles === 1 && !isSpotlightMode && (
                        <button
                          type="button"
                          onClick={() => handleCopyInvite(activeJoinedRoom.id)}
                          className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/18 border border-white/15 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                        >
                          {copiedRoomId === activeJoinedRoom.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span>Invite link copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Invite someone</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Subtle Top Pin Action */}
              {totalStageTiles > 1 && (
                <button
                  type="button"
                  onClick={() => setPinnedUid((cur) => (cur === firebaseUid ? null : firebaseUid))}
                  title={isPinned ? 'Unpin' : 'Spotlight'}
                  aria-label={isPinned ? 'Unpin your tile' : 'Spotlight your tile'}
                  className={`absolute top-2.5 right-2.5 h-7 w-7 rounded-full backdrop-blur-md border flex items-center justify-center transition-all cursor-pointer ${
                    isPinned
                      ? 'bg-white text-black border-white opacity-100'
                      : 'bg-black/55 border-white/15 text-white/80 hover:text-white opacity-0 group-hover/tile:opacity-100'
                  }`}
                >
                  {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                </button>
              )}

              {/* Frosted Name & Mic Pill */}
              <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/12 text-[11px] font-medium text-white truncate max-w-[78%]">
                  {isHost && <Crown className="w-3 h-3 text-amber-300 shrink-0" />}
                  <span className="truncate">{sizeMode === 'strip' ? 'You' : `${user.name} (You)`}</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-full backdrop-blur-md border text-white ${
                    isSpeakingNow
                      ? 'bg-emerald-500/30 border-emerald-400/50 text-emerald-200'
                      : 'bg-black/60 border-white/12 text-white/75'
                  }`}
                >
                  {rtc.micMuted || !rtc.micActive ? (
                    <MicOff className="w-3 h-3 text-rose-300" />
                  ) : (
                    <Mic className="w-3 h-3" />
                  )}
                  {rtc.deafened && <HeadphoneOff className="w-3 h-3 text-white/60" />}
                </span>
              </div>
            </div>
          );
        };

        const renderRemoteTile = (member: LiveSeatMember, sizeMode: 'hero' | 'strip' | 'grid') => {
          const peerStream = rtc.remoteStreams[member.uid] || null;
          const peerState = rtc.peerStates[member.uid];
          const hasVideoTrack = Boolean(
            peerStream?.getVideoTracks().some((t) => t.readyState === 'live')
          );
          const hasLiveUnmutedVideo = Boolean(
            peerStream?.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted)
          );
          const showPeerVideo =
            hasVideoTrack && (member.videoOn || member.sharingScreen || hasLiveUnmutedVideo);
          const isPeerFailed = peerState === 'failed';
          const isPeerDisconnected = peerState === 'disconnected';
          const isPinned = validPinnedUid === member.uid;
          const isMemberHost =
            (member.uid === firebaseUid && isHost) ||
            (Boolean(activeJoinedRoom.host) && member.name === activeJoinedRoom.host);
          const heightCls =
            sizeMode === 'strip'
              ? 'w-[148px] sm:w-[172px] shrink-0 aspect-video rounded-2xl'
              : sizeMode === 'hero'
                ? 'w-full h-full min-h-[260px] rounded-[24px]'
                : 'aspect-video rounded-[22px]';

          return (
            <div
              key={member.uid}
              className={`group/tile relative overflow-hidden border transition-all duration-200 bg-gradient-to-br from-[#161922] via-[#11131b] to-[#0b0d13] ${heightCls} ${
                isPinned
                  ? 'border-white/40 shadow-[0_0_28px_rgba(255,255,255,0.12)]'
                  : 'border-white/12 hover:border-white/25'
              }`}
            >
              {/* Video-only display: remote voice is played via dedicated RemoteAudioSink */}
              {peerStream && showPeerVideo && (
                <MediaStreamTile
                  stream={peerStream}
                  videoOnly
                  fit={member.sharingScreen ? 'contain' : 'cover'}
                  className="w-full h-full"
                />
              )}

              {!showPeerVideo && (
                <div className="relative w-full h-full flex flex-col items-center justify-center p-4 overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(circle at 50% 45%, rgba(56,189,248,0.12) 0%, rgba(15,23,42,0) 64%)',
                    }}
                  />
                  <div className="relative rounded-full ring-2 ring-white/15">
                    <Avatar
                      name={member.name}
                      initials={member.initials}
                      src={member.avatarUrl}
                      toneClass={member.avatarTone}
                      size={sizeMode === 'strip' ? 'md' : 'xl'}
                    />
                  </div>
                  {sizeMode !== 'strip' && (
                    <div className="relative mt-3.5 text-center space-y-1.5">
                      <p className="text-sm font-display font-semibold text-white tracking-[-0.01em]">
                        {member.name}
                      </p>
                      <p className="text-[11px] text-white/55">
                        {isPeerFailed
                          ? 'Could not connect media'
                          : isPeerDisconnected
                            ? 'Reconnecting...'
                            : member.sharingScreen
                              ? 'Starting screen share...'
                              : member.videoOn
                                ? 'Starting video...'
                                : peerStream
                                  ? member.muted
                                    ? 'Muted'
                                    : 'Audio connected'
                                  : 'Connecting peer...'}
                      </p>
                      {(isPeerFailed || isPeerDisconnected) && (
                        <button
                          type="button"
                          onClick={() => rtc.retryPeer(member.uid)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setPinnedUid((cur) => (cur === member.uid ? null : member.uid))}
                title={isPinned ? 'Unpin' : 'Spotlight'}
                aria-label={isPinned ? `Unpin ${member.name}` : `Spotlight ${member.name}`}
                className={`absolute top-2.5 right-2.5 h-7 w-7 rounded-full backdrop-blur-md border flex items-center justify-center transition-all cursor-pointer ${
                  isPinned
                    ? 'bg-white text-black border-white opacity-100'
                    : 'bg-black/55 border-white/15 text-white/80 hover:text-white opacity-0 group-hover/tile:opacity-100'
                }`}
              >
                {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
              </button>

              <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/12 text-[11px] font-medium text-white truncate max-w-[78%]">
                  {isMemberHost && <Crown className="w-3 h-3 text-amber-300 shrink-0" />}
                  <span className="truncate">
                    {member.name}
                    {member.sharingScreen ? ' · Screen' : ''}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/12 text-white/80">
                  {member.muted ? (
                    <MicOff className="w-3 h-3 text-rose-300" />
                  ) : (
                    <Mic className="w-3 h-3 text-emerald-300" />
                  )}
                </span>
              </div>
            </div>
          );
        };

        return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Compact Left Room Switcher Rail */}
          <aside className="lg:col-span-3 bg-card border border-line rounded-[26px] overflow-hidden flex flex-col lg:h-[650px]">
            <div className="px-4 py-3.5 border-b border-divider flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <h2 className="font-display font-bold text-sm text-ink truncate">Channels</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                aria-label="Create new room"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-line text-[11px] font-semibold text-body hover:text-ink hover:bg-subtle transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-3 h-3" />
                <span>New</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto thin-scroll">
              <div className="px-4 py-2 bg-subtle/60 border-b border-divider">
                <p className="text-[11px] font-semibold text-muted">Topic voice channels</p>
              </div>
              <div className="divide-y divide-divider">
                {permanentRooms.map(renderRailRoomItem)}
              </div>

              <div className="px-4 py-2 bg-subtle/60 border-y border-divider">
                <p className="text-[11px] font-semibold text-muted">Community rooms</p>
              </div>
              {customRooms.length === 0 ? (
                <div className="p-4 text-center space-y-2">
                  <p className="text-xs text-muted">No custom rooms live right now.</p>
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-brand text-brand-fg rounded-full hover:bg-brand-hover cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Start a room</span>
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-divider">
                  {customRooms.map(renderRailRoomItem)}
                </div>
              )}
            </div>

            {/* Live Connected Audio Strip */}
            <div className="p-3.5 border-t border-divider bg-subtle/80 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 border ${
                    rtc.micActive && !rtc.micMuted
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                      : 'bg-card border-line text-muted'
                  }`}
                >
                  {rtc.micActive && !rtc.micMuted ? (
                    <AudioLines className="w-3.5 h-3.5" />
                  ) : (
                    <MicOff className="w-3.5 h-3.5" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink truncate">
                    {activeJoinedRoom.title}
                  </p>
                  <p className="text-[11px] text-muted truncate font-mono tabular-nums">
                    {formattedCallTime} ·{' '}
                    {rtc.micActive
                      ? rtc.micMuted
                        ? 'Muted'
                        : rtc.isSpeaking
                          ? 'Speaking'
                          : 'Connected'
                      : 'No mic'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLeaveRoom}
                aria-label="Leave room"
                className="h-8 w-8 rounded-full bg-rose-600/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <PhoneOff className="w-3.5 h-3.5" />
              </button>
            </div>
          </aside>

          {/* Center Flagship Spatial Studio Stage */}
          <section className={sideOpen ? 'lg:col-span-6' : 'lg:col-span-9'}>
            <div className="relative rounded-[32px] border border-white/10 bg-[#08090d] text-white overflow-hidden flex flex-col min-h-[480px] sm:min-h-[580px] lg:h-[650px] shadow-[0_24px_70px_rgba(0,0,0,0.45)]">
              {/* Studio Acoustic Backdrop + Subtle Ambient Color Wash */}
              <SafeImage
                src={MEDIA_ASSETS.studioRoomBackdrop}
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-[0.16] pointer-events-none select-none scale-105"
                fallbackTitle=""
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(30,41,59,0.55),rgba(8,9,13,0.92)_68%)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 left-1/4 w-96 h-64 rounded-full bg-emerald-500/[0.06] blur-3xl transition-opacity duration-200"
                style={{ opacity: rtc.isSpeaking && !rtc.micMuted ? 1 : 0.35 }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 right-1/5 w-96 h-64 rounded-full bg-sky-500/[0.06] blur-3xl"
              />

              {/* Floating Glass Top Header Ribbon */}
              <div className="relative z-10 px-4 sm:px-5 pt-4 pb-2 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.07] backdrop-blur-md border border-white/12 text-[10px] font-mono tracking-wider shrink-0">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-emerald-300 font-semibold">LIVE</span>
                    <span className="text-white/40">·</span>
                    <span className="text-white/80 tabular-nums">{formattedCallTime}</span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="font-display font-bold text-base sm:text-lg tracking-[-0.02em] truncate text-white">
                        {activeJoinedRoom.title}
                      </h2>
                      {isHost && (
                        <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-label="Host" />
                      )}
                    </div>
                    <p className="text-[11px] text-white/55 truncate">
                      {activeJoinedRoom.category}
                      {activeJoinedRoom.vibe ? ` · ${activeJoinedRoom.vibe}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {anyAudioBlocked && (
                    <button
                      type="button"
                      onClick={() => setAudioUnlockSignal((n) => n + 1)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#04140d] text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Enable audio</span>
                    </button>
                  )}
                  {/* Compact Overlapping Seat Stack */}
                  <button
                    type="button"
                    onClick={() => {
                      setSideTab('members');
                      setSideOpen(true);
                    }}
                    title="View people in room"
                    className="hidden sm:inline-flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 transition-colors cursor-pointer"
                  >
                    <span className="flex -space-x-2">
                      {seats.slice(0, 3).map((m) => (
                        <span
                          key={m.uid}
                          className="h-5 w-5 rounded-full ring-2 ring-[#08090d] overflow-hidden inline-flex items-center justify-center bg-neutral-700 text-[9px] font-semibold text-white"
                        >
                          {m.avatarUrl ? (
                            <img src={m.avatarUrl} alt="" className="h-full w-full object-cover" />
                          ) : (
                            m.initials.slice(0, 2)
                          )}
                        </span>
                      ))}
                    </span>
                    <span className="text-[11px] font-mono text-white/80 tabular-nums">
                      {seats.length}/{activeJoinedRoom.capacity}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyInvite(activeJoinedRoom.id)}
                    aria-label="Copy invite link"
                    title="Copy invite link"
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-[11px] font-medium text-white/90 transition-colors cursor-pointer"
                  >
                    {copiedRoomId === activeJoinedRoom.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="hidden sm:inline">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Invite</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeviceTestOpen(true)}
                    aria-label="Test mic, speakers, and camera"
                    title="Test mic, speakers & camera"
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-[11px] font-medium text-white/90 transition-colors cursor-pointer"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Test</span>
                  </button>

                  {isHost && (
                    <button
                      type="button"
                      onClick={() => setShowSettingsDrawer(true)}
                      aria-label="Host controls"
                      title="Host controls"
                      className="h-8 w-8 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-white/90 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSideOpen((o) => !o)}
                    aria-label="Toggle side panel"
                    title={sideOpen ? 'Hide side panel' : 'Open chat & sounds'}
                    className={`h-8 w-8 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                      sideOpen
                        ? 'bg-white text-black border-white'
                        : 'bg-white/[0.07] hover:bg-white/[0.14] border-white/12 text-white/90'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Jumpscare Crimson Vignette Pulse */}
              {scareFlash && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-30 border-4 border-rose-500/80 shadow-[inset_0_0_120px_rgba(225,29,72,0.72)] bg-rose-950/25 transition-opacity"
                />
              )}

              {/* Live Soundboard Trigger Banner */}
              {soundToast && (
                <div className="relative z-20 mx-5 mt-1 flex justify-center pointer-events-none">
                  <div
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-medium backdrop-blur-md shadow-xl ${
                      soundToast.category === 'jumpscare'
                        ? 'bg-rose-950/90 border-rose-500/70 text-rose-100 shadow-rose-950/60'
                        : soundToast.category === 'serious'
                          ? 'bg-sky-950/90 border-sky-400/50 text-sky-100'
                          : soundToast.category === 'hype'
                            ? 'bg-emerald-950/90 border-emerald-400/50 text-emerald-100'
                            : 'bg-amber-950/90 border-amber-400/50 text-amber-100'
                    }`}
                  >
                    <AudioLines className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      <strong className="font-semibold">{soundToast.senderName}</strong>{' '}
                      {soundToast.category === 'jumpscare' ? 'unleashed' : 'played'}{' '}
                      {soundToast.soundLabel}
                    </span>
                  </div>
                </div>
              )}

              {/* Permission Request / Real Error Banner */}
              {(rtc.mediaError || rtc.syncError || rtc.permissionState === 'idle') && (
                <div className="relative z-10 mx-4 sm:mx-5 mt-2 px-3.5 py-2.5 rounded-2xl border border-white/12 bg-white/[0.06] backdrop-blur-md flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 text-xs text-white/85 min-w-0">
                    {rtc.mediaError || rtc.syncError ? (
                      <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />
                    ) : (
                      <Mic className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    )}
                    <span className="leading-snug truncate">
                      {rtc.syncError || rtc.mediaError || 'Mic is off until you allow access.'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {rtc.mediaErrorIsPolicy && (
                      <a
                        href={`${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(activeJoinedRoom.id.replace(/^pending-/, ''))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1 text-[11px] font-semibold bg-white text-black rounded-full hover:bg-neutral-200 transition-colors cursor-pointer"
                      >
                        Open full tab
                      </a>
                    )}
                    {!rtc.mediaErrorIsPolicy && !rtc.syncError && (
                      <button
                        type="button"
                        onClick={() => rtc.requestMediaAccess()}
                        className="px-3 py-1 text-[11px] font-semibold bg-white text-black rounded-full hover:bg-neutral-200 transition-colors cursor-pointer"
                      >
                        {rtc.permissionState === 'requesting' ? 'Requesting...' : 'Enable mic'}
                      </button>
                    )}
                    {(rtc.mediaError || rtc.syncError) && (
                      <button
                        type="button"
                        onClick={rtc.clearError}
                        aria-label="Dismiss message"
                        className="p-1 text-white/60 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Dynamic Video / Audio / Spotlight Stage */}
              <div className="relative z-10 flex-1 min-h-0 px-4 sm:px-5 pt-3 pb-24 flex flex-col justify-center gap-3 overflow-y-auto thin-scroll">
                {isSpotlightMode ? (
                  <div className="flex-1 min-h-0 flex flex-col gap-3">
                    <div className="flex-1 min-h-[240px]">
                      {hasLocalScreen && rtc.screenStream ? (
                        <div className="relative h-full w-full rounded-[24px] overflow-hidden border border-white/15 bg-black">
                          <MediaStreamTile
                            stream={rtc.screenStream}
                            muted
                            fit="contain"
                            className="w-full h-full"
                          />
                          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 px-3.5 py-2 rounded-full bg-black/75 backdrop-blur-md border border-white/15 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-medium text-white">
                              <MonitorUp className="w-3.5 h-3.5 text-emerald-400" />
                              You are sharing your screen
                            </span>
                            <button
                              type="button"
                              onClick={() => rtc.toggleScreenShare()}
                              className="text-xs font-semibold text-rose-300 hover:text-rose-200 cursor-pointer"
                            >
                              Stop sharing
                            </button>
                          </div>
                        </div>
                      ) : heroRemote ? (
                        renderRemoteTile(heroRemote, 'hero')
                      ) : (
                        renderSelfTile('hero')
                      )}
                    </div>

                    {/* Floating Bottom Participant Filmstrip */}
                    <div className="flex items-center gap-2.5 overflow-x-auto thin-scroll pb-1">
                      {!(validPinnedUid === firebaseUid && !hasLocalScreen) && renderSelfTile('strip')}
                      {remoteMembers
                        .filter((m) => hasLocalScreen || m.uid !== heroRemote?.uid)
                        .map((m) => renderRemoteTile(m, 'strip'))}
                    </div>
                  </div>
                ) : (
                  <div className={`grid ${gridColsClass} gap-3.5 w-full`}>
                    {renderSelfTile('grid')}
                    {remoteMembers.map((m) => renderRemoteTile(m, 'grid'))}
                  </div>
                )}
              </div>

              {/* Floating Pill Hardware Control Dock */}
              <div className="pointer-events-none absolute inset-x-0 bottom-3 sm:bottom-4 z-20 flex justify-center px-2 sm:px-3">
                <div className="pointer-events-auto inline-flex items-center gap-1 sm:gap-2 p-1 sm:p-1.5 rounded-full bg-[#101218]/88 backdrop-blur-xl border border-white/15 shadow-[0_16px_44px_rgba(0,0,0,0.65)] max-w-full overflow-x-auto thin-scroll">
                  <button
                    type="button"
                    onClick={() => rtc.toggleMic()}
                    title={rtc.micActive ? (rtc.micMuted ? 'Unmute mic' : 'Mute mic') : 'Turn on mic'}
                    aria-label={rtc.micActive ? (rtc.micMuted ? 'Unmute mic' : 'Mute mic') : 'Turn on mic'}
                    className={`relative h-9 sm:h-11 px-2.5 sm:px-4 rounded-full inline-flex items-center gap-1.5 sm:gap-2 text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                      rtc.micActive && !rtc.micMuted
                        ? 'bg-white text-black hover:bg-neutral-200 shadow-[0_0_20px_rgba(255,255,255,0.2)]'
                        : 'bg-white/[0.1] border border-white/15 text-white hover:bg-white/[0.16]'
                    }`}
                  >
                    {rtc.micActive && !rtc.micMuted ? (
                      <>
                        <Mic className="w-4 h-4" />
                        <span className="hidden sm:inline">Mic on</span>
                      </>
                    ) : (
                      <>
                        <MicOff className="w-4 h-4 text-rose-300" />
                        <span className="hidden sm:inline">{rtc.micActive ? 'Muted' : 'Mic'}</span>
                      </>
                    )}
                    {rtc.isSpeaking && !rtc.micMuted && rtc.micActive && (
                      <span
                        aria-hidden="true"
                        className="absolute -inset-0.5 rounded-full ring-2 ring-emerald-400/75 animate-pulse pointer-events-none"
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={rtc.toggleDeafen}
                    title={rtc.deafened ? 'Undeafen audio' : 'Deafen audio'}
                    aria-label={rtc.deafened ? 'Undeafen audio' : 'Deafen audio'}
                    className={`h-9 w-9 sm:h-11 sm:w-11 rounded-full inline-flex items-center justify-center border transition-all cursor-pointer shrink-0 ${
                      rtc.deafened
                        ? 'bg-rose-500/25 border-rose-400/60 text-rose-200'
                        : 'bg-white/[0.06] border-white/12 text-white/85 hover:bg-white/[0.14]'
                    }`}
                  >
                    {rtc.deafened ? (
                      <HeadphoneOff className="w-4 h-4" />
                    ) : (
                      <Headphones className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => rtc.toggleCamera()}
                    disabled={!effectiveRoomSettings.allowVideo}
                    title={rtc.cameraOn ? 'Turn off camera' : 'Turn on camera'}
                    aria-label={rtc.cameraOn ? 'Turn off camera' : 'Turn on camera'}
                    className={`h-9 w-9 sm:h-11 sm:w-11 rounded-full inline-flex items-center justify-center border transition-all shrink-0 ${
                      !effectiveRoomSettings.allowVideo
                        ? 'bg-white/[0.03] border-white/10 text-white/30 cursor-not-allowed'
                        : rtc.cameraOn
                          ? 'bg-white text-black border-white hover:bg-neutral-200 cursor-pointer'
                          : 'bg-white/[0.06] border-white/12 text-white/85 hover:bg-white/[0.14] cursor-pointer'
                    }`}
                  >
                    {rtc.cameraOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => rtc.toggleScreenShare()}
                    disabled={!effectiveRoomSettings.allowScreenShare}
                    title={rtc.screenSharing ? 'Stop sharing screen' : 'Share screen'}
                    aria-label={rtc.screenSharing ? 'Stop sharing screen' : 'Share screen'}
                    className={`h-9 w-9 sm:h-11 sm:w-11 rounded-full inline-flex items-center justify-center border transition-all shrink-0 ${
                      !effectiveRoomSettings.allowScreenShare
                        ? 'bg-white/[0.03] border-white/10 text-white/30 cursor-not-allowed'
                        : rtc.screenSharing
                          ? 'bg-emerald-500 text-black border-emerald-300 hover:bg-emerald-400 cursor-pointer'
                          : 'bg-white/[0.06] border-white/12 text-white/85 hover:bg-white/[0.14] cursor-pointer'
                    }`}
                  >
                    <MonitorUp className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (sideOpen && sideTab === 'soundboard') {
                        setSideOpen(false);
                      } else {
                        setSideTab('soundboard');
                        setSideOpen(true);
                      }
                    }}
                    title="Soundboard"
                    aria-label="Soundboard"
                    className={`h-9 sm:h-11 px-2.5 sm:px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold border transition-all cursor-pointer shrink-0 ${
                      sideOpen && sideTab === 'soundboard'
                        ? 'bg-amber-400 text-black border-amber-200 hover:bg-amber-300'
                        : 'bg-white/[0.06] border-white/12 text-white/85 hover:bg-white/[0.14]'
                    }`}
                  >
                    <AudioLines className="w-4 h-4" />
                    <span className="hidden md:inline">Sounds</span>
                  </button>

                  <span aria-hidden="true" className="h-5 sm:h-6 w-px bg-white/15 mx-0.5 shrink-0" />

                  <button
                    type="button"
                    onClick={handleLeaveRoom}
                    title="Leave room"
                    aria-label="Leave room"
                    className="h-9 sm:h-11 px-3 sm:px-4 rounded-full inline-flex items-center gap-2 text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 shadow-[0_8px_24px_rgba(225,29,72,0.4)] transition-all cursor-pointer shrink-0"
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span className="hidden sm:inline">Leave</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Right Live Room Chat, Soundboard & Participants Panel */}
          {sideOpen && (
            <aside className="lg:col-span-3 bg-card border border-line rounded-[26px] overflow-hidden flex flex-col h-[420px] sm:h-[480px] lg:h-[650px]">
              <div className="p-2 border-b border-divider bg-subtle/40 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSideTab('chat')}
                  className={`flex-1 py-1.5 text-[11px] font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                    sideTab === 'chat'
                      ? 'bg-ink text-canvas'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  Chat
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('soundboard')}
                  className={`flex-1 py-1.5 text-[11px] font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                    sideTab === 'soundboard'
                      ? 'bg-ink text-canvas'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <AudioLines className="w-3 h-3" />
                  <span>Sounds</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('members')}
                  className={`flex-1 py-1.5 text-[11px] font-semibold rounded-full transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
                    sideTab === 'members'
                      ? 'bg-ink text-canvas'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  People ({seats.length})
                </button>
              </div>

              {sideTab === 'chat' ? (
                <>
                  <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 thin-scroll">
                    {roomMessages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center px-4 gap-1.5">
                        <MessageSquare className="w-5 h-5 text-muted/60" />
                        <p className="text-xs text-muted leading-relaxed">
                          No messages yet.
                        </p>
                      </div>
                    ) : (
                      roomMessages.map((msg) => {
                        const isMine = Boolean(firebaseUid && msg.authorId === firebaseUid);
                        const isEditingMsg = editingRoomMsgId === msg.id;
                        return (
                          <div key={msg.id} className="flex items-start gap-2.5 group">
                            <button
                              type="button"
                              onClick={() =>
                                !isMine && msg.authorId && onOpenMemberProfile?.(msg.authorId)
                              }
                              disabled={isMine || !onOpenMemberProfile || !msg.authorId}
                              className="shrink-0 enabled:cursor-pointer mt-0.5"
                            >
                              <Avatar
                                name={msg.authorName}
                                initials={msg.authorInitials}
                                src={resolveAvatar(msg.authorId, msg.authorAvatar)}
                                toneClass={msg.authorTone}
                                size="sm"
                              />
                            </button>
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-xs font-semibold text-ink truncate">
                                  {msg.authorName}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isMine && !isEditingMsg && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingRoomMsgId(msg.id);
                                          setEditingRoomMsgText(msg.text);
                                        }}
                                        aria-label="Edit message"
                                        className="text-muted hover:text-ink opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                                      >
                                        <Pencil className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteRoomMsg(msg.id)}
                                        aria-label="Delete message"
                                        className="text-muted hover:text-rose-600 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </>
                                  )}
                                  <span className="text-[10px] font-mono text-muted">
                                    {msg.timestamp}
                                    {msg.edited ? ' · edited' : ''}
                                  </span>
                                </div>
                              </div>
                              {isEditingMsg ? (
                                <div className="flex items-center gap-1.5 pt-1">
                                  <input
                                    type="text"
                                    value={editingRoomMsgText}
                                    onChange={(e) => setEditingRoomMsgText(e.target.value)}
                                    className="flex-1 min-w-0 h-7 px-2 text-xs bg-input border border-line rounded text-ink focus:outline-none focus:border-line-strong"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveRoomMsgEdit(msg.id)}
                                    className="px-2 py-1 text-[11px] font-semibold bg-brand text-brand-fg rounded cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingRoomMsgId(null)}
                                    className="px-1.5 py-1 text-[11px] text-muted hover:text-ink cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  {msg.text && (
                                    <p className="text-xs text-body leading-relaxed break-words">
                                      {msg.text}
                                    </p>
                                  )}
                                  <ChatMediaBubble
                                    mediaType={msg.mediaType}
                                    mediaUrl={msg.mediaUrl}
                                    mediaCaption={msg.mediaCaption}
                                    videoDuration={msg.videoDuration}
                                    compact
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <form
                    onSubmit={handleSendRoomChat}
                    className="p-2.5 border-t border-divider space-y-2 shrink-0"
                  >
                    <ChatAttachmentPreview
                      attachment={roomPendingAttachment}
                      uploading={roomUploadingMedia}
                      uploadProgress={roomUploadProgress}
                      onRemove={() => setRoomPendingAttachment(null)}
                    />
                    <div className="bg-input border border-line rounded-2xl p-1.5 space-y-1 focus-within:bg-card focus-within:border-line-strong transition-colors">
                      <div className="flex items-center gap-1.5 pl-2">
                        <input
                          ref={roomChatInputRef}
                          type="text"
                          value={roomChatDraft}
                          onChange={(e) => setRoomChatDraft(e.target.value)}
                          placeholder="Message room..."
                          aria-label="Send room message"
                          className="flex-1 min-w-0 h-8 bg-transparent text-xs text-ink placeholder:text-muted focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={(!roomChatDraft.trim() && !roomPendingAttachment) || roomUploadingMedia}
                          aria-label="Send"
                          className="h-7 w-7 rounded-full bg-brand text-brand-fg flex items-center justify-center hover:bg-brand-hover disabled:opacity-40 cursor-pointer shrink-0 transition-opacity"
                        >
                          <Send className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between pt-1 border-t border-divider/60 px-0.5">
                        <ChatComposerExtras
                          firebaseUid={firebaseUid}
                          compact
                          disabled={roomUploadingMedia}
                          onInsertEmoji={handleInsertRoomEmoji}
                          onAttach={(att) => setRoomPendingAttachment(att)}
                          onSendStickerInstant={(att) => sendRoomChatPayload('', att, false)}
                          onNotify={onNotify}
                          onUploadStateChange={(busy, pct) => {
                            setRoomUploadingMedia(busy);
                            setRoomUploadProgress(pct);
                          }}
                        />
                        <span className="text-[10px] font-mono text-muted/75 pr-1.5">
                          {roomChatDraft.length > 0 ? `${roomChatDraft.length}/1000` : ''}
                        </span>
                      </div>
                    </div>
                  </form>
                </>
              ) : sideTab === 'soundboard' ? (
                <div className="flex-1 flex flex-col min-h-0 bg-[#0c0d11] text-white">
                  {/* Studio Deck Header: Live Status + Mute + Gain */}
                  <div className="px-3 py-2.5 border-b border-white/10 bg-[#12141b] flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSoundboardMuted((m) => !m)}
                      aria-label={soundboardMuted ? 'Unmute soundboard' : 'Mute soundboard'}
                      className={`h-8 w-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        soundboardMuted
                          ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                          : 'bg-white/8 border-white/15 text-white hover:bg-white/15'
                      }`}
                    >
                      {soundboardMuted ? (
                        <VolumeX className="w-3.5 h-3.5" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[10px] font-mono leading-none">
                        <span className="text-white/55 tracking-wider uppercase">
                          {soundboardMuted ? 'SFX MUTED' : 'LIVE DECK'}
                        </span>
                        <span className={soundboardMuted ? 'text-rose-300' : 'text-white/85 tabular-nums'}>
                          {soundboardMuted ? 'OFF' : `${Math.round(soundboardVolume * 100)}%`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={5}
                        value={Math.round(soundboardVolume * 100)}
                        onChange={(e) => setSoundboardVolume(Number(e.target.value) / 100)}
                        disabled={soundboardMuted}
                        aria-label="Soundboard volume"
                        className="w-full h-1 accent-white cursor-pointer disabled:opacity-35"
                      />
                    </div>
                  </div>

                  {/* Category Bank Selector */}
                  <div className="px-2.5 pt-2.5 pb-2 grid grid-cols-2 sm:grid-cols-4 gap-1.5 border-b border-white/10 bg-[#0f1117]">
                    {SOUNDBOARD_CATEGORIES.map((cat) => {
                      const active = soundCategory === cat.id;
                      const CatIcon =
                        cat.id === 'funny'
                          ? Laugh
                          : cat.id === 'serious'
                            ? Gavel
                            : cat.id === 'jumpscare'
                              ? Skull
                              : Zap;
                      const activeClasses =
                        cat.id === 'funny'
                          ? 'bg-amber-500/20 border-amber-400/70 text-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.2)]'
                          : cat.id === 'serious'
                            ? 'bg-sky-500/20 border-sky-400/70 text-sky-200 shadow-[0_0_16px_rgba(56,189,248,0.2)]'
                            : cat.id === 'jumpscare'
                              ? 'bg-rose-600/25 border-rose-500/80 text-rose-200 shadow-[0_0_18px_rgba(244,63,94,0.3)]'
                              : 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.2)]';
                      const ledDot =
                        cat.id === 'funny'
                          ? 'bg-amber-400'
                          : cat.id === 'serious'
                            ? 'bg-sky-400'
                            : cat.id === 'jumpscare'
                              ? 'bg-rose-500'
                              : 'bg-emerald-400';

                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setSoundCategory(cat.id)}
                          className={`relative flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border text-[10px] font-semibold transition-all cursor-pointer ${
                            active
                              ? activeClasses
                              : 'bg-white/[0.03] border-white/10 text-white/55 hover:text-white hover:bg-white/[0.07]'
                          }`}
                        >
                          <CatIcon className="w-3.5 h-3.5" />
                          <span className="truncate max-w-full leading-none">{cat.label}</span>
                          {active && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${ledDot} absolute top-1 right-1`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Jumpscare Caution Strip */}
                  {soundCategory === 'jumpscare' && (
                    <div className="mx-2.5 mt-2 px-2.5 py-1.5 rounded-md bg-rose-950/70 border border-rose-500/40 flex items-center gap-1.5 text-[10px] text-rose-200 font-medium">
                      <AlertTriangle className="w-3 h-3 shrink-0 text-rose-400" />
                      <span>Haunted loud scares · flashes stage</span>
                    </div>
                  )}

                  {/* Hardware Trigger Pads Grid */}
                  <div className="flex-1 overflow-y-auto p-2.5 thin-scroll">
                    <div className="grid grid-cols-2 gap-2">
                      {SOUNDBOARD_SOUNDS.filter((s) => s.category === soundCategory).map((sound) => {
                        const onCooldown = soundCooldownUntil > 0;
                        const isFiring = activeSoundPadId === sound.id;

                        const theme =
                          sound.category === 'funny'
                            ? {
                                idle: 'bg-[#191712] border-amber-500/30 border-b-amber-500/60 hover:bg-[#231f16] hover:border-amber-400/70',
                                firing: 'bg-amber-500 border-amber-200 text-black shadow-[0_0_24px_rgba(245,158,11,0.55)]',
                                led: 'bg-amber-400',
                                code: 'text-amber-300/70',
                              }
                            : sound.category === 'serious'
                              ? {
                                  idle: 'bg-[#121720] border-sky-500/30 border-b-sky-500/60 hover:bg-[#17202e] hover:border-sky-400/70',
                                  firing: 'bg-sky-500 border-sky-200 text-black shadow-[0_0_24px_rgba(56,189,248,0.55)]',
                                  led: 'bg-sky-400',
                                  code: 'text-sky-300/70',
                                }
                              : sound.category === 'jumpscare'
                                ? {
                                    idle: 'bg-[#1e1014] border-rose-500/40 border-b-rose-500/75 hover:bg-[#2a131a] hover:border-rose-400/90',
                                    firing: 'bg-rose-600 border-rose-200 text-white shadow-[0_0_28px_rgba(244,63,94,0.75)]',
                                    led: 'bg-rose-500',
                                    code: 'text-rose-300/80',
                                  }
                                : {
                                    idle: 'bg-[#101c17] border-emerald-500/30 border-b-emerald-500/60 hover:bg-[#162720] hover:border-emerald-400/70',
                                    firing: 'bg-emerald-500 border-emerald-200 text-black shadow-[0_0_24px_rgba(16,185,129,0.55)]',
                                    led: 'bg-emerald-400',
                                    code: 'text-emerald-300/70',
                                  };

                        return (
                          <button
                            key={sound.id}
                            type="button"
                            disabled={onCooldown}
                            onClick={() => handleTriggerSoundboard(sound.id)}
                            className={`relative overflow-hidden text-left p-2.5 rounded-xl border border-b-[3px] transition-all flex flex-col justify-between gap-2 min-h-[84px] ${
                              isFiring
                                ? `${theme.firing} translate-y-[1px] border-b-[1px]`
                                : onCooldown
                                  ? 'bg-[#121319] border-white/10 border-b-white/15 text-white/35 cursor-not-allowed'
                                  : `${theme.idle} text-white cursor-pointer active:translate-y-[2px] active:border-b-[1px]`
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 w-full">
                              <span
                                className={`text-[10px] font-mono tracking-wider ${
                                  isFiring ? 'opacity-80' : theme.code
                                }`}
                              >
                                PAD {sound.code}
                              </span>
                              <span
                                className={`w-2 h-2 rounded-full transition-transform ${
                                  isFiring
                                    ? 'bg-white scale-125 shadow-[0_0_8px_#fff]'
                                    : onCooldown
                                      ? 'bg-white/15'
                                      : `${theme.led} opacity-80`
                                }`}
                              />
                            </div>
                            <div className="space-y-0.5">
                              <p className="text-xs font-bold leading-tight tracking-[-0.01em]">
                                {sound.label}
                              </p>
                              <p
                                className={`text-[10px] leading-snug line-clamp-1 ${
                                  isFiring ? 'opacity-85' : 'text-white/50'
                                }`}
                              >
                                {sound.tagline}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Deck Status Bar */}
                  <div className="px-3 py-2 border-t border-white/10 bg-[#12141b] text-[10px] text-white/55 flex items-center justify-between gap-2">
                    <span className="truncate flex items-center gap-1.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          rtc.deafened || soundboardMuted ? 'bg-rose-400' : 'bg-emerald-400'
                        }`}
                      />
                      {rtc.deafened
                        ? 'Deafened — room SFX muted'
                        : soundboardMuted
                          ? 'Your SFX muted · broadcasts live'
                          : 'Studio DSP · live in room'}
                    </span>
                    <span className="font-mono text-white/75 shrink-0">
                      {soundCooldownUntil > 0 ? 'COOLING' : `${SOUNDBOARD_SOUNDS.filter((s) => s.category === soundCategory).length} PADS`}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto divide-y divide-divider thin-scroll">
                  {seats.map((m) => {
                    const isSelf = m.uid === firebaseUid;
                    const isMemberHost =
                      (isSelf && isHost) ||
                      (Boolean(activeJoinedRoom.host) && m.name === activeJoinedRoom.host);
                    const isSpeakingSelf = isSelf && rtc.isSpeaking && !rtc.micMuted && rtc.micActive;
                    return (
                      <div key={m.uid} className="px-3.5 py-3 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => !isSelf && onOpenMemberProfile?.(m.uid)}
                          disabled={isSelf || !onOpenMemberProfile}
                          className="flex items-center gap-2.5 min-w-0 text-left enabled:cursor-pointer enabled:hover:opacity-80 transition-opacity"
                        >
                          <div className="relative shrink-0">
                            <Avatar
                              name={m.name}
                              initials={m.initials}
                              src={m.avatarUrl}
                              toneClass={m.avatarTone}
                              size="sm"
                            />
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-card ${
                                isSpeakingSelf
                                  ? 'bg-emerald-500'
                                  : m.muted
                                    ? 'bg-rose-400'
                                    : 'bg-emerald-500/70'
                              }`}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-ink truncate inline-flex items-center gap-1 max-w-full">
                              <span className="truncate">
                                {m.name}
                                {isSelf ? ' (You)' : ''}
                              </span>
                              {isMemberHost && (
                                <Crown className="w-3 h-3 text-amber-500 shrink-0" aria-label="Host" />
                              )}
                            </p>
                            <p className="text-[11px] text-muted truncate">
                              {m.sharingScreen
                                ? 'Sharing screen'
                                : m.videoOn
                                  ? 'Camera on'
                                  : isSpeakingSelf
                                    ? 'Speaking'
                                    : m.muted
                                      ? 'Muted'
                                      : 'Listening'}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {isHost && !isSelf ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleHostMuteToggle(m)}
                                title={m.muted ? 'Allow unmute' : 'Mute participant'}
                                className="h-7 w-7 rounded-full border border-line text-body hover:text-ink hover:bg-subtle flex items-center justify-center cursor-pointer"
                              >
                                {m.muted ? (
                                  <MicOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Mic className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleHostRemoveMember(m.uid)}
                                title="Remove from room"
                                className="h-7 w-7 rounded-full border border-line text-body hover:text-rose-600 hover:bg-subtle flex items-center justify-center cursor-pointer"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : m.muted ? (
                            <MicOff className="w-3.5 h-3.5 text-rose-500/80" />
                          ) : (
                            <Mic className="w-3.5 h-3.5 text-emerald-500" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </aside>
          )}
        </div>
        );
      })()}

      {/* Full-Width Asymmetric Rooms Lobby (when not inside a room) */}
      {viewMode === 'voice' && !activeJoinedRoom && (
        <div className="space-y-6 sm:space-y-7">
          {/* Band 1: Asymmetric Hero Stage (7) + Quick Drop & Shortcuts Tower (5) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
            <div className="lg:col-span-7 min-w-0 relative rounded-[30px] overflow-hidden border border-line bg-neutral-950 text-white min-h-[260px] lg:min-h-[340px] flex items-end p-6 sm:p-8">
              <SafeImage
                src={MEDIA_ASSETS.studioRoomBackdrop}
                alt="MELDKIN acoustic room stage"
                className="absolute inset-0 w-full h-full object-cover opacity-55"
                fallbackTitle="Live rooms"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/45 to-black/15" />
              <div className="relative z-10 max-w-xl space-y-3">
                <p className="text-xs font-medium text-white/75">
                  Voice, camera &amp; screen share
                </p>
                <h2 className="font-display font-semibold text-2xl sm:text-[2.1rem] tracking-[-0.024em] leading-[1.08] text-white balance-text">
                  Step into a live room or host your own.
                </h2>
                <p className="text-sm text-white/80 leading-relaxed max-w-lg">
                  Drop into always-open topic channels or launch a custom room with real mic audio, cameras, soundboard, and host rules.
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="soft-lift inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-white text-black rounded-full hover:bg-neutral-200 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Host a room</span>
                  </button>
                  {firstJoinableRoom && (
                    <button
                      type="button"
                      onClick={() => onToggleRoom(firstJoinableRoom.id)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold border border-white/30 text-white rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <span>Join {firstJoinableRoom.title}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 min-w-0 flex flex-col gap-4 sm:gap-5">
              {/* Featured Room Spotlight */}
              {firstJoinableRoom ? (
                <div className="flex-1 min-w-0 bg-card border border-line rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-muted">
                      <span className="inline-flex items-center gap-1.5 font-medium text-accent">
                        {React.createElement(getCategoryIcon(firstJoinableRoom.category), {
                          className: 'w-3.5 h-3.5',
                        })}
                        <span>{firstJoinableRoom.category}</span>
                      </span>
                      <span className="font-mono text-[11px] tabular-nums">
                        {getDisplayRoomCount(firstJoinableRoom)}/{firstJoinableRoom.capacity}
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-xl tracking-[-0.02em] text-ink">
                      {firstJoinableRoom.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-body leading-relaxed line-clamp-2">
                      {firstJoinableRoom.description}
                    </p>
                  </div>
                  <div className="mt-auto pt-3 border-t border-divider flex items-center justify-between gap-3">
                    <span className="text-xs text-muted truncate">
                      {firstJoinableRoom.isPermanent
                        ? 'Open anytime'
                        : `Hosted by ${firstJoinableRoom.host}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleRoom(firstJoinableRoom.id)}
                      className="px-4 py-1.5 text-xs font-semibold bg-brand text-brand-fg rounded-full hover:bg-brand-hover transition-colors cursor-pointer shrink-0"
                    >
                      Join now
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 min-w-0 bg-card border border-line rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-accent">Ready to go live</p>
                    <h3 className="font-display font-bold text-xl tracking-[-0.02em] text-ink">
                      Start the first open room
                    </h3>
                    <p className="text-sm text-body">
                      Set a topic, seat limit, and camera rules in seconds.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="mt-auto self-start px-4 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-full hover:bg-brand-hover cursor-pointer"
                  >
                    Create room
                  </button>
                </div>
              )}

              {/* Quick Lounge Mode Shortcuts with Host Room up top */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 min-w-0 w-full">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="w-full min-w-0 overflow-hidden bg-brand text-brand-fg rounded-[22px] p-3.5 text-left hover:bg-brand-hover transition-colors cursor-pointer flex sm:flex-col items-center sm:items-start gap-2.5 sm:gap-1"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <div className="min-w-0 flex-1 sm:w-full">
                    <p className="font-display font-bold text-xs sm:text-sm leading-tight truncate">Host room</p>
                    <p className="text-[11px] opacity-80 truncate">Go live</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('board')}
                  className="w-full min-w-0 overflow-hidden bg-card border border-line rounded-2xl p-3.5 text-left hover:border-line-strong transition-colors cursor-pointer flex sm:flex-col items-center sm:items-start gap-2.5 sm:gap-1"
                >
                  <Hash className="w-4 h-4 text-accent shrink-0" />
                  <div className="min-w-0 flex-1 sm:w-full">
                    <p className="font-display font-bold text-xs sm:text-sm text-ink leading-tight truncate">Chat</p>
                    <p className="text-[11px] text-muted truncate">Channels</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('squads')}
                  className="w-full min-w-0 overflow-hidden bg-card border border-line rounded-[22px] p-3.5 text-left hover:border-line-strong transition-colors cursor-pointer flex sm:flex-col items-center sm:items-start gap-2.5 sm:gap-1"
                >
                  <Users className="w-4 h-4 text-accent shrink-0" />
                  <div className="min-w-0 flex-1 sm:w-full">
                    <p className="font-display font-bold text-xs sm:text-sm text-ink leading-tight truncate">Squads</p>
                    <p className="text-[11px] text-muted truncate">Teams</p>
                  </div>
                </button>
              </div>
            </div>
          </section>

          {/* Band 2: People Actually Live in Lounge Voice Rooms */}
          <section aria-label="People in Lounge" className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
                <h2 className="font-display font-bold text-xl tracking-[-0.02em] text-ink whitespace-nowrap">
                  People in Lounge
                </h2>
                <span className="text-xs text-muted hidden sm:inline">
                  {livePeopleInLounge.length > 0
                    ? `· ${livePeopleInLounge.length} live in voice rooms right now`
                    : '· Live inside a voice room right now'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('clubs')}
                className="text-xs font-semibold text-ink underline underline-offset-4 hover:opacity-70 transition-opacity cursor-pointer whitespace-nowrap"
              >
                See all members
              </button>
            </div>

            {livePeopleInLounge.length === 0 ? (
              <div className="border-y border-line py-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted">
                  No one is in a Lounge room right now. Drop into a topic channel below or host your own.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(172px,1fr))] gap-3.5 items-stretch">
                {livePeopleInLounge.slice(0, 6).map((entry, idx) => {
                  const cardRadius = idx % 2 === 0 ? 'rounded-[26px]' : 'rounded-2xl';
                  const isSelf = entry.uid === firebaseUid;
                  const joinBlocked =
                    (entry.roomLocked && !entry.isRoomAdmin) ||
                    (entry.roomFull && !entry.isRoomAdmin);
                  const identity = (
                    <>
                      <div className="relative">
                        <Avatar
                          name={entry.name}
                          initials={entry.initials}
                          src={entry.avatarUrl}
                          toneClass={entry.avatarTone}
                          size="lg"
                          className="ring-2 ring-emerald-500/40"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-card"
                        />
                      </div>
                      <div className="w-full min-w-0 space-y-0.5">
                        <p className="text-sm font-semibold text-ink truncate leading-tight">
                          {entry.name}
                          {isSelf ? ' (You)' : ''}
                        </p>
                        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium truncate">
                          In {entry.roomTitle}
                        </p>
                      </div>
                    </>
                  );

                  return (
                    <div
                      key={entry.uid}
                      className={`bg-card border border-line ${cardRadius} p-4 flex flex-col items-center text-center justify-between gap-3.5 h-full hover:border-line-strong transition-colors`}
                    >
                      {onOpenMemberProfile && !isSelf ? (
                        <button
                          type="button"
                          onClick={() => onOpenMemberProfile(entry.uid)}
                          className="w-full flex flex-col items-center gap-2.5 min-w-0 cursor-pointer hover:opacity-85 transition-opacity"
                        >
                          {identity}
                        </button>
                      ) : (
                        <div className="w-full flex flex-col items-center gap-2.5 min-w-0">
                          {identity}
                        </div>
                      )}

                      <div className="w-full flex items-center justify-center gap-1.5 mt-auto">
                        <button
                          type="button"
                          disabled={joinBlocked}
                          onClick={() => onToggleRoom(entry.roomId)}
                          className={`flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                            joinBlocked
                              ? 'border border-line bg-subtle text-muted cursor-not-allowed'
                              : 'bg-brand text-brand-fg hover:bg-brand-hover cursor-pointer'
                          }`}
                        >
                          <Headphones className="w-3.5 h-3.5" />
                          <span>
                            {entry.roomLocked && !entry.isRoomAdmin
                              ? 'Locked'
                              : entry.roomFull && !entry.isRoomAdmin
                                ? 'Full'
                                : 'Join'}
                          </span>
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => onStartMessage(entry.uid)}
                            aria-label={`Message ${entry.name}`}
                            title={`Message ${entry.name}`}
                            className="p-1.5 text-body hover:text-ink border border-line rounded-full hover:bg-surface-hover cursor-pointer transition-colors shrink-0"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Band 3: Topic Voice Channels (Full-Width Balanced Grid) */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="font-display font-bold text-xl tracking-[-0.02em] text-ink">
                  Topic voice channels
                </h2>
                <p className="text-xs text-muted">Always open for quick drop-ins, even when quiet.</p>
              </div>
              <button
                type="button"
                onClick={() => setLobbyRefreshNonce((n) => n + 1)}
                disabled={refreshingLobby}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-line text-xs font-medium text-body hover:text-ink hover:bg-subtle disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingLobby ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
              {permanentRooms.map((room, i) => renderLobbyRoomCard(room, i))}
            </div>
          </section>

          {/* Band 4: Community Rooms */}
          <section className="space-y-4">
            <div className="space-y-0.5">
              <h2 className="font-display font-bold text-xl tracking-[-0.02em] text-ink">
                Community rooms
              </h2>
              <p className="text-xs text-muted">
                Custom rooms stay live while people are inside and close when empty.
              </p>
            </div>
            {customRooms.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
                {customRooms.map((room, i) => renderLobbyRoomCard(room, i))}
              </div>
            ) : (
              <div className="border-y border-line py-5">
                <p className="text-sm text-muted">
                  No custom rooms live right now. Drop into a topic channel above or use <span className="font-semibold text-ink">Host room</span> at the top to launch one.
                </p>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* LOUNGE BOARD CHAT (REAL FIRESTORE CHANNELS)                           */}
      {/* ===================================================================== */}
      {viewMode === 'board' && (
        <LoungeBoardChat
          user={user}
          firebaseUid={firebaseUid}
          people={people}
          onNotify={onNotify}
          onOpenMemberProfile={onOpenMemberProfile}
          onStartMessage={onStartMessage}
        />
      )}

      {/* ===================================================================== */}
      {/* CO-OP SQUADS                                                          */}
      {/* ===================================================================== */}
      {viewMode === 'squads' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
          {squads.length === 0 ? (
            <div className="md:col-span-2 xl:col-span-3 bg-card border border-line rounded-[28px] p-10 text-center text-sm text-muted">
              No co-op squads posted yet.
            </div>
          ) : (
            squads.map((squad, idx) => (
              <article
                key={squad.id}
                className={`bg-card border border-line ${
                  idx % 2 === 0 ? 'rounded-[28px]' : 'rounded-2xl'
                } p-5 flex flex-col justify-between gap-4 h-full hover:border-line-strong transition-colors`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-muted">
                    <span className="font-medium text-accent truncate">{squad.game}</span>
                    <span className="font-mono text-[11px] tabular-nums shrink-0">
                      {squad.members}/{squad.maxMembers}
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-lg text-ink leading-snug">
                    {squad.title}
                  </h3>
                  <p className="text-xs text-muted">
                    {squad.platform} · {squad.style}
                  </p>
                  <p className="text-xs text-body pt-0.5 leading-relaxed">{squad.schedule}</p>
                </div>

                <div className="mt-auto pt-3 border-t border-divider flex items-center justify-between gap-3">
                  <span className="text-xs text-muted truncate">{squad.platform}</span>
                  <button
                    type="button"
                    onClick={() => onToggleSquad(squad.id)}
                    className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer shrink-0 ${
                      squad.joined
                        ? 'bg-subtle text-body hover:text-ink'
                        : 'bg-brand text-brand-fg hover:bg-brand-hover'
                    }`}
                  >
                    {squad.joined ? 'Joined' : 'Join squad'}
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MEDIA SHELF (Balanced 2-Column Editorial Pick Grid)                   */}
      {/* ===================================================================== */}
      {viewMode === 'shelf' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {entertainment.length === 0 ? (
            <div className="md:col-span-2 bg-card border border-line rounded-[28px] p-10 text-center text-sm text-muted">
              No media picks saved to the shelf yet.
            </div>
          ) : (
            entertainment.map((pick, idx) => (
              <article
                key={pick.id}
                className={`bg-card border border-line ${
                  idx % 2 === 0 ? 'rounded-[28px]' : 'rounded-2xl'
                } p-5 sm:p-6 flex flex-col justify-between gap-4 h-full hover:border-line-strong transition-colors`}
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <Film className="w-3.5 h-3.5 text-accent shrink-0" />
                    <span>{pick.type}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{pick.year}</span>
                    <span aria-hidden="true">·</span>
                    <span>Picked by {pick.recommendedBy}</span>
                  </div>
                  <h3 className="font-display font-bold text-lg text-ink leading-snug">
                    {pick.title}{' '}
                    <span className="font-sans font-normal text-sm text-muted">
                      by {pick.creator}
                    </span>
                  </h3>
                  <p className="text-sm text-body leading-relaxed">{pick.note}</p>
                </div>
                <div className="mt-auto pt-3 border-t border-divider flex items-center justify-between gap-3">
                  <span className="text-xs text-muted truncate">{pick.creator}</span>
                  <button
                    type="button"
                    onClick={() => onToggleEntertainmentSave(pick.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full border transition-colors shrink-0 cursor-pointer ${
                      pick.saved
                        ? 'bg-brand text-brand-fg border-brand'
                        : 'border-line text-ink hover:bg-subtle'
                    }`}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${pick.saved ? 'fill-current' : ''}`} />
                    <span>{pick.saved ? 'Saved' : 'Save'}</span>
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* CLUBS & PEOPLE (Synchronized Equal-Height Split)                      */}
      {/* ===================================================================== */}
      {viewMode === 'clubs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 bg-card border border-line rounded-[28px] p-5 sm:p-6 flex flex-col h-full">
            <div className="pb-3 border-b border-divider">
              <h2 className="font-display font-bold text-xl tracking-[-0.02em] text-ink">
                Casual clubs
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Low-pressure groups built around shared downtime.
              </p>
            </div>
            <div className="divide-y divide-divider flex-1">
              {communities.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted">No clubs yet.</div>
              ) : (
                communities.map((comm) => (
                  <div
                    key={comm.id}
                    className="py-4 first:pt-4 last:pb-1 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs text-muted">
                        <span className="font-medium text-accent">{comm.topic}</span>
                      </p>
                      <h3 className="font-display font-bold text-base text-ink">{comm.name}</h3>
                      <p className="text-sm text-body leading-relaxed">{comm.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleCommunity(comm.id)}
                      className={`px-4 py-1.5 text-xs font-semibold rounded-full shrink-0 cursor-pointer self-start transition-colors ${
                        comm.joined
                          ? 'bg-subtle text-body hover:text-ink'
                          : 'bg-brand text-brand-fg hover:bg-brand-hover'
                      }`}
                    >
                      {comm.joined ? 'Joined' : 'Join'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-5 bg-card border border-line rounded-2xl p-5 sm:p-6 flex flex-col h-full">
            <div className="pb-3 border-b border-divider flex items-center gap-2">
              <Users className="w-4 h-4 text-muted" />
              <h2 className="font-display font-bold text-lg text-ink">Community members</h2>
            </div>
            <div className="divide-y divide-divider flex-1">
              {chillingPeople.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted">
                  No other members have joined yet. Share your workspace or invite link.
                </div>
              ) : (
                chillingPeople.slice(0, 8).map((person) => (
                  <div key={person.id} className="py-3.5 first:pt-3.5 last:pb-1 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenMemberProfile?.(person.id)}
                      disabled={!onOpenMemberProfile}
                      className="flex items-center gap-3 min-w-0 text-left enabled:cursor-pointer enabled:hover:opacity-80 transition-opacity"
                    >
                      <Avatar
                        name={person.name}
                        initials={person.initials}
                        src={person.avatarUrl}
                        toneClass={person.avatarTone}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink truncate">{person.name}</p>
                        <p className="text-xs text-muted truncate">{person.headline}</p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onStartMessage(person.id)}
                        aria-label={`Message ${person.name}`}
                        className="p-2 rounded-full border border-line text-ink hover:bg-subtle cursor-pointer transition-colors"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleConnect(person.id)}
                        aria-label={person.connected ? 'Remove friend' : `Add ${person.name} as a friend`}
                        className={`p-2 rounded-full border cursor-pointer transition-colors ${
                          person.connected
                            ? 'border-line bg-subtle text-ink'
                            : 'border-brand bg-brand text-brand-fg hover:bg-brand-hover'
                        }`}
                      >
                        {person.connected ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <UserPlus className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* CREATE ROOM MODAL                                                     */}
      {/* ===================================================================== */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Create room"
          onClick={() => setShowCreateModal(false)}
        >
          <form
            onSubmit={handleCreateSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-card border border-line rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="px-5 sm:px-6 py-4 border-b border-divider flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-ink">Create a live room</h2>
                <p className="text-xs text-muted">You are the host with full mic, camera & member controls.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close"
                className="p-1.5 text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4 max-h-[70vh] overflow-y-auto thin-scroll">
              <div className="space-y-1.5">
                <label htmlFor="room-title" className="text-xs font-semibold text-body">
                  Room name
                </label>
                <input
                  id="room-title"
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Late Night Synth & Catch-up"
                  className="w-full h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="room-cat" className="text-xs font-semibold text-body">
                    Category
                  </label>
                  <select
                    id="room-cat"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as HangoutRoom['category'])}
                    className="w-full h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                  >
                    {ROOM_CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="room-cap" className="text-xs font-semibold text-body">
                    Seat limit
                  </label>
                  <input
                    id="room-cap"
                    type="number"
                    min={2}
                    max={50}
                    value={newCapacity}
                    onChange={(e) => setNewCapacity(Number(e.target.value))}
                    className="w-full h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink tabular-nums focus:bg-card focus:border-line-strong focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="room-desc" className="text-xs font-semibold text-body">
                  Description
                </label>
                <textarea
                  id="room-desc"
                  rows={2}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="What are we hanging out, watching, or playing?"
                  className="w-full p-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="room-vibe" className="text-xs font-semibold text-body">
                  Vibe note (optional)
                </label>
                <input
                  id="room-vibe"
                  type="text"
                  value={newVibe}
                  onChange={(e) => setNewVibe(e.target.value)}
                  placeholder="Cameras welcome · Lo-fi beats"
                  className="w-full h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                />
              </div>

              <div className="pt-2 border-t border-divider space-y-2.5">
                <p className="text-xs font-semibold text-ink inline-flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Host permissions</span>
                </p>

                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['open', 'Open room', Globe],
                      ['locked', 'Locked', Lock],
                    ] as const
                  ).map(([val, label, Icon]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setNewAccess(val)}
                      className={`flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                        newAccess === val
                          ? 'bg-brand text-brand-fg border-brand'
                          : 'border-line text-body hover:text-ink'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {[
                  { label: 'Allow cameras', checked: newAllowVideo, set: setNewAllowVideo },
                  { label: 'Allow screen sharing', checked: newAllowScreen, set: setNewAllowScreen },
                  { label: 'Mute guests on join', checked: newMuteOnJoin, set: setNewMuteOnJoin },
                  { label: 'Slow chat mode', checked: newSlowChat, set: setNewSlowChat },
                ].map((opt) => (
                  <label
                    key={opt.label}
                    className="flex items-center justify-between gap-3 py-1 text-xs text-body cursor-pointer"
                  >
                    <span>{opt.label}</span>
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.set(e.target.checked)}
                      className="w-4 h-4 accent-brand"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="px-5 sm:px-6 py-4 border-t border-divider flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-xs font-semibold text-body hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover cursor-pointer"
              >
                Launch room
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* HOST CONTROLS & ROOM SETTINGS DRAWER (HOST ONLY)                      */}
      {/* ===================================================================== */}
      {showSettingsDrawer && activeJoinedRoom && isHost && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Room host controls"
          onClick={() => setShowSettingsDrawer(false)}
        >
          <form
            onSubmit={handleSaveHostSettings}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-full bg-card border-l border-line flex flex-col shadow-2xl"
          >
            <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-divider flex items-center justify-between gap-3">
              <div>
                <p className="type-kicker">Host only</p>
                <h2 className="font-display font-bold text-lg text-ink">Room controls</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsDrawer(false)}
                aria-label="Close"
                className="p-1.5 text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 thin-scroll">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-body">Room name</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-body">Description</label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full p-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-body">Vibe</label>
                  <input
                    type="text"
                    value={editVibe}
                    onChange={(e) => setEditVibe(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-body">Seat limit</label>
                  <input
                    type="number"
                    min={Math.max(2, seats.length)}
                    max={50}
                    value={editCapacity}
                    onChange={(e) => setEditCapacity(Number(e.target.value))}
                    className="w-full h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink tabular-nums focus:bg-card focus:border-line-strong focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-divider space-y-3">
                <p className="text-xs font-semibold text-ink">Access &amp; media permissions</p>

                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['open', 'Open room'],
                      ['locked', 'Locked'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setEditSettings((s) => ({ ...s, access: val }))}
                      className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                        editSettings.access === val
                          ? 'bg-brand text-brand-fg border-brand'
                          : 'border-line text-body hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {(
                  [
                    ['allowVideo', 'Allow participant cameras'],
                    ['allowScreenShare', 'Allow screen sharing'],
                    ['muteOnJoin', 'Mute new guests on join'],
                    ['slowChat', 'Enable slow chat (5s cooldown)'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-3 py-1 text-xs text-body cursor-pointer"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(editSettings[key])}
                      onChange={(e) =>
                        setEditSettings((s) => ({ ...s, [key]: e.target.checked }))
                      }
                      className="w-4 h-4 accent-brand"
                    />
                  </label>
                ))}
              </div>

              {!activeJoinedRoom.isPermanent && (
                <div className="pt-4 border-t border-divider space-y-2.5">
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Close and delete room</span>
                    </button>
                  ) : (
                    <div className="p-3.5 rounded-lg border border-rose-500/40 bg-rose-500/10 space-y-2">
                      <p className="text-xs text-ink font-medium">
                        Delete this room for all participants?
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const id = activeJoinedRoom.id;
                            rtc.leaveMedia();
                            setShowSettingsDrawer(false);
                            onDeleteRoom(id);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold bg-rose-600 text-white rounded-md hover:bg-rose-700 cursor-pointer"
                        >
                          Confirm delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="px-3 py-1.5 text-xs font-semibold text-body hover:text-ink cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-5 sm:px-6 py-4 border-t border-divider flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSettingsDrawer(false)}
                className="px-4 py-2 text-xs font-semibold text-body hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover cursor-pointer"
              >
                Save rules
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
