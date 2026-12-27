import React, { useEffect } from 'react';
import { Ban, X } from 'lucide-react';
import type { PersonProfile } from '../../types/ecosystem';
import { Avatar } from './Avatar';

interface BlockUserModalProps {
  person: PersonProfile | null;
  onClose: () => void;
  onConfirmBlock: (personId: string) => void;
}

export const BlockUserModal: React.FC<BlockUserModalProps> = ({
  person,
  onClose,
  onConfirmBlock,
}) => {
  useEffect(() => {
    if (!person) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [person, onClose]);

  if (!person) return null;

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Block ${person.name}`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-card border border-line rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-divider flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Ban className="w-4 h-4 text-rose-500 shrink-0" />
            <h2 className="font-display font-semibold text-lg text-ink truncate">
              Block {person.name}?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close block dialog"
            className="p-1.5 rounded-md text-muted hover:text-ink hover:bg-subtle cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <Avatar
              name={person.name}
              initials={person.initials}
              src={person.avatarUrl}
              toneClass={person.avatarTone}
              size="md"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink truncate">{person.name}</p>
              <p className="text-xs text-muted truncate">{person.handle}</p>
            </div>
          </div>

          <ul className="space-y-2 text-xs text-body leading-relaxed list-disc pl-4">
            <li>They will be removed from your friends list.</li>
            <li>Their posts, study threads, and direct messages will be hidden from your view.</li>
            <li>You can unblock them anytime from your Profile or Settings.</li>
          </ul>
        </div>

        <div className="px-5 py-3.5 border-t border-divider bg-subtle/40 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-body border border-line rounded-lg hover:bg-subtle cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirmBlock(person.id);
              onClose();
            }}
            className="px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg cursor-pointer transition-colors"
          >
            Block user
          </button>
        </div>
      </div>
    </div>
  );
};
