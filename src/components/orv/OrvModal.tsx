import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface OrvModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  variant?: 'cyan' | 'gold' | 'crimson';
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function OrvModal({
  open,
  onClose,
  title,
  subtitle,
  variant = 'cyan',
  maxWidthClass = 'max-w-3xl',
  children,
}: OrvModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  const variantBorder =
    variant === 'gold'
      ? 'orv-window-gold border-amber-400/50'
      : variant === 'crimson'
        ? 'orv-window-crimson border-rose-400/50'
        : 'border-orv-cyan/45';

  const titleColor =
    variant === 'gold'
      ? 'text-amber-300'
      : variant === 'crimson'
        ? 'text-rose-300'
        : 'text-orv-cyan';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050d]/85 p-0 backdrop-blur-sm sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`orv-window ${variantBorder} animate-orv-open relative flex h-[100dvh] w-full flex-col overflow-hidden rounded-none sm:h-auto sm:max-h-[90vh] sm:rounded-lg ${maxWidthClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header fixe */}
        <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between gap-3 border-b border-sky-400/20 bg-[#050d20]/95 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-orv-cyan shadow-[0_0_8px_#00d2ff]" />
              <h2
                className={`truncate font-display text-base font-bold uppercase tracking-[0.12em] sm:text-lg ${titleColor}`}
              >
                [ {title} ]
              </h2>
            </div>
            {subtitle && (
              <p className="mt-0.5 truncate font-mono text-xs text-slate-400">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-md border border-sky-400/30 bg-slate-900/75 text-slate-200 transition hover:border-orv-cyan hover:text-white"
            aria-label="Fermer la fenêtre"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Corps scrollable */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}
