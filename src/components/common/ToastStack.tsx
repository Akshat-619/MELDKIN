import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  message: string;
}

export type ToastItem = ToastMessage;

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] sm:bottom-4 right-3 sm:right-4 z-[90] flex flex-col gap-2 w-[min(360px,calc(100vw-24px))] pointer-events-none"
      aria-live="polite"
      aria-relevant="additions"
    >
      {toasts.map((toast) => {
        const isError = toast.tone === 'error';
        const isSuccess = toast.tone === 'success';
        const Icon = isError ? AlertCircle : isSuccess ? CheckCircle2 : Info;
        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl border shadow-lg text-xs leading-relaxed backdrop-blur-md transition-all ${
              isError
                ? 'bg-card border-rose-500/60 text-ink'
                : isSuccess
                  ? 'bg-card border-accent-line text-ink'
                  : 'bg-card border-line-strong text-ink'
            }`}
          >
            <Icon
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                isError ? 'text-rose-600' : isSuccess ? 'text-accent' : 'text-muted'
              }`}
            />
            <span className="flex-1 min-w-0 font-medium">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-0.5 text-muted hover:text-ink cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
