import { useId, type CSSProperties } from 'react';
import { getComicPalette } from '../../themes/comicPalettes';
import {
  buildBevelClipPaths,
  getSystemPalette,
} from '../../themes/systemPalettes';
import {
  type LayoutDensity,
  type RuneAccent,
  type Skill,
  type ThemeVersion,
} from '../../types';
import { useCanvasInteraction } from './CanvasInteractionContext';

export type SkillCardVariant = 'grimoire' | 'scroll' | 'system' | 'comic' | 'neutral';

export interface SkillCardProps {
  skill: Skill;
  density: LayoutDensity;
  sectionId?: string;
  sheetFontScale?: number;
  sheetTitleFontScale?: number;
  sheetDescFontScale?: number;
  sectionFontScale?: number;
  sectionTitleFontScale?: number;
  sectionDescFontScale?: number;
  variant?: SkillCardVariant;
  themeVersion?: ThemeVersion;
  textTone?: 'dark' | 'light';
  compactMode?: boolean;
  showShortDescription?: boolean;
  systemAccent?: RuneAccent;
  comicAccent?: RuneAccent;
  className?: string;
  style?: CSSProperties;
}

interface DensityNumericTokens {
  iconSizeClass: string;
  featuredIconSizeClass: string;
  gapClass: string;
  featuredGapClass: string;
  titlePx: number;
  featuredTitlePx: number;
  titleLineHeight: number;
  featuredTitleLineHeight: number;
  descPx: number;
  featuredDescPx: number;
  descLineHeight: number;
  featuredDescLineHeight: number;
  featuredPaddingClass: string;
}

const DENSITY_TOKENS: Record<LayoutDensity, DensityNumericTokens> = {
  comfortable: {
    iconSizeClass: 'w-14 h-14',
    featuredIconSizeClass: 'w-[74px] h-[74px]',
    gapClass: 'gap-2.5',
    featuredGapClass: 'gap-3.5',
    titlePx: 14.5,
    featuredTitlePx: 27,
    titleLineHeight: 1.18,
    featuredTitleLineHeight: 1.1,
    descPx: 11.5,
    featuredDescPx: 13.5,
    descLineHeight: 1.35,
    featuredDescLineHeight: 1.35,
    featuredPaddingClass: 'py-2 my-1',
  },
  compact: {
    iconSizeClass: 'w-12 h-12',
    featuredIconSizeClass: 'w-16 h-16',
    gapClass: 'gap-2',
    featuredGapClass: 'gap-3',
    titlePx: 13,
    featuredTitlePx: 24,
    titleLineHeight: 1.16,
    featuredTitleLineHeight: 1.1,
    descPx: 10.5,
    featuredDescPx: 12.5,
    descLineHeight: 1.28,
    featuredDescLineHeight: 1.32,
    featuredPaddingClass: 'py-1.5 my-0.5',
  },
  'ultra-compact': {
    iconSizeClass: 'w-10 h-10',
    featuredIconSizeClass: 'w-14 h-14',
    gapClass: 'gap-1.5',
    featuredGapClass: 'gap-2.5',
    titlePx: 11.5,
    featuredTitlePx: 20,
    titleLineHeight: 1.15,
    featuredTitleLineHeight: 1.1,
    descPx: 9.5,
    featuredDescPx: 11.5,
    descLineHeight: 1.24,
    featuredDescLineHeight: 1.26,
    featuredPaddingClass: 'py-1 my-0.5',
  },
};

export function getSkillIconFrameOuterStyle(
  variant: SkillCardVariant,
  isFeatured: boolean,
  systemAccent: RuneAccent = 'cyan',
  themeVersion: ThemeVersion = 'v2'
): CSSProperties {
  if (variant === 'comic') {
    return {
      background: '#141414',
      border: `${isFeatured ? '3px' : '2.5px'} solid #141414`,
      boxShadow: isFeatured ? '3px 3px 0 #141414' : '1.5px 1.5px 0 #141414',
    };
  }

  if (variant === 'system') {
    const palette = getSystemPalette(systemAccent);
    return {
      background: palette.iconOuterBg,
      border: `1.5px solid ${palette.borderOuter}`,
      boxShadow: isFeatured
        ? `0 0 12px ${palette.glowStrong}, inset 0 0 6px ${palette.glow}`
        : `0 0 8px ${palette.glow}, inset 0 0 4px ${palette.glow}`,
    };
  }

  if (variant === 'scroll') {
    if (themeVersion === 'v1') {
      return {
        background:
          'linear-gradient(145deg, #dec690 0%, #b39259 42%, #7d6134 100%)',
        border: '1px solid #594322',
        boxShadow: isFeatured
          ? '0 3px 6px rgba(34, 24, 10, 0.38), inset 0 1px 0 rgba(255, 249, 227, 0.55)'
          : '0 1.5px 3px rgba(34, 24, 10, 0.3), inset 0 1px 0 rgba(255, 249, 227, 0.5)',
      };
    }

    return {
      background: isFeatured
        ? 'linear-gradient(145deg, #d4b068 0%, #7d5b28 36%, #2b1d10 74%, #9c763c 100%)'
        : 'linear-gradient(145deg, #c29e59 0%, #6d4f24 34%, #26190e 74%, #8b6935 100%)',
      border: '1px solid #2b1c0e',
      boxShadow: isFeatured
        ? '0 3px 7px rgba(34, 22, 8, 0.42), inset 0 1px 0 rgba(255, 245, 212, 0.55), inset 0 -1px 0 rgba(0, 0, 0, 0.55)'
        : '0 2px 4px rgba(34, 22, 8, 0.34), inset 0 1px 0 rgba(255, 245, 212, 0.48), inset 0 -1px 0 rgba(0, 0, 0, 0.48)',
    };
  }

  if (themeVersion === 'v1') {
    return {
      background: isFeatured
        ? 'linear-gradient(145deg, #8f7b5b 0%, #524538 38%, #28211c 72%, #6e5d46 100%)'
        : 'linear-gradient(145deg, #74695d 0%, #423a33 38%, #211c18 74%, #574e44 100%)',
      border: '1px solid #14100d',
      boxShadow: isFeatured
        ? '0 3px 8px rgba(14, 9, 4, 0.62), inset 0 1px 0 rgba(255, 244, 218, 0.35), inset 0 -1px 0 rgba(0, 0, 0, 0.72)'
        : '0 2px 5px rgba(14, 9, 4, 0.55), inset 0 1px 0 rgba(255, 245, 225, 0.28), inset 0 -1px 0 rgba(0, 0, 0, 0.68)',
    };
  }

  return {
    background: isFeatured
      ? 'linear-gradient(145deg, #a89578 0%, #5e5042 36%, #221c18 72%, #7d6b52 100%)'
      : 'linear-gradient(145deg, #8a7c6e 0%, #4b4139 38%, #1e1915 74%, #665b4f 100%)',
    border: '1px solid #120e0b',
    boxShadow: isFeatured
      ? '0 3px 9px rgba(14, 9, 4, 0.65), inset 0 1px 0 rgba(255, 244, 218, 0.42), inset 0 -1px 0 rgba(0, 0, 0, 0.78)'
      : '0 2px 6px rgba(14, 9, 4, 0.58), inset 0 1px 0 rgba(255, 245, 225, 0.34), inset 0 -1px 0 rgba(0, 0, 0, 0.72)',
  };
}

export function getSkillIconFrameInnerStyle(
  variant: SkillCardVariant,
  systemAccent: RuneAccent = 'cyan',
  themeVersion: ThemeVersion = 'v2'
): CSSProperties {
  if (variant === 'comic') {
    return {
      background: '#fffdf7',
      border: 'none',
    };
  }

  if (variant === 'system') {
    const palette = getSystemPalette(systemAccent);
    return {
      background: palette.iconInnerBg,
      border: `1px solid ${palette.borderInner}`,
      boxShadow: 'inset 0 0 8px rgba(0, 0, 0, 0.75)',
    };
  }

  if (variant === 'scroll') {
    if (themeVersion === 'v1') {
      return {
        background:
          'radial-gradient(circle at 35% 30%, #f5efe2 0%, #e4dac5 100%)',
        border: '1px solid rgba(94, 71, 38, 0.65)',
        boxShadow: 'inset 0 1px 3px rgba(64, 46, 20, 0.28)',
      };
    }

    return {
      background:
        'radial-gradient(circle at 35% 30%, #f7f1e3 0%, #e5dac2 100%)',
      border: '1px solid rgba(168, 132, 64, 0.78)',
      boxShadow: 'inset 0 1px 4px rgba(48, 32, 12, 0.34)',
    };
  }

  if (themeVersion === 'v1') {
    return {
      background: 'radial-gradient(circle at 35% 30%, #332922 0%, #17120e 100%)',
      border: '1px solid #0d0a08',
      boxShadow: 'inset 0 2px 5px rgba(0, 0, 0, 0.78)',
    };
  }

  return {
    background: 'radial-gradient(circle at 35% 30%, #362c24 0%, #16110d 100%)',
    border: '1px solid #3d332a',
    boxShadow: 'inset 0 2px 6px rgba(0, 0, 0, 0.82), 0 0 0 1px #0d0a08',
  };
}

function PlaceholderEmblem({
  variant,
  isFeatured,
  systemAccent = 'cyan',
  comicAccent = 'crimson',
}: {
  variant: SkillCardVariant;
  isFeatured: boolean;
  systemAccent?: RuneAccent;
  comicAccent?: RuneAccent;
}) {
  if (variant === 'comic') {
    const cPalette = getComicPalette(comicAccent);
    return (
      <div
        className="w-full h-full flex items-center justify-center select-none"
        style={{ backgroundColor: cPalette.paperBg }}
      >
        <svg viewBox="0 0 40 40" className="w-[68%] h-[68%]" aria-hidden="true">
          <polygon
            points="20,3 24.5,14.5 36.5,12 28,20.5 35.5,31 23.5,27 20,37.5 16.5,27 4.5,31 12,20.5 3.5,12 15.5,14.5"
            fill={isFeatured ? cPalette.accentBg : cPalette.ribbonBg}
            stroke={cPalette.ink}
            strokeWidth="2.2"
          />
          <circle
            cx="20"
            cy="20"
            r="4"
            fill={isFeatured ? cPalette.ribbonBg : cPalette.accentBg}
            stroke={cPalette.ink}
            strokeWidth="1.8"
          />
        </svg>
      </div>
    );
  }

  const strokeColor =
    variant === 'system'
      ? getSystemPalette(systemAccent).mutedText
      : variant === 'scroll'
        ? isFeatured
          ? '#7d5b24'
          : '#8b7350'
        : isFeatured
          ? '#c9a66b'
          : '#9a8462';

  return (
    <div className="w-full h-full flex items-center justify-center select-none">
      <svg
        viewBox="0 0 40 40"
        className="w-[62%] h-[62%] opacity-75"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="7"
          y="7"
          width="26"
          height="26"
          transform="rotate(45 20 20)"
          stroke={strokeColor}
          strokeWidth="1.25"
          strokeOpacity="0.65"
        />
        <path
          d="M20 7.5L22.8 17.2L32.5 20L22.8 22.8L20 32.5L17.2 22.8L7.5 20L17.2 17.2L20 7.5Z"
          fill={strokeColor}
          fillOpacity={isFeatured ? '0.45' : '0.3'}
          stroke={strokeColor}
          strokeWidth="1.15"
        />
        <circle cx="20" cy="20" r="2.2" fill={strokeColor} fillOpacity="0.85" />
      </svg>
    </div>
  );
}

function ComicFeaturedBackdrop({
  accent = 'crimson',
}: {
  accent?: RuneAccent;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const patId = `comic-feat-dots-${uid}`;
  const cPalette = getComicPalette(accent);

  return (
    <svg
      viewBox="0 0 800 180"
      preserveAspectRatio="none"
      className="pointer-events-none select-none absolute inset-0 w-full h-full z-0"
      aria-hidden="true"
    >
      <defs>
        <pattern id={patId} width="7" height="7" patternUnits="userSpaceOnUse">
          <circle cx="2.5" cy="2.5" r="1.15" fill="#141414" fillOpacity="0.22" />
        </pattern>
      </defs>

      {/* Lignes de vitesse radiales BD */}
      <g stroke={cPalette.ink} strokeOpacity="0.16" strokeWidth="1.5">
        <line x1="210" y1="90" x2="0" y2="8" />
        <line x1="210" y1="90" x2="0" y2="34" />
        <line x1="210" y1="90" x2="0" y2="64" />
        <line x1="210" y1="90" x2="0" y2="116" />
        <line x1="210" y1="90" x2="0" y2="148" />
        <line x1="210" y1="90" x2="0" y2="174" />

        <line x1="420" y1="90" x2="260" y2="0" />
        <line x1="420" y1="90" x2="360" y2="0" />
        <line x1="420" y1="90" x2="480" y2="0" />
        <line x1="420" y1="90" x2="590" y2="0" />
        <line x1="420" y1="90" x2="250" y2="180" />
        <line x1="420" y1="90" x2="375" y2="180" />
        <line x1="420" y1="90" x2="510" y2="180" />
        <line x1="420" y1="90" x2="625" y2="180" />

        <line x1="590" y1="90" x2="800" y2="10" />
        <line x1="590" y1="90" x2="800" y2="38" />
        <line x1="590" y1="90" x2="800" y2="68" />
        <line x1="590" y1="90" x2="800" y2="112" />
        <line x1="590" y1="90" x2="800" y2="144" />
        <line x1="590" y1="90" x2="800" y2="172" />
      </g>

      {/* Éclat starburst gauche rouge/accent tramé Ben-Day */}
      <polygon
        points="0,0 135,0 104,30 142,56 96,76 132,102 92,126 126,154 88,180 0,180"
        fill={cPalette.accentBg}
        stroke={cPalette.ink}
        strokeWidth="2.5"
      />
      <polygon
        points="0,0 135,0 104,30 142,56 96,76 132,102 92,126 126,154 88,180 0,180"
        fill={`url(#${patId})`}
      />

      {/* Éclat starburst droit rouge/accent tramé Ben-Day */}
      <polygon
        points="800,0 668,0 698,32 658,58 704,80 666,106 708,132 674,158 712,180 800,180"
        fill={cPalette.accentBg}
        stroke={cPalette.ink}
        strokeWidth="2.5"
      />
      <polygon
        points="800,0 668,0 698,32 658,58 704,80 666,106 708,132 674,158 712,180 800,180"
        fill={`url(#${patId})`}
      />

      {/* Petites étoiles BD jaunes */}
      <polygon
        points="116,136 121,148 133,153 121,158 116,170 111,158 99,153 111,148"
        fill={cPalette.ribbonBg}
        stroke={cPalette.ink}
        strokeWidth="1.8"
      />
      <polygon
        points="688,24 693,36 705,41 693,46 688,58 683,46 671,41 683,36"
        fill={cPalette.ribbonBg}
        stroke={cPalette.ink}
        strokeWidth="1.8"
      />
      <polygon
        points="664,126 668,135 677,139 668,143 664,152 660,143 651,139 660,135"
        fill={cPalette.ribbonBg}
        stroke={cPalette.ink}
        strokeWidth="1.6"
      />
    </svg>
  );
}

export function SkillCard({
  skill,
  density,
  sectionId,
  sheetFontScale,
  sheetTitleFontScale,
  sheetDescFontScale,
  sectionFontScale,
  sectionTitleFontScale,
  sectionDescFontScale,
  variant = 'grimoire',
  themeVersion = 'v2',
  textTone = 'dark',
  compactMode,
  showShortDescription = true,
  systemAccent = 'cyan',
  comicAccent = 'crimson',
  className = '',
  style,
}: SkillCardProps) {
  const {
    readOnly,
    compactSkillMode,
    onSelectSkill,
    onOpenSkillDetail,
  } = useCanvasInteraction();
  const isReadOnly = Boolean(readOnly);
  const isCompact = compactMode ?? Boolean(compactSkillMode);
  const canOpenDetail = Boolean(isCompact && sectionId && onOpenSkillDetail);
  const canDirectEdit = Boolean(!isCompact && !isReadOnly && sectionId && onSelectSkill);
  const isClickable = canOpenDetail || canDirectEdit;

  const tokens = DENSITY_TOKENS[density];
  const isFeatured = Boolean(skill.isFeatured);

  // Deux cascades indépendantes : Global × Section × Compétence (avec fallback rétrocompatible)
  const resolvedSheetTitle = sheetTitleFontScale ?? sheetFontScale ?? 1;
  const resolvedSheetDesc = sheetDescFontScale ?? sheetFontScale ?? 1;
  const resolvedSectionTitle = sectionTitleFontScale ?? sectionFontScale ?? 1;
  const resolvedSectionDesc = sectionDescFontScale ?? sectionFontScale ?? 1;
  const localTitleScale = skill.titleFontScale ?? skill.fontScale ?? 1;
  const localDescScale = skill.descFontScale ?? skill.fontScale ?? 1;

  const rawTitleScale =
    resolvedSheetTitle * resolvedSectionTitle * localTitleScale;
  const rawDescScale =
    resolvedSheetDesc * resolvedSectionDesc * localDescScale;

  const effectiveTitleScale = Math.max(0.5, Math.min(2.2, rawTitleScale));
  const effectiveDescScale = Math.max(0.5, Math.min(2.2, rawDescScale));

  const computedTitlePx =
    Math.round(
      (isFeatured ? tokens.featuredTitlePx : tokens.titlePx) *
        effectiveTitleScale *
        10
    ) / 10;
  const computedDescPx =
    Math.round(
      (isFeatured ? tokens.featuredDescPx : tokens.descPx) *
        effectiveDescScale *
        10
    ) / 10;

  const isSystem = variant === 'system';
  const isComic = variant === 'comic';
  const sysPalette = isSystem ? getSystemPalette(systemAccent) : null;
  const comicPalette = isComic ? getComicPalette(comicAccent) : null;
  const isV1 = themeVersion === 'v1';

  const comicTitlePx =
    Math.round(
      (isFeatured ? tokens.featuredTitlePx * 1.02 : tokens.titlePx * 1.12) *
        effectiveTitleScale *
        10
    ) / 10;

  const titleColorClass = isSystem
    ? ''
    : textTone === 'light'
      ? 'text-parchment-100'
      : 'text-[#140f0b]';
  const descColorClass = isSystem
    ? ''
    : textTone === 'light'
      ? 'text-parchment-200/90'
      : 'text-[#241c15]';

  const displayedText = isCompact
    ? showShortDescription
      ? (skill.shortDescription?.trim() ?? '')
      : ''
    : skill.description;
  const hasVisibleDesc = displayedText.trim().length > 0;
  const centerVertically = isCompact && !hasVisibleDesc;

  const handleCardClick = () => {
    if (!sectionId) return;
    if (canOpenDetail && onOpenSkillDetail) {
      onOpenSkillDetail(sectionId, skill.id);
      return;
    }
    if (canDirectEdit && onSelectSkill) {
      onSelectSkill(sectionId, skill.id);
    }
  };

  const cardBevel = buildBevelClipPaths(
    isFeatured ? 13 : 10,
    isFeatured ? 2 : 1.5
  );

  const cardInnerContent = (
    <>
      {/* Cadre carré métallique / technologique / encre BD */}
      <div
        className={[
          'shrink-0',
          isComic ? 'p-0 rounded-none' : 'p-[3px] rounded-[4px]',
          centerVertically ? 'self-center' : 'self-start',
          isFeatured ? tokens.featuredIconSizeClass : tokens.iconSizeClass,
        ].join(' ')}
        style={getSkillIconFrameOuterStyle(
          variant,
          isFeatured,
          systemAccent,
          themeVersion
        )}
      >
        <div
          className={[
            'w-full h-full overflow-hidden',
            isComic ? 'rounded-none' : 'rounded-[2px]',
          ].join(' ')}
          style={getSkillIconFrameInnerStyle(variant, systemAccent, themeVersion)}
        >
          {skill.iconDataUrl ? (
            <img
              src={skill.iconDataUrl}
              alt={skill.name}
              className="w-full h-full object-cover object-center block"
              draggable={false}
            />
          ) : (
            <PlaceholderEmblem
              variant={variant}
              isFeatured={isFeatured}
              systemAccent={systemAccent}
              comicAccent={comicAccent}
            />
          )}
        </div>
      </div>

      {/* Bloc titre + description / aperçu court */}
      <div
        className={[
          'min-w-0 flex flex-col',
          centerVertically ? 'justify-center' : 'justify-start',
          isComic && isFeatured ? 'items-start' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {isComic && isFeatured && comicPalette ? (
          <div
            className="inline-block px-3 py-0.5 mb-1 max-w-full"
            style={{
              backgroundColor: comicPalette.ribbonBg,
              border: `2.5px solid ${comicPalette.ink}`,
              boxShadow: isV1
                ? `2px 2px 0 ${comicPalette.ink}`
                : `3.5px 3.5px 0 ${comicPalette.ink}`,
              transform: 'rotate(-1.3deg)',
            }}
          >
            <h3
              className="font-comic-title font-extrabold italic uppercase tracking-[0.03em] break-words pr-1"
              style={{
                color: comicPalette.ink,
                fontSize: `${comicTitlePx}px`,
                lineHeight: tokens.featuredTitleLineHeight,
              }}
            >
              {skill.name || 'Compétence sans titre'}
            </h3>
          </div>
        ) : (
          <h3
            className={[
              isSystem
                ? 'font-system font-bold uppercase tracking-[0.04em] break-words'
                : isComic
                  ? 'font-comic-title font-extrabold italic uppercase tracking-[0.02em] break-words pr-1'
                  : 'font-display font-small-caps font-semibold tracking-[0.02em] break-words',
              titleColorClass,
            ]
              .filter(Boolean)
              .join(' ')}
            style={{
              ...(sysPalette
                ? {
                    color: sysPalette.bright,
                    textShadow: isFeatured
                      ? `0 0 10px ${sysPalette.glow}`
                      : `0 0 6px ${sysPalette.glow}`,
                  }
                : comicPalette
                  ? { color: comicPalette.ink }
                  : {}),
              fontSize: `${isComic ? comicTitlePx : computedTitlePx}px`,
              lineHeight: isFeatured
                ? tokens.featuredTitleLineHeight
                : tokens.titleLineHeight,
            }}
          >
            {isSystem
              ? `[ ${skill.name || 'Compétence sans titre'} ]`
              : skill.name || 'Compétence sans titre'}
          </h3>
        )}

        {hasVisibleDesc && (
          <p
            className={[
              isComic
                ? 'font-comic-body font-bold whitespace-pre-line break-words'
                : 'font-sans whitespace-pre-line break-words',
              isFeatured ? 'mt-1' : 'mt-0.5',
              isComic && isFeatured && !isV1
                ? 'bg-[#fffdf7]/90 px-2 py-0.5 border border-[#141414]/20'
                : '',
              descColorClass,
            ]
              .filter(Boolean)
              .join(' ')}
            style={{
              ...(sysPalette
                ? { color: sysPalette.softText }
                : comicPalette
                  ? { color: '#1b1814' }
                  : {}),
              fontSize: `${computedDescPx}px`,
              lineHeight: isFeatured
                ? tokens.featuredDescLineHeight
                : tokens.descLineHeight,
            }}
          >
            {displayedText}
          </p>
        )}
      </div>
    </>
  );

  const compactCartoucheStyle: CSSProperties | undefined =
    themeVersion !== 'v1' && !isSystem && isCompact
      ? variant === 'grimoire'
        ? {
            background:
              'linear-gradient(180deg, rgba(255, 248, 232, 0.36) 0%, rgba(212, 188, 146, 0.22) 100%)',
            border: '1px solid rgba(94, 68, 38, 0.34)',
            boxShadow:
              'inset 0 1px 0 rgba(255, 250, 238, 0.48), 0 1px 2px rgba(48, 32, 12, 0.1)',
          }
        : variant === 'scroll'
          ? {
              background: 'rgba(255, 252, 244, 0.5)',
              border: '1px solid rgba(112, 92, 64, 0.28)',
              boxShadow:
                'inset 0 1px 0 rgba(255, 254, 248, 0.6), 0 1px 2px rgba(48, 32, 12, 0.08)',
            }
          : undefined
      : undefined;

  const comicPanelStyle: CSSProperties | undefined = comicPalette
    ? {
        backgroundColor: comicPalette.cardBg,
        border: isFeatured
          ? `3px solid ${comicPalette.ink}`
          : `${isV1 ? '2px' : '2.5px'} solid ${comicPalette.ink}`,
        boxShadow: isFeatured
          ? isV1
            ? `3px 3px 0 rgba(20, 20, 20, 0.72)`
            : `5px 5px 0 ${comicPalette.ink}`
          : isV1
            ? `2px 2px 0 rgba(20, 20, 20, 0.62)`
            : `3px 3px 0 ${comicPalette.ink}`,
      }
    : undefined;

  const comicPaddingClass = isComic
    ? isFeatured
      ? density === 'ultra-compact'
        ? 'px-4 py-2.5'
        : density === 'compact'
          ? 'px-6 py-3'
          : 'px-8 py-3.5'
      : density === 'ultra-compact'
        ? 'p-1.5'
        : density === 'compact'
          ? 'p-2'
          : 'p-2.5'
    : '';

  const articleStyle: CSSProperties | undefined = comicPanelStyle
    ? { ...style, ...comicPanelStyle }
    : compactCartoucheStyle
      ? { ...style, ...compactCartoucheStyle }
      : style;

  return (
    <article
      style={articleStyle}
      data-skill-id={skill.id}
      data-section-id={sectionId}
      data-skill-compact={isCompact ? 'true' : 'false'}
      onClick={isClickable ? handleCardClick : undefined}
      title={
        canOpenDetail
          ? 'Cliquer pour voir les détails'
          : canDirectEdit
            ? `Cliquer pour éditer « ${skill.name || 'cette compétence'} »`
            : undefined
      }
      className={[
        'relative group/skill',
        isComic ? 'rounded-none' : 'rounded-[4px]',
        isSystem
          ? ''
          : isComic
            ? ''
            : [
                'grid grid-cols-[auto_minmax(0,1fr)]',
                centerVertically ? 'items-center' : 'items-start',
                compactCartoucheStyle ? 'px-2 py-1.5' : isCompact ? 'py-0.5' : '',
                isFeatured ? tokens.featuredGapClass : tokens.gapClass,
                isFeatured && !compactCartoucheStyle ? tokens.featuredPaddingClass : '',
              ]
                .filter(Boolean)
                .join(' '),
        isClickable ? 'cursor-pointer' : '',
        isComic && isCompact && isClickable
          ? 'transition-transform duration-150 hover:-translate-y-0.5'
          : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Léger contour de survol cliquable — strictement exclu de l'export PNG */}
      {isClickable && (
        <div
          data-export-ignore="true"
          aria-hidden="true"
          className={[
            'pointer-events-none absolute -inset-1 opacity-0 transition-opacity duration-150 z-20',
            isComic ? 'rounded-none' : 'rounded-[6px]',
            'group-hover/skill:opacity-100',
            isSystem
              ? 'ring-1 ring-sky-400/65 bg-sky-400/[0.08]'
              : isComic
                ? 'ring-2 ring-amber-400/80 bg-amber-300/[0.08]'
                : textTone === 'light'
                  ? 'ring-1 ring-amber-300/45 bg-amber-200/[0.06]'
                  : 'ring-1 ring-amber-700/40 bg-amber-600/[0.06]',
          ].join(' ')}
        />
      )}

      {isSystem && sysPalette ? (
        /* Panneau biseauté à 45° exact (chanfrein interne calculé sans fente ni surépaisseur) */
        <div
          className="relative w-full"
          style={{
            padding: isFeatured ? '2px' : '1.5px',
            clipPath: cardBevel.outer,
            background: isFeatured
              ? sysPalette.featuredCardBorderGrad
              : sysPalette.cardBorderGrad,
          }}
        >
          <div
            className={[
              'grid grid-cols-[auto_minmax(0,1fr)] w-full',
              centerVertically ? 'items-center' : 'items-start',
              isFeatured ? tokens.featuredGapClass : tokens.gapClass,
              isFeatured ? 'px-4 py-3.5' : 'px-3 py-2.5',
            ].join(' ')}
            style={{
              clipPath: cardBevel.inner,
              background: isFeatured
                ? sysPalette.featuredCardBg
                : sysPalette.cardBg,
              boxShadow: `inset 0 0 12px ${sysPalette.cardInnerGlow}`,
            }}
          >
            {cardInnerContent}
          </div>
        </div>
      ) : isComic && comicPalette ? (
        <div className="relative w-full overflow-hidden">
          {isFeatured && !isV1 && (
            <ComicFeaturedBackdrop accent={comicAccent} />
          )}
          <div
            className={[
              'relative z-10 grid grid-cols-[auto_minmax(0,1fr)] w-full',
              centerVertically || isFeatured ? 'items-center' : 'items-start',
              isFeatured ? tokens.featuredGapClass : tokens.gapClass,
              comicPaddingClass,
            ].join(' ')}
          >
            {cardInnerContent}
          </div>
        </div>
      ) : (
        cardInnerContent
      )}
    </article>
  );
}
