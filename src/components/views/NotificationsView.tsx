import React, { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  Heart,
  MessageCircle,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { FollowUserSummary } from '../../lib/meldkinDb';
import type {
  AppRoute,
  NotificationItem,
  PersonProfile,
  SocialPost,
} from '../../types/ecosystem';
import { Avatar } from '../common/Avatar';
import { SafeImage } from '../common/SafeImage';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  freshlyReadIds?: Set<string>;
  people?: PersonProfile[];
  socialPosts?: SocialPost[];
  postMediaById?: Record<string, string[]>;
  followingIds?: Set<string>;
  followerIds?: Set<string>;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDeleteNotification?: (id: string) => void;
  onClearAll?: () => void;
  onRespondRequest: (id: string, decision: 'accepted' | 'declined') => void;
  onToggleFollow?: (target: FollowUserSummary, shouldFollow: boolean) => void;
  onOpenMemberProfile?: (personId: string) => void;
  onStartMessage?: (personId: string) => void;
  onOpenPost?: (postId: string) => void;
  onNavigate: (route: AppRoute) => void;
}

type ActivityFilter = 'all' | 'follows' | 'engagement' | 'messages' | 'requests';

type ActivityKind =
  | 'follow'
  | 'like'
  | 'comment'
  | 'message'
  | 'request'
  | 'community';

function classifyNotification(item: NotificationItem): ActivityKind {
  const titleLower = item.title.toLowerCase();
  if (item.category === 'request') return 'request';
  if (item.category === 'message') return 'message';
  if (titleLower.includes('follow')) return 'follow';
  if (titleLower.includes('liked')) return 'like';
  if (titleLower.includes('comment')) return 'comment';
  return 'community';
}

function formatCompactAgo(createdAtMs?: number, fallback?: string): string {
  if (!createdAtMs || createdAtMs <= 0) return fallback || 'now';
  const diffSec = Math.max(1, Math.floor((Date.now() - createdAtMs) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  const diffWk = Math.floor(diffDay / 7);
  return `${diffWk}w`;
}

function formatActivityCopy(item: NotificationItem, kind: ActivityKind): {
  actionText: string;
  previewText?: string;
} {
  const name = item.actorName || 'Someone';
  const rawTitle = item.title.trim();

  if (kind === 'follow') {
    if (rawTitle.toLowerCase().includes('back')) {
      return { actionText: 'followed you back.' };
    }
    return { actionText: 'started following you.' };
  }
  if (kind === 'like') {
    return {
      actionText: 'liked your post.',
      previewText: item.body && item.body !== 'Photo post' ? item.body : undefined,
    };
  }
  if (kind === 'comment') {
    return {
      actionText: 'commented:',
      previewText: item.body || undefined,
    };
  }
  if (kind === 'message') {
    return {
      actionText: 'sent you a message:',
      previewText: item.body || undefined,
    };
  }
  if (kind === 'request') {
    if (rawTitle.toLowerCase().startsWith(name.toLowerCase())) {
      const rest = rawTitle.slice(name.length).trim();
      return { actionText: rest ? `${rest}.` : 'sent you a request.' };
    }
    return { actionText: rawTitle };
  }

  if (rawTitle.toLowerCase().startsWith(name.toLowerCase())) {
    const rest = rawTitle.slice(name.length).trim();
    return { actionText: rest ? `${rest}.` : rawTitle, previewText: item.body || undefined };
  }
  return { actionText: rawTitle, previewText: item.body || undefined };
}

function getBucketLabel(
  item: NotificationItem,
  freshlyReadIds: Set<string>
): 'New' | 'Today' | 'Yesterday' | 'This week' | 'Earlier' {
  if (!item.read || freshlyReadIds.has(item.id)) return 'New';
  const ts = item.createdAtMs || 0;
  if (!ts) return 'Today';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;
  if (ts >= startOfToday) return 'Today';
  if (ts >= startOfYesterday) return 'Yesterday';
  if (ts >= startOfWeek) return 'This week';
  return 'Earlier';
}

function getCornerBadge(kind: ActivityKind) {
  if (kind === 'like') {
    return { icon: Heart, cls: 'bg-rose-500 text-white' };
  }
  if (kind === 'comment') {
    return { icon: MessageCircle, cls: 'bg-sky-500 text-white' };
  }
  if (kind === 'follow') {
    return { icon: UserPlus, cls: 'bg-brand text-brand-fg' };
  }
  if (kind === 'message') {
    return { icon: Send, cls: 'bg-emerald-500 text-white' };
  }
  return { icon: Users, cls: 'bg-slate-700 text-white' };
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  freshlyReadIds = new Set(),
  people = [],
  socialPosts = [],
  postMediaById = {},
  followingIds = new Set(),
  followerIds = new Set(),
  onMarkRead,
  onMarkAllRead,
  onDeleteNotification,
  onClearAll,
  onRespondRequest,
  onToggleFollow,
  onOpenMemberProfile,
  onStartMessage,
  onOpenPost,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const peopleById = useMemo(() => {
    const map = new Map<string, PersonProfile>();
    people.forEach((p) => map.set(p.id, p));
    return map;
  }, [people]);

  const counts = useMemo(() => {
    const c = { all: notifications.length, follows: 0, engagement: 0, messages: 0, requests: 0 };
    notifications.forEach((n) => {
      const k = classifyNotification(n);
      if (k === 'follow') c.follows += 1;
      if (k === 'like' || k === 'comment') c.engagement += 1;
      if (k === 'message') c.messages += 1;
      if (k === 'request') c.requests += 1;
    });
    return c;
  }, [notifications]);

  const filtered = useMemo(() => {
    if (filter === 'all') return notifications;
    return notifications.filter((n) => {
      const k = classifyNotification(n);
      if (filter === 'follows') return k === 'follow';
      if (filter === 'engagement') return k === 'like' || k === 'comment';
      if (filter === 'messages') return k === 'message';
      if (filter === 'requests') return k === 'request';
      return true;
    });
  }, [notifications, filter]);

  const groupedSections = useMemo(() => {
    const order: Array<'New' | 'Today' | 'Yesterday' | 'This week' | 'Earlier'> = [
      'New',
      'Today',
      'Yesterday',
      'This week',
      'Earlier',
    ];
    const buckets: Record<string, NotificationItem[]> = {};
    filtered.forEach((item) => {
      const label = getBucketLabel(item, freshlyReadIds);
      if (!buckets[label]) buckets[label] = [];
      buckets[label].push(item);
    });
    return order
      .filter((label) => buckets[label] && buckets[label].length > 0)
      .map((label) => ({ label, items: buckets[label] }));
  }, [filtered, freshlyReadIds]);

  const findPostForItem = (item: NotificationItem): SocialPost | undefined => {
    const snippet = (item.body || '').trim().toLowerCase();
    if (!snippet) return socialPosts[0];
    return socialPosts.find(
      (p) =>
        p.content.toLowerCase().includes(snippet.slice(0, 28)) ||
        (snippet === 'photo post' &&
          Boolean(p.image || (postMediaById[p.id] && postMediaById[p.id].length > 0)))
    );
  };

  const handleRowOpen = (item: NotificationItem, kind: ActivityKind) => {
    if (!item.read) onMarkRead(item.id);
    if (kind === 'follow' && item.actorId && onOpenMemberProfile) {
      onOpenMemberProfile(item.actorId);
      return;
    }
    if (kind === 'message' && item.actorId && onStartMessage) {
      onStartMessage(item.actorId);
      return;
    }
    if ((kind === 'like' || kind === 'comment') && onOpenPost) {
      const match = findPostForItem(item);
      if (match) {
        onOpenPost(match.id);
        return;
      }
    }
    onNavigate(item.targetRoute);
  };

  const tabs: ReadonlyArray<[ActivityFilter, string, number]> = [
    ['all', 'All', counts.all],
    ['follows', 'Follows', counts.follows],
    ['engagement', 'Likes & comments', counts.engagement],
    ['messages', 'Messages', counts.messages],
    ['requests', 'Requests', counts.requests],
  ];

  return (
    <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
      {/* Header */}
      <header className="flex items-end justify-between gap-4 pb-3 border-b border-line">
        <div>
          <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-[-0.025em] text-ink leading-tight">
            Notifications
          </h1>
          <p className="text-xs sm:text-sm text-muted mt-0.5">
            Activity, follows, likes, comments, and replies.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="text-xs font-semibold text-accent hover:underline cursor-pointer whitespace-nowrap"
            >
              Mark read
            </button>
          )}
          {onClearAll && notifications.length > 0 && (
            confirmClear ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2 py-1 rounded-lg border border-line text-[11px] font-medium text-muted hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clear all</span>
              </button>
            )
          )}
        </div>
      </header>

      {/* Clean Underlined Filter Tabs */}
      <nav
        aria-label="Filter notifications"
        className="flex items-center gap-5 overflow-x-auto thin-scroll border-b border-line"
      >
        {tabs.map(([id, label, count]) => {
          const active = filter === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`relative pb-2.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 ${
                active
                  ? 'text-ink border-ink'
                  : 'text-muted hover:text-ink border-transparent'
              }`}
            >
              <span>{label}</span>
              {count > 0 && id !== 'all' && (
                <span className="ml-1.5 text-[11px] font-mono text-muted tabular-nums">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Grouped Instagram-style Activity Feed */}
      {groupedSections.length === 0 ? (
        <div className="py-16 text-center space-y-2.5">
          <div className="w-12 h-12 mx-auto rounded-full border border-line bg-subtle flex items-center justify-center text-muted">
            <Bell className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-ink">
            No activity here yet
          </p>
          <p className="text-xs text-muted max-w-xs mx-auto leading-relaxed">
            When someone follows you, likes or comments on your posts, or sends a message, it shows up here right away.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedSections.map((section) => (
            <section key={section.label} className="space-y-1">
              <h2 className="text-xs font-bold text-ink tracking-tight px-1 pb-1.5">
                {section.label}
              </h2>

              <div className="divide-y divide-divider/60">
                {section.items.map((item) => {
                  const kind = classifyNotification(item);
                  const { actionText, previewText } = formatActivityCopy(item, kind);
                  const timeShort = formatCompactAgo(item.createdAtMs, item.timestamp);
                  const isFresh = !item.read || freshlyReadIds.has(item.id);
                  const actor = item.actorId ? peopleById.get(item.actorId) : undefined;
                  const avatarSrc = item.actorAvatar || actor?.avatarUrl;
                  const corner = getCornerBadge(kind);
                  const CornerIcon = corner.icon;

                  const isFollowingActor = Boolean(item.actorId && followingIds.has(item.actorId));
                  const actorFollowsYou = Boolean(
                    item.actorId && (followerIds.has(item.actorId) || kind === 'follow')
                  );
                  const matchedPost =
                    kind === 'like' || kind === 'comment' ? findPostForItem(item) : undefined;
                  const postThumb = matchedPost
                    ? (postMediaById[matchedPost.id]?.[0] || matchedPost.image)
                    : undefined;

                  return (
                    <article
                      key={item.id}
                      className="group flex items-center gap-3 py-3 px-1.5 -mx-1.5 rounded-xl hover:bg-surface-hover transition-colors"
                    >
                      {/* Avatar with tiny Instagram activity corner badge */}
                      <button
                        type="button"
                        onClick={() => {
                          if (item.actorId && onOpenMemberProfile) {
                            if (!item.read) onMarkRead(item.id);
                            onOpenMemberProfile(item.actorId);
                          } else {
                            handleRowOpen(item, kind);
                          }
                        }}
                        className="relative shrink-0 cursor-pointer"
                        aria-label={`View ${item.actorName}`}
                      >
                        <Avatar
                          name={item.actorName}
                          initials={item.actorInitials}
                          src={avatarSrc}
                          toneClass={item.actorTone}
                          size="md"
                        />
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full ring-2 ring-canvas flex items-center justify-center ${corner.cls}`}
                        >
                          <CornerIcon className="w-2.5 h-2.5" strokeWidth={2.5} />
                        </span>
                      </button>

                      {/* Main Instagram Activity Sentence */}
                      <button
                        type="button"
                        onClick={() => handleRowOpen(item, kind)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="text-[13px] leading-snug text-body">
                          <span className="font-semibold text-ink">{item.actorName}</span>{' '}
                          <span>{actionText}</span>
                          {previewText && (
                            <span className="text-muted"> {previewText}</span>
                          )}{' '}
                          <span className="text-xs text-muted tabular-nums whitespace-nowrap">
                            {timeShort}
                          </span>
                        </p>
                      </button>

                      {/* Right Action Slot */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {kind === 'follow' && item.actorId && onToggleFollow && (
                          <button
                            type="button"
                            onClick={() =>
                              onToggleFollow(
                                {
                                  uid: item.actorId!,
                                  name: actor?.name || item.actorName,
                                  handle:
                                    actor?.handle ||
                                    `@${item.actorName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'member'}`,
                                  initials: actor?.initials || item.actorInitials,
                                  avatarTone:
                                    actor?.avatarTone || item.actorTone || 'bg-slate-800 text-white',
                                  avatarUrl: avatarSrc,
                                },
                                !isFollowingActor
                              )
                            }
                            className={`h-8 px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              isFollowingActor
                                ? 'border border-line bg-card text-ink hover:bg-subtle'
                                : 'bg-brand text-brand-fg hover:bg-brand-hover'
                            }`}
                          >
                            {isFollowingActor
                              ? 'Following'
                              : actorFollowsYou
                                ? 'Follow back'
                                : 'Follow'}
                          </button>
                        )}

                        {kind === 'request' && item.actionStatus === 'pending' && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onRespondRequest(item.id, 'accepted')}
                              className="h-8 px-3 rounded-lg bg-brand text-brand-fg hover:bg-brand-hover text-xs font-semibold cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => onRespondRequest(item.id, 'declined')}
                              className="h-8 px-3 rounded-lg border border-line bg-card text-body hover:bg-subtle text-xs font-semibold cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        )}

                        {kind === 'request' && item.actionStatus === 'accepted' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                            <Check className="w-3.5 h-3.5" />
                            Confirmed
                          </span>
                        )}

                        {kind === 'request' && item.actionStatus === 'declined' && (
                          <span className="text-[11px] text-muted">Deleted</span>
                        )}

                        {kind === 'message' && item.actorId && onStartMessage && (
                          <button
                            type="button"
                            onClick={() => {
                              if (!item.read) onMarkRead(item.id);
                              onStartMessage(item.actorId!);
                            }}
                            className="h-8 px-3 rounded-lg border border-line bg-card text-ink hover:bg-subtle text-xs font-semibold cursor-pointer"
                          >
                            Reply
                          </button>
                        )}

                        {(kind === 'like' || kind === 'comment') && postThumb && (
                          <button
                            type="button"
                            onClick={() => handleRowOpen(item, kind)}
                            aria-label="Open post"
                            className="w-10 h-10 rounded-lg overflow-hidden border border-line bg-subtle shrink-0 cursor-pointer"
                          >
                            <SafeImage
                              src={postThumb}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          </button>
                        )}

                        {isFresh && (
                          <span
                            aria-label="New"
                            className="w-2 h-2 rounded-full bg-brand shrink-0"
                          />
                        )}

                        {onDeleteNotification && (
                          <button
                            type="button"
                            onClick={() => onDeleteNotification(item.id)}
                            aria-label="Remove notification"
                            title="Remove"
                            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
