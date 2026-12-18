import { useId, type CSSProperties } from 'react';
import { SkillCard } from '../components/canvas/SkillCard';
import { StatsBlock } from '../components/canvas/StatsBlock';
import {
  resolveSkillCompact,
  type CharacterSheet,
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

export interface ScrollThemeProps {
  sheet: CharacterSheet;
  pageIndex?: number;
  mobileFluid?: boolean;
}

function sanitizeSvgId(rawId: string): string {
  return rawId.replace(/[^a-zA-Z0-9_-]/g, '');
}

function LeftParchmentCylinderV1() {
  const uid = sanitizeSvgId(useId());
  const topRimId = `scroll-v1-top-rim-${uid}`;
  const topFaceId = `scroll-v1-top-face-${uid}`;
  const botCapId = `scroll-v1-bot-cap-${uid}`;
  const botShadeId = `scroll-v1-bot-shade-${uid}`;

  return (
    <div className="w-[108px] shrink-0 relative z-20 flex flex-col">
      <div className="h-[46px] shrink-0 relative z-10 -mb-[14px]">
        <svg viewBox="0 0 108 46" className="w-full h-full block" aria-hidden="true">
          <defs>
            <linearGradient id={topRimId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#7c5e1a" />
              <stop offset="14%" stopColor="#b79030" />
              <stop offset="32%" stopColor="#e5cd6f" />
              <stop offset="47%" stopColor="#f6ebaa" />
              <stop offset="66%" stopColor="#dfc363" />
              <stop offset="86%" stopColor="#ad872b" />
              <stop offset="100%" stopColor="#684e14" />
            </linearGradient>
            <radialGradient id={topFaceId} cx="46%" cy="46%" r="54%">
              <stop offset="0%" stopColor="#f3ebd2" />
              <stop offset="55%" stopColor="#ded2ab" />
              <stop offset="85%" stopColor="#b99e5b" />
              <stop offset="100%" stopColor="#846a2c" />
            </radialGradient>
          </defs>
          <path d="M2 24 C2 36, 106 36, 106 24 L106 46 L2 46 Z" fill={`url(#${topRimId})`} />
          <ellipse cx="54" cy="22" rx="52" ry="19" fill={`url(#${topFaceId})`} stroke="#73591f" strokeWidth="1.2" />
          <ellipse cx="54" cy="22" rx="44" ry="15.5" fill="none" stroke="#8e7438" strokeWidth="0.9" strokeOpacity="0.65" />
          <ellipse cx="54" cy="22" rx="36" ry="12.2" fill="none" stroke="#8e7438" strokeWidth="0.85" strokeOpacity="0.6" />
          <ellipse cx="54" cy="21.5" rx="21" ry="6.8" fill="#17130d" stroke="#4a3a1a" strokeWidth="1" />
          <ellipse cx="54" cy="20.5" rx="16" ry="4.2" fill="#0b0906" />
        </svg>
      </div>

      <div
        className="flex-1 w-[104px] mx-auto relative"
        style={{
          background:
            'linear-gradient(90deg, #7c5e1a 0%, #b79030 14%, #e5cd6f 32%, #f6ebaa 47%, #dfc363 66%, #ad872b 86%, #684e14 100%)',
          boxShadow:
            '6px 0 18px rgba(0, 0, 0, 0.45), inset 0 26px 24px -12px rgba(72, 48, 12, 0.4)',
        }}
      >
        <div
          className="h-[18px] w-full mt-[14px]"
          style={{
            background:
              'linear-gradient(90deg, rgba(112, 80, 16, 0.5) 0%, rgba(214, 173, 56, 0.3) 45%, rgba(92, 62, 12, 0.6) 100%)',
            borderBottom: '1px solid rgba(94, 65, 16, 0.4)',
          }}
        />
      </div>

      <div className="h-[34px] shrink-0 relative z-10 -mt-[2px]">
        <svg viewBox="0 0 108 34" className="w-full h-full block" aria-hidden="true">
          <defs>
            <linearGradient id={botCapId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#7c5e1a" />
              <stop offset="14%" stopColor="#b79030" />
              <stop offset="32%" stopColor="#e5cd6f" />
              <stop offset="47%" stopColor="#f6ebaa" />
              <stop offset="66%" stopColor="#dfc363" />
              <stop offset="86%" stopColor="#ad872b" />
              <stop offset="100%" stopColor="#684e14" />
            </linearGradient>
            <linearGradient id={botShadeId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#3b2608" stopOpacity="0" />
              <stop offset="55%" stopColor="#3b2608" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#261704" stopOpacity="0.58" />
            </linearGradient>
          </defs>
          <path d="M2 0 L106 0 L106 11 C106 25, 82 32, 54 32 C26 32, 2 25, 2 11 Z" fill={`url(#${botCapId})`} />
          <path d="M2 0 L106 0 L106 11 C106 25, 82 32, 54 32 C26 32, 2 25, 2 11 Z" fill={`url(#${botShadeId})`} />
          <path d="M2 11 C2 25, 26 32, 54 32 C82 32, 106 25, 106 11" fill="none" stroke="#594010" strokeWidth="1" />
        </svg>
      </div>
    </div>
  );
}

/**
 * Rouleau V2 strictement continu de haut en bas : un unique cylindre portant le dégradé
 * 3D horizontal translucide par-dessus la texture soie kumo pour éliminer toute cassure
 * entre le sommet, le milieu et la base du cylindre.
 */
function LeftParchmentCylinderV2({
  goldSilkTexture,
}: {
  goldSilkTexture: string;
}) {
  const uid = sanitizeSvgId(useId());
  const spiralBgId = `scroll-v2-spiral-${uid}`;
  const coreAxisId = `scroll-v2-core-${uid}`;

  const cylLightingGrad =
    'linear-gradient(90deg, rgba(64, 42, 8, 0.72) 0%, rgba(128, 92, 20, 0.34) 14%, rgba(255, 240, 178, 0.36) 30%, rgba(255, 246, 204, 0.56) 38%, rgba(212, 168, 56, 0.1) 58%, rgba(92, 60, 10, 0.48) 84%, rgba(44, 26, 4, 0.82) 100%)';

  return (
    <div
      data-scroll-cylinder="v2"
      className="w-[112px] shrink-0 relative z-20 flex flex-col"
    >
      {/* Ouverture ovale au sommet : seul l'intérieur creux est ombré, jamais la paroi extérieure */}
      <svg
        viewBox="0 0 106 38"
        className="pointer-events-none absolute top-0 left-[3px] w-[106px] h-[38px] z-10 block"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={spiralBgId} cx="42%" cy="46%" r="56%">
            <stop offset="0%" stopColor="#f7f1de" />
            <stop offset="56%" stopColor="#e5dac0" />
            <stop offset="86%" stopColor="#cbb27c" />
            <stop offset="100%" stopColor="#a7853b" />
          </radialGradient>
          <linearGradient id={coreAxisId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#140e09" />
            <stop offset="38%" stopColor="#463526" />
            <stop offset="72%" stopColor="#1a120c" />
            <stop offset="100%" stopColor="#090604" />
          </linearGradient>
        </defs>
        <ellipse
          cx="53"
          cy="19"
          rx="52.4"
          ry="18.2"
          fill={`url(#${spiralBgId})`}
          stroke="#b3892d"
          strokeWidth="1"
        />
        <ellipse
          cx="53"
          cy="19"
          rx="44"
          ry="14.9"
          fill="none"
          stroke="#9b7e40"
          strokeWidth="0.9"
          strokeOpacity="0.56"
        />
        <ellipse
          cx="53"
          cy="19"
          rx="36"
          ry="11.8"
          fill="none"
          stroke="#93763b"
          strokeWidth="0.85"
          strokeOpacity="0.52"
        />
        <ellipse
          cx="53"
          cy="19"
          rx="28.5"
          ry="8.9"
          fill="none"
          stroke="#826731"
          strokeWidth="0.8"
          strokeOpacity="0.48"
        />
        {/* Axe ébène intérieur creux */}
        <ellipse
          cx="53"
          cy="18.5"
          rx="21"
          ry="6.6"
          fill={`url(#${coreAxisId})`}
          stroke="#cfa64c"
          strokeWidth="1.05"
        />
        <ellipse cx="53" cy="18" rx="10" ry="2.7" fill="#080604" />
      </svg>

      {/* Un seul cylindre continu du haut jusqu'en bas */}
      <div
        data-scroll-cylinder-shaft="true"
        className="flex-1 w-[106px] mx-auto mt-[19px] relative"
        style={{
          backgroundColor: '#cda13c',
          backgroundImage: goldSilkTexture
            ? `${cylLightingGrad}, ${goldSilkTexture}`
            : cylLightingGrad,
          backgroundRepeat: goldSilkTexture ? 'no-repeat, repeat' : 'no-repeat',
          backgroundSize: goldSilkTexture ? '100% 100%, 256px 256px' : '100% 100%',
          borderBottomLeftRadius: '53px 18px',
          borderBottomRightRadius: '53px 18px',
          boxShadow:
            '8px 0 22px rgba(0, 0, 0, 0.44), inset 0 -14px 16px -10px rgba(48, 30, 6, 0.48)',
        }}
      />
    </div>
  );
}

function RightRoller({ isV1 }: { isV1: boolean }) {
  const rodWoodStyle: CSSProperties = {
    background:
      'linear-gradient(90deg, #16110d 0%, #3d3025 26%, #6f5b47 38%, #4a3a2b 50%, #261c14 76%, #0e0a07 100%)',
    boxShadow:
      '-5px 0 12px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 224, 178, 0.14), inset 0 -1px 0 rgba(0, 0, 0, 0.65)',
  };

  if (isV1) {
    return (
      <div
        className="w-[22px] shrink-0 relative z-20 mt-[18px] mb-[12px] rounded-t-[6px] rounded-b-[6px] border border-[#14100d]"
        style={rodWoodStyle}
        aria-hidden="true"
      />
    );
  }

  const goldRingStyle: CSSProperties = {
    background:
      'linear-gradient(90deg, #6b4e16 0%, #dcb85c 35%, #f0da8e 48%, #a77d24 72%, #49330a 100%)',
  };

  return (
    <div
      className="w-[22px] shrink-0 relative z-20 flex flex-col justify-between mt-[18px] mb-[14px] rounded-t-[9px] rounded-b-[9px] overflow-hidden border border-[#120d08]/90"
      style={rodWoodStyle}
      aria-hidden="true"
    >
      <div className="pt-[10px] pb-[4px] flex flex-col gap-[3px]">
        <div
          className="h-[2.5px] w-full border-y border-[#1a1106]/80"
          style={goldRingStyle}
        />
        <div
          className="h-[2.5px] w-full border-y border-[#1a1106]/80"
          style={goldRingStyle}
        />
      </div>

      <div className="flex-1" />

      <div className="pt-[4px] pb-[10px] flex flex-col gap-[3px]">
        <div
          className="h-[2.5px] w-full border-y border-[#1a1106]/80"
          style={goldRingStyle}
        />
        <div
          className="h-[2.5px] w-full border-y border-[#1a1106]/80"
          style={goldRingStyle}
        />
      </div>
    </div>
  );
}

function ScrollWatermarkV1() {
  return (
    <svg
      viewBox="0 0 560 520"
      className="pointer-events-none select-none absolute right-2 bottom-2 w-[500px] h-[460px] opacity-[0.045] z-0"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M490 480 C430 430, 410 340, 455 265 C495 198, 460 115, 378 88 C308 65, 226 112, 240 184 C252 246, 336 254, 348 202 C358 158, 308 136, 286 164"
        stroke="#4a3d2d"
        strokeWidth="22"
        strokeLinecap="round"
      />
      <path
        d="M412 490 C320 440, 260 365, 290 278 C312 214, 386 196, 434 228"
        stroke="#4a3d2d"
        strokeWidth="14"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ScrollWatermarkV2() {
  return (
    <div
      data-scroll-watermark="v2"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-0"
      aria-hidden="true"
    >
      {/* 1. Composition sumi-e principale en bas à droite (encre gris-brun foncé) */}
      <svg
        viewBox="0 0 640 540"
        className="absolute right-0 bottom-0 w-[640px] h-[540px] opacity-[0.125]"
        fill="none"
      >
        <path
          d="M575 515 C488 468, 432 386, 454 294 C472 220, 540 164, 504 94 C472 32, 372 24, 310 72 C256 114, 254 188, 300 222 C342 252, 396 222, 392 174 C388 134, 344 122, 322 148 C346 140, 372 156, 366 182 C358 210, 320 218, 294 194 C264 166, 272 110, 320 80 C380 42, 460 54, 484 108 C510 170, 444 224, 420 302 C392 394, 438 482, 546 530 Z"
          fill="#3b332a"
        />
        <path
          d="M144 484 C208 432, 290 420, 374 456 C446 488, 526 482, 600 432 C544 462, 456 462, 386 432 C304 398, 212 410, 134 472 Z"
          fill="#3b332a"
          fillOpacity="0.88"
        />
        <path
          d="M224 388 C258 314, 336 270, 418 292 C346 288, 282 328, 246 394 Z"
          fill="#3b332a"
          fillOpacity="0.72"
        />
        <path
          d="M96 260 C138 202, 210 192, 256 232 C266 242, 256 264, 240 256 C210 242, 162 234, 114 268 Z"
          fill="#3b332a"
          fillOpacity="0.62"
        />
        <path
          d="M492 276 C530 232, 582 222, 616 244"
          stroke="#3b332a"
          strokeWidth="10"
          strokeLinecap="round"
          strokeOpacity="0.58"
        />
        <path
          d="M518 310 C556 284, 594 286, 624 304"
          stroke="#3b332a"
          strokeWidth="6"
          strokeLinecap="round"
          strokeOpacity="0.46"
        />
        <circle cx="496" cy="84" r="11" fill="#3b332a" fillOpacity="0.72" />
        <circle cx="534" cy="114" r="5.5" fill="#3b332a" fillOpacity="0.62" />
        <circle cx="212" cy="316" r="8" fill="#3b332a" fillOpacity="0.58" />
        <circle cx="180" cy="346" r="4.5" fill="#3b332a" fillOpacity="0.5" />
      </svg>

      {/* 2. Prolongement supérieur droite / centre-haut (brume ascendante) */}
      <svg
        viewBox="0 0 520 260"
        className="absolute right-[6%] top-0 w-[520px] h-[260px] opacity-[0.075]"
        fill="none"
      >
        <path
          d="M472 18 C394 46, 336 96, 260 92 C196 88, 146 52, 86 68 C144 66, 192 106, 262 110 C346 114, 412 64, 488 32 Z"
          fill="#3b332a"
        />
        <path
          d="M368 128 C312 138, 258 178, 196 172 C248 190, 314 156, 376 144 Z"
          fill="#3b332a"
          fillOpacity="0.75"
        />
        <circle cx="148" cy="126" r="5" fill="#3b332a" fillOpacity="0.55" />
        <circle cx="420" cy="92" r="4" fill="#3b332a" fillOpacity="0.5" />
      </svg>

      {/* 3. Volute discrète en haut à gauche pour équilibrer toute la feuille */}
      <svg
        viewBox="0 0 320 220"
        className="absolute left-10 top-3 w-[310px] h-[210px] opacity-[0.055]"
        fill="none"
      >
        <path
          d="M22 46 C76 22, 144 36, 186 78 C218 110, 254 106, 286 84 C252 94, 218 92, 194 64 C154 20, 82 8, 14 38 Z"
          fill="#3b332a"
        />
        <path
          d="M52 132 C98 106, 152 118, 188 152 C148 128, 102 124, 58 148 Z"
          fill="#3b332a"
          fillOpacity="0.7"
        />
      </svg>
    </div>
  );
}

function ScrollSectionColumn({
  section,
  sheet,
  themeVersion,
  hasColumnDivider = false,
}: {
  section: Section;
  sheet: CharacterSheet;
  themeVersion: ThemeVersion;
  hasColumnDivider?: boolean;
}) {
  const isV1 = themeVersion === 'v1';
  const density = sheet.layoutDensity;
  const densityClasses = SECTION_DENSITY_CLASSES[density];
  const orphanJustifyClass = resolveOrphanJustifyClass(
    section.orphanAlign,
    sheet.orphanAlign
  );

  return (
    <section
      className={[
        'min-w-0 flex flex-col',
        !isV1 && hasColumnDivider
          ? 'border-l border-[#8f7d63]/22 pl-5'
          : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ gridColumn: `span ${section.columnsCount} / span ${section.columnsCount}` }}
    >
      <div className={densityClasses.sectionTitleMarginClass}>
        <h2
          className={[
            'font-display font-small-caps font-semibold tracking-[0.04em] text-[#110e0a] break-words',
            densityClasses.sectionTitleClass,
          ].join(' ')}
        >
          {section.title.replace(/\s+:$/, '\u00A0:')}
        </h2>
        {!isV1 && (
          <div
            className="mt-1 flex items-center gap-1.5 select-none pointer-events-none"
            aria-hidden="true"
          >
            <span className="w-1.5 h-1.5 bg-[#9e2b22]/75 rotate-45 shrink-0" />
            <span
              className="flex-1 h-[1.5px]"
              style={{
                background:
                  'linear-gradient(90deg, rgba(44, 34, 24, 0.58) 0%, rgba(44, 34, 24, 0.16) 62%, rgba(44, 34, 24, 0) 100%)',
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
              variant="scroll"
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
        <p className="text-xs italic text-[#736756] py-2">
          Aucune compétence.
        </p>
      )}
    </section>
  );
}

export function ScrollTheme({
  sheet,
  pageIndex = 0,
  mobileFluid = false,
}: ScrollThemeProps) {
  const themeVersion: ThemeVersion = sheet.themeVersion ?? 'v2';
  const isV1 = themeVersion === 'v1';

  const { pages, sectionsByPage, statsPageIndex } =
    distributeSheetByPages(sheet);
  const { washiTexture, goldSilkTexture } = getProceduralTextures();

  const clampedPageIdx = Math.max(
    0,
    Math.min(pageIndex, Math.max(0, pages.length - 1))
  );
  const pageSections = sectionsByPage[clampedPageIdx] ?? [];
  const showStatsHere =
    sheet.stats.length > 0 && statsPageIndex === clampedPageIdx;
  const pageTitle = pages[clampedPageIdx]?.title?.trim();
  const showPageFooter = pages.length > 1 || Boolean(pageTitle);

  const totalColumnUnits = Math.max(
    1,
    pageSections.reduce((sum, section) => sum + section.columnsCount, 0)
  );

  const baseUnitWidth =
    sheet.layoutDensity === 'ultra-compact'
      ? 248
      : sheet.layoutDensity === 'compact'
        ? 268
        : 290;

  const sideStatsBonus =
    sheet.statsPlacement !== 'bottom' && showStatsHere ? 250 : 0;

  const scrollWidth = Math.max(
    1340,
    totalColumnUnits * baseUnitWidth + 240 + sideStatsBonus
  );

  const sectionColumnGapClass =
    sheet.layoutDensity === 'ultra-compact' ? 'gap-x-5 gap-y-5' : 'gap-x-6 gap-y-6';

  const v1PaperStyle: CSSProperties = {
    backgroundColor: '#e6e2d9',
    backgroundImage: [
      'radial-gradient(ellipse at 22% 18%, rgba(255, 255, 252, 0.55) 0%, transparent 55%)',
      'radial-gradient(ellipse at 82% 80%, rgba(162, 152, 134, 0.22) 0%, transparent 52%)',
      'linear-gradient(180deg, #e5e1d7 0%, #edeae3 22%, #e6e2d8 78%, #d7d1c4 100%)',
    ].join(', '),
  };

  const v2PaperLayers = [
    ...(washiTexture ? [washiTexture] : []),
    'radial-gradient(ellipse at 22% 18%, rgba(255, 253, 246, 0.55) 0%, transparent 56%)',
    'radial-gradient(ellipse at 82% 80%, rgba(168, 148, 114, 0.2) 0%, transparent 52%)',
    'linear-gradient(180deg, #ece5d6 0%, #f2ece0 22%, #e8e0cf 78%, #dad0bc 100%)',
  ];

  const v2PaperStyle: CSSProperties = {
    backgroundColor: '#ebe4d5',
    backgroundImage: v2PaperLayers.join(', '),
    backgroundRepeat: washiTexture
      ? 'repeat, no-repeat, no-repeat, no-repeat'
      : 'no-repeat, no-repeat, no-repeat',
    backgroundSize: washiTexture
      ? '256px 256px, 100% 100%, 100% 100%, 100% 100%'
      : '100% 100%, 100% 100%, 100% 100%',
  };

  const paperStyle = isV1 ? v1PaperStyle : v2PaperStyle;

  const ribbonLightingGrad =
    'linear-gradient(180deg, rgba(84, 56, 10, 0.34) 0%, rgba(240, 212, 128, 0.28) 28%, rgba(255, 244, 194, 0.38) 52%, rgba(188, 142, 42, 0.14) 82%, rgba(72, 46, 8, 0.44) 100%)';

  const goldRibbonStyle: CSSProperties = isV1
    ? {
        background:
          'linear-gradient(180deg, #b88d24 0%, #e1bf51 28%, #f0d776 52%, #cca537 82%, #926d18 100%)',
      }
    : {
        backgroundColor: '#cda13c',
        backgroundImage: goldSilkTexture
          ? `${ribbonLightingGrad}, ${goldSilkTexture}`
          : ribbonLightingGrad,
        backgroundRepeat: goldSilkTexture ? 'no-repeat, repeat' : 'no-repeat',
        backgroundSize: goldSilkTexture
          ? '100% 100%, 256px 256px'
          : '100% 100%',
      };

  const outerWrapperStyle: CSSProperties = isV1
    ? {
        background:
          'radial-gradient(ellipse at 50% 0%, #141210 0%, #050506 60%, #020203 100%)',
      }
    : {
        backgroundColor: '#070609',
        backgroundImage:
          'radial-gradient(ellipse 64% 52% at 50% 48%, rgba(182, 144, 74, 0.08) 0%, rgba(7, 6, 9, 0) 66%)',
        backgroundRepeat: 'no-repeat',
      };

  if (mobileFluid) {
    return (
      <div
        data-book-spread={clampedPageIdx}
        data-theme-version={themeVersion}
        className="w-full max-w-[560px] mx-auto px-3 pt-4 pb-10 select-none book-mobile-fluid"
        style={outerWrapperStyle}
      >
        {sheet.sheetTitle.trim().length > 0 && (
          <header className="text-center mb-3">
            <h1
              className="font-display font-bold uppercase tracking-[0.1em] text-[22px] leading-tight text-[#e8d9b5]"
              style={{
                textShadow:
                  '0 2px 6px rgba(0, 0, 0, 0.92), 0 0 16px rgba(214, 178, 92, 0.16)',
              }}
            >
              {sheet.sheetTitle}
            </h1>
          </header>
        )}

        <div
          className="rounded-md overflow-hidden border border-[#8e6d24]/75"
          style={{ boxShadow: '0 14px 28px rgba(0, 0, 0, 0.74)' }}
        >
          <div
            className="h-[16px] border-b border-[#63440d]"
            style={goldRibbonStyle}
          />
          <div
            className="relative px-4 py-5 space-y-5 overflow-hidden"
            style={paperStyle}
          >
            {isV1 ? <ScrollWatermarkV1 /> : <ScrollWatermarkV2 />}
            <div className="relative z-10 space-y-5">
              {pageSections.map((section) => (
                <ScrollSectionColumn
                  key={section.id}
                  section={section}
                  sheet={sheet}
                  themeVersion={themeVersion}
                />
              ))}
              {showStatsHere && (
                <div className="pt-4 border-t border-[#9e9381]/45 flex justify-center">
                  <StatsBlock
                    title={sheet.statsTitle}
                    stats={sheet.stats}
                    density={sheet.layoutDensity}
                    columns={1}
                    align="center"
                    variant={isV1 ? 'classic' : 'scroll'}
                    orphanAlign={sheet.statsOrphanAlign}
                  />
                </div>
              )}
              {showPageFooter && (
                <footer className="pt-2 text-center font-display text-[11px] font-semibold tracking-[0.12em] text-[#5e4d37]/80">
                  {pageTitle
                    ? `${pageTitle} · ${clampedPageIdx + 1}`
                    : `${clampedPageIdx + 1}`}
                </footer>
              )}
            </div>
          </div>
          <div
            className="h-[16px] border-t border-[#63440d]"
            style={goldRibbonStyle}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      data-book-spread={clampedPageIdx}
      data-theme-version={themeVersion}
      className="px-14 pt-8 pb-16 select-none book-scroll-root"
      style={{
        width: `${scrollWidth}px`,
        ...outerWrapperStyle,
      }}
    >
      {sheet.sheetTitle.trim().length > 0 && (
        <header className="text-center mb-4">
          <h1
            className="font-display font-bold uppercase tracking-[0.11em] text-[38px] leading-tight text-[#e8d9b5] book-sheet-title"
            style={{
              textShadow:
                '0 2px 6px rgba(0, 0, 0, 0.92), 0 0 16px rgba(214, 178, 92, 0.16)',
            }}
          >
            {sheet.sheetTitle}
          </h1>
        </header>
      )}

      <div className="relative flex items-stretch min-h-[760px] book-scroll-shell">
        {isV1 ? (
          <LeftParchmentCylinderV1 />
        ) : (
          <LeftParchmentCylinderV2 goldSilkTexture={goldSilkTexture} />
        )}

        <div
          className="flex-1 min-w-0 flex flex-col mt-[28px] mb-[22px] -ml-[10px] -mr-[6px] relative z-10 book-scroll-body"
          style={{
            boxShadow: '0 16px 32px rgba(0, 0, 0, 0.72)',
          }}
        >
          {/* Bandeau supérieur */}
          <div
            className={[
              'shrink-0 relative z-10 border-b',
              isV1 ? 'h-[26px] border-[#7a5b14]/70' : 'h-[28px] border-[#63440d]',
            ].join(' ')}
            style={
              isV1
                ? {
                    ...goldRibbonStyle,
                    boxShadow: '0 3px 8px rgba(42, 30, 10, 0.28)',
                  }
                : {
                    ...goldRibbonStyle,
                    boxShadow:
                      'inset 0 -3px 0 rgba(255, 240, 178, 0.42), inset 0 -4px 0 rgba(94, 62, 12, 0.65), 0 4px 10px rgba(42, 30, 10, 0.28)',
                  }
            }
          />

          {/* Zone papier */}
          <div
            className="flex-1 relative overflow-hidden flex flex-col justify-between pl-11 pr-11 pt-6 pb-7 book-scroll-paper"
            style={paperStyle}
          >
            <div
              className="pointer-events-none absolute top-0 bottom-0 left-[8px] w-14 z-10"
              style={{
                background:
                  'linear-gradient(90deg, rgba(44, 30, 12, 0.38) 0%, rgba(44, 30, 12, 0.16) 42%, rgba(44, 30, 12, 0.04) 74%, rgba(44, 30, 12, 0) 100%)',
              }}
            />

            {!isV1 && (
              <div
                className="pointer-events-none absolute top-0 bottom-0 right-[7px] w-8 z-10"
                style={{
                  background:
                    'linear-gradient(270deg, rgba(40, 28, 12, 0.26) 0%, rgba(40, 28, 12, 0.08) 52%, rgba(40, 28, 12, 0) 100%)',
                }}
              />
            )}

            {isV1 ? <ScrollWatermarkV1 /> : <ScrollWatermarkV2 />}

            <div className="relative z-10 flex items-start gap-7 flex-1 book-scroll-columns-wrap">
              {sheet.statsPlacement === 'left' && showStatsHere && (
                <div className="w-[224px] shrink-0 pr-5 border-r border-[#9e9381]/45 self-stretch book-scroll-side-stats">
                  <StatsBlock
                    title={sheet.statsTitle}
                    stats={sheet.stats}
                    density={sheet.layoutDensity}
                    columns={1}
                    align="left"
                    variant={isV1 ? 'classic' : 'scroll'}
                    orphanAlign={sheet.statsOrphanAlign}
                  />
                </div>
              )}

              <div
                className={`flex-1 min-w-0 grid items-start book-scroll-sections-grid ${sectionColumnGapClass}`}
                style={{
                  gridTemplateColumns: `repeat(${totalColumnUnits}, minmax(0, 1fr))`,
                }}
              >
                {pageSections.map((section, idx) => (
                  <ScrollSectionColumn
                    key={section.id}
                    section={section}
                    sheet={sheet}
                    themeVersion={themeVersion}
                    hasColumnDivider={pageSections.length >= 3 && idx > 0}
                  />
                ))}
              </div>

              {sheet.statsPlacement === 'right' && showStatsHere && (
                <div className="w-[224px] shrink-0 pl-5 border-l border-[#9e9381]/45 self-stretch book-scroll-side-stats">
                  <StatsBlock
                    title={sheet.statsTitle}
                    stats={sheet.stats}
                    density={sheet.layoutDensity}
                    columns={1}
                    align="left"
                    variant={isV1 ? 'classic' : 'scroll'}
                    orphanAlign={sheet.statsOrphanAlign}
                  />
                </div>
              )}
            </div>

            {sheet.statsPlacement === 'bottom' && showStatsHere && (
              <div
                className={[
                  'relative z-10 flex justify-center',
                  isV1
                    ? 'mt-10 pt-3'
                    : 'mt-9 pt-5 border-t border-[#9e9381]/40',
                ].join(' ')}
              >
                <StatsBlock
                  title={sheet.statsTitle}
                  stats={sheet.stats}
                  density={sheet.layoutDensity}
                  columns={sheet.stats.length >= 4 ? 2 : 1}
                  align="center"
                  variant={isV1 ? 'classic' : 'scroll'}
                  orphanAlign={sheet.statsOrphanAlign}
                />
              </div>
            )}

            {showPageFooter && (
              <footer className="relative z-10 pt-4 text-right font-display text-[11px] font-semibold tracking-[0.12em] text-[#5e4d37]/80">
                {pageTitle
                  ? `${pageTitle} · ${clampedPageIdx + 1}`
                  : `Page ${clampedPageIdx + 1}`}
              </footer>
            )}
          </div>

          {/* Bandeau inférieur */}
          <div
            className={[
              'shrink-0 relative z-10 border-t',
              isV1 ? 'h-[26px] border-[#7a5b14]/70' : 'h-[28px] border-[#63440d]',
            ].join(' ')}
            style={
              isV1
                ? {
                    ...goldRibbonStyle,
                    boxShadow: '0 -3px 8px rgba(42, 30, 10, 0.24)',
                  }
                : {
                    ...goldRibbonStyle,
                    boxShadow:
                      'inset 0 3px 0 rgba(255, 240, 178, 0.42), inset 0 4px 0 rgba(94, 62, 12, 0.65), 0 -4px 10px rgba(42, 30, 10, 0.22)',
                  }
            }
          />
        </div>

        <RightRoller isV1={isV1} />
      </div>
    </div>
  );
}
