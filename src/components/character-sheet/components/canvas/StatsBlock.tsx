import type { CSSProperties } from 'react';
import {
  buildBenDayDotBackground,
  getComicPalette,
} from '../../themes/comicPalettes';
import {
  buildBevelClipPaths,
  getSystemPalette,
} from '../../themes/systemPalettes';
import type {
  LayoutDensity,
  OrphanAlign,
  RuneAccent,
  StatItem,
  ThemeVersion,
} from '../../types';
import { useCanvasInteraction } from './CanvasInteractionContext';

export interface StatsBlockProps {
  title: string;
  stats: StatItem[];
  density: LayoutDensity;
  columns?: 1 | 2 | 'auto';
  align?: 'left' | 'center';
  orphanAlign?: OrphanAlign;
  textTone?: 'dark' | 'light';
  variant?: 'classic' | 'grimoire' | 'scroll' | 'system' | 'comic';
  themeVersion?: ThemeVersion;
  systemAccent?: RuneAccent;
  comicAccent?: RuneAccent;
  className?: string;
}

function computeDecorativeGaugePercent(rawValue: string): number {
  const match = /-?\d+(?:[.,]\d+)?/.exec(rawValue.trim());
  if (!match) return 62;
  const num = Number.parseFloat(match[0].replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return 15;
  if (num <= 100) return Math.max(12, Math.min(100, Math.round(num)));
  return Math.max(60, Math.min(100, Math.round(52 + Math.log10(num) * 16)));
}

const STATS_DENSITY_TOKENS: Record<
  LayoutDensity,
  {
    titleClass: string;
    itemClass: string;
    rowGapPx: number;
    colGapPx: number;
    containerWidthClass: string;
    titleMarginClass: string;
  }
> = {
  comfortable: {
    titleClass: 'text-[26px] leading-[1.1]',
    itemClass: 'text-[14.5px] leading-[1.42]',
    rowGapPx: 6,
    colGapPx: 32,
    containerWidthClass: 'w-[500px]',
    titleMarginClass: 'mb-2.5',
  },
  compact: {
    titleClass: 'text-[23px] leading-[1.1]',
    itemClass: 'text-[13.5px] leading-[1.36]',
    rowGapPx: 4,
    colGapPx: 28,
    containerWidthClass: 'w-[480px]',
    titleMarginClass: 'mb-2',
  },
  'ultra-compact': {
    titleClass: 'text-[20px] leading-[1.1]',
    itemClass: 'text-[12px] leading-[1.3]',
    rowGapPx: 4,
    colGapPx: 28,
    containerWidthClass: 'w-[460px]',
    titleMarginClass: 'mb-1.5',
  },
};

export function StatsBlock({
  title,
  stats,
  density,
  columns = 'auto',
  align = 'left',
  orphanAlign = 'center',
  textTone = 'dark',
  variant = 'classic',
  themeVersion = 'v2',
  systemAccent = 'cyan',
  comicAccent = 'crimson',
  className = '',
}: StatsBlockProps) {
  const { readOnly, onSelectStats } = useCanvasInteraction();
  const isInteractive = Boolean(!readOnly && onSelectStats);

  if (stats.length === 0) {
    return null;
  }

  const tokens = STATS_DENSITY_TOKENS[density];
  const resolvedColumns: 1 | 2 =
    columns === 'auto' ? (stats.length >= 4 ? 2 : 1) : columns;

  const titleColorClass =
    textTone === 'light' ? 'text-parchment-100' : 'text-[#120d09]';
  const itemColorClass =
    textTone === 'light' ? 'text-parchment-200' : 'text-[#1d150f]';

  const normalizedTitle = title.trim().replace(/\s+:$/, '\u00A0:');
  const displayTitle = normalizedTitle.endsWith(':')
    ? normalizedTitle
    : `${normalizedTitle}\u00A0:`;

  if (variant === 'comic') {
    const palette = getComicPalette(comicAccent);
    const isV1 = themeVersion === 'v1';
    const cleanComicTitle =
      title.trim().replace(/\s*:+\s*$/, '').toUpperCase() || 'STATISTIQUES';
    const benDayStyle = buildBenDayDotBackground(palette.benDayDot, 8);

    const fontScaleClass =
      density === 'ultra-compact'
        ? 'text-[12px]'
        : density === 'compact'
          ? 'text-[13px]'
          : 'text-[14px]';
    const badgeSizeClass =
      density === 'ultra-compact'
        ? 'min-w-[30px] h-[30px] text-[13.5px]'
        : density === 'compact'
          ? 'min-w-[32px] h-[32px] text-[14.5px]'
          : 'min-w-[35px] h-[35px] text-[15.5px]';

    return (
      <section
        onClick={isInteractive && onSelectStats ? () => onSelectStats() : undefined}
        title={isInteractive ? 'Cliquer pour éditer les statistiques' : undefined}
        className={[
          'relative group/stats w-full flex flex-col items-center px-4 py-3.5',
          isInteractive ? 'cursor-pointer' : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        style={{
          backgroundColor: palette.paperBg,
          ...(isV1 ? {} : benDayStyle),
          border: `${isV1 ? '2px' : '2.5px'} solid ${palette.ink}`,
          boxShadow: isV1
            ? `2px 2px 0 rgba(20, 20, 20, 0.58)`
            : `4px 4px 0 ${palette.ink}`,
        }}
      >
        {isInteractive && (
          <div
            data-export-ignore="true"
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1 opacity-0 transition-opacity duration-150 group-hover/stats:opacity-100 ring-2 ring-amber-400/80 bg-amber-300/[0.08]"
          />
        )}

        {/* En-tête ruban jaune + traits d'impact & pastilles BD */}
        <div className="relative flex items-center justify-center mb-3.5">
          {!isV1 && (
            <div className="flex items-center gap-1 mr-1.5" aria-hidden="true">
              <svg viewBox="0 0 22 20" className="w-4 h-4 -mt-3">
                <line x1="18" y1="18" x2="6" y2="8" stroke={palette.ink} strokeWidth="2.2" strokeLinecap="round" />
                <line x1="20" y1="12" x2="11" y2="3" stroke={palette.ink} strokeWidth="2.2" strokeLinecap="round" />
                <line x1="12" y1="19" x2="2" y2="15" stroke={palette.ink} strokeWidth="2" strokeLinecap="round" />
              </svg>
              <span
                className="w-5 h-5 rounded-full -mr-3 z-0"
                style={{
                  backgroundColor: palette.accentBg,
                  border: `2px solid ${palette.ink}`,
                }}
              />
            </div>
          )}

          <div
            className="relative z-10 px-5 py-0.5"
            style={{
              backgroundColor: palette.ribbonBg,
              border: `2.5px solid ${palette.ink}`,
              transform: 'rotate(-1.5deg)',
              boxShadow: isV1
                ? `2px 2px 0 ${palette.ink}`
                : `3.5px 3.5px 0 ${palette.ink}`,
            }}
          >
            <h2
              className="font-comic-display uppercase tracking-[0.06em] leading-none"
              style={{
                color: palette.ink,
                fontSize:
                  density === 'ultra-compact'
                    ? '19px'
                    : density === 'compact'
                      ? '21px'
                      : '24px',
              }}
            >
              {cleanComicTitle}
            </h2>
          </div>

          {!isV1 && (
            <div className="flex items-center gap-1 ml-1.5" aria-hidden="true">
              <span
                className="w-5 h-5 rounded-full -ml-3 z-0"
                style={{
                  backgroundColor: palette.accentBg,
                  border: `2px solid ${palette.ink}`,
                }}
              />
              <svg viewBox="0 0 22 20" className="w-4 h-4 -mt-3">
                <line x1="4" y1="18" x2="16" y2="8" stroke={palette.ink} strokeWidth="2.2" strokeLinecap="round" />
                <line x1="2" y1="12" x2="11" y2="3" stroke={palette.ink} strokeWidth="2.2" strokeLinecap="round" />
                <line x1="10" y1="19" x2="20" y2="15" stroke={palette.ink} strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
          )}
        </div>

        {/* Liste des statistiques en ruban jaune queue d'aronde + badge rond accent */}
        <dl
          className={[
            'book-comic-stats-list w-full flex flex-wrap items-center gap-x-3.5 gap-y-2',
            orphanAlign === 'left' ? 'justify-start' : 'justify-center',
          ].join(' ')}
        >
          {stats.map((stat) => (
            <div
              key={stat.id}
              className="inline-flex items-center max-w-full shrink-0"
            >
              {/* Ruban jaune gauche en queue d'aronde */}
              <div
                className="relative"
                style={{
                  backgroundColor: palette.ink,
                  padding: '2px 0 2px 2px',
                  clipPath:
                    'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 7px 50%)',
                }}
              >
                <div
                  className={`pl-3.5 pr-4 py-0.5 font-comic-title font-extrabold uppercase tracking-[0.03em] leading-tight whitespace-nowrap ${fontScaleClass}`}
                  style={{
                    backgroundColor: palette.ribbonBg,
                    color: palette.ink,
                    clipPath:
                      'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 7px 50%)',
                  }}
                >
                  <dt className="inline">{stat.label}</dt>
                  <span className="ml-1">:</span>
                </div>
              </div>

              {/* Badge circulaire / pilule rouge ou accent */}
              <dd
                className={`relative z-10 -ml-2.5 px-1.5 rounded-full inline-flex items-center justify-center font-comic-title font-extrabold text-white leading-none whitespace-nowrap ${badgeSizeClass}`}
                style={{
                  backgroundColor: palette.accentBg,
                  border: `2.5px solid ${palette.ink}`,
                  boxShadow: isV1
                    ? `1.5px 1.5px 0 ${palette.ink}`
                    : `2px 2px 0 ${palette.ink}`,
                }}
              >
                {stat.value}
              </dd>

              {/* Queue droite du ruban en queue d'aronde */}
              <div
                aria-hidden="true"
                className="relative -ml-2.5 z-0 self-stretch flex items-stretch my-[3px]"
                style={{
                  width: '14px',
                  backgroundColor: palette.ink,
                  padding: '2px 2px 2px 0',
                  clipPath:
                    'polygon(0% 0%, 100% 0%, calc(100% - 6px) 50%, 100% 100%, 0% 100%)',
                }}
              >
                <div
                  className="w-full"
                  style={{
                    backgroundColor: palette.ribbonBg,
                    clipPath:
                      'polygon(0% 0%, 100% 0%, calc(100% - 6px) 50%, 100% 100%, 0% 100%)',
                  }}
                />
              </div>
            </div>
          ))}
        </dl>
      </section>
    );
  }

  if (variant === 'system') {
    const palette = getSystemPalette(systemAccent);
    const cleanSystemTitle = title.trim().replace(/\s*:+\s*$/, '') || 'STATISTIQUES';
    const badgeBevel = buildBevelClipPaths(8, 1.5);

    return (
      <section
        onClick={isInteractive && onSelectStats ? () => onSelectStats() : undefined}
        title={isInteractive ? 'Cliquer pour éditer les statistiques' : undefined}
        className={[
          'relative group/stats w-full flex flex-col items-center rounded-[6px]',
          isInteractive ? 'cursor-pointer' : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {isInteractive && (
          <div
            data-export-ignore="true"
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1.5 rounded-[6px] opacity-0 transition-opacity duration-150 group-hover/stats:opacity-100 ring-1 ring-sky-400/50 bg-sky-400/[0.06]"
          />
        )}

        <h2
          className="font-system font-bold uppercase tracking-[0.12em] text-center mb-3"
          style={{
            fontSize:
              density === 'ultra-compact'
                ? '16px'
                : density === 'compact'
                  ? '18px'
                  : '20px',
            color: palette.bright,
            textShadow: `0 0 10px ${palette.glow}`,
          }}
        >
          [ {cleanSystemTitle} ]
        </h2>

        <dl
          className={[
            'w-full flex flex-wrap items-stretch gap-2.5',
            orphanAlign === 'left' ? 'justify-start' : 'justify-center',
          ].join(' ')}
        >
          {stats.map((stat) => {
            const pct = computeDecorativeGaugePercent(stat.value);
            return (
              <div
                key={stat.id}
                className="min-w-[142px] max-w-[230px] flex-1 basis-[155px]"
                style={{
                  padding: '1.5px',
                  clipPath: badgeBevel.outer,
                  background: palette.cardBorderGrad,
                }}
              >
                <div
                  className="h-full px-3 py-2 flex flex-col justify-between gap-1.5"
                  style={{
                    clipPath: badgeBevel.inner,
                    background: palette.cardBg,
                    boxShadow: `inset 0 0 10px ${palette.cardInnerGlow}`,
                  }}
                >
                  <div className="font-system font-semibold uppercase tracking-[0.04em] text-center leading-tight text-[13px]">
                    <dt
                      className="inline"
                      style={{ color: palette.softText }}
                    >
                      {stat.label}
                    </dt>
                    <span
                      className="mx-1"
                      style={{ color: palette.mutedText }}
                    >
                      :
                    </span>
                    <dd
                      className="inline font-bold"
                      style={{ color: palette.bright }}
                    >
                      {stat.value}
                    </dd>
                  </div>

                  {/* Barre de jauge HUD décorative */}
                  <div
                    className="w-full h-[5px] rounded-[1px] overflow-hidden border"
                    style={{
                      backgroundColor: palette.gaugeTrack,
                      borderColor: palette.borderInner,
                    }}
                    aria-hidden="true"
                  >
                    <div
                      className="h-full"
                      style={{
                        width: `${pct}%`,
                        backgroundImage: palette.gaugeFill,
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </dl>
      </section>
    );
  }

  const twoColContainerStyle: CSSProperties = {
    columnGap: `${tokens.colGapPx}px`,
    rowGap: `${tokens.rowGapPx}px`,
    ['--stats-gap' as string]: `${tokens.colGapPx}px`,
  };

  const twoColItemStyle: CSSProperties = {
    width: 'calc((100% - var(--stats-gap)) / 2)',
    flexGrow: 0,
    flexShrink: 0,
  };

  const isGrimoire = variant === 'grimoire';
  const isScroll = variant === 'scroll';

  return (
    <section
      onClick={isInteractive && onSelectStats ? () => onSelectStats() : undefined}
      title={isInteractive ? 'Cliquer pour éditer les statistiques' : undefined}
      className={[
        'relative group/stats w-full flex flex-col rounded-[6px]',
        isInteractive ? 'cursor-pointer' : '',
        align === 'center' ? 'items-center' : 'items-start',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {isInteractive && (
        <div
          data-export-ignore="true"
          aria-hidden="true"
          className={[
            'pointer-events-none absolute -inset-1.5 rounded-[6px] opacity-0 transition-opacity duration-150',
            'group-hover/stats:opacity-100',
            textTone === 'light'
              ? 'ring-1 ring-amber-300/45 bg-amber-200/[0.05]'
              : 'ring-1 ring-amber-700/40 bg-amber-600/[0.05]',
          ].join(' ')}
        />
      )}

      {isGrimoire && (
        <div
          className="w-full max-w-[380px] flex items-center gap-2 mb-2.5 select-none pointer-events-none"
          aria-hidden="true"
        >
          <span
            className="flex-1 h-[1px]"
            style={{
              background:
                'linear-gradient(90deg, rgba(94, 68, 38, 0) 0%, rgba(94, 68, 38, 0.45) 100%)',
            }}
          />
          <span className="w-1.5 h-1.5 rotate-45 border border-[#5e462a]/70 bg-[#9b7847]/45 shrink-0" />
          <span
            className="flex-1 h-[1px]"
            style={{
              background:
                'linear-gradient(90deg, rgba(94, 68, 38, 0.45) 0%, rgba(94, 68, 38, 0) 100%)',
            }}
          />
        </div>
      )}

      <h2
        className={[
          'font-display font-small-caps font-semibold tracking-[0.04em] whitespace-nowrap',
          tokens.titleClass,
          isScroll ? 'mb-1' : tokens.titleMarginClass,
          titleColorClass,
        ].join(' ')}
      >
        {displayTitle}
      </h2>

      {isScroll && (
        <div
          className={[
            'w-full max-w-[260px] flex items-center gap-1.5 mb-2.5 select-none pointer-events-none',
            align === 'center' ? 'justify-center' : 'justify-start',
          ].join(' ')}
          aria-hidden="true"
        >
          {align === 'center' && (
            <span
              className="flex-1 h-[1px]"
              style={{
                background:
                  'linear-gradient(90deg, rgba(44, 34, 24, 0) 0%, rgba(44, 34, 24, 0.5) 100%)',
              }}
            />
          )}
          <span className="w-1.5 h-1.5 bg-[#9e2b22]/75 rotate-45 shrink-0" />
          <span
            className="flex-1 h-[1px]"
            style={{
              background:
                'linear-gradient(90deg, rgba(44, 34, 24, 0.5) 0%, rgba(44, 34, 24, 0) 100%)',
            }}
          />
        </div>
      )}

      {resolvedColumns === 1 ? (
        <dl
          className={align === 'center' ? 'text-center' : 'text-left'}
          style={{
            display: 'flex',
            flexDirection: 'column',
            rowGap: `${tokens.rowGapPx}px`,
          }}
        >
          {stats.map((stat) => (
            <div
              key={stat.id}
              className={[
                'font-display font-small-caps font-semibold tracking-[0.03em] whitespace-nowrap',
                tokens.itemClass,
                itemColorClass,
              ].join(' ')}
            >
              <dt className="inline">{stat.label}</dt>
              <span className="mx-1">:</span>
              <dd className="inline font-bold">{stat.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        /* Flexbox en 2 colonnes : la stat orpheline s'aligne au centre ou à gauche selon orphanAlign */
        <dl
          className={[
            tokens.containerWidthClass,
            'max-w-full flex flex-wrap items-start',
            orphanAlign === 'left' ? 'justify-start' : 'justify-center',
          ].join(' ')}
          style={twoColContainerStyle}
        >
          {stats.map((stat) => (
            <div
              key={stat.id}
              style={twoColItemStyle}
              className={[
                'font-display font-small-caps font-semibold tracking-[0.03em] whitespace-nowrap text-center',
                tokens.itemClass,
                itemColorClass,
              ].join(' ')}
            >
              <dt className="inline">{stat.label}</dt>
              <span className="mx-1">:</span>
              <dd className="inline font-bold">{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {isGrimoire && (
        <div
          className="w-full max-w-[380px] flex items-center gap-2 mt-2.5 select-none pointer-events-none"
          aria-hidden="true"
        >
          <span
            className="flex-1 h-[1px]"
            style={{
              background:
                'linear-gradient(90deg, rgba(94, 68, 38, 0) 0%, rgba(94, 68, 38, 0.45) 100%)',
            }}
          />
          <span className="w-1.5 h-1.5 rotate-45 border border-[#5e462a]/70 bg-[#9b7847]/45 shrink-0" />
          <span
            className="flex-1 h-[1px]"
            style={{
              background:
                'linear-gradient(90deg, rgba(94, 68, 38, 0.45) 0%, rgba(94, 68, 38, 0) 100%)',
            }}
          />
        </div>
      )}
    </section>
  );
}
