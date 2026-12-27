import React, { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { Search, UserCheck, UserPlus, X } from 'lucide-react';
import { db } from '../../lib/firebase';
import type { FollowUserSummary } from '../../lib/meldkinDb';
import { Avatar } from '../common/Avatar';

export type FollowListKind = 'followers' | 'following';

interface FollowListModalProps {
  open: boolean;
  targetUid: string | null;
  targetName: string;
  initialTab: FollowListKind;
  selfUid: string | null;
  followingIds: Set<string>;
  followerIds: Set<string>;
  onClose: () => void;
  onToggleFollow: (target: FollowUserSummary, shouldFollow: boolean) => void;
  onSelectProfile: (uid: string) => void;
}

interface FollowRow extends FollowUserSummary {
  createdAtMs: number;
}

export const FollowListModal: React.FC<FollowListModalProps> = ({
  open,
  targetUid,
  targetName,
  initialTab,
  selfUid,
  followingIds,
  followerIds,
  onClose,
  onToggleFollow,
  onSelectProfile,
}) => {
  const [tab, setTab] = useState<FollowListKind>(initialTab);
  const [rows, setRows] = useState<FollowRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setSearch('');
    }
  }, [open, initialTab, targetUid]);

  useEffect(() => {
    if (!open || !targetUid) return;
    setLoading(true);
    const ref = query(
      collection(db, 'publicProfiles', targetUid, tab),
      limit(150)
    );
    const unsub = onSnapshot(
      ref,
      (snap) => {
        const list: FollowRow[] = [];
        snap.forEach((d) => {
          const data = d.data();
          const createdMs =
            data.createdAt && typeof data.createdAt.toMillis === 'function'
              ? data.createdAt.toMillis()
              : 0;
          list.push({
            uid: String(data.uid || d.id),
            name: String(data.name || 'Member'),
            handle: String(data.handle || '@member'),
            initials: String(data.initials || 'MK'),
            avatarTone: String(data.avatarTone || 'bg-slate-800 text-white'),
            avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
            createdAtMs: createdMs,
          });
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setRows(list);
        setLoading(false);
      },
      () => {
        setRows([]);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [open, targetUid, tab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.handle.toLowerCase().includes(q)
    );
  }, [rows, search]);

  if (!open || !targetUid) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`${targetName} ${tab}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-card border border-line rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-divider flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted truncate">
              {targetName}
            </p>
            <div className="flex items-center gap-4 mt-1.5">
              {(['followers', 'following'] as FollowListKind[]).map((kind) => {
                const active = tab === kind;
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setTab(kind)}
                    className={`relative pb-1.5 text-sm font-semibold capitalize transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      active ? 'text-ink' : 'text-muted hover:text-body'
                    }`}
                  >
                    <span>{kind}</span>
                    {active && !loading && (
                      <span className="font-mono text-[11px] tabular-nums text-muted">
                        {rows.length}
                      </span>
                    )}
                    {active && (
                      <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-accent" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close list"
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search */}
        <div className="px-5 py-3 border-b border-divider bg-subtle/30">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${tab}...`}
              className="w-full h-9 pl-9 pr-3 text-xs bg-card border border-line rounded-lg text-ink placeholder:text-muted focus:border-line-strong focus:outline-none"
            />
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto thin-scroll divide-y divide-divider">
          {loading ? (
            <div className="py-12 text-center text-xs text-muted">
              Loading {tab}...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-1">
              <p className="text-sm font-medium text-ink">
                {search.trim()
                  ? 'No matching members'
                  : tab === 'followers'
                    ? 'No followers yet'
                    : 'Not following anyone yet'}
              </p>
              <p className="text-xs text-muted">
                {search.trim()
                  ? 'Try a different name or handle.'
                  : tab === 'followers'
                    ? 'When members follow this profile, they will show up here live.'
                    : 'Follow people across Lounge, Study, Social, and Work to build this list.'}
              </p>
            </div>
          ) : (
            filtered.map((row) => {
              const isSelf = selfUid === row.uid;
              const isFollowing = followingIds.has(row.uid);
              const followsYou = followerIds.has(row.uid);
              const label = isFollowing
                ? 'Following'
                : followsYou
                  ? 'Follow back'
                  : 'Follow';
              return (
                <div
                  key={row.uid}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-subtle/40 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      if (!isSelf) onSelectProfile(row.uid);
                    }}
                    className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                  >
                    <Avatar
                      name={row.name}
                      initials={row.initials}
                      src={row.avatarUrl}
                      toneClass={row.avatarTone}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate flex items-center gap-1.5">
                        <span className="truncate">{row.name}</span>
                        {isSelf && (
                          <span className="font-mono text-[10px] uppercase tracking-wider text-muted shrink-0">
                            You
                          </span>
                        )}
                      </p>
                      <p className="font-mono text-[11px] text-muted truncate">
                        {row.handle}
                        {!isSelf && followsYou && (
                          <span className="text-accent font-sans font-medium">
                            {isFollowing ? ' · Mutual' : ' · Follows you'}
                          </span>
                        )}
                      </p>
                    </div>
                  </button>

                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => onToggleFollow(row, !isFollowing)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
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
                      <span>{label}</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
