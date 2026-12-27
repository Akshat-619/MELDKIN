import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Crown,
  Disc3,
  Film,
  Gamepad2,
  Hash,
  Info,
  Lock,
  Megaphone,
  MessageSquare,
  MicOff,
  Pencil,
  Pin,
  Plus,
  Search,
  Send,
  Shield,
  SlidersHorizontal,
  Trash2,
  Unlock,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import {
  createCustomChatChannelDoc,
  deleteBoardMessageDoc,
  deleteCustomChatChannelDoc,
  deleteCustomChatMessageDoc,
  formatShortClock,
  joinCustomChatChannel,
  leaveCustomChatChannel,
  ownerKickOrBanChatMember,
  ownerToggleChatMemberMute,
  ownerUnbanChatMember,
  sendBoardMessageDoc,
  sendCustomChatMessageDoc,
  updateBoardMessageDoc,
  updateCustomChatChannelDoc,
  updateCustomChatMessageDoc,
  type ChatMediaAttachment,
  type ChatMediaType,
  type CustomChatAccess,
  type CustomChatChannel,
  type CustomChatChannelMember,
} from '../../lib/meldkinDb';
import type { PersonProfile, UserProfile } from '../../types/ecosystem';
import { Avatar } from '../common/Avatar';
import {
  ChatAttachmentPreview,
  ChatComposerExtras,
  ChatMediaBubble,
} from '../common/ChatComposerExtras';

type BuiltinChannelId = 'general' | 'gaming-lfg' | 'listening-notes' | 'watch-party';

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
  channelId?: BuiltinChannelId;
}

interface BuiltinChannelMeta {
  id: BuiltinChannelId;
  label: string;
  topic: string;
  tagline: string;
}

const BUILTIN_CHANNELS: BuiltinChannelMeta[] = [
  {
    id: 'general',
    label: 'general',
    topic: 'General chat, plans, and quick updates.',
    tagline: 'Daily hangout',
  },
  {
    id: 'gaming-lfg',
    label: 'gaming-lfg',
    topic: 'Find a co-op squad and coordinate lobbies.',
    tagline: 'Co-op & squads',
  },
  {
    id: 'listening-notes',
    label: 'listening-notes',
    topic: 'Albums, playlists, and tracks on repeat.',
    tagline: 'Music & audio',
  },
  {
    id: 'watch-party',
    label: 'watch-party',
    topic: 'Films, series, and screening times.',
    tagline: 'Film & screenings',
  },
];

function getBuiltinIcon(id: BuiltinChannelId) {
  if (id === 'gaming-lfg') return Gamepad2;
  if (id === 'listening-notes') return Disc3;
  if (id === 'watch-party') return Film;
  return Hash;
}

function toMillis(ts: unknown): number {
  if (ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

function formatDayLabel(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400000;
  if (ms >= startOfToday) return 'Today';
  if (ms >= startOfYesterday) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatChannelSlug(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, '-')
    .slice(0, 40);
}

interface LoungeBoardChatProps {
  user: UserProfile;
  firebaseUid: string | null;
  people: PersonProfile[];
  onNotify?: (tone: 'success' | 'error' | 'info', message: string) => void;
  onOpenMemberProfile?: (personId: string) => void;
  onStartMessage?: (personId: string) => void;
}

export const LoungeBoardChat: React.FC<LoungeBoardChatProps> = ({
  user,
  firebaseUid,
  people,
  onNotify,
  onOpenMemberProfile,
  onStartMessage,
}) => {
  // Active selection
  const [selectedKind, setSelectedKind] = useState<'builtin' | 'custom'>('builtin');
  const [activeBuiltinId, setActiveBuiltinId] = useState<BuiltinChannelId>('general');
  const [activeCustomId, setActiveCustomId] = useState<string | null>(null);

  // Filters & UI toggles
  const [channelSearch, setChannelSearch] = useState('');
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [msgSearchQuery, setMsgSearchQuery] = useState('');
  const [copiedChannel, setCopiedChannel] = useState(false);

  // Live Firestore data
  const [boardMessages, setBoardMessages] = useState<LiveMessage[]>([]);
  const [customChannels, setCustomChannels] = useState<CustomChatChannel[]>([]);
  const [customMembers, setCustomMembers] = useState<CustomChatChannelMember[]>([]);
  const [customMessages, setCustomMessages] = useState<LiveMessage[]>([]);

  // Composer & editing state
  const [draft, setDraft] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<ChatMediaAttachment | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState('');
  const lastSentAtRef = useRef<number>(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);

  // Create custom channel modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newCapacity, setNewCapacity] = useState(25);
  const [newAccess, setNewAccess] = useState<CustomChatAccess>('open');
  const [newSlowChat, setNewSlowChat] = useState(false);
  const [newReadonly, setNewReadonly] = useState(false);
  const [creating, setCreating] = useState(false);

  // Manage / Members slide-over drawer
  const [showManageDrawer, setShowManageDrawer] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'members' | 'settings'>('members');
  const [editName, setEditName] = useState('');
  const [editTopic, setEditTopic] = useState('');
  const [editCapacity, setEditCapacity] = useState(25);
  const [editAccess, setEditAccess] = useState<CustomChatAccess>('open');
  const [editSlowChat, setEditSlowChat] = useState(false);
  const [editReadonly, setEditReadonly] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const resolveAvatar = (authorId: string, stored?: string) => {
    if (stored) return stored;
    if (authorId && authorId === firebaseUid) return user.avatarUrl || undefined;
    return people.find((p) => p.id === authorId)?.avatarUrl;
  };

  const resolvePersonName = (uid: string) => {
    if (uid === firebaseUid) return user.name;
    return people.find((p) => p.id === uid)?.name || `Member (${uid.slice(0, 6)})`;
  };

  const loungePeople = useMemo(
    () => people.filter((p) => p.departments.includes('chilling')).slice(0, 4),
    [people]
  );

  // Subscribe to built-in board messages
  useEffect(() => {
    if (!firebaseUid) {
      setBoardMessages([]);
      return;
    }
    const unsub: Unsubscribe = onSnapshot(
      query(
        collection(db, 'boardMessages'),
        where('visibility', '==', 'community'),
        limit(100)
      ),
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
            authorTone: String(data.authorTone || 'bg-teal-800 text-white'),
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
            channelId: (data.channelId as BuiltinChannelId) || 'general',
          });
        });
        list.sort((a, b) => a.createdAtMs - b.createdAtMs);
        setBoardMessages(list);
      },
      (err) => console.warn('Board messages listener error:', err)
    );
    return () => unsub();
  }, [firebaseUid]);

  // Subscribe to custom chat channels
  useEffect(() => {
    if (!firebaseUid) {
      setCustomChannels([]);
      return;
    }
    const unsub: Unsubscribe = onSnapshot(
      query(
        collection(db, 'chatChannels'),
        where('visibility', '==', 'community'),
        limit(40)
      ),
      (snap) => {
        const list: CustomChatChannel[] = [];
        snap.forEach((d) => {
          const data = d.data();
          list.push({
            id: d.id,
            name: String(data.name || 'channel'),
            topic: String(data.topic || ''),
            ownerId: String(data.ownerId || ''),
            ownerName: String(data.ownerName || 'Member'),
            capacity: Number(data.capacity || 25),
            memberCount: Number(data.memberCount || 0),
            access: data.access === 'locked' ? 'locked' : 'open',
            slowChat: Boolean(data.slowChat),
            readonly: Boolean(data.readonly),
            bannedUids: Array.isArray(data.bannedUids)
              ? data.bannedUids.filter((u): u is string => typeof u === 'string')
              : [],
            pinnedMessageId: typeof data.pinnedMessageId === 'string' ? data.pinnedMessageId : undefined,
            createdAtMs: toMillis(data.createdAt),
          });
        });
        list.sort((a, b) => a.createdAtMs - b.createdAtMs);
        setCustomChannels(list);
      },
      (err) => console.warn('Custom chat channels listener error:', err)
    );
    return () => unsub();
  }, [firebaseUid]);

  const activeCustomChannel = useMemo(
    () => (selectedKind === 'custom' ? customChannels.find((c) => c.id === activeCustomId) || null : null),
    [selectedKind, customChannels, activeCustomId]
  );

  // Fall back to general if the active custom channel was deleted remotely
  useEffect(() => {
    if (selectedKind === 'custom' && activeCustomId) {
      const stillExists = customChannels.some((c) => c.id === activeCustomId);
      if (!stillExists && !creating) {
        const timer = window.setTimeout(() => {
          setCustomChannels((current) => {
            if (!current.some((c) => c.id === activeCustomId)) {
              setSelectedKind('builtin');
              setActiveCustomId(null);
              setShowManageDrawer(false);
            }
            return current;
          });
        }, 700);
        return () => window.clearTimeout(timer);
      }
    }
  }, [selectedKind, activeCustomId, customChannels, creating]);

  // Subscribe to members & messages of selected custom channel
  useEffect(() => {
    if (!firebaseUid || !activeCustomChannel) {
      setCustomMembers([]);
      setCustomMessages([]);
      return;
    }

    const unsubMembers = onSnapshot(
      query(collection(db, 'chatChannels', activeCustomChannel.id, 'members'), limit(200)),
      (snap) => {
        const list: CustomChatChannelMember[] = [];
        snap.forEach((d) => {
          const data = d.data();
          list.push({
            uid: String(data.uid || d.id),
            name: String(data.name || 'Member'),
            initials: String(data.initials || 'MK'),
            avatarTone: String(data.avatarTone || 'bg-teal-800 text-white'),
            avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
            muted: Boolean(data.muted),
            joinedAtMs: toMillis(data.joinedAt),
          });
        });
        list.sort((a, b) => a.joinedAtMs - b.joinedAtMs);
        setCustomMembers(list);
      },
      (err) => console.warn('Channel members listener error:', err)
    );

    const unsubMessages = onSnapshot(
      query(collection(db, 'chatChannels', activeCustomChannel.id, 'messages'), limit(120)),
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
            authorTone: String(data.authorTone || 'bg-teal-800 text-white'),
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
        setCustomMessages(list);
      },
      (err) => console.warn('Channel messages listener error:', err)
    );

    return () => {
      unsubMembers();
      unsubMessages();
    };
  }, [firebaseUid, activeCustomChannel?.id]);

  // Sync owner edit fields when switching/updating channel
  useEffect(() => {
    if (!activeCustomChannel) return;
    setEditName(activeCustomChannel.name);
    setEditTopic(activeCustomChannel.topic);
    setEditCapacity(activeCustomChannel.capacity);
    setEditAccess(activeCustomChannel.access);
    setEditSlowChat(activeCustomChannel.slowChat);
    setEditReadonly(activeCustomChannel.readonly);
    setConfirmDelete(false);
  }, [
    activeCustomChannel?.id,
    activeCustomChannel?.name,
    activeCustomChannel?.topic,
    activeCustomChannel?.capacity,
    activeCustomChannel?.access,
    activeCustomChannel?.slowChat,
    activeCustomChannel?.readonly,
  ]);

  const activeBuiltinMeta =
    BUILTIN_CHANNELS.find((c) => c.id === activeBuiltinId) || BUILTIN_CHANNELS[0];

  const isOwner = Boolean(
    activeCustomChannel && firebaseUid && activeCustomChannel.ownerId === firebaseUid
  );
  const myMemberRecord = useMemo(
    () => (firebaseUid ? customMembers.find((m) => m.uid === firebaseUid) || null : null),
    [customMembers, firebaseUid]
  );
  const isJoinedCustom = Boolean(myMemberRecord || isOwner);
  const isMutedInCustom = Boolean(!isOwner && myMemberRecord?.muted);
  const isBannedInCustom = Boolean(
    activeCustomChannel && firebaseUid && activeCustomChannel.bannedUids.includes(firebaseUid)
  );
  const liveMemberCount = activeCustomChannel
    ? Math.max(activeCustomChannel.memberCount, customMembers.length)
    : 0;
  const isFullCustom = Boolean(
    activeCustomChannel && liveMemberCount >= activeCustomChannel.capacity
  );
  const capacityPct = activeCustomChannel
    ? Math.min(100, Math.round((liveMemberCount / Math.max(1, activeCustomChannel.capacity)) * 100))
    : 0;

  const filteredBuiltinChannels = useMemo(() => {
    const q = channelSearch.trim().toLowerCase();
    if (!q) return BUILTIN_CHANNELS;
    return BUILTIN_CHANNELS.filter(
      (c) => c.label.toLowerCase().includes(q) || c.tagline.toLowerCase().includes(q)
    );
  }, [channelSearch]);

  const filteredCustomChannels = useMemo(() => {
    const q = channelSearch.trim().toLowerCase();
    if (!q) return customChannels;
    return customChannels.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.topic.toLowerCase().includes(q) ||
        c.ownerName.toLowerCase().includes(q)
    );
  }, [customChannels, channelSearch]);

  const rawMessages = useMemo(() => {
    if (selectedKind === 'custom') return customMessages;
    return boardMessages.filter((m) => (m.channelId || 'general') === activeBuiltinId);
  }, [selectedKind, customMessages, boardMessages, activeBuiltinId]);

  const displayedMessages = useMemo(() => {
    const q = msgSearchQuery.trim().toLowerCase();
    if (!q) return rawMessages;
    return rawMessages.filter(
      (m) => m.text.toLowerCase().includes(q) || m.authorName.toLowerCase().includes(q)
    );
  }, [rawMessages, msgSearchQuery]);

  const pinnedMessage = useMemo(() => {
    if (!activeCustomChannel?.pinnedMessageId) return null;
    return customMessages.find((m) => m.id === activeCustomChannel.pinnedMessageId) || null;
  }, [activeCustomChannel?.pinnedMessageId, customMessages]);

  useEffect(() => {
    if (!msgSearchQuery.trim()) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [rawMessages.length, selectedKind, activeBuiltinId, activeCustomId, msgSearchQuery]);

  const handleSelectBuiltin = (id: BuiltinChannelId) => {
    setSelectedKind('builtin');
    setActiveBuiltinId(id);
    setEditingMsgId(null);
    setShowManageDrawer(false);
    setMsgSearchOpen(false);
    setMsgSearchQuery('');
    setDraft('');
  };

  const handleSelectCustom = (id: string) => {
    setSelectedKind('custom');
    setActiveCustomId(id);
    setEditingMsgId(null);
    setMsgSearchOpen(false);
    setMsgSearchQuery('');
    setDraft('');
  };

  const handleCopyChannelName = async () => {
    const label = activeCustomChannel ? `#${activeCustomChannel.name}` : `#${activeBuiltinMeta.label}`;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname} (${label})`);
      setCopiedChannel(true);
      onNotify?.('success', `Copied link for ${label}.`);
      window.setTimeout(() => setCopiedChannel(false), 1800);
    } catch {
      onNotify?.('info', 'Copy the page address from your browser bar.');
    }
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUid) {
      onNotify?.('info', 'Sign in to create a custom chat channel.');
      return;
    }
    const cleanName = formatChannelSlug(newName);
    if (cleanName.length < 2) {
      onNotify?.('error', 'Channel name must be at least 2 characters.');
      return;
    }
    setCreating(true);
    try {
      const createdId = await createCustomChatChannelDoc(firebaseUid, user, {
        name: cleanName,
        topic: newTopic.trim(),
        capacity: newCapacity,
        access: newAccess,
        slowChat: newSlowChat,
        readonly: newReadonly,
      });
      if (createdId) {
        setSelectedKind('custom');
        setActiveCustomId(createdId);
        setShowCreateModal(false);
        setNewName('');
        setNewTopic('');
        setNewCapacity(25);
        setNewAccess('open');
        setNewSlowChat(false);
        setNewReadonly(false);
        onNotify?.('success', `Created #${cleanName}. You have full owner controls.`);
      }
    } catch (err) {
      onNotify?.('error', err instanceof Error ? err.message : 'Could not create channel.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinCustom = async () => {
    if (!activeCustomChannel || !firebaseUid) return;
    try {
      await joinCustomChatChannel(activeCustomChannel.id, firebaseUid, user);
      onNotify?.('success', `Joined #${activeCustomChannel.name}.`);
    } catch (err) {
      onNotify?.('error', err instanceof Error ? err.message : 'Could not join channel.');
    }
  };

  const handleLeaveCustom = async () => {
    if (!activeCustomChannel || !firebaseUid) return;
    try {
      await leaveCustomChatChannel(activeCustomChannel.id, firebaseUid);
      onNotify?.('info', `Left #${activeCustomChannel.name}.`);
    } catch {
      onNotify?.('error', 'Could not leave channel.');
    }
  };

  const sendChatPayload = async (
    textRaw: string,
    attachment?: ChatMediaAttachment,
    clearComposer = true
  ) => {
    const text = textRaw.trim();
    if (!firebaseUid || (!text && !attachment)) return;

    if (selectedKind === 'custom' && activeCustomChannel) {
      if (isBannedInCustom) {
        onNotify?.('error', 'You are banned from this channel.');
        return;
      }
      if (!isJoinedCustom) {
        onNotify?.('info', 'Join this channel first to send messages.');
        return;
      }
      if (isMutedInCustom) {
        onNotify?.('info', 'You are muted in this channel by the owner.');
        return;
      }
      if (activeCustomChannel.readonly && !isOwner) {
        onNotify?.('info', 'Announcements mode is on — only the owner can post.');
        return;
      }
      if (activeCustomChannel.slowChat && !isOwner) {
        const elapsed = Date.now() - lastSentAtRef.current;
        if (elapsed < 5000) {
          onNotify?.('info', `Slow chat is on. Wait ${Math.ceil((5000 - elapsed) / 1000)}s.`);
          return;
        }
      }
      if (clearComposer) {
        setDraft('');
        setPendingAttachment(null);
      }
      try {
        await sendCustomChatMessageDoc(activeCustomChannel.id, firebaseUid, user, text, attachment);
        lastSentAtRef.current = Date.now();
      } catch {
        if (clearComposer) {
          setDraft(text);
          if (attachment) setPendingAttachment(attachment);
        }
        onNotify?.('error', 'Could not send message. Your draft has been kept.');
      }
      return;
    }

    if (clearComposer) {
      setDraft('');
      setPendingAttachment(null);
    }
    try {
      await sendBoardMessageDoc(activeBuiltinId, firebaseUid, user, text, attachment);
    } catch {
      if (clearComposer) {
        setDraft(text);
        if (attachment) setPendingAttachment(attachment);
      }
      onNotify?.('error', 'Could not send message. Your draft has been kept.');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingMedia) return;
    await sendChatPayload(draft, pendingAttachment || undefined, true);
  };

  const handleInsertEmoji = (emoji: string) => {
    setDraft((prev) => `${prev}${emoji}`.slice(0, 1200));
    window.requestAnimationFrame(() => composerInputRef.current?.focus());
  };

  const handleSaveEdit = async (msgId: string) => {
    if (!editingMsgText.trim()) return;
    try {
      if (selectedKind === 'custom' && activeCustomChannel) {
        await updateCustomChatMessageDoc(activeCustomChannel.id, msgId, editingMsgText.trim());
      } else {
        await updateBoardMessageDoc(msgId, editingMsgText.trim());
      }
      setEditingMsgId(null);
      setEditingMsgText('');
    } catch {
      onNotify?.('error', 'Could not update message.');
    }
  };

  const handleDeleteMsg = async (msgId: string) => {
    try {
      if (selectedKind === 'custom' && activeCustomChannel) {
        await deleteCustomChatMessageDoc(activeCustomChannel.id, msgId);
        if (activeCustomChannel.pinnedMessageId === msgId) {
          await updateCustomChatChannelDoc(activeCustomChannel.id, { pinnedMessageId: '' });
        }
      } else {
        await deleteBoardMessageDoc(msgId);
      }
    } catch {
      onNotify?.('error', 'Could not delete message.');
    }
  };

  const handleTogglePin = async (msgId: string) => {
    if (!activeCustomChannel || !isOwner) return;
    const nextPinned = activeCustomChannel.pinnedMessageId === msgId ? '' : msgId;
    try {
      await updateCustomChatChannelDoc(activeCustomChannel.id, { pinnedMessageId: nextPinned });
      onNotify?.('success', nextPinned ? 'Message pinned to channel.' : 'Message unpinned.');
    } catch {
      onNotify?.('error', 'Could not update pin.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomChannel || !isOwner) return;
    const cleanName = formatChannelSlug(editName);
    if (cleanName.length < 2) {
      onNotify?.('error', 'Channel name must be at least 2 characters.');
      return;
    }
    setSavingSettings(true);
    try {
      await updateCustomChatChannelDoc(activeCustomChannel.id, {
        name: cleanName,
        topic: editTopic.trim(),
        capacity: Math.min(200, Math.max(2, Number(editCapacity) || 25)),
        access: editAccess,
        slowChat: editSlowChat,
        readonly: editReadonly,
      });
      onNotify?.('success', `Saved settings for #${cleanName}.`);
    } catch (err) {
      onNotify?.('error', err instanceof Error ? err.message : 'Could not update settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleKickMember = async (targetUid: string, alsoBan: boolean) => {
    if (!activeCustomChannel || !firebaseUid || !isOwner) return;
    try {
      await ownerKickOrBanChatMember(
        activeCustomChannel.id,
        firebaseUid,
        user,
        targetUid,
        activeCustomChannel.name,
        alsoBan
      );
      onNotify?.(
        'success',
        alsoBan ? 'Member removed and banned from rejoining.' : 'Member kicked from channel.'
      );
    } catch {
      onNotify?.('error', 'Could not remove member.');
    }
  };

  const handleUnbanMember = async (targetUid: string) => {
    if (!activeCustomChannel || !isOwner) return;
    try {
      await ownerUnbanChatMember(activeCustomChannel.id, targetUid);
      onNotify?.('success', 'Member unbanned.');
    } catch {
      onNotify?.('error', 'Could not unban member.');
    }
  };

  const handleToggleMute = async (member: CustomChatChannelMember) => {
    if (!activeCustomChannel || !isOwner) return;
    try {
      await ownerToggleChatMemberMute(activeCustomChannel.id, member.uid, !member.muted);
      onNotify?.('success', member.muted ? `${member.name} unmuted.` : `${member.name} muted.`);
    } catch {
      onNotify?.('error', 'Could not update mute state.');
    }
  };

  const handleDeleteChannel = async () => {
    if (!activeCustomChannel || !isOwner) return;
    const targetId = activeCustomChannel.id;
    const oldName = activeCustomChannel.name;
    setShowManageDrawer(false);
    setConfirmDelete(false);
    setSelectedKind('builtin');
    setActiveCustomId(null);
    try {
      await deleteCustomChatChannelDoc(targetId);
      onNotify?.('info', `Deleted #${oldName}.`);
    } catch {
      onNotify?.('error', 'Could not delete channel.');
    }
  };

  const ActiveBuiltinIcon = getBuiltinIcon(activeBuiltinMeta.id);
  const channelTitle = activeCustomChannel ? activeCustomChannel.name : activeBuiltinMeta.label;
  const channelTopic = activeCustomChannel
    ? activeCustomChannel.topic || `Owned by ${activeCustomChannel.ownerName}`
    : activeBuiltinMeta.topic;

  return (
    <>
      <div className="space-y-4">
        {/* Compact Top Workspace Utility Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <p className="text-xs text-muted truncate">
              Browse Lounge channels or create your own.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="soft-lift inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-full hover:bg-brand-hover transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New channel</span>
            </button>
          </div>
        </div>

        {/* Synchronized 3-Column Chat Studio */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* LEFT RAIL: Channel Directory */}
          <aside className="lg:col-span-3 min-w-0 bg-card border border-line rounded-[28px] p-3.5 flex flex-col gap-4 lg:h-[640px]">
            {/* Search channels */}
            <div className="relative shrink-0">
              <Search className="w-3.5 h-3.5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={channelSearch}
                onChange={(e) => setChannelSearch(e.target.value)}
                placeholder="Filter channels..."
                aria-label="Filter channels"
                className="w-full h-9 pl-9 pr-3 text-xs bg-input border border-line rounded-full text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-5 pr-0.5 thin-scroll">
              {/* Core Channels */}
              <div className="space-y-1">
                <p className="px-2.5 pb-1 type-meta">Core channels</p>
                {filteredBuiltinChannels.map((ch) => {
                  const Icon = getBuiltinIcon(ch.id);
                  const active = selectedKind === 'builtin' && activeBuiltinId === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => handleSelectBuiltin(ch.id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-2xl text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-brand text-brand-fg'
                          : 'text-body hover:bg-surface-hover hover:text-ink'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                          active ? 'bg-white/15' : 'bg-subtle text-muted'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">{ch.label}</p>
                        <p
                          className={`text-[10px] truncate ${
                            active ? 'opacity-75' : 'text-muted'
                          }`}
                        >
                          {ch.tagline}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Custom Channels */}
              <div className="space-y-1.5">
                <div className="px-2.5 flex items-center justify-between gap-2">
                  <p className="type-meta">Custom channels</p>
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="text-[11px] font-semibold text-accent hover:opacity-80 cursor-pointer whitespace-nowrap"
                  >
                    + Create
                  </button>
                </div>

                {filteredCustomChannels.length === 0 ? (
                  <p className="px-2.5 py-1.5 text-[11px] text-muted leading-relaxed">
                    {channelSearch
                      ? 'No custom channels match your filter.'
                      : 'No custom channels yet.'}
                  </p>
                ) : (
                  <div className="space-y-1">
                    {filteredCustomChannels.map((ch) => {
                      const active = selectedKind === 'custom' && activeCustomId === ch.id;
                      const mine = Boolean(firebaseUid && ch.ownerId === firebaseUid);
                      const pct = Math.min(
                        100,
                        Math.round((ch.memberCount / Math.max(1, ch.capacity)) * 100)
                      );
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => handleSelectCustom(ch.id)}
                          className={`w-full px-2.5 py-2 rounded-2xl text-left transition-colors cursor-pointer space-y-1.5 ${
                            active
                              ? 'bg-brand text-brand-fg'
                              : 'text-body hover:bg-surface-hover hover:text-ink'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 min-w-0">
                              {ch.access === 'locked' ? (
                                <Lock className="w-3 h-3 opacity-80 shrink-0" />
                              ) : ch.readonly ? (
                                <Megaphone className="w-3 h-3 opacity-80 shrink-0" />
                              ) : (
                                <Hash className="w-3.5 h-3.5 opacity-75 shrink-0" />
                              )}
                              <span className="text-xs font-semibold truncate">{ch.name}</span>
                              {mine && <Crown className="w-3 h-3 opacity-85 shrink-0" />}
                            </span>
                            <span className="font-mono text-[10px] opacity-75 tabular-nums shrink-0">
                              {ch.memberCount}/{ch.capacity}
                            </span>
                          </div>
                          <div
                            className={`h-1 rounded-full overflow-hidden ${
                              active ? 'bg-white/20' : 'bg-subtle'
                            }`}
                          >
                            <div
                              className={`h-full rounded-full transition-all ${
                                active ? 'bg-white/85' : 'bg-accent/70'
                              }`}
                              style={{ width: `${Math.max(pct, 6)}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Rail Callout */}
            <div className="mt-auto shrink-0 rounded-2xl bg-subtle/60 border border-divider p-3.5 space-y-2">
              <p className="text-xs font-semibold text-ink">Run your own channel</p>
              <p className="text-[11px] text-muted leading-relaxed">
                Set member limits, lock entry, pin notes, mute, kick, or ban members anytime.
              </p>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="w-full py-1.5 text-[11px] font-semibold bg-card border border-line rounded-full text-ink hover:border-line-strong transition-colors cursor-pointer"
              >
                Create custom channel
              </button>
            </div>
          </aside>

          {/* CENTER STAGE: Conversation Stream */}
          <section className="lg:col-span-6 min-w-0 bg-card border border-line rounded-[30px] overflow-hidden flex flex-col h-[580px] lg:h-[640px]">
            {/* Channel Header */}
            <div className="px-5 py-4 border-b border-divider flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-2xl bg-subtle border border-line flex items-center justify-center text-ink shrink-0">
                  {activeCustomChannel ? (
                    activeCustomChannel.access === 'locked' ? (
                      <Lock className="w-4 h-4" />
                    ) : activeCustomChannel.readonly ? (
                      <Megaphone className="w-4 h-4" />
                    ) : (
                      <Hash className="w-4 h-4" />
                    )
                  ) : (
                    <ActiveBuiltinIcon className="w-4 h-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="font-display font-bold text-lg text-ink truncate leading-tight">
                      {channelTitle}
                    </h2>
                    {activeCustomChannel && isOwner && (
                      <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-accent shrink-0">
                        <Crown className="w-3 h-3" />
                        Owner
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted truncate">{channelTopic}</p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setMsgSearchOpen((prev) => !prev);
                    if (msgSearchOpen) setMsgSearchQuery('');
                  }}
                  aria-label="Search messages"
                  title="Search messages"
                  className={`p-2 rounded-full border transition-colors cursor-pointer ${
                    msgSearchOpen
                      ? 'bg-brand text-brand-fg border-brand'
                      : 'border-line text-body hover:text-ink hover:bg-surface-hover'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleCopyChannelName}
                  aria-label="Copy channel link"
                  title="Copy channel link"
                  className="p-2 rounded-full border border-line text-body hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer hidden sm:inline-flex"
                >
                  {copiedChannel ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
                {activeCustomChannel && (
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerTab(isOwner ? 'settings' : 'members');
                      setShowManageDrawer(true);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                      isOwner
                        ? 'bg-brand text-brand-fg hover:bg-brand-hover'
                        : 'border border-line text-body hover:text-ink hover:bg-surface-hover lg:hidden'
                    }`}
                  >
                    {isOwner ? (
                      <>
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>Manage</span>
                      </>
                    ) : (
                      <>
                        <Info className="w-3.5 h-3.5" />
                        <span>Info</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Inline Message Search Bar */}
            {msgSearchOpen && (
              <div className="px-5 py-2.5 border-b border-divider bg-subtle/40 flex items-center gap-2 shrink-0">
                <Search className="w-3.5 h-3.5 text-muted shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={msgSearchQuery}
                  onChange={(e) => setMsgSearchQuery(e.target.value)}
                  placeholder={`Search in #${channelTitle}...`}
                  className="flex-1 min-w-0 bg-transparent text-xs text-ink placeholder:text-muted focus:outline-none"
                />
                {msgSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setMsgSearchQuery('')}
                    className="text-[11px] text-muted hover:text-ink cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            {/* Pinned Message Banner */}
            {pinnedMessage && (
              <div className="px-5 py-2.5 bg-subtle/60 border-b border-divider flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 min-w-0 text-xs">
                  <Pin className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="font-semibold text-ink shrink-0">
                    {pinnedMessage.authorName}:
                  </span>
                  <span className="text-body truncate">{pinnedMessage.text}</span>
                </div>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => handleTogglePin(pinnedMessage.id)}
                    className="text-[11px] font-semibold text-muted hover:text-ink cursor-pointer shrink-0"
                  >
                    Unpin
                  </button>
                )}
              </div>
            )}

            {/* Join / Access Gate */}
            {activeCustomChannel && !isJoinedCustom ? (
              <div className="flex-1 flex items-center justify-center p-6 sm:p-8">
                <div className="max-w-sm w-full bg-subtle/50 border border-line rounded-[26px] p-6 text-center space-y-4">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-card border border-line flex items-center justify-center text-ink">
                    {activeCustomChannel.access === 'locked' ? (
                      <Lock className="w-5 h-5" />
                    ) : isBannedInCustom ? (
                      <Ban className="w-5 h-5 text-rose-500" />
                    ) : (
                      <Hash className="w-5 h-5" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display font-bold text-xl text-ink">
                      #{activeCustomChannel.name}
                    </h3>
                    <p className="text-xs text-muted leading-relaxed">
                      {activeCustomChannel.topic ||
                        `Moderated channel hosted by ${activeCustomChannel.ownerName}.`}
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-1.5 rounded-full bg-card border border-line overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand transition-all"
                        style={{ width: `${Math.max(capacityPct, 6)}%` }}
                      />
                    </div>
                    <p className="text-[11px] font-mono text-muted tabular-nums">
                      {liveMemberCount}/{activeCustomChannel.capacity} seats ·{' '}
                      {activeCustomChannel.access === 'locked' ? 'Locked' : 'Open'}
                      {activeCustomChannel.readonly ? ' · Announcements' : ''}
                      {activeCustomChannel.slowChat ? ' · Slow chat' : ''}
                    </p>
                  </div>

                  {isBannedInCustom ? (
                    <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      You were banned from this channel by its owner.
                    </p>
                  ) : activeCustomChannel.access === 'locked' ? (
                    <p className="text-xs text-muted">
                      This channel is currently locked to new members.
                    </p>
                  ) : isFullCustom ? (
                    <p className="text-xs text-muted">
                      This channel has reached its capacity limit.
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={handleJoinCustom}
                      className="w-full py-2.5 px-5 text-xs font-semibold bg-brand text-brand-fg rounded-full hover:bg-brand-hover transition-colors cursor-pointer"
                    >
                      Join #{activeCustomChannel.name}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                {/* Message Feed */}
                <div className="flex-1 overflow-y-auto px-5 py-5 space-y-1 thin-scroll">
                  {/* Welcome Intro Banner (only when not searching) */}
                  {!msgSearchQuery && (
                    <div className="pb-5 mb-4 border-b border-divider space-y-2.5">
                      <div className="flex items-center gap-3">
                        <span className="w-11 h-11 rounded-2xl bg-subtle border border-line flex items-center justify-center text-ink shrink-0">
                          {activeCustomChannel ? (
                            <Hash className="w-5 h-5" />
                          ) : (
                            <ActiveBuiltinIcon className="w-5 h-5" />
                          )}
                        </span>
                        <div>
                          <h3 className="font-display font-bold text-lg text-ink leading-tight">
                            Welcome to #{channelTitle}
                          </h3>
                          <p className="text-xs text-muted">
                            {activeCustomChannel
                              ? `Created by ${activeCustomChannel.ownerName} · ${liveMemberCount}/${activeCustomChannel.capacity} seats`
                              : activeBuiltinMeta.tagline}
                          </p>
                        </div>
                      </div>
                      <p className="text-xs text-body leading-relaxed max-w-lg">
                        {channelTopic}
                      </p>
                    </div>
                  )}

                  {displayedMessages.length === 0 ? (
                    <div className="py-12 text-center space-y-1">
                      <p className="text-sm font-medium text-ink">
                        {msgSearchQuery ? 'No matching messages' : 'No messages yet'}
                      </p>
                      <p className="text-xs text-muted">
                        {msgSearchQuery
                          ? 'Try a different word or clear your search.'
                          : `Start the conversation in #${channelTitle}.`}
                      </p>
                    </div>
                  ) : (
                    displayedMessages.map((msg, idx) => {
                      const prev = idx > 0 ? displayedMessages[idx - 1] : null;
                      const dayLabel = formatDayLabel(msg.createdAtMs);
                      const prevDayLabel = prev ? formatDayLabel(prev.createdAtMs) : null;
                      const showDayDivider = dayLabel !== prevDayLabel;
                      const isGrouped =
                        !showDayDivider &&
                        prev !== null &&
                        prev.authorId === msg.authorId &&
                        msg.createdAtMs - prev.createdAtMs < 300000;

                      const isMine = Boolean(firebaseUid && msg.authorId === firebaseUid);
                      const isEditingMsg = editingMsgId === msg.id;
                      const isChannelOwnerMsg = Boolean(
                        activeCustomChannel && msg.authorId === activeCustomChannel.ownerId
                      );
                      const isPinned = Boolean(
                        activeCustomChannel && activeCustomChannel.pinnedMessageId === msg.id
                      );
                      const canDelete = isMine || (selectedKind === 'custom' && isOwner);

                      return (
                        <React.Fragment key={msg.id}>
                          {showDayDivider && (
                            <div className="flex items-center gap-3 py-3">
                              <span className="h-px flex-1 bg-divider" />
                              <span className="text-[10px] font-mono font-medium text-muted">
                                {dayLabel}
                              </span>
                              <span className="h-px flex-1 bg-divider" />
                            </div>
                          )}

                          <div
                            className={`flex items-start gap-3 group rounded-xl px-2 -mx-2 hover:bg-subtle/35 transition-colors ${
                              isGrouped ? 'py-0.5' : 'pt-2.5 pb-1'
                            }`}
                          >
                            {isGrouped ? (
                              <span className="w-8 shrink-0 text-[10px] font-mono text-muted opacity-0 group-hover:opacity-100 text-right pt-0.5 transition-opacity">
                                {msg.timestamp}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  !isMine && msg.authorId && onOpenMemberProfile?.(msg.authorId)
                                }
                                disabled={isMine || !onOpenMemberProfile || !msg.authorId}
                                className="shrink-0 mt-0.5 enabled:cursor-pointer"
                              >
                                <Avatar
                                  name={msg.authorName}
                                  initials={msg.authorInitials}
                                  src={resolveAvatar(msg.authorId, msg.authorAvatar)}
                                  toneClass={msg.authorTone}
                                  size="sm"
                                />
                              </button>
                            )}

                            <div className="min-w-0 flex-1 space-y-0.5">
                              {!isGrouped && (
                                <div className="flex items-baseline justify-between gap-2">
                                  <div className="flex items-baseline gap-2 min-w-0">
                                    <span className="text-sm font-semibold text-ink truncate">
                                      {msg.authorName}
                                    </span>
                                    {isChannelOwnerMsg && (
                                      <Crown
                                        className="w-3 h-3 text-accent shrink-0 self-center"
                                        aria-label="Channel owner"
                                      />
                                    )}
                                    <span className="text-[11px] font-mono text-muted shrink-0">
                                      {msg.timestamp}
                                      {msg.edited ? ' · edited' : ''}
                                    </span>
                                  </div>

                                  {!isEditingMsg &&
                                    (isMine ||
                                      canDelete ||
                                      (selectedKind === 'custom' && isOwner)) && (
                                      <div className="flex items-center gap-2 shrink-0">
                                        {selectedKind === 'custom' && isOwner && (
                                          <button
                                            type="button"
                                            onClick={() => handleTogglePin(msg.id)}
                                            aria-label={isPinned ? 'Unpin message' : 'Pin message'}
                                            title={isPinned ? 'Unpin message' : 'Pin message'}
                                            className={`transition-opacity cursor-pointer ${
                                              isPinned
                                                ? 'text-accent opacity-100'
                                                : 'text-muted hover:text-ink opacity-70 sm:opacity-0 sm:group-hover:opacity-100'
                                            }`}
                                          >
                                            <Pin className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                        {isMine && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingMsgId(msg.id);
                                              setEditingMsgText(msg.text);
                                            }}
                                            aria-label="Edit message"
                                            className="text-muted hover:text-ink opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                                          >
                                            <Pencil className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                        {canDelete && (
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteMsg(msg.id)}
                                            aria-label="Delete message"
                                            title={isMine ? 'Delete message' : 'Remove as owner'}
                                            className="text-muted hover:text-rose-600 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    )}
                                </div>
                              )}

                              {isEditingMsg ? (
                                <div className="flex items-center gap-2 pt-1">
                                  <input
                                    type="text"
                                    value={editingMsgText}
                                    onChange={(e) => setEditingMsgText(e.target.value)}
                                    className="flex-1 min-w-0 h-8 px-2.5 text-sm bg-input border border-line rounded-md text-ink focus:outline-none focus:border-line-strong"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveEdit(msg.id)}
                                    className="px-3 py-1 text-xs font-semibold bg-brand text-brand-fg rounded-md cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingMsgId(null)}
                                    className="px-2 py-1 text-xs text-muted hover:text-ink cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0 space-y-1">
                                    {msg.text && (
                                      <p className="text-sm text-body leading-relaxed break-words min-w-0">
                                        {msg.text}
                                      </p>
                                    )}
                                    <ChatMediaBubble
                                      mediaType={msg.mediaType}
                                      mediaUrl={msg.mediaUrl}
                                      mediaCaption={msg.mediaCaption}
                                      videoDuration={msg.videoDuration}
                                    />
                                  </div>
                                  {isGrouped &&
                                    !isEditingMsg &&
                                    (isMine ||
                                      canDelete ||
                                      (selectedKind === 'custom' && isOwner)) && (
                                      <div className="flex items-center gap-1.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                        {isMine && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingMsgId(msg.id);
                                              setEditingMsgText(msg.text);
                                            }}
                                            aria-label="Edit message"
                                            className="text-muted hover:text-ink cursor-pointer"
                                          >
                                            <Pencil className="w-3 h-3" />
                                          </button>
                                        )}
                                        {canDelete && (
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteMsg(msg.id)}
                                            aria-label="Delete message"
                                            className="text-muted hover:text-rose-600 cursor-pointer"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        )}
                                      </div>
                                    )}
                                </div>
                              )}
                            </div>
                          </div>
                        </React.Fragment>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Composer */}
                {activeCustomChannel && isMutedInCustom ? (
                  <div className="px-5 py-3.5 border-t border-divider bg-subtle/40 text-xs text-muted flex items-center gap-2 shrink-0">
                    <MicOff className="w-4 h-4 text-rose-500 shrink-0" />
                    <span>You have been muted in this channel by its owner.</span>
                  </div>
                ) : activeCustomChannel && activeCustomChannel.readonly && !isOwner ? (
                  <div className="px-5 py-3.5 border-t border-divider bg-subtle/40 text-xs text-muted flex items-center gap-2 shrink-0">
                    <Megaphone className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Announcements mode is active — only the channel owner can post.</span>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSendMessage}
                    className="p-4 border-t border-divider shrink-0 space-y-2"
                  >
                    <ChatAttachmentPreview
                      attachment={pendingAttachment}
                      uploading={uploadingMedia}
                      uploadProgress={uploadProgress}
                      onRemove={() => setPendingAttachment(null)}
                    />
                    <div className="flex items-center gap-1.5 bg-input border border-line rounded-full p-1.5 pl-2.5 focus-within:bg-card focus-within:border-line-strong transition-colors">
                      <ChatComposerExtras
                        firebaseUid={firebaseUid}
                        disabled={uploadingMedia}
                        onInsertEmoji={handleInsertEmoji}
                        onAttach={(att) => setPendingAttachment(att)}
                        onSendStickerInstant={(att) => sendChatPayload('', att, false)}
                        onNotify={onNotify}
                        onUploadStateChange={(busy, pct) => {
                          setUploadingMedia(busy);
                          setUploadProgress(pct);
                        }}
                      />
                      <input
                        ref={composerInputRef}
                        type="text"
                        maxLength={1200}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder={`Message #${channelTitle}...`}
                        aria-label="Send channel message"
                        className="flex-1 min-w-0 h-8 px-1.5 bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={(!draft.trim() && !pendingAttachment) || uploadingMedia}
                        className="h-8 px-3.5 sm:px-4 rounded-full bg-brand text-brand-fg text-xs font-semibold hover:bg-brand-hover disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-opacity"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Send</span>
                      </button>
                    </div>
                    {draft.length > 800 && (
                      <p className="text-[10px] font-mono text-muted text-right pr-2">
                        {draft.length}/1200
                      </p>
                    )}
                  </form>
                )}
              </>
            )}
          </section>

          {/* RIGHT CONTEXT PANEL: Members & Details / Starters & Lounge Crew */}
          <aside className="hidden lg:flex lg:col-span-3 min-w-0 bg-card border border-line rounded-[24px] p-4 flex-col gap-5 h-[640px] overflow-y-auto thin-scroll">
            {activeCustomChannel ? (
              <>
                {/* Channel Summary & Capacity */}
                <div className="space-y-3 pb-4 border-b border-divider">
                  <div className="flex items-center justify-between gap-2">
                    <p className="type-meta">Channel details</p>
                    <span className="font-mono text-[11px] text-muted tabular-nums">
                      {liveMemberCount}/{activeCustomChannel.capacity}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand transition-all"
                      style={{ width: `${Math.max(capacityPct, 6)}%` }}
                    />
                  </div>
                  <div className="space-y-1.5 text-xs text-body">
                    <p className="flex items-center justify-between gap-2">
                      <span className="text-muted">Access</span>
                      <span className="font-medium text-ink">
                        {activeCustomChannel.access === 'locked' ? 'Locked' : 'Open to join'}
                      </span>
                    </p>
                    <p className="flex items-center justify-between gap-2">
                      <span className="text-muted">Posting</span>
                      <span className="font-medium text-ink">
                        {activeCustomChannel.readonly ? 'Owner only' : 'Everyone'}
                      </span>
                    </p>
                    <p className="flex items-center justify-between gap-2">
                      <span className="text-muted">Slow chat</span>
                      <span className="font-medium text-ink">
                        {activeCustomChannel.slowChat ? '5s cooldown' : 'Off'}
                      </span>
                    </p>
                  </div>
                  {isOwner ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerTab('settings');
                        setShowManageDrawer(true);
                      }}
                      className="w-full py-2 text-xs font-semibold bg-subtle text-ink hover:bg-brand hover:text-brand-fg rounded-full transition-colors cursor-pointer"
                    >
                      Edit settings &amp; bans
                    </button>
                  ) : isJoinedCustom ? (
                    <button
                      type="button"
                      onClick={handleLeaveCustom}
                      className="w-full py-2 text-xs font-semibold text-muted hover:text-rose-600 border border-line rounded-full hover:bg-surface-hover transition-colors cursor-pointer"
                    >
                      Leave channel
                    </button>
                  ) : null}
                </div>

                {/* Live Members with inline owner moderation */}
                <div className="space-y-2.5 flex-1 min-h-0">
                  <p className="type-meta">Members</p>
                  {customMembers.length === 0 ? (
                    <p className="text-xs text-muted">No members joined yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {customMembers.map((m) => {
                        const isTargetOwner = m.uid === activeCustomChannel.ownerId;
                        return (
                          <div
                            key={m.uid}
                            className="flex items-center justify-between gap-2 p-2 rounded-2xl hover:bg-subtle/50 transition-colors"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Avatar
                                name={m.name}
                                initials={m.initials}
                                src={resolveAvatar(m.uid, m.avatarUrl)}
                                toneClass={m.avatarTone}
                                size="xs"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-ink truncate flex items-center gap-1">
                                  <span className="truncate">{m.name}</span>
                                  {isTargetOwner && (
                                    <Crown className="w-3 h-3 text-accent shrink-0" />
                                  )}
                                </p>
                                {m.muted && (
                                  <p className="text-[10px] text-amber-600 dark:text-amber-400">
                                    Muted
                                  </p>
                                )}
                              </div>
                            </div>

                            {isOwner && !isTargetOwner && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleToggleMute(m)}
                                  title={m.muted ? 'Unmute' : 'Mute'}
                                  aria-label={m.muted ? `Unmute ${m.name}` : `Mute ${m.name}`}
                                  className={`p-1 rounded-lg transition-colors cursor-pointer ${
                                    m.muted
                                      ? 'text-amber-600 bg-amber-500/15'
                                      : 'text-muted hover:text-ink hover:bg-subtle'
                                  }`}
                                >
                                  <MicOff className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleKickMember(m.uid, false)}
                                  title="Kick"
                                  aria-label={`Kick ${m.name}`}
                                  className="p-1 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer"
                                >
                                  <UserMinus className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleKickMember(m.uid, true)}
                                  title="Kick & ban"
                                  aria-label={`Ban ${m.name}`}
                                  className="p-1 rounded-lg text-muted hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                                >
                                  <Ban className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                {/* Channel Info */}
                <div className="space-y-2.5 pb-4 border-b border-divider">
                  <p className="type-meta">About</p>
                  <p className="text-xs text-body leading-relaxed">
                    {activeBuiltinMeta.topic}
                  </p>
                  <p className="text-[11px] text-muted">Open to everyone · Live sync</p>
                </div>

                {/* Live Custom Channels Quick Switch */}
                <div className="space-y-2.5 pb-4 border-b border-divider">
                  <div className="flex items-center justify-between gap-2">
                    <p className="type-meta">Custom channels</p>
                    <button
                      type="button"
                      onClick={() => setShowCreateModal(true)}
                      className="text-[11px] font-semibold text-accent hover:opacity-80 cursor-pointer"
                    >
                      + New
                    </button>
                  </div>
                  {customChannels.length === 0 ? (
                    <p className="text-xs text-muted">No custom channels open right now.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {customChannels.slice(0, 5).map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => handleSelectCustom(ch.id)}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-2xl bg-subtle/40 hover:bg-subtle transition-colors cursor-pointer text-left"
                        >
                          <span className="flex items-center gap-1.5 min-w-0 text-xs font-semibold text-ink">
                            {ch.access === 'locked' ? (
                              <Lock className="w-3 h-3 text-muted shrink-0" />
                            ) : (
                              <Hash className="w-3 h-3 text-muted shrink-0" />
                            )}
                            <span className="truncate">{ch.name}</span>
                          </span>
                          <span className="font-mono text-[10px] text-muted tabular-nums shrink-0">
                            {ch.memberCount}/{ch.capacity}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Lounge People Quick DM */}
                {loungePeople.length > 0 && (
                  <div className="space-y-2.5 mt-auto">
                    <p className="type-meta">People in Lounge</p>
                    <div className="space-y-1.5">
                      {loungePeople.map((person) => (
                        <div
                          key={person.id}
                          className="flex items-center justify-between gap-2 p-1.5 rounded-2xl hover:bg-subtle/50 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenMemberProfile?.(person.id)}
                            className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                          >
                            <Avatar
                              name={person.name}
                              initials={person.initials}
                              src={person.avatarUrl}
                              toneClass={person.avatarTone}
                              size="xs"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-ink truncate">
                                {person.name}
                              </p>
                              <p className="text-[10px] text-muted truncate">{person.location}</p>
                            </div>
                          </button>
                          {onStartMessage && (
                            <button
                              type="button"
                              onClick={() => onStartMessage(person.id)}
                              aria-label={`Message ${person.name}`}
                              title={`Message ${person.name}`}
                              className="p-1.5 rounded-full border border-line text-muted hover:text-ink hover:bg-surface-hover cursor-pointer shrink-0"
                            >
                              <MessageSquare className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </aside>
        </div>
      </div>

      {/* ================================================================= */}
      {/* CREATE CUSTOM CHANNEL MODAL                                       */}
      {/* ================================================================= */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="w-full max-w-md bg-card border border-line rounded-[26px] p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-xl text-ink">New chat channel</h3>
                <p className="text-xs text-muted mt-0.5">
                  You own this channel — rename, set capacity, lock, mute, kick, or ban anytime.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateChannel} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-ink">Channel name</label>
                <div className="relative">
                  <Hash className="w-3.5 h-3.5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. night-owls"
                    className="w-full h-10 pl-9 pr-3 text-sm bg-input border border-line rounded-xl text-ink placeholder:text-muted focus:outline-none focus:border-line-strong"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-ink">Topic</label>
                <input
                  type="text"
                  maxLength={180}
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="What is this channel about?"
                  className="w-full h-10 px-3 text-sm bg-input border border-line rounded-xl text-ink placeholder:text-muted focus:outline-none focus:border-line-strong"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ink">Member capacity</label>
                  <input
                    type="number"
                    min={2}
                    max={200}
                    value={newCapacity}
                    onChange={(e) => setNewCapacity(Number(e.target.value))}
                    className="w-full h-10 px-3 text-sm bg-input border border-line rounded-xl text-ink tabular-nums focus:outline-none focus:border-line-strong"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ink">Access</label>
                  <select
                    value={newAccess}
                    onChange={(e) => setNewAccess(e.target.value as CustomChatAccess)}
                    className="w-full h-10 px-3 text-sm bg-input border border-line rounded-xl text-ink focus:outline-none focus:border-line-strong"
                  >
                    <option value="open">Open to join</option>
                    <option value="locked">Locked</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center justify-between gap-3 text-xs text-body cursor-pointer">
                  <span>Slow chat (5s cooldown for members)</span>
                  <input
                    type="checkbox"
                    checked={newSlowChat}
                    onChange={(e) => setNewSlowChat(e.target.checked)}
                    className="accent-current w-4 h-4 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 text-xs text-body cursor-pointer">
                  <span>Announcements only (owner posts)</span>
                  <input
                    type="checkbox"
                    checked={newReadonly}
                    onChange={(e) => setNewReadonly(e.target.checked)}
                    className="accent-current w-4 h-4 cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-muted hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-full hover:bg-brand-hover disabled:opacity-60 cursor-pointer"
                >
                  {creating ? 'Creating...' : 'Create channel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MEMBERS & OWNER CONTROLS DRAWER                                   */}
      {/* ================================================================= */}
      {showManageDrawer && activeCustomChannel && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
          onClick={() => setShowManageDrawer(false)}
        >
          <aside
            className="w-full max-w-md bg-card border-l border-line h-full flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-lg text-ink truncate">
                  #{activeCustomChannel.name}
                </h3>
                <p className="text-xs text-muted">
                  {liveMemberCount}/{activeCustomChannel.capacity} seats ·{' '}
                  {isOwner ? 'Owner controls' : `Owned by ${activeCustomChannel.ownerName}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowManageDrawer(false)}
                aria-label="Close drawer"
                className="p-1.5 rounded-full text-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isOwner && (
              <div className="px-5 pt-3 flex items-center gap-4 border-b border-divider">
                <button
                  type="button"
                  onClick={() => setDrawerTab('members')}
                  className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    drawerTab === 'members'
                      ? 'text-ink border-ink'
                      : 'text-muted hover:text-ink border-transparent'
                  }`}
                >
                  Members &amp; bans
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('settings')}
                  className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    drawerTab === 'settings'
                      ? 'text-ink border-ink'
                      : 'text-muted hover:text-ink border-transparent'
                  }`}
                >
                  Channel settings
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5 space-y-6 thin-scroll">
              {(!isOwner || drawerTab === 'members') ? (
                <>
                  <div className="space-y-3">
                    <p className="type-meta">Active members</p>
                    {customMembers.length === 0 ? (
                      <p className="text-xs text-muted">No members joined yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {customMembers.map((m) => {
                          const isTargetOwner = m.uid === activeCustomChannel.ownerId;
                          return (
                            <div
                              key={m.uid}
                              className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-subtle/40 border border-divider"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Avatar
                                  name={m.name}
                                  initials={m.initials}
                                  src={resolveAvatar(m.uid, m.avatarUrl)}
                                  toneClass={m.avatarTone}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-ink truncate flex items-center gap-1.5">
                                    <span>{m.name}</span>
                                    {isTargetOwner && <Crown className="w-3 h-3 text-accent shrink-0" />}
                                  </p>
                                  <p className="text-[11px] text-muted">
                                    {isTargetOwner ? 'Owner' : m.muted ? 'Muted' : 'Member'}
                                  </p>
                                </div>
                              </div>

                              {isOwner && !isTargetOwner && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleMute(m)}
                                    title={m.muted ? 'Unmute member' : 'Mute member'}
                                    aria-label={m.muted ? `Unmute ${m.name}` : `Mute ${m.name}`}
                                    className={`p-1.5 rounded-lg border border-line transition-colors cursor-pointer ${
                                      m.muted
                                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                        : 'text-body hover:text-ink hover:bg-surface-hover'
                                    }`}
                                  >
                                    <MicOff className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleKickMember(m.uid, false)}
                                    title="Kick member"
                                    aria-label={`Kick ${m.name}`}
                                    className="p-1.5 rounded-lg border border-line text-body hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer"
                                  >
                                    <UserMinus className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleKickMember(m.uid, true)}
                                    title="Kick and ban from rejoining"
                                    aria-label={`Ban ${m.name}`}
                                    className="p-1.5 rounded-lg border border-line text-body hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {isOwner && activeCustomChannel.bannedUids.length > 0 && (
                    <div className="space-y-3 pt-2 border-t border-divider">
                      <p className="type-meta">Banned members</p>
                      <div className="space-y-2">
                        {activeCustomChannel.bannedUids.map((uid) => (
                          <div
                            key={uid}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-rose-500/5 border border-rose-500/20"
                          >
                            <span className="text-xs font-medium text-ink truncate">
                              {resolvePersonName(uid)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUnbanMember(uid)}
                              className="px-3 py-1 text-[11px] font-semibold bg-card border border-line rounded-full hover:bg-surface-hover cursor-pointer shrink-0"
                            >
                              Unban
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <form onSubmit={handleSaveSettings} className="space-y-5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink">Channel name</label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={40}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full h-10 px-3 text-sm bg-input border border-line rounded-xl text-ink focus:outline-none focus:border-line-strong"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-ink">Topic</label>
                    <textarea
                      rows={2}
                      maxLength={180}
                      value={editTopic}
                      onChange={(e) => setEditTopic(e.target.value)}
                      className="w-full p-3 text-sm bg-input border border-line rounded-xl text-ink focus:outline-none focus:border-line-strong resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-ink">Capacity (2–200)</label>
                      <input
                        type="number"
                        min={2}
                        max={200}
                        value={editCapacity}
                        onChange={(e) => setEditCapacity(Number(e.target.value))}
                        className="w-full h-10 px-3 text-sm bg-input border border-line rounded-xl text-ink tabular-nums focus:outline-none focus:border-line-strong"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-ink">Access</label>
                      <button
                        type="button"
                        onClick={() =>
                          setEditAccess((prev) => (prev === 'open' ? 'locked' : 'open'))
                        }
                        className="w-full h-10 px-3 text-xs font-semibold bg-input border border-line rounded-xl text-ink flex items-center justify-center gap-1.5 hover:bg-surface-hover cursor-pointer"
                      >
                        {editAccess === 'locked' ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>Locked</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3.5 h-3.5" />
                            <span>Open</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3 p-3.5 rounded-2xl bg-subtle/40 border border-divider">
                    <p className="type-meta flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5" />
                      Moderation rules
                    </p>
                    <label className="flex items-center justify-between gap-3 text-xs text-body cursor-pointer">
                      <span>Slow chat (5s cooldown)</span>
                      <input
                        type="checkbox"
                        checked={editSlowChat}
                        onChange={(e) => setEditSlowChat(e.target.checked)}
                        className="accent-current w-4 h-4 cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-3 text-xs text-body cursor-pointer">
                      <span>Announcements only (owner posts)</span>
                      <input
                        type="checkbox"
                        checked={editReadonly}
                        onChange={(e) => setEditReadonly(e.target.checked)}
                        className="accent-current w-4 h-4 cursor-pointer"
                      />
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="w-full py-2.5 text-xs font-semibold bg-brand text-brand-fg rounded-full hover:bg-brand-hover disabled:opacity-60 cursor-pointer"
                  >
                    {savingSettings ? 'Saving...' : 'Save changes'}
                  </button>

                  <div className="pt-4 border-t border-divider space-y-2">
                    {confirmDelete ? (
                      <div className="space-y-2 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30">
                        <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                          Permanently delete #{activeCustomChannel.name} and all its messages?
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleDeleteChannel}
                            className="flex-1 py-2 text-xs font-semibold bg-rose-600 text-white rounded-full hover:bg-rose-700 cursor-pointer"
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            className="px-4 py-2 text-xs font-semibold text-body hover:text-ink cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="w-full py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-500/30 rounded-full hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        Delete channel
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
