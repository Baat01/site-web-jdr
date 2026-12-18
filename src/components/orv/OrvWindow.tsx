import React from 'react';

type OrvVariant = 'cyan' | 'gold' | 'crimson';

interface OrvWindowProps {
  title?: string;
  subtitle?: string;
  variant?: OrvVariant;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

const VARIANT_CLASSES: Record<
  OrvVariant,
  { frame: string; corner: string; title: string; dot: string }
> = {
  cyan: {
    frame: 'orv-window',
    corner: 'border-orv-cyan',
    title: 'text-orv-cyan',
    dot: 'bg-orv-cyan shadow-[0_0_8px_#00d2ff]',
  },
  gold: {
    frame: 'orv-window orv-window-gold',
    corner: 'border-amber-400',
    title: 'text-amber-300',
    dot: 'bg-amber-400 shadow-[0_0_8px_#fbbf24]',
  },
  crimson: {
    frame: 'orv-window orv-window-crimson',
    corner: 'border-rose-400',
    title: 'text-rose-300',
    dot: 'bg-rose-400 shadow-[0_0_8px_#f43f5e]',
  },
};

export function OrvWindow({
  title,
  subtitle,
  variant = 'cyan',
  headerRight,
  children,
  className = '',
  bodyClassName = '',
}: OrvWindowProps) {
  const theme = VARIANT_CLASSES[variant];

  return (
    <div className={`${theme.frame} animate-orv-open rounded-lg ${className}`}>
      {/* Coins géométriques ORV */}
      <span
        className={`pointer-events-none absolute -left-[1px] -top-[1px] h-3 w-3 rounded-tl border-l-2 border-t-2 ${theme.corner}`}
      />
      <span
        className={`pointer-events-none absolute -right-[1px] -top-[1px] h-3 w-3 rounded-tr border-r-2 border-t-2 ${theme.corner}`}
      />
      <span
        className={`pointer-events-none absolute -bottom-[1px] -left-[1px] h-3 w-3 rounded-bl border-b-2 border-l-2 ${theme.corner}`}
      />
      <span
        className={`pointer-events-none absolute -bottom-[1px] -right-[1px] h-3 w-3 rounded-br border-b-2 border-r-2 ${theme.corner}`}
      />

      {title && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-400/20 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <span className={`h-2 w-2 rounded-full ${theme.dot}`} />
            <span className={`font-display text-sm font-bold uppercase tracking-[0.14em] ${theme.title}`}>
              [ {title} ]
            </span>
            {subtitle && (
              <span className="font-mono text-xs text-slate-400">
                // {subtitle}
              </span>
            )}
          </div>
          {headerRight && <div className="flex items-center gap-2">{headerRight}</div>}
        </div>
      )}

      <div className={`p-4 sm:p-5 ${bodyClassName}`}>{children}</div>
    </div>
  );
}
