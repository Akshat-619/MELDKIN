import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Copy,
  Flag,
  Heart,
  MapPin,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Play,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { DEPARTMENTS } from '../../data/seedData';
import type { FollowUserSummary } from '../../lib/meldkinDb';
import type { DepartmentId, PersonProfile, SocialPost } from '../../types/ecosystem';
import { Avatar } from './Avatar';
import { DEPARTMENT_ICONS } from '../layout/AppShell';
import { FollowListModal, type FollowListKind } from '../profile/FollowListModal';

interface MemberProfileModalProps {
  person: PersonProfile | null;
  selfUid: string | null;
  followingIds: Set<string>;
  followerIds: Set<string>;
  posts: SocialPost[];
  postMediaById?: Record<string, string[]>;
  isBlocked?: boolean;
  onClose: () => void;
  onToggleFollow: (target: FollowUserSummary, shouldFollow: boolean) => void;
  onStartMessage: (personId: string, department: DepartmentId) => void;
  onSelectProfile?: (personId: string) => void;
  onOpenPost?: (postId: string) => void;
  onCopyHandle?: (person: PersonProfile) => void;
  onReportUser?: (personId: string) => void;
  onRequestBlockToggle?: (personId: string) => void;
}

const WORLD_COVER_STYLES: Record<DepartmentId, string> = {
  chilling: 'from-emerald-500/25 via-teal-400/10 to-transparent',
  educational: 'from-amber-500/25 via-orange-400/10 to-transparent',
  social: 'from-sky-500/25 via-indigo-400/10 to-transparent',
  professional: 'from-slate-500/30 via-zinc-400/10 to-transparent',
};

export const MemberProfileModal: React.FC<MemberProfileModalProps> = ({
  person,
  selfUid,
  followingIds,
  followerIds,
  posts,
  postMediaById = {},
  isBlocked = false,
  onClose,
  onToggleFollow,
  onStartMessage,
  onSelectProfile,
  onOpenPost,
  onCopyHandle,
  onReportUser,
  onRequestBlockToggle,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const [tab, setTab] = useState<'about' | 'posts'>('about');
  const [followListState, setFollowListState] = useState<{
    open: boolean;
    tab: FollowListKind;
  }>({ open: false, tab: 'followers' });
  const moreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMoreOpen(false);
    setTab('about');
    setFollowListState({ open: false, tab: 'followers' });
  }, [person?.id]);

  useEffect(() => {
    if (!person) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (followListState.open) setFollowListState((p) => ({ ...p, open: false }));
        else if (moreOpen) setMoreOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [person, onClose, moreOpen, followListState.open]);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [moreOpen]);

  const memberPosts = useMemo(
    () => (person ? posts.filter((p) => p.authorId === person.id) : []),
    [person, posts]
  );

  if (!person) return null;

  const primaryDept: DepartmentId = person.departments[0] || 'social';
  const isFollowing = followingIds.has(person.id) || Boolean(person.isFollowing);
  const followsYou = followerIds.has(person.id) || Boolean(person.followsYou);
  const followLabel = isFollowing
    ? 'Following'
    : followsYou
      ? 'Follow back'
      : 'Follow';
  const followersCount = person.followersCount ?? 0;
  const followingCount = person.followingCount ?? 0;

  const followSummary: FollowUserSummary = {
    uid: person.id,
    name: person.name,
    handle: person.handle,
    initials: person.initials,
    avatarTone: person.avatarTone,
    avatarUrl: person.avatarUrl,
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label={`${person.name} profile`}
        onClick={onClose}
      >
        <div
          className="w-full max-w-lg bg-card border border-line rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* World-Tinted Banner Header */}
          <div
            className={`relative h-20 bg-gradient-to-br ${WORLD_COVER_STYLES[primaryDept]} border-b border-divider/60 shrink-0`}
          >
            <div className="absolute top-3 right-3 flex items-center gap-1">
              {(onCopyHandle || onReportUser || onRequestBlockToggle) && (
                <div ref={moreRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setMoreOpen((prev) => !prev)}
                    aria-label="More actions"
                    aria-expanded={moreOpen}
                    className="p-1.5 rounded-full bg-card/80 backdrop-blur-xs text-muted hover:text-ink border border-line/60 cursor-pointer"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                  {moreOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-1.5 w-48 rounded-xl bg-card border border-line shadow-xl py-1 px-1 z-30"
                    >
                      {onCopyHandle && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMoreOpen(false);
                            onCopyHandle(person);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-ink hover:bg-subtle cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5 text-muted" />
                          <span>Copy handle</span>
                        </button>
                      )}
                      {onReportUser && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMoreOpen(false);
                            onClose();
                            onReportUser(person.id);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-body hover:text-ink hover:bg-subtle cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5 text-amber-500" />
                          <span>Report user</span>
                        </button>
                      )}
                      {onRequestBlockToggle && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMoreOpen(false);
                            onClose();
                            onRequestBlockToggle(person.id);
                          }}
                          className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-subtle cursor-pointer ${
                            isBlocked ? 'text-ink' : 'text-rose-500'
                          }`}
                        >
                          {isBlocked ? (
                            <ShieldCheck className="w-3.5 h-3.5 text-accent" />
                          ) : (
                            <Ban className="w-3.5 h-3.5 text-rose-500" />
                          )}
                          <span>{isBlocked ? 'Unblock user' : 'Block user'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close profile"
                className="p-1.5 rounded-full bg-card/80 backdrop-blur-xs text-muted hover:text-ink border border-line/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="overflow-y-auto thin-scroll flex-1">
            <div className="px-5 sm:px-6 pb-5">
              {/* Avatar + Stats */}
              <div className="flex items-end justify-between gap-4 -mt-9 mb-3.5">
                <div className="ring-4 ring-card rounded-full shadow-md bg-card">
                  <Avatar
                    name={person.name}
                    initials={person.initials}
                    src={person.avatarUrl}
                    toneClass={person.avatarTone}
                    size="xl"
                  />
                </div>

                <div className="flex items-center gap-4 pb-1">
                  <button
                    type="button"
                    onClick={() =>
                      setFollowListState({ open: true, tab: 'followers' })
                    }
                    className="group text-center cursor-pointer"
                  >
                    <p className="font-mono font-semibold text-base tabular-nums text-ink group-hover:text-accent leading-none">
                      {followersCount}
                    </p>
                    <p className="text-[10px] text-muted mt-1">
                      {followersCount === 1 ? 'Follower' : 'Followers'}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFollowListState({ open: true, tab: 'following' })
                    }
                    className="group text-center cursor-pointer"
                  >
                    <p className="font-mono font-semibold text-base tabular-nums text-ink group-hover:text-accent leading-none">
                      {followingCount}
                    </p>
                    <p className="text-[10px] text-muted mt-1">Following</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('posts')}
                    className="group text-center cursor-pointer"
                  >
                    <p className="font-mono font-semibold text-base tabular-nums text-ink group-hover:text-accent leading-none">
                      {memberPosts.length}
                    </p>
                    <p className="text-[10px] text-muted mt-1">
                      {memberPosts.length === 1 ? 'Post' : 'Posts'}
                    </p>
                  </button>
                </div>
              </div>

              {/* Name, Handle & Location */}
              <div className="space-y-1">
                <h2 className="font-display font-semibold text-xl text-ink leading-tight">
                  {person.name}
                </h2>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                  <span className="font-mono text-body">{person.handle}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    {person.location}
                  </span>
                  {isBlocked && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-rose-500 font-medium">Blocked</span>
                    </>
                  )}
                  {!isBlocked && followsYou && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-accent font-medium">
                        {isFollowing ? 'Mutual' : 'Follows you'}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Bio */}
              <p className="text-sm text-body leading-relaxed mt-3">
                {person.bio || person.headline || 'MELDKIN community member.'}
              </p>

              {/* Primary Action Row */}
              <div className="flex items-center gap-2 mt-4">
                {isBlocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequestBlockToggle?.(person.id);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold border border-line-strong bg-card text-ink rounded-full hover:bg-subtle transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-accent" />
                    <span>Unblock user</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onToggleFollow(followSummary, !isFollowing)}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                        isFollowing
                          ? 'bg-subtle text-ink border border-line-strong hover:bg-card'
                          : 'bg-brand text-brand-fg hover:bg-brand-hover'
                      }`}
                    >
                      {isFollowing ? (
                        <UserCheck className="w-3.5 h-3.5" />
                      ) : (
                        <UserPlus className="w-3.5 h-3.5" />
                      )}
                      <span>{followLabel}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onStartMessage(person.id, primaryDept);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold border border-line-strong bg-card text-ink rounded-full hover:bg-subtle transition-colors cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Message</span>
                    </button>
                  </>
                )}
              </div>

              {/* Tabs: About · Posts */}
              <div className="flex items-center gap-5 border-b border-divider mt-5 mb-4">
                {(
                  [
                    { id: 'about', label: 'About' },
                    { id: 'posts', label: `Posts (${memberPosts.length})` },
                  ] as const
                ).map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`relative pb-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                        active ? 'text-ink' : 'text-muted hover:text-body'
                      }`}
                    >
                      {item.label}
                      {active && (
                        <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-accent" />
                      )}
                    </button>
                  );
                })}
              </div>

              {tab === 'about' ? (
                <div className="space-y-4 text-sm">
                  {(person.professionalTitle || person.company) && (
                    <div className="space-y-1">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                        Role
                      </p>
                      <p className="text-ink font-medium text-xs">
                        {person.professionalTitle || 'Community Member'}
                        {person.company ? ` · ${person.company}` : ''}
                      </p>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                      Active worlds
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(person.departments.length > 0
                        ? person.departments
                        : (['social'] as DepartmentId[])
                      ).map((d) => {
                        const Icon = DEPARTMENT_ICONS[d];
                        return (
                          <span
                            key={d}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-subtle border border-line/70 text-ink"
                          >
                            <Icon className="w-3 h-3 text-accent" />
                            {DEPARTMENTS[d].name}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-divider/60">
                    <div className="space-y-1.5">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                        Interests
                      </p>
                      {person.socialInterests &&
                      person.socialInterests.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {person.socialInterests.map((item) => (
                            <span
                              key={item}
                              className="px-2 py-0.5 rounded-full text-[11px] bg-subtle text-body"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-muted">Not added yet</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                        Skills
                      </p>
                      {person.skills && person.skills.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {person.skills.map((skill) => (
                            <span
                              key={skill}
                              className="px-2 py-0.5 rounded-full text-[11px] bg-accent/10 text-accent"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-muted">Not added yet</p>
                      )}
                    </div>
                  </div>
                </div>
              ) : memberPosts.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <Sparkles className="w-5 h-5 text-muted mx-auto" />
                  <p className="text-xs font-medium text-ink">No posts yet</p>
                  <p className="text-[11px] text-muted">
                    When {person.name} posts in Social, it will appear here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  {memberPosts.map((post) => {
                    const thumb =
                      post.image ||
                      (postMediaById[post.id] && postMediaById[post.id][0]) ||
                      '';
                    const hasVideo =
                      post.mediaType === 'video' && Boolean(post.videoUrl);
                    return (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPost?.(post.id);
                        }}
                        className="group text-left bg-subtle/50 border border-line rounded-xl overflow-hidden hover:border-line-strong transition-all cursor-pointer flex flex-col"
                      >
                        {thumb ? (
                          <div className="relative aspect-[4/3] w-full overflow-hidden bg-subtle">
                            <img
                              src={thumb}
                              alt={post.imageCaption || post.topic}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                            />
                          </div>
                        ) : hasVideo ? (
                          <div className="aspect-[4/3] w-full bg-zinc-900 flex items-center justify-center text-white">
                            <Play className="w-5 h-5" fill="currentColor" />
                          </div>
                        ) : (
                          <div className="p-3 flex-1">
                            <p className="text-xs text-ink leading-relaxed line-clamp-3">
                              {post.content}
                            </p>
                          </div>
                        )}
                        <div className="px-2.5 py-2 flex items-center justify-between text-[10px] font-mono text-muted border-t border-divider/60 mt-auto">
                          <span className="truncate">{post.time}</span>
                          <span className="inline-flex items-center gap-2 shrink-0">
                            <span className="inline-flex items-center gap-0.5">
                              <Heart className="w-2.5 h-2.5" />
                              {post.likes}
                            </span>
                            <span className="inline-flex items-center gap-0.5">
                              <MessageCircle className="w-2.5 h-2.5" />
                              {post.commentCount ?? post.comments.length}
                            </span>
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <FollowListModal
        open={followListState.open}
        targetUid={person.id}
        targetName={person.name}
        initialTab={followListState.tab}
        selfUid={selfUid}
        followingIds={followingIds}
        followerIds={followerIds}
        onClose={() => setFollowListState((prev) => ({ ...prev, open: false }))}
        onToggleFollow={onToggleFollow}
        onSelectProfile={(targetId) => {
          setFollowListState((prev) => ({ ...prev, open: false }));
          onSelectProfile?.(targetId);
        }}
      />
    </>
  );
};
