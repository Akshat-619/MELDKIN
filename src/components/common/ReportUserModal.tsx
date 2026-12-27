import React, { useEffect, useState } from 'react';
import { Flag, X } from 'lucide-react';
import type { PersonProfile, ReportReason } from '../../types/ecosystem';
import { Avatar } from './Avatar';

const REPORT_REASONS: { value: ReportReason; note: string }[] = [
  { value: 'Harassment', note: 'Bullying, hate speech, or repeated unwanted contact' },
  { value: 'Spam', note: 'Unwanted promotions, links, or repetitive messages' },
  { value: 'Impersonation', note: 'Pretending to be someone else or a fake profile' },
  { value: 'Inappropriate content', note: 'Graphic, offensive, or unsafe posts or chat' },
  { value: 'Scam or fraud', note: 'Misleading requests for money, info, or accounts' },
  { value: 'Other', note: 'Something else that violates community safety' },
];

interface ReportUserModalProps {
  person: PersonProfile | null;
  alreadyBlocked: boolean;
  onClose: () => void;
  onSubmit: (personId: string, reason: ReportReason, details: string, alsoBlock: boolean) => void;
}

export const ReportUserModal: React.FC<ReportUserModalProps> = ({
  person,
  alreadyBlocked,
  onClose,
  onSubmit,
}) => {
  const [reason, setReason] = useState<ReportReason>('Harassment');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);

  useEffect(() => {
    if (!person) return;
    setReason('Harassment');
    setDetails('');
    setAlsoBlock(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [person, onClose]);

  if (!person) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(person.id, reason, details.trim(), !alreadyBlocked && alsoBlock);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Report ${person.name}`}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-card border border-line rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="px-5 py-4 border-b border-divider flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Flag className="w-4 h-4 text-amber-500 shrink-0" />
            <h2 className="font-display font-semibold text-lg text-ink truncate">
              Report {person.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="p-1.5 rounded-md text-muted hover:text-ink hover:bg-subtle cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto thin-scroll">
          <div className="flex items-center gap-3 pb-3 border-b border-divider">
            <Avatar
              name={person.name}
              initials={person.initials}
              src={person.avatarUrl}
              toneClass={person.avatarTone}
              size="sm"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink truncate">{person.name}</p>
              <p className="text-xs text-muted truncate">{person.handle}</p>
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-muted mb-1">
              What are you reporting?
            </legend>
            {REPORT_REASONS.map((item) => {
              const selected = reason === item.value;
              return (
                <label
                  key={item.value}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition-colors cursor-pointer ${
                    selected
                      ? 'border-accent/60 bg-accent-soft/60'
                      : 'border-line hover:bg-subtle/60'
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    checked={selected}
                    onChange={() => setReason(item.value)}
                    className="mt-0.5 accent-brand cursor-pointer"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-ink">{item.value}</span>
                    <span className="block text-[11px] text-muted">{item.note}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="report-details" className="text-xs font-semibold text-muted">
                Extra details (optional)
              </label>
              {details.length >= 450 && (
                <span className="text-[11px] font-mono text-muted tabular-nums">
                  {details.length}/600
                </span>
              )}
            </div>
            <textarea
              id="report-details"
              rows={3}
              maxLength={600}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share context so moderators can review faster..."
              className="w-full rounded-xl bg-input border border-line px-3 py-2 text-xs text-ink placeholder:text-muted focus:outline-none focus:border-line-strong resize-none"
            />
          </div>

          {!alreadyBlocked && (
            <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
                className="accent-brand cursor-pointer"
              />
              <span className="text-xs text-body">
                Also block {person.name} and hide their posts and messages
              </span>
            </label>
          )}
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
            type="submit"
            className="px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg cursor-pointer transition-colors"
          >
            Submit report
          </button>
        </div>
      </form>
    </div>
  );
};
