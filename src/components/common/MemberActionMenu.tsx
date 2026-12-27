import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Ban,
  Copy,
  Flag,
  MessageSquare,
  ShieldCheck,
  User,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { FollowUserSummary } from '../../lib/meldkinDb';
import type { DepartmentId, PersonProfile } from '../../types/ecosystem';
import { Avatar } from './Avatar';

export interface MemberMenuAnchor {
  personId: string;
  x: number;
  y: number;
}

interface MemberActionMenuProps {
  person: PersonProfile | null;
  anchor: MemberMenuAnchor | null;
  isBlocked: boolean;
  followingIds: Set<string>;
  followerIds: Set<string>;
  onClose: () => void;
  onToggleFollow: (target: FollowUserSummary, shouldFollow: boolean) => void;
  onViewProfile: (personId: string) => void;
  onStartMessage: (personId: string, department: DepartmentId) => void;
  onCopyHandle: (person: PersonProfile) => void;
  onReportUser: (personId: string) => void;
  onRequestBlockToggle: (personId: string) => void;
}

export const MemberActionMenu: React.FC<MemberActionMenuProps> = ({
  person,
  anchor,
  isBlocked,
  followingIds,
  followerIds,
  onClose,
  onToggleFollow,
  onViewProfile,
  onStartMessage,
  onCopyHandle,
  onReportUser,
  onRequestBlockToggle,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: -9999, top: -9999 });

  useLayoutEffect(() => {
    if (!anchor || !person) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const menuW = menuRef.current?.offsetWidth || 236;
    const menuH = menuRef.current?.offsetHeight || 300;
    const pad = 12;

    let left = anchor.x + 8;
    let top = anchor.y + 8;

    if (left + menuW > vw - pad) {
      left = Math.max(pad, anchor.x - menuW - 8);
    }
    if (left < pad) left = pad;

    if (top + menuH > vh - pad) {
      top = Math.max(pad, anchor.y - menuH - 8);
    }
    if (top < pad) top = pad;

    setCoords({ left, top });
  }, [anchor, person]);

  useEffect(() => {
    if (!person || !anchor) return;
    const firstBtn = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
    firstBtn?.focus();

    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (!menuRef.current) return;
      const items = Array.from(
        menuRef.current.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
      );
      if (items.length === 0) return;
      const idx = items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[(idx + 1) % items.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[(idx - 1 + items.length) % items.length]?.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0]?.focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1]?.focus();
      }
    };
    const onViewportChange = () => onClose();

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [person, anchor, onClose]);

  if (!person || !anchor) return null;

  const primaryDept: DepartmentId = person.departments[0] || 'social';
  const isFollowing = followingIds.has(person.id) || Boolean(person.isFollowing);
  const followsYou = followerIds.has(person.id) || Boolean(person.followsYou);
  const followLabel = isFollowing
    ? 'Following'
    : followsYou
      ? 'Follow back'
      : 'Follow';

  const followSummary: FollowUserSummary = {
    uid: person.id,
    name: person.name,
    handle: person.handle,
    initials: person.initials,
    avatarTone: person.avatarTone,
    avatarUrl: person.avatarUrl,
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Actions for ${person.name}`}
      style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
      className="fixed z-[80] w-60 rounded-2xl bg-card border border-line shadow-2xl overflow-hidden py-1.5"
    >
      {/* Compact User Identity Header */}
      <div className="px-3.5 py-2.5 border-b border-divider flex items-center gap-2.5">
        <Avatar
          name={person.name}
          initials={person.initials}
          src={person.avatarUrl}
          toneClass={person.avatarTone}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink truncate">{person.name}</p>
          <p className="text-[11px] text-muted truncate">
            {person.handle}
            {isBlocked
              ? ' · Blocked'
              : followsYou && isFollowing
                ? ' · Mutual'
                : followsYou
                  ? ' · Follows you'
                  : ''}
          </p>
        </div>
      </div>

      {/* Primary Actions */}
      <div className="py-1 px-1.5 space-y-0.5">
        {!isBlocked && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onToggleFollow(followSummary, !isFollowing);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-ink hover:bg-subtle focus-visible:bg-subtle focus:outline-none transition-colors cursor-pointer"
          >
            {isFollowing ? (
              <UserCheck className="w-4 h-4 text-accent shrink-0" />
            ) : (
              <UserPlus className="w-4 h-4 text-accent shrink-0" />
            )}
            <span>{followLabel}</span>
          </button>
        )}

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onViewProfile(person.id);
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-ink hover:bg-subtle focus-visible:bg-subtle focus:outline-none transition-colors cursor-pointer"
        >
          <User className="w-4 h-4 text-muted shrink-0" />
          <span>View profile</span>
        </button>

        {!isBlocked && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onStartMessage(person.id, primaryDept);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-ink hover:bg-subtle focus-visible:bg-subtle focus:outline-none transition-colors cursor-pointer"
          >
            <MessageSquare className="w-4 h-4 text-muted shrink-0" />
            <span>Message</span>
          </button>
        )}

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onCopyHandle(person);
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-ink hover:bg-subtle focus-visible:bg-subtle focus:outline-none transition-colors cursor-pointer"
        >
          <Copy className="w-4 h-4 text-muted shrink-0" />
          <span>Copy handle</span>
        </button>
      </div>

      {/* Safety Actions */}
      <div className="my-1 border-t border-divider" />
      <div className="py-1 px-1.5 space-y-0.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onReportUser(person.id);
          }}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-body hover:text-ink hover:bg-subtle focus-visible:bg-subtle focus:outline-none transition-colors cursor-pointer"
        >
          <Flag className="w-4 h-4 text-amber-500 shrink-0" />
          <span>Report user</span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onRequestBlockToggle(person.id);
          }}
          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-subtle focus-visible:bg-subtle focus:outline-none transition-colors cursor-pointer ${
            isBlocked ? 'text-ink' : 'text-rose-500'
          }`}
        >
          {isBlocked ? (
            <ShieldCheck className="w-4 h-4 text-accent shrink-0" />
          ) : (
            <Ban className="w-4 h-4 text-rose-500 shrink-0" />
          )}
          <span>{isBlocked ? 'Unblock user' : 'Block user'}</span>
        </button>
      </div>
    </div>
  );
};
