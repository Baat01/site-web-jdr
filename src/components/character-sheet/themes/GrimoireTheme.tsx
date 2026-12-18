import { useId, type CSSProperties } from 'react';
import { SkillCard } from '../components/canvas/SkillCard';
import { StatsBlock } from '../components/canvas/StatsBlock';
import {
  resolveSkillCompact,
  type CharacterSheet,
  type RuneAccent,
  type Section,
  type ThemeVersion,
} from '../types';
import {
  SECTION_DENSITY_CLASSES,
  distributeSheetByPages,
  getSkillFlexContainerStyle,
  getSkillFlexItemStyle,
  resolveOrphanJustifyClass,
} from './layoutHelpers';
import { getProceduralTextures } from './proceduralTextures';

export interface GrimoireThemeProps {
  sheet: CharacterSheet;
  spreadIndex?: number;
  singlePageIndex?: number;
  mobileFluid?: boolean;
}

interface RunePalette {
  label: string;
  glow: string;
  mid: string;
  core: string;
  orbOuter: string;
  orbInner: string;
  bandGlow: string;
}

const RUNE_PALETTES: Record<RuneAccent, RunePalette> = {
  cyan: {
    label: 'Cyan Arcane',
    glow: '#0ea5e9',
    mid: '#38bdf8',
    core: '#e0f2fe',
    orbOuter: '#0c4a6e',
    orbInner: '#0284c7',
    bandGlow: 'rgba(56, 189, 248, 0.16)',
  },
  violet: {
    label: 'Violet',
    glow: '#9333ea',
    mid: '#c084fc',
    core: '#f5e8ff',
    orbOuter: '#3b0f61',
    orbInner: '#a855f7',
    bandGlow: 'rgba(168, 85, 247, 0.16)',
  },
  gold: {
    label: 'Or',
    glow: '#d97706',
    mid: '#f5be4b',
    core: '#fff5cc',
    orbOuter: '#543106',
    orbInner: '#d97706',
    bandGlow: 'rgba(234, 179, 8, 0.17)',
  },
  crimson: {
    label: 'Cramoisi',
    glow: '#be123c',
    mid: '#fb7185',
    core: '#ffe4e6',
    orbOuter: '#550a1e',
    orbInner: '#e11d48',
    bandGlow: 'rgba(244, 63, 94, 0.16)',
  },
  emerald: {
    label: 'Émeraude',
    glow: '#059669',
    mid: '#34d399',
    core: '#d1fae5',
    orbOuter: '#053b2b',
    orbInner: '#10b981',
    bandGlow: 'rgba(16, 185, 129, 0.16)',
  },
};

// Glyphes runiques géométriques vectoriels dans une boîte 12x12 (sans dépendance de police système)
const RUNE_PATHS: readonly string[] = [
  'M3 10.5V1.5L9 4.5M3 5.5L8.2 7.8',
  'M2.5 10.5V2L8.5 5.5L9.5 10.5',
  'M3.5 1.5V10.5M3.5 3.2L9 6L3.5 8.8',
  'M3 10.5V1.5L9 4M3 5L9 7.5',
  'M3 10.5V1.5L8.5 4.2L3.5 6.4L9 10.5',
  'M8.5 2L3 6L8.5 10',
  'M2.5 2L9.5 10M9.5 2L2.5 10',
  'M6 1.5V10.5M2.5 3.5L6 6.2L9.5 3.5',
  'M3 10.5V1.5L9 10.5V1.5',
  'M3.5 2L8.5 4.5L3.5 7.5L8.5 10',
  'M6 1.5V10.5M2.5 4.5L6 1.5L9.5 4.5',
  'M2.5 10.5V2L6 5.5L9.5 2V10.5',
];

function buildHorizontalRuneTileDataUrl(palette: RunePalette): string {
  const step = 24;
  const width = step * RUNE_PATHS.length;
  const height = 22;

  const runesSvg = RUNE_PATHS.map((d, idx) => {
    const x = idx * step + 6;
    const sepX = idx * step;
    return [
      `<circle cx="${sepX}" cy="11" r="0.85" fill="#5d555a" fill-opacity="0.7"/>`,
      `<g transform="translate(${x}, 5)">`,
      `<path d="${d}" fill="none" stroke="#0c0a0b" stroke-width="2.9" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.75"/>`,
      `<path d="${d}" fill="none" stroke="${palette.glow}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.34"/>`,
      `<path d="${d}" fill="none" stroke="${palette.mid}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.88"/>`,
      `<path d="${d}" fill="none" stroke="${palette.core}" stroke-width="0.75" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.92"/>`,
      `</g>`,
    ].join('');
  }).join('');

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#252124"/>`,
    `<line x1="0" y1="0.8" x2="${width}" y2="0.8" stroke="#6c6469" stroke-width="1"/>`,
    `<line x1="0" y1="2.8" x2="${width}" y2="2.8" stroke="#100d0f" stroke-width="1.1"/>`,
    `<line x1="0" y1="4.2" x2="${width}" y2="4.2" stroke="#484145" stroke-width="0.6"/>`,
    `<line x1="0" y1="${height - 4.2}" x2="${width}" y2="${height - 4.2}" stroke="#484145" stroke-width="0.6"/>`,
    `<line x1="0" y1="${height - 2.8}" x2="${width}" y2="${height - 2.8}" stroke="#100d0f" stroke-width="1.1"/>`,
    `<line x1="0" y1="${height - 0.8}" x2="${width}" y2="${height - 0.8}" stroke="#5c5459" stroke-width="1"/>`,
    `<rect x="0" y="4.5" width="${width}" height="${height - 9}" fill="${palette.bandGlow}"/>`,
    runesSvg,
    `</svg>`,
  ].join('');

  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function buildVerticalRuneTileDataUrl(palette: RunePalette): string {
  const step = 24;
  const width = 22;
  const height = step * RUNE_PATHS.length;

  const runesSvg = RUNE_PATHS.map((d, idx) => {
    const y = idx * step + 6;
    const sepY = idx * step;
    return [
      `<circle cx="11" cy="${sepY}" r="0.85" fill="#5d555a" fill-opacity="0.7"/>`,
      `<g transform="translate(5, ${y})">`,
      `<path d="${d}" fill="none" stroke="#0c0a0b" stroke-width="2.9" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.75"/>`,
      `<path d="${d}" fill="none" stroke="${palette.glow}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.34"/>`,
      `<path d="${d}" fill="none" stroke="${palette.mid}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.88"/>`,
      `<path d="${d}" fill="none" stroke="${palette.core}" stroke-width="0.75" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.92"/>`,
      `</g>`,
    ].join('');
  }).join('');

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#252124"/>`,
    `<line x1="0.8" y1="0" x2="0.8" y2="${height}" stroke="#6c6469" stroke-width="1"/>`,
    `<line x1="2.8" y1="0" x2="2.8" y2="${height}" stroke="#100d0f" stroke-width="1.1"/>`,
    `<line x1="4.2" y1="0" x2="4.2" y2="${height}" stroke="#484145" stroke-width="0.6"/>`,
    `<line x1="${width - 4.2}" y1="0" x2="${width - 4.2}" y2="${height}" stroke="#484145" stroke-width="0.6"/>`,
    `<line x1="${width - 2.8}" y1="0" x2="${width - 2.8}" y2="${height}" stroke="#100d0f" stroke-width="1.1"/>`,
    `<line x1="${width - 0.8}" y1="0" x2="${width - 0.8}" y2="${height}" stroke="#5c5459" stroke-width="1"/>`,
    `<rect x="4.5" y="0" width="${width - 9}" height="${height}" fill="${palette.bandGlow}"/>`,
    runesSvg,
    `</svg>`,
  ].join('');

  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function LeatherCornerClasp({
  horizontal,
  vertical,
  compact = false,
}: {
  horizontal: 'left' | 'right';
  vertical: 'top' | 'bottom';
  compact?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const metalGradId = `clasp-${uid}`;
  const scaleX = horizontal === 'left' ? 1 : -1;
  const scaleY = vertical === 'top' ? 1 : -1;
  const sizeClass = compact ? 'w-[28px] h-[28px]' : 'w-[38px] h-[38px]';
  const posClass = [
    vertical === 'top' ? 'top-[-1px]' : 'bottom-[-1px]',
    horizontal === 'left' ? 'left-[-1px]' : 'right-[-1px]',
  ].join(' ');

  return (
    <div
      className={`pointer-events-none select-none absolute z-30 ${sizeClass} ${posClass}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 38 38"
        className="w-full h-full block"
        style={{ transform: `scale(${scaleX}, ${scaleY})` }}
      >
        <defs>
          <linearGradient id={metalGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8b7350" />
            <stop offset="35%" stopColor="#5a4834" />
            <stop offset="72%" stopColor="#35291e" />
            <stop offset="100%" stopColor="#6c583e" />
          </linearGradient>
        </defs>
        {/* Plaque de coin renforcée en laiton/fer vieilli */}
        <path
          d="M1 7 C1 3.5 3.5 1 7 1 H35 L29 8.5 C21 8.5 17 12.5 13 17 C10.5 19.5 8.5 23 8.5 29 L1 35 Z"
          fill={`url(#${metalGradId})`}
          stroke="#19120c"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Liseré biseauté intérieur */}
        <path
          d="M3.2 8 C3.2 5 5 3.2 8 3.2 H29.5 M3.2 8 V29.5"
          fill="none"
          stroke="#d7bc8a"
          strokeOpacity="0.48"
          strokeWidth="0.9"
          strokeLinecap="round"
        />
        <path
          d="M27 7 C19.5 7.5 15.5 11.5 11.8 15.5 C9.2 18.2 7.5 21.5 7 27"
          fill="none"
          stroke="#140e09"
          strokeWidth="1"
          strokeOpacity="0.7"
        />
        {/* Rivets laiton */}
        <circle cx="8" cy="8" r="2.1" fill="#b4925c" stroke="#231910" strokeWidth="0.9" />
        <circle cx="7.4" cy="7.4" r="0.65" fill="#f3deb3" fillOpacity="0.7" />
        <circle cx="22.5" cy="5.5" r="1.4" fill="#9a7b4a" stroke="#231910" strokeWidth="0.8" />
        <circle cx="5.5" cy="22.5" r="1.4" fill="#9a7b4a" stroke="#231910" strokeWidth="0.8" />
      </svg>
    </div>
  );
}

function CornerMedallion({
  palette,
  horizontal,
  vertical,
  showFiligree = true,
}: {
  palette: RunePalette;
  horizontal: 'left' | 'right';
  vertical: 'top' | 'bottom';
  showFiligree?: boolean;
}) {
  const rawId = useId();
  const gradientId = `orb-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const scaleX = horizontal === 'left' ? 1 : -1;
  const scaleY = vertical === 'top' ? 1 : -1;

  return (
    <div className="w-[28px] h-[28px] shrink-0 relative z-10 flex items-center justify-center overflow-visible">
      <svg
        viewBox="0 0 32 32"
        className="w-[30px] h-[30px] shrink-0 block overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={gradientId} cx="42%" cy="38%" r="60%">
            <stop offset="0%" stopColor={palette.core} />
            <stop offset="38%" stopColor={palette.orbInner} />
            <stop offset="100%" stopColor={palette.orbOuter} />
          </radialGradient>
        </defs>

        {/* Rinceaux / filigranes gothiques (V2 uniquement) */}
        {showFiligree && (
          <g transform={`translate(16 16) scale(${scaleX} ${scaleY}) translate(-16 -16)`}>
            <path
              d="M28 24 C34 24, 38 28, 36 33 C34.5 36.5, 30 35.5, 30 32.5 C30 30, 32.5 29.5, 33 31"
              fill="none"
              stroke="#5a4f46"
              strokeWidth="1.25"
              strokeLinecap="round"
              strokeOpacity="0.72"
            />
            <path
              d="M24 28 C24 34, 28 38, 33 36 C36.5 34.5, 35.5 30, 32.5 30"
              fill="none"
              stroke="#5a4f46"
              strokeWidth="1.25"
              strokeLinecap="round"
              strokeOpacity="0.72"
            />
            <path
              d="M27 27 L34.5 34.5"
              fill="none"
              stroke="#362c24"
              strokeWidth="0.9"
              strokeOpacity="0.48"
            />
            <circle cx="35.2" cy="35.2" r="1.35" fill={palette.mid} fillOpacity="0.7" />
          </g>
        )}

        {/* Cadre métallique octogonal en étain forgé */}
        <path
          d="M5 2H27L30 5V27L27 30H5L2 27V5L5 2Z"
          fill="#2a2629"
          stroke="#6a6267"
          strokeWidth="1.2"
        />
        <path
          d="M6.5 4.2H25.5L27.8 6.5V25.5L25.5 27.8H6.5L4.2 25.5V6.5L6.5 4.2Z"
          fill="none"
          stroke="#120f11"
          strokeWidth="0.9"
        />
        <circle
          cx="16"
          cy="16"
          r="11.4"
          fill="#151214"
          stroke="#726a70"
          strokeWidth="1.3"
        />
        <circle
          cx="16"
          cy="16"
          r="9"
          fill={`url(#${gradientId})`}
          stroke="#191518"
          strokeWidth="1"
        />
        {/* Rune Algiz centrale gravée */}
        <path
          d="M16 9.5V22.5M11.8 13.5L16 16.5L20.2 13.5"
          fill="none"
          stroke={palette.core}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

function SpineCornerCap({
  side,
  vertical,
  showFiligree = true,
}: {
  side: 'left' | 'right';
  vertical: 'top' | 'bottom';
  showFiligree?: boolean;
}) {
  const scaleX = side === 'left' ? 1 : -1;
  const scaleY = vertical === 'top' ? 1 : -1;

  return (
    <div className="w-[24px] h-[28px] shrink-0 flex items-center justify-center relative z-10 overflow-visible">
      <svg
        viewBox="0 0 24 28"
        className="w-[24px] h-[28px] block overflow-visible"
        style={{ transform: `scale(${scaleX}, ${scaleY})` }}
        aria-hidden="true"
      >
        {/* Corps métallique raccordant le bandeau horizontal au filet vertical reliure */}
        <path
          d="M0 3.5 H15.5 C19.5 3.5 22.5 6.5 22.5 10.5 V28 H16.5 V25.5 C16.5 24.8 16 24.5 15.2 24.5 H0 Z"
          fill="#242023"
        />
        {/* Bordure métallique extérieure & liseré clair */}
        <path
          d="M0 4 H15.5 C19.3 4 22 6.7 22 10.5 V28"
          fill="none"
          stroke="#6b6368"
          strokeWidth="1.2"
        />
        <path
          d="M0 24 H14.8 C16 24 17 24.9 17 26 V28"
          fill="none"
          stroke="#635b60"
          strokeWidth="1.2"
        />
        {/* Sillon sombre intérieur & volute gothique vers le parchemin */}
        <path
          d="M0 6.5 H14.8 C17.5 6.5 19.5 8.5 19.5 11 V28"
          fill="none"
          stroke="#110f11"
          strokeWidth="1"
        />
        {showFiligree && (
          <path
            d="M9 24.5 C6.5 28.5, 2 29.5, -1 27.5"
            fill="none"
            stroke="#564a40"
            strokeWidth="1.15"
            strokeLinecap="round"
            strokeOpacity="0.65"
          />
        )}
        <circle
          cx="11.5"
          cy="14"
          r="3.2"
          fill="#3c363b"
          stroke="#726a70"
          strokeWidth="1"
        />
        <circle cx="11.5" cy="14" r="1.1" fill="#151214" />
      </svg>
    </div>
  );
}

function GrimoireTitleOrnament() {
  return (
    <div
      className="flex items-center justify-center mt-1.5 select-none pointer-events-none"
      aria-hidden="true"
    >
      <svg viewBox="0 0 360 16" className="w-[300px] h-[14px] block">
        <defs>
          <linearGradient id="grimoire-title-rule" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#d4b572" stopOpacity="0" />
            <stop offset="28%" stopColor="#d4b572" stopOpacity="0.55" />
            <stop offset="50%" stopColor="#f3dfa6" stopOpacity="0.85" />
            <stop offset="72%" stopColor="#d4b572" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#d4b572" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line
          x1="8"
          y1="8"
          x2="162"
          y2="8"
          stroke="url(#grimoire-title-rule)"
          strokeWidth="1.1"
        />
        <line
          x1="198"
          y1="8"
          x2="352"
          y2="8"
          stroke="url(#grimoire-title-rule)"
          strokeWidth="1.1"
        />
        <path
          d="M167 8 C170 4, 173 4, 175 8 C173 12, 170 12, 167 8 Z"
          fill="none"
          stroke="#d4b572"
          strokeOpacity="0.65"
          strokeWidth="0.9"
        />
        <path
          d="M193 8 C190 4, 187 4, 185 8 C187 12, 190 12, 193 8 Z"
          fill="none"
          stroke="#d4b572"
          strokeOpacity="0.65"
          strokeWidth="0.9"
        />
        <polygon
          points="180,2.8 185.2,8 180,13.2 174.8,8"
          fill="#d8ba76"
          fillOpacity="0.85"
          stroke="#4f3b16"
          strokeWidth="0.8"
        />
      </svg>
    </div>
  );
}

function GrimoireBlankWatermark({ palette }: { palette: RunePalette }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center py-12 opacity-30 select-none pointer-events-none">
      <svg
        viewBox="0 0 180 180"
        className="w-40 h-40"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="90"
          cy="90"
          r="72"
          stroke="#6b5234"
          strokeWidth="1.2"
          strokeDasharray="4 4"
        />
        <circle cx="90" cy="90" r="54" stroke="#6b5234" strokeWidth="1" />
        <polygon
          points="90,26 146,124 34,124"
          stroke="#6b5234"
          strokeWidth="1.1"
        />
        <polygon
          points="90,154 146,56 34,56"
          stroke="#6b5234"
          strokeWidth="1.1"
        />
        <circle
          cx="90"
          cy="90"
          r="14"
          stroke={palette.glow}
          strokeWidth="1.3"
          strokeOpacity="0.65"
        />
        <circle cx="90" cy="90" r="4" fill="#6b5234" />
      </svg>
    </div>
  );
}

function GrimoireSectionBlock({
  section,
  sheet,
  themeVersion,
}: {
  section: Section;
  sheet: CharacterSheet;
  themeVersion: ThemeVersion;
}) {
  const isV1 = themeVersion === 'v1';
  const density = sheet.layoutDensity;
  const densityClasses = SECTION_DENSITY_CLASSES[density];
  const orphanJustifyClass = resolveOrphanJustifyClass(
    section.orphanAlign,
    sheet.orphanAlign
  );

  return (
    <section className="w-full min-w-0">
      <div className={densityClasses.sectionTitleMarginClass}>
        <h2
          className={[
            'font-display font-small-caps font-semibold tracking-[0.04em] text-[#140f0b]',
            densityClasses.sectionTitleClass,
          ].join(' ')}
        >
          {section.title.replace(/\s+:$/, '\u00A0:')}
        </h2>
        {/* Filet calligraphique discret structurant la section (V2 uniquement) */}
        {!isV1 && (
          <div
            className="mt-0.5 flex items-center gap-1.5 select-none pointer-events-none"
            aria-hidden="true"
          >
            <span
              className="w-1.5 h-1.5 rotate-45 border border-[#5e462a]/70 bg-[#9b7847]/45 shrink-0"
            />
            <span
              className="flex-1 h-[1px]"
              style={{
                background:
                  'linear-gradient(90deg, rgba(84, 62, 34, 0.52) 0%, rgba(84, 62, 34, 0.16) 55%, rgba(84, 62, 34, 0) 100%)',
              }}
            />
          </div>
        )}
      </div>

      {section.skills.length > 0 ? (
        <div
          className={`flex flex-wrap ${orphanJustifyClass} items-start book-skills-grid`}
          style={getSkillFlexContainerStyle(density)}
        >
          {section.skills.map((skill) => (
            <SkillCard
              key={skill.id}
              skill={skill}
              density={density}
              sectionId={section.id}
              sheetFontScale={sheet.skillFontScale}
              sheetTitleFontScale={sheet.skillTitleFontScale}
              sheetDescFontScale={sheet.skillDescFontScale}
              sectionFontScale={section.fontScale}
              sectionTitleFontScale={section.titleFontScale}
              sectionDescFontScale={section.descFontScale}
              variant="grimoire"
              themeVersion={themeVersion}
              textTone="dark"
              compactMode={resolveSkillCompact(skill, sheet)}
              showShortDescription={sheet.showShortDescription ?? true}
              style={getSkillFlexItemStyle(
                section.columnsCount,
                skill.isFeatured
              )}
            />
          ))}
        </div>
      ) : (
        <p className="text-xs italic text-[#6d5940] py-2">
          Aucune compétence dans cette section.
        </p>
      )}
    </section>
  );
}

function GrimoirePage({
  side,
  palette,
  horizontalTile,
  verticalTile,
  parchmentTexture,
  isV1 = false,
  pageSlot,
  pageIndex,
  compactMobile = false,
  children,
}: {
  side: 'left' | 'right';
  palette: RunePalette;
  horizontalTile: string;
  verticalTile: string;
  parchmentTexture: string;
  isV1?: boolean;
  pageSlot?: 'left' | 'right';
  pageIndex?: number;
  compactMobile?: boolean;
  children: React.ReactNode;
}) {
  const isLeft = side === 'left';

  const v1ParchmentStyle: CSSProperties = {
    backgroundColor: '#dfd0b0',
    backgroundImage: isLeft
      ? [
          'radial-gradient(ellipse at 28% 22%, rgba(255, 250, 236, 0.36) 0%, transparent 56%)',
          'radial-gradient(ellipse at 72% 78%, rgba(164, 130, 82, 0.16) 0%, transparent 52%)',
          'radial-gradient(ellipse at 12% 85%, rgba(124, 92, 52, 0.18) 0%, transparent 45%)',
          'linear-gradient(90deg, #cdb58b 0%, #e1d2b3 8%, #e5d8bc 62%, #d8c39d 90%, #bfa379 100%)',
        ].join(', ')
      : [
          'radial-gradient(ellipse at 70% 24%, rgba(255, 250, 236, 0.36) 0%, transparent 56%)',
          'radial-gradient(ellipse at 32% 76%, rgba(164, 130, 82, 0.16) 0%, transparent 52%)',
          'radial-gradient(ellipse at 88% 85%, rgba(124, 92, 52, 0.18) 0%, transparent 45%)',
          'linear-gradient(90deg, #bfa379 0%, #d8c39d 10%, #e5d8bc 38%, #e1d2b3 92%, #cdb58b 100%)',
        ].join(', '),
  };

  const bgLayers = [
    ...(parchmentTexture ? [parchmentTexture] : []),
    // Vignettage vieilli organique sur les bords haut/bas
    'linear-gradient(180deg, rgba(132, 100, 56, 0.17) 0%, rgba(132, 100, 56, 0) 9%, rgba(132, 100, 56, 0) 91%, rgba(118, 86, 46, 0.2) 100%)',
    ...(isLeft
      ? [
          'radial-gradient(ellipse at 28% 22%, rgba(255, 250, 236, 0.34) 0%, transparent 56%)',
          'radial-gradient(ellipse at 72% 78%, rgba(164, 130, 82, 0.16) 0%, transparent 52%)',
          'radial-gradient(ellipse at 12% 85%, rgba(124, 92, 52, 0.18) 0%, transparent 45%)',
          // Courbure réaliste : léger reflet lumineux avant la plongée dans l'ombre de reliure
          'linear-gradient(90deg, #bfa478 0%, #d9c49d 6%, #e6d8bc 46%, #efe4cd 80%, #e7d9bc 88%, #cdb187 96%, #ab8b5f 100%)',
        ]
      : [
          'radial-gradient(ellipse at 70% 24%, rgba(255, 250, 236, 0.34) 0%, transparent 56%)',
          'radial-gradient(ellipse at 32% 76%, rgba(164, 130, 82, 0.16) 0%, transparent 52%)',
          'radial-gradient(ellipse at 88% 85%, rgba(124, 92, 52, 0.18) 0%, transparent 45%)',
          'linear-gradient(90deg, #ab8b5f 0%, #cdb187 4%, #e7d9bc 12%, #efe4cd 20%, #e6d8bc 54%, #d9c49d 94%, #bfa478 100%)',
        ]),
  ];

  const bgRepeats = parchmentTexture
    ? 'repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat'
    : 'no-repeat, no-repeat, no-repeat, no-repeat, no-repeat';
  const bgSizes = parchmentTexture
    ? '256px 256px, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%'
    : '100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%';

  const v2ParchmentStyle: CSSProperties = {
    backgroundColor: '#dfd0b0',
    backgroundImage: bgLayers.join(', '),
    backgroundRepeat: bgRepeats,
    backgroundSize: bgSizes,
  };

  const parchmentStyle = isV1 ? v1ParchmentStyle : v2ParchmentStyle;

  return (
    <div
      data-book-page-slot={pageSlot}
      data-book-page-index={pageIndex}
      className="relative flex-1 flex flex-col min-w-0 book-page-face"
      style={parchmentStyle}
    >
      {/* Marge parchemin autour du cadre runique */}
      <div
        className={[
          'flex-1 flex flex-col',
          compactMobile
            ? isLeft
              ? 'py-2 pl-2 pr-2.5'
              : 'py-2 pl-2.5 pr-2'
            : isLeft
              ? 'py-3 pl-3.5 pr-4'
              : 'py-3 pl-4 pr-3.5',
        ].join(' ')}
      >
        {/* Bandeau runique supérieur extensible */}
        <div className="flex items-center">
          {isLeft ? (
            <>
              <CornerMedallion
                palette={palette}
                horizontal="left"
                vertical="top"
                showFiligree={!isV1}
              />
              <div className="flex-1 h-[22px] -mx-1 px-[6px] bg-[#252124] border-y border-[#5c5459]">
                <div
                  className="w-full h-full"
                  style={{
                    backgroundImage: horizontalTile,
                    backgroundRepeat: 'repeat-x',
                    backgroundPosition: 'left center',
                  }}
                />
              </div>
              <SpineCornerCap side="left" vertical="top" showFiligree={!isV1} />
            </>
          ) : (
            <>
              <SpineCornerCap side="right" vertical="top" showFiligree={!isV1} />
              <div className="flex-1 h-[22px] -mx-1 px-[6px] bg-[#252124] border-y border-[#5c5459]">
                <div
                  className="w-full h-full"
                  style={{
                    backgroundImage: horizontalTile,
                    backgroundRepeat: 'repeat-x',
                    backgroundPosition: 'right center',
                  }}
                />
              </div>
              <CornerMedallion
                palette={palette}
                horizontal="right"
                vertical="top"
                showFiligree={!isV1}
              />
            </>
          )}
        </div>

        {/* Corps central extensible verticalement à l'infini */}
        <div
          className={[
            'flex-1 flex items-stretch',
            compactMobile ? 'min-h-[420px]' : 'min-h-[680px]',
          ].join(' ')}
        >
          {/* Bande runique verticale extérieure (page gauche) */}
          {isLeft && (
            <div className="w-[22px] shrink-0 mx-[3px] -my-1 py-[6px] bg-[#252124] border-x border-[#5c5459]">
              <div
                className="w-full h-full"
                style={{
                  backgroundImage: verticalTile,
                  backgroundRepeat: 'repeat-y',
                  backgroundPosition: 'center top',
                }}
              />
            </div>
          )}

          {/* Filet ornemental côté reliure (page droite) */}
          {!isLeft && (
            <div
              className="w-[6px] shrink-0 ml-[1px] -my-[3px] border-l border-r border-[#635b60]"
              style={{
                backgroundColor: '#242023',
                backgroundImage:
                  'linear-gradient(90deg, transparent 1.5px, #110f11 1.5px, #110f11 2.5px, transparent 2.5px)',
              }}
            />
          )}

          {/* Zone de contenu parchemin */}
          <div
            className={[
              'flex-1 min-w-0 flex flex-col justify-between',
              compactMobile
                ? 'py-3.5 px-3'
                : isLeft
                  ? 'py-5 pl-6 pr-8'
                  : 'py-5 pl-8 pr-6',
            ].join(' ')}
          >
            {children}
          </div>

          {/* Filet ornemental côté reliure (page gauche) */}
          {isLeft && (
            <div
              className="w-[6px] shrink-0 mr-[1px] -my-[3px] border-l border-r border-[#635b60]"
              style={{
                backgroundColor: '#242023',
                backgroundImage:
                  'linear-gradient(90deg, transparent 1.5px, #110f11 1.5px, #110f11 2.5px, transparent 2.5px)',
              }}
            />
          )}

          {/* Bande runique verticale extérieure (page droite) */}
          {!isLeft && (
            <div className="w-[22px] shrink-0 mx-[3px] -my-1 py-[6px] bg-[#252124] border-x border-[#5c5459]">
              <div
                className="w-full h-full"
                style={{
                  backgroundImage: verticalTile,
                  backgroundRepeat: 'repeat-y',
                  backgroundPosition: 'center top',
                }}
              />
            </div>
          )}
        </div>

        {/* Bandeau runique inférieur extensible */}
        <div className="flex items-center">
          {isLeft ? (
            <>
              <CornerMedallion
                palette={palette}
                horizontal="left"
                vertical="bottom"
                showFiligree={!isV1}
              />
              <div className="flex-1 h-[22px] -mx-1 px-[6px] bg-[#252124] border-y border-[#5c5459]">
                <div
                  className="w-full h-full"
                  style={{
                    backgroundImage: horizontalTile,
                    backgroundRepeat: 'repeat-x',
                    backgroundPosition: 'left center',
                  }}
                />
              </div>
              <SpineCornerCap side="left" vertical="bottom" showFiligree={!isV1} />
            </>
          ) : (
            <>
              <SpineCornerCap side="right" vertical="bottom" showFiligree={!isV1} />
              <div className="flex-1 h-[22px] -mx-1 px-[6px] bg-[#252124] border-y border-[#5c5459]">
                <div
                  className="w-full h-full"
                  style={{
                    backgroundImage: horizontalTile,
                    backgroundRepeat: 'repeat-x',
                    backgroundPosition: 'right center',
                  }}
                />
              </div>
              <CornerMedallion
                palette={palette}
                horizontal="right"
                vertical="bottom"
                showFiligree={!isV1}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export interface GrimoirePageSurfaceProps {
  sheet: CharacterSheet;
  pageIndex: number;
  side: 'left' | 'right';
  sections: Section[];
  showStats: boolean;
  pageTitle?: string;
  isBlankTrailingPage?: boolean;
  pageSlot?: 'left' | 'right';
  compactMobile?: boolean;
}

/**
 * Rend une face individuelle de page du Grimoire (réutilisée par les double-pages et l'animation 3D).
 */
export function GrimoirePageSurface({
  sheet,
  pageIndex,
  side,
  sections,
  showStats,
  pageTitle,
  isBlankTrailingPage = false,
  pageSlot,
  compactMobile = false,
}: GrimoirePageSurfaceProps) {
  const themeVersion: ThemeVersion = sheet.themeVersion ?? 'v2';
  const isV1 = themeVersion === 'v1';
  const accent = sheet.runeAccent ?? 'violet';
  const palette = RUNE_PALETTES[accent];
  const horizontalTile = buildHorizontalRuneTileDataUrl(palette);
  const verticalTile = buildVerticalRuneTileDataUrl(palette);
  const { parchmentTexture } = getProceduralTextures();
  const densityClasses = SECTION_DENSITY_CLASSES[sheet.layoutDensity];

  const trimmedPageTitle = pageTitle?.trim();
  const pageFooterText = trimmedPageTitle
    ? `${trimmedPageTitle} · ${pageIndex + 1}`
    : `${pageIndex + 1}`;

  return (
    <GrimoirePage
      side={side}
      palette={palette}
      horizontalTile={horizontalTile}
      verticalTile={verticalTile}
      parchmentTexture={parchmentTexture}
      isV1={isV1}
      pageSlot={pageSlot}
      pageIndex={pageIndex}
      compactMobile={compactMobile}
    >
      {isBlankTrailingPage ? (
        <GrimoireBlankWatermark palette={palette} />
      ) : (
        <div className="flex-1 flex flex-col justify-between min-w-0">
          <div className={densityClasses.sectionStackGapClass}>
            {sections.map((section) => (
              <GrimoireSectionBlock
                key={section.id}
                section={section}
                sheet={sheet}
                themeVersion={themeVersion}
              />
            ))}
          </div>

          {showStats && sheet.stats.length > 0 && (
            <div className="mt-7 pt-2">
              <StatsBlock
                title={sheet.statsTitle}
                stats={sheet.stats}
                density={sheet.layoutDensity}
                columns={compactMobile ? 1 : sheet.stats.length >= 4 ? 2 : 1}
                align="center"
                variant={isV1 ? 'classic' : 'grimoire'}
                orphanAlign={sheet.statsOrphanAlign}
              />
            </div>
          )}
        </div>
      )}

      {/* Numéro / titre discret en pied de page */}
      <footer
        className={[
          'pt-4 mt-3 font-display text-[11px] font-semibold tracking-[0.12em] text-[#554026]/85 select-none',
          compactMobile
            ? 'text-center'
            : side === 'left'
              ? 'text-left'
              : 'text-right',
        ].join(' ')}
      >
        {pageFooterText}
      </footer>
    </GrimoirePage>
  );
}

function buildLeatherCoverStyle(leatherTexture: string): CSSProperties {
  const baseGrad =
    'linear-gradient(180deg, #4f3828 0%, #332217 12%, #251810 85%, #180f0a 100%)';
  return {
    backgroundColor: '#251810',
    backgroundImage: leatherTexture
      ? `${leatherTexture}, ${baseGrad}`
      : baseGrad,
    backgroundRepeat: leatherTexture ? 'repeat, no-repeat' : 'no-repeat',
    backgroundSize: leatherTexture ? '256px 256px, 100% 100%' : '100% 100%',
    border: '1px solid #6b4e39',
    boxShadow:
      '0 18px 34px rgba(0, 0, 0, 0.78), 0 6px 14px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 218, 170, 0.22), inset 0 0 14px rgba(10, 5, 2, 0.55)',
  };
}

function buildStackedPageEdgesStyle(isDoublePage: boolean): CSSProperties {
  // Strates verticales de pages empilées uniquement sur les bords gauche & droit
  const layers = [
    'repeating-linear-gradient(90deg, #d7c097 0px, #d7c097 1.3px, #7b603b 1.3px, #7b603b 2.2px)',
    isDoublePage
      ? 'linear-gradient(90deg, #886c45 0%, #c9b086 1.2%, #685031 2.4%, rgba(28, 18, 8, 0.85) 3.5%, rgba(28, 18, 8, 0.85) 96.5%, #685031 97.6%, #c9b086 98.8%, #886c45 100%)'
      : 'linear-gradient(90deg, #886c45 0%, #c9b086 3%, #685031 6%, rgba(28, 18, 8, 0.85) 8%, rgba(28, 18, 8, 0.85) 92%, #685031 94%, #c9b086 97%, #886c45 100%)',
  ];

  return {
    backgroundColor: '#24170f',
    backgroundImage: layers.join(', '),
    boxShadow:
      '0 -3px 6px rgba(6, 3, 1, 0.85), 0 4px 8px rgba(6, 3, 1, 0.9), inset 0 0 0 1px rgba(24, 15, 8, 0.82)',
  };
}

export function GrimoireTheme({
  sheet,
  spreadIndex = 0,
  singlePageIndex,
  mobileFluid = false,
}: GrimoireThemeProps) {
  const themeVersion: ThemeVersion = sheet.themeVersion ?? 'v2';
  const isV1 = themeVersion === 'v1';

  const {
    pages,
    sectionsByPage,
    statsPageIndex,
    spreadCount,
  } = distributeSheetByPages(sheet);
  const { parchmentTexture, leatherTexture } = getProceduralTextures();

  const v1LeatherStyle: CSSProperties = {
    background:
      'linear-gradient(180deg, #4b3526 0%, #2f2017 12%, #241811 85%, #19100b 100%)',
    border: '1px solid #5e4433',
    boxShadow:
      '0 18px 34px rgba(0, 0, 0, 0.78), 0 6px 14px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 224, 186, 0.16)',
  };

  const v1EdgesStyle = (isDoublePage: boolean): CSSProperties => ({
    background: isDoublePage
      ? 'linear-gradient(90deg, #8e7552 0%, #bfa67f 1.5%, #5e4a31 3%, #bfa67f 50%, #5e4a31 97%, #bfa67f 98.5%, #8e7552 100%)'
      : 'linear-gradient(90deg, #8e7552 0%, #bfa67f 3%, #5e4a31 6%, #bfa67f 94%, #8e7552 100%)',
    boxShadow:
      '0 4px 10px rgba(0, 0, 0, 0.65), inset 0 0 0 1px rgba(48, 34, 20, 0.65)',
  });

  const outerBgStyle: CSSProperties = isV1
    ? {
        background:
          'radial-gradient(ellipse at 50% 0%, #101728 0%, #060913 58%, #020307 100%)',
      }
    : {
        backgroundColor: '#070609',
        backgroundImage:
          'radial-gradient(ellipse 64% 52% at 50% 48%, rgba(168, 128, 72, 0.08) 0%, rgba(7, 6, 9, 0) 66%)',
        backgroundRepeat: 'no-repeat',
      };

  const clampedSpreadIndex = Math.max(
    0,
    Math.min(spreadIndex, Math.max(0, spreadCount - 1))
  );

  // Mode 1 page fluide (téléphone / écran étroit < 900px)
  if (singlePageIndex !== undefined) {
    const clampedPageIdx = Math.max(
      0,
      Math.min(singlePageIndex, Math.max(0, pages.length - 1))
    );
    const pageSide: 'left' | 'right' =
      clampedPageIdx % 2 === 0 ? 'left' : 'right';
    const pageSections = sectionsByPage[clampedPageIdx] ?? [];
    const showStatsInline =
      sheet.stats.length > 0 &&
      (sheet.statsPlacement === 'bottom'
        ? Math.floor(statsPageIndex / 2) === Math.floor(clampedPageIdx / 2) &&
          (clampedPageIdx % 2 === 0 ||
            clampedPageIdx === statsPageIndex)
        : statsPageIndex === clampedPageIdx);

    return (
      <div
        data-book-single-page={clampedPageIdx}
        data-theme-version={themeVersion}
        className={[
          mobileFluid
            ? 'w-full max-w-[540px] mx-auto px-3 pt-4 pb-10 book-mobile-fluid'
            : 'w-[760px] px-10 pt-8 pb-14',
          'select-none',
        ].join(' ')}
        style={outerBgStyle}
      >
        {sheet.sheetTitle.trim().length > 0 && (
          <header className="text-center mb-3">
            <h1
              className={[
                'font-display font-bold uppercase tracking-[0.1em] leading-tight text-[#e8d9b5]',
                mobileFluid ? 'text-[22px]' : 'text-[30px]',
              ].join(' ')}
              style={{
                textShadow:
                  '0 2px 6px rgba(0, 0, 0, 0.9), 0 0 18px rgba(212, 175, 102, 0.16)',
              }}
            >
              {sheet.sheetTitle}
            </h1>
            {!mobileFluid && !isV1 && <GrimoireTitleOrnament />}
          </header>
        )}

        <div
          className={[
            'relative rounded-[10px]',
            isV1 ? 'p-[8px]' : 'px-[9px] py-[7px]',
          ].join(' ')}
          style={isV1 ? v1LeatherStyle : buildLeatherCoverStyle(leatherTexture)}
        >
          {!isV1 && (
            <>
              <LeatherCornerClasp horizontal="left" vertical="top" compact={mobileFluid} />
              <LeatherCornerClasp horizontal="right" vertical="top" compact={mobileFluid} />
              <LeatherCornerClasp horizontal="left" vertical="bottom" compact={mobileFluid} />
              <LeatherCornerClasp horizontal="right" vertical="bottom" compact={mobileFluid} />
            </>
          )}

          <div
            className={[
              'relative',
              isV1
                ? 'rounded-[4px] p-[3px]'
                : 'rounded-[3px] px-[5px] py-0 border-y border-[#1a110a]',
            ].join(' ')}
            style={isV1 ? v1EdgesStyle(false) : buildStackedPageEdgesStyle(false)}
          >
            <div className="relative flex items-stretch rounded-[2px] overflow-hidden">
              <GrimoirePageSurface
                sheet={sheet}
                pageIndex={clampedPageIdx}
                side={pageSide}
                sections={pageSections}
                showStats={showStatsInline}
                pageTitle={pages[clampedPageIdx]?.title}
                compactMobile={mobileFluid}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const leftPageIndex = clampedSpreadIndex * 2;
  const rightPageIndex = leftPageIndex + 1;
  const hasRightPageContent = rightPageIndex < pages.length;

  const leftSections = sectionsByPage[leftPageIndex] ?? [];
  const rightSections = hasRightPageContent
    ? (sectionsByPage[rightPageIndex] ?? [])
    : [];

  const statsSpreadIndex = Math.floor(statsPageIndex / 2);
  const showLeftStats =
    sheet.statsPlacement !== 'bottom' &&
    statsPageIndex === leftPageIndex &&
    sheet.stats.length > 0;
  const showRightStats =
    hasRightPageContent &&
    sheet.statsPlacement !== 'bottom' &&
    statsPageIndex === rightPageIndex &&
    sheet.stats.length > 0;
  const showBottomStats =
    sheet.statsPlacement === 'bottom' &&
    statsSpreadIndex === clampedSpreadIndex &&
    sheet.stats.length > 0;

  return (
    <div
      data-book-spread={clampedSpreadIndex}
      data-theme-version={themeVersion}
      className={[
        'w-[1580px] px-14 pt-8 pb-16 select-none book-spread-root',
        mobileFluid ? 'book-mobile-fluid' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={outerBgStyle}
    >
      {/* Titre global centré au-dessus du grimoire */}
      {sheet.sheetTitle.trim().length > 0 && (
        <header className="text-center mb-4">
          <h1
            className="font-display font-bold uppercase tracking-[0.11em] text-[38px] leading-tight text-[#e8d9b5] book-sheet-title"
            style={{
              textShadow:
                '0 2px 6px rgba(0, 0, 0, 0.9), 0 0 18px rgba(212, 175, 102, 0.16)',
            }}
          >
            {sheet.sheetTitle}
          </h1>
          {!isV1 && <GrimoireTitleOrnament />}
        </header>
      )}

      {/* Couverture cuir sombre du grimoire */}
      <div
        className={[
          'relative rounded-[10px] book-leather-cover',
          isV1 ? 'p-[13px]' : 'px-[14px] py-[11px]',
        ].join(' ')}
        style={isV1 ? v1LeatherStyle : buildLeatherCoverStyle(leatherTexture)}
      >
        {!isV1 && (
          <>
            <LeatherCornerClasp horizontal="left" vertical="top" />
            <LeatherCornerClasp horizontal="right" vertical="top" />
            <LeatherCornerClasp horizontal="left" vertical="bottom" />
            <LeatherCornerClasp horizontal="right" vertical="bottom" />

            {/* Encoches naturelles de la reliure centrale en haut et en bas sur la couverture cuir */}
            <div
              data-book-spine="true"
              className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[68px] h-[11px] z-20"
              style={{
                background:
                  'linear-gradient(90deg, rgba(16, 9, 4, 0) 0%, rgba(16, 9, 4, 0.42) 36%, rgba(6, 3, 1, 0.82) 50%, rgba(16, 9, 4, 0.42) 64%, rgba(16, 9, 4, 0) 100%)',
              }}
            />
            <div
              data-book-spine="true"
              className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-[68px] h-[11px] z-20"
              style={{
                background:
                  'linear-gradient(90deg, rgba(16, 9, 4, 0) 0%, rgba(16, 9, 4, 0.42) 36%, rgba(6, 3, 1, 0.82) 50%, rgba(16, 9, 4, 0.42) 64%, rgba(16, 9, 4, 0) 100%)',
              }}
            />
          </>
        )}

        {/* Tranche de pages : unie en V1, strates latérales uniquement en V2 */}
        <div
          className={[
            'relative book-page-edges',
            isV1
              ? 'rounded-[4px] p-[5px]'
              : 'rounded-[3px] px-[9px] py-0 border-y border-[#1a110a]',
          ].join(' ')}
          style={isV1 ? v1EdgesStyle(true) : buildStackedPageEdgesStyle(true)}
        >

          {/* Double page ouverte */}
          <div
            data-book-spread-pages="true"
            className="relative flex items-stretch rounded-[2px] overflow-hidden book-spread-row"
          >
            <GrimoirePageSurface
              sheet={sheet}
              pageIndex={leftPageIndex}
              side="left"
              pageSlot="left"
              sections={leftSections}
              showStats={showLeftStats}
              pageTitle={pages[leftPageIndex]?.title}
            />

            <GrimoirePageSurface
              sheet={sheet}
              pageIndex={rightPageIndex}
              side="right"
              pageSlot="right"
              sections={rightSections}
              showStats={showRightStats}
              pageTitle={pages[rightPageIndex]?.title}
              isBlankTrailingPage={!hasRightPageContent}
            />

            {/* Reliure centrale réaliste : creux profond au pli + reflet doux latéral */}
            <div
              data-book-spine="true"
              className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[84px] z-20"
              style={{
                background:
                  'linear-gradient(90deg, rgba(255, 248, 232, 0) 0%, rgba(255, 246, 224, 0.08) 14%, rgba(46, 28, 14, 0.14) 28%, rgba(24, 13, 6, 0.44) 44%, rgba(12, 6, 2, 0.76) 50%, rgba(24, 13, 6, 0.44) 56%, rgba(46, 28, 14, 0.14) 72%, rgba(255, 246, 224, 0.08) 86%, rgba(255, 248, 232, 0) 100%)',
              }}
            />
            <div
              data-book-spine="true"
              className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[2px] z-20"
              style={{
                background: 'rgba(10, 5, 2, 0.85)',
              }}
            />
          </div>

          {/* Placement "bottom" : cartouche parchemin encadré centré en bas du grimoire */}
          {showBottomStats && (
            <div
              data-book-bottom-stats-page={statsPageIndex}
              className="relative z-30 border-t border-[#7c6442]/75 px-10 py-4 flex justify-center overflow-hidden book-bottom-stats"
              style={{
                backgroundColor: '#d9c6a2',
                backgroundImage:
                  !isV1 && parchmentTexture
                    ? `${parchmentTexture}, linear-gradient(180deg, #d5bf97 0%, #e1d2b3 45%, #cbb286 100%)`
                    : 'linear-gradient(180deg, #d5bf97 0%, #e1d2b3 45%, #cbb286 100%)',
                backgroundRepeat:
                  !isV1 && parchmentTexture ? 'repeat, no-repeat' : 'no-repeat',
                backgroundSize:
                  !isV1 && parchmentTexture
                    ? '256px 256px, 100% 100%'
                    : '100% 100%',
                boxShadow: 'inset 0 6px 14px rgba(48, 30, 14, 0.16)',
              }}
            >
              {/* Prolongement subtil de la reliure centrale derrière le cartouche */}
              <div
                data-book-spine="true"
                className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[76px] opacity-40"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(46, 28, 14, 0) 0%, rgba(46, 28, 14, 0.18) 25%, rgba(14, 7, 3, 0.6) 50%, rgba(46, 28, 14, 0.18) 75%, rgba(46, 28, 14, 0) 100%)',
                }}
              />
              <div
                className="relative z-10 rounded-[4px] border border-[#735b3a]/75 px-10 py-3.5"
                style={{
                  backgroundColor: '#e5d6b7',
                  backgroundImage:
                    !isV1 && parchmentTexture
                      ? `${parchmentTexture}, linear-gradient(180deg, #ebe0c7 0%, #dfcfad 100%)`
                      : 'linear-gradient(180deg, #ebe0c7 0%, #dfcfad 100%)',
                  backgroundRepeat:
                    !isV1 && parchmentTexture ? 'repeat, no-repeat' : 'no-repeat',
                  backgroundSize:
                    !isV1 && parchmentTexture
                      ? '256px 256px, 100% 100%'
                      : '100% 100%',
                  boxShadow:
                    'inset 0 0 0 1px rgba(255, 248, 230, 0.55), 0 2px 8px rgba(42, 28, 12, 0.22)',
                }}
              >
                <StatsBlock
                  title={sheet.statsTitle}
                  stats={sheet.stats}
                  density={sheet.layoutDensity}
                  columns={sheet.stats.length >= 3 ? 2 : 1}
                  align="center"
                  variant={isV1 ? 'classic' : 'grimoire'}
                  orphanAlign={sheet.statsOrphanAlign}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
