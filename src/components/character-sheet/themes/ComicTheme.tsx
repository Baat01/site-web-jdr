import { useId, type CSSProperties, type ReactNode } from 'react';
import { SkillCard } from '../components/canvas/SkillCard';
import { StatsBlock } from '../components/canvas/StatsBlock';
import {
  resolveSkillCompact,
  type CharacterSheet,
  type Section,
  type ThemeVersion,
} from '../types';
import {
  buildBenDayDotBackground,
  buildComicTitleOutlineShadow,
  getComicPalette,
  type ComicPalette,
} from './comicPalettes';
import {
  SECTION_DENSITY_CLASSES,
  distributeSheetByPages,
  getSkillFlexContainerStyle,
  getSkillFlexItemStyle,
  resolveOrphanJustifyClass,
} from './layoutHelpers';
import { getProceduralTextures } from './proceduralTextures';

export interface ComicThemeProps {
  sheet: CharacterSheet;
  spreadIndex?: number;
  singlePageIndex?: number;
  mobileFluid?: boolean;
}

function ComicStarburst({
  palette,
  variant = 'ribbon-behind',
  className = '',
}: {
  palette: ComicPalette;
  variant?: 'ribbon-behind' | 'corner-burst';
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const patId = `comic-hdr-dots-${uid}`;

  if (variant === 'corner-burst') {
    return (
      <svg
        viewBox="0 0 180 78"
        className={`pointer-events-none select-none ${className}`}
        aria-hidden="true"
      >
        <defs>
          <pattern
            id={patId}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="2" cy="2" r="1" fill="#141414" fillOpacity="0.22" />
          </pattern>
        </defs>
        <polygon
          points="180,0 180,74 156,50 144,68 128,44 106,56 104,34 74,34 94,16 70,0"
          fill={palette.accentBg}
          stroke={palette.ink}
          strokeWidth="2.4"
          strokeLinejoin="miter"
        />
        <polygon
          points="180,0 180,74 156,50 144,68 128,44 106,56 104,34 74,34 94,16 70,0"
          fill={`url(#${patId})`}
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 320 84"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <pattern
          id={patId}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r="1" fill="#141414" fillOpacity="0.2" />
        </pattern>
      </defs>
      <polygon
        points="160,3 176,18 198,6 205,22 232,12 232,27 265,21 255,36 292,38 265,49 294,61 257,63 266,78 232,68 226,81 200,67 183,80 164,66 142,81 128,67 98,80 94,65 56,74 68,58 28,58 56,45 26,33 66,31 54,16 94,25 99,9 128,21 143,6"
        fill={palette.accentBg}
        stroke={palette.ink}
        strokeWidth="2.5"
        strokeLinejoin="miter"
      />
      <polygon
        points="160,3 176,18 198,6 205,22 232,12 232,27 265,21 255,36 292,38 265,49 294,61 257,63 266,78 232,68 226,81 200,67 183,80 164,66 142,81 128,67 98,80 94,65 56,74 68,58 28,58 56,45 26,33 66,31 54,16 94,25 99,9 128,21 143,6"
        fill={`url(#${patId})`}
      />
    </svg>
  );
}

function ComicSectionHeader({
  title,
  palette,
  sectionIndex,
  isV1,
  density,
}: {
  title: string;
  palette: ComicPalette;
  sectionIndex: number;
  isV1: boolean;
  density: CharacterSheet['layoutDensity'];
}) {
  const cleanTitle = title.trim().replace(/\s*:+\s*$/, '').toUpperCase() || 'SECTION';
  const benDayStyle = buildBenDayDotBackground(palette.benDayDot, 7);
  const useCornerBurst = sectionIndex % 2 === 1;

  const boxHeightClass =
    density === 'ultra-compact'
      ? 'py-1.5 mb-2'
      : density === 'compact'
        ? 'py-2 mb-2.5'
        : 'py-2.5 mb-3';

  const ribbonTextClass =
    density === 'ultra-compact'
      ? 'text-[19px] px-4 py-0.5'
      : density === 'compact'
        ? 'text-[22px] px-5 py-0.5'
        : 'text-[25px] px-6 py-0.5';

  return (
    <div
      className={`relative w-full flex items-center justify-center overflow-visible ${boxHeightClass}`}
      style={{
        backgroundColor: palette.paperBg,
        ...(isV1 ? {} : benDayStyle),
        border: `${isV1 ? '2px' : '2.5px'} solid ${palette.ink}`,
        boxShadow: isV1
          ? `2px 2px 0 rgba(20, 20, 20, 0.5)`
          : `3px 3px 0 ${palette.ink}`,
      }}
    >
      {!isV1 && !useCornerBurst && (
        <ComicStarburst
          palette={palette}
          variant="ribbon-behind"
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[235px] h-[56px] z-0"
        />
      )}

      {!isV1 && useCornerBurst && (
        <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
          <ComicStarburst
            palette={palette}
            variant="corner-burst"
            className="absolute right-0 top-0 w-[132px] h-[56px]"
          />
        </div>
      )}

      {/* Ruban jaune incliné */}
      <div
        className="relative z-10 inline-flex items-center justify-center"
        style={{
          backgroundColor: palette.ribbonBg,
          border: `2.5px solid ${palette.ink}`,
          transform: 'rotate(-1.5deg)',
          boxShadow: isV1 ? `2px 2px 0 ${palette.ink}` : `4px 4px 0 ${palette.ink}`,
        }}
      >
        <h2
          className={`font-comic-display uppercase tracking-[0.06em] leading-none select-none ${ribbonTextClass}`}
          style={{ color: palette.ink }}
        >
          {cleanTitle}
        </h2>
      </div>
    </div>
  );
}

function ComicSectionBlock({
  section,
  sectionIndex,
  sheet,
  palette,
  themeVersion,
}: {
  section: Section;
  sectionIndex: number;
  sheet: CharacterSheet;
  palette: ComicPalette;
  themeVersion: ThemeVersion;
}) {
  const isV1 = themeVersion === 'v1';
  const density = sheet.layoutDensity;
  const orphanJustifyClass = resolveOrphanJustifyClass(
    section.orphanAlign,
    sheet.orphanAlign
  );

  return (
    <section className="w-full min-w-0">
      <ComicSectionHeader
        title={section.title}
        palette={palette}
        sectionIndex={sectionIndex}
        isV1={isV1}
        density={density}
      />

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
              variant="comic"
              themeVersion={themeVersion}
              textTone="dark"
              compactMode={resolveSkillCompact(skill, sheet)}
              showShortDescription={sheet.showShortDescription ?? true}
              comicAccent={sheet.runeAccent}
              style={getSkillFlexItemStyle(
                section.columnsCount,
                skill.isFeatured
              )}
            />
          ))}
        </div>
      ) : (
        <p className="font-comic-body text-xs italic text-[#5c5140] py-2 text-center">
          Aucune compétence dans cette section.
        </p>
      )}
    </section>
  );
}

function ComicBlankWatermark({
  palette,
  isV1,
}: {
  palette: ComicPalette;
  isV1: boolean;
}) {
  const benDayStyle = buildBenDayDotBackground(palette.benDayDot, 8);
  return (
    <div
      className="flex-1 flex flex-col items-center justify-center py-12 select-none pointer-events-none relative overflow-hidden"
      style={isV1 ? undefined : benDayStyle}
    >
      <div
        className="px-6 py-4 flex flex-col items-center gap-2"
        style={{
          backgroundColor: palette.cardBg,
          border: `2.5px solid ${palette.ink}`,
          boxShadow: `4px 4px 0 ${palette.ink}`,
          transform: 'rotate(-1.5deg)',
        }}
      >
        <svg viewBox="0 0 64 64" className="w-14 h-14" aria-hidden="true">
          <polygon
            points="32,4 39,22 58,18 44,32 58,46 39,42 32,60 25,42 6,46 20,32 6,18 25,22"
            fill={palette.ribbonBg}
            stroke={palette.ink}
            strokeWidth="2.5"
          />
          <circle cx="32" cy="32" r="7" fill={palette.accentBg} stroke={palette.ink} strokeWidth="2" />
        </svg>
        <span
          className="font-comic-display text-sm uppercase tracking-[0.12em]"
          style={{ color: palette.ink }}
        >
          À SUIVRE...
        </span>
      </div>
    </div>
  );
}

function buildComicPaperSurfaceStyle(
  side: 'left' | 'right',
  palette: ComicPalette,
  comicPaperTexture: string,
  isV1: boolean
): CSSProperties {
  if (isV1) {
    return {
      backgroundColor: palette.paperBg,
      backgroundImage:
        side === 'left'
          ? `linear-gradient(90deg, ${palette.paperBg} 86%, rgba(20, 20, 20, 0.08) 100%)`
          : `linear-gradient(90deg, rgba(20, 20, 20, 0.08) 0%, ${palette.paperBg} 14%)`,
    };
  }

  const foldShade =
    side === 'left'
      ? `linear-gradient(90deg, rgba(20, 20, 20, 0.06) 0%, rgba(255, 255, 255, 0) 6%, rgba(255, 255, 255, 0.16) 86%, rgba(168, 152, 122, 0.18) 96%, rgba(92, 78, 56, 0.24) 100%)`
      : `linear-gradient(90deg, rgba(92, 78, 56, 0.24) 0%, rgba(168, 152, 122, 0.18) 4%, rgba(255, 255, 255, 0.16) 14%, rgba(255, 255, 255, 0) 94%, rgba(20, 20, 20, 0.06) 100%)`;

  return {
    backgroundColor: palette.paperBg,
    backgroundImage: comicPaperTexture
      ? `${comicPaperTexture}, ${foldShade}`
      : foldShade,
    backgroundRepeat: comicPaperTexture ? 'repeat, no-repeat' : 'no-repeat',
    backgroundSize: comicPaperTexture ? '256px 256px, 100% 100%' : '100% 100%',
  };
}

function ComicPage({
  side,
  palette,
  comicPaperTexture,
  isV1,
  pageSlot,
  pageIndex,
  pageNumberLabel,
  pageTitle,
  compactMobile = false,
  children,
}: {
  side: 'left' | 'right';
  palette: ComicPalette;
  comicPaperTexture: string;
  isV1: boolean;
  pageSlot?: 'left' | 'right';
  pageIndex: number;
  pageNumberLabel: string;
  pageTitle?: string;
  compactMobile?: boolean;
  children: ReactNode;
}) {
  const isLeft = side === 'left';
  const paperStyle = buildComicPaperSurfaceStyle(
    side,
    palette,
    comicPaperTexture,
    isV1
  );

  // En mobile single-page, placer la pastille en bas à droite ; en desktop double-page, sur l'angle extérieur
  const badgeAlignLeft = !compactMobile && isLeft;

  return (
    <div
      data-book-page-slot={pageSlot}
      data-book-page-index={pageIndex}
      className="relative flex-1 flex flex-col min-w-0 book-page-face book-comic-page"
      style={paperStyle}
    >
      {/* Marge papier extérieure autour du cadre d'encre noir */}
      <div
        className={[
          'flex-1 flex flex-col relative',
          compactMobile
            ? 'p-2.5 pb-4'
            : isLeft
              ? 'pt-4 pb-5 pl-4 pr-5'
              : 'pt-4 pb-5 pl-5 pr-4',
        ].join(' ')}
      >
        {/* Cadre intérieur de planche BD en trait d'encre noir épais */}
        <div
          className={[
            'relative flex-1 flex flex-col justify-between min-w-0',
            compactMobile
              ? 'min-h-[420px] p-3 pb-6'
              : 'min-h-[680px] p-4 pb-6',
          ].join(' ')}
          style={{
            border: `${isV1 ? '2px' : '2.5px'} solid ${palette.ink}`,
          }}
        >
          <div className="flex-1 flex flex-col justify-between min-w-0">
            {children}
          </div>

          {/* Pastille ronde numéro de page sur l'angle inférieur extérieur */}
          <div
            className={[
              'absolute -bottom-3.5 z-20 flex items-center gap-1.5 select-none pointer-events-none',
              badgeAlignLeft ? '-left-3' : '-right-3 flex-row-reverse',
            ].join(' ')}
          >
            <span
              className="w-8 h-8 rounded-full flex items-center justify-center font-comic-title font-extrabold text-[16px] leading-none text-white shrink-0"
              style={{
                backgroundColor: palette.accentBg,
                border: `2.5px solid ${palette.ink}`,
                boxShadow: isV1
                  ? `1.5px 1.5px 0 ${palette.ink}`
                  : `2.5px 2.5px 0 ${palette.ink}`,
              }}
            >
              {pageNumberLabel}
            </span>

            {pageTitle && (
              <span
                className="px-2 py-0.5 font-comic-title font-bold uppercase text-[11px] tracking-[0.04em] leading-none"
                style={{
                  backgroundColor: palette.ribbonBg,
                  color: palette.ink,
                  border: `2px solid ${palette.ink}`,
                  boxShadow: `2px 2px 0 ${palette.ink}`,
                }}
              >
                {pageTitle}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export interface ComicPageSurfaceProps {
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
 * Rend une face individuelle de page BD (réutilisée par les double-pages et l'animation 3D).
 */
export function ComicPageSurface({
  sheet,
  pageIndex,
  side,
  sections,
  showStats,
  pageTitle,
  isBlankTrailingPage = false,
  pageSlot,
  compactMobile = false,
}: ComicPageSurfaceProps) {
  const themeVersion: ThemeVersion = sheet.themeVersion ?? 'v2';
  const isV1 = themeVersion === 'v1';
  const palette = getComicPalette(sheet.runeAccent);
  const { comicPaperTexture } = getProceduralTextures();
  const densityClasses = SECTION_DENSITY_CLASSES[sheet.layoutDensity];

  return (
    <ComicPage
      side={side}
      palette={palette}
      comicPaperTexture={comicPaperTexture}
      isV1={isV1}
      pageSlot={pageSlot}
      pageIndex={pageIndex}
      pageNumberLabel={`${pageIndex + 1}`}
      pageTitle={pageTitle?.trim()}
      compactMobile={compactMobile}
    >
      {isBlankTrailingPage ? (
        <ComicBlankWatermark palette={palette} isV1={isV1} />
      ) : (
        <div className="flex-1 flex flex-col justify-between min-w-0">
          <div className={densityClasses.sectionStackGapClass}>
            {sections.map((section, idx) => (
              <ComicSectionBlock
                key={section.id}
                section={section}
                sectionIndex={idx}
                sheet={sheet}
                palette={palette}
                themeVersion={themeVersion}
              />
            ))}
          </div>

          {showStats && sheet.stats.length > 0 && (
            <div className="mt-5 pt-1">
              <StatsBlock
                title={sheet.statsTitle}
                stats={sheet.stats}
                density={sheet.layoutDensity}
                columns={compactMobile ? 1 : sheet.stats.length >= 4 ? 2 : 1}
                align="center"
                variant="comic"
                themeVersion={themeVersion}
                comicAccent={sheet.runeAccent}
                orphanAlign={sheet.statsOrphanAlign}
              />
            </div>
          )}
        </div>
      )}
    </ComicPage>
  );
}

function buildComicStackedEdgesStyle(
  palette: ComicPalette,
  isDoublePage: boolean,
  isV1: boolean
): CSSProperties {
  if (isV1) {
    return {
      backgroundColor: palette.pageEdgeLight,
      borderTop: `2px solid ${palette.ink}`,
      borderBottom: `2px solid ${palette.ink}`,
      borderLeft: `2px solid ${palette.ink}`,
      borderRight: `2px solid ${palette.ink}`,
      boxShadow: '0 10px 26px rgba(0, 0, 0, 0.72)',
    };
  }

  const layers = [
    `repeating-linear-gradient(90deg, ${palette.pageEdgeLight} 0px, ${palette.pageEdgeLight} 1.4px, ${palette.pageEdgeDark} 1.4px, ${palette.pageEdgeDark} 2.4px)`,
    isDoublePage
      ? `linear-gradient(90deg, rgba(20, 20, 20, 0.32) 0%, rgba(255, 255, 255, 0) 0.7%, rgba(20, 20, 20, 0.08) 1.4%, rgba(20, 20, 20, 0) 2%, rgba(20, 20, 20, 0) 98%, rgba(20, 20, 20, 0.08) 98.6%, rgba(255, 255, 255, 0) 99.3%, rgba(20, 20, 20, 0.32) 100%)`
      : `linear-gradient(90deg, rgba(20, 20, 20, 0.32) 0%, rgba(255, 255, 255, 0) 1.6%, rgba(20, 20, 20, 0) 98.4%, rgba(20, 20, 20, 0.32) 100%)`,
  ];

  return {
    backgroundColor: palette.paperBg,
    backgroundImage: layers.join(', '),
    borderTop: `2.5px solid ${palette.ink}`,
    borderBottom: `2.5px solid ${palette.ink}`,
    borderLeft: `2px solid ${palette.ink}`,
    borderRight: `2px solid ${palette.ink}`,
    boxShadow: '0 16px 32px rgba(0, 0, 0, 0.78)',
  };
}

export function ComicTheme({
  sheet,
  spreadIndex = 0,
  singlePageIndex,
  mobileFluid = false,
}: ComicThemeProps) {
  const themeVersion: ThemeVersion = sheet.themeVersion ?? 'v2';
  const isV1 = themeVersion === 'v1';
  const palette = getComicPalette(sheet.runeAccent);
  const { comicPaperTexture } = getProceduralTextures();

  const {
    pages,
    sectionsByPage,
    statsPageIndex,
    spreadCount,
  } = distributeSheetByPages(sheet);

  const outerBgStyle: CSSProperties = isV1
    ? { backgroundColor: '#070609' }
    : {
        backgroundColor: '#070609',
        backgroundImage: `radial-gradient(ellipse 62% 50% at 50% 48%, ${palette.outerGlow} 0%, rgba(7, 6, 9, 0) 64%)`,
        backgroundRepeat: 'no-repeat',
      };

  const titleShadow = buildComicTitleOutlineShadow(palette.ink);

  const clampedSpreadIndex = Math.max(
    0,
    Math.min(spreadIndex, Math.max(0, spreadCount - 1))
  );

  // Mode 1 page fluide (mobile / écran étroit < 900px)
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
          (clampedPageIdx % 2 === 0 || clampedPageIdx === statsPageIndex)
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
          <header className="text-center mb-3.5">
            <h1
              className={[
                'font-comic-display uppercase tracking-[0.06em] leading-none inline-block',
                mobileFluid ? 'text-[30px]' : 'text-[44px]',
              ].join(' ')}
              style={{
                color: palette.ribbonBg,
                textShadow: titleShadow,
                transform: 'rotate(-1deg)',
              }}
            >
              {sheet.sheetTitle}
            </h1>
          </header>
        )}

        {/* Tranche de pages BD uniquement sur les bords gauche & droit */}
        <div
          className={[
            'relative book-page-edges',
            isV1 ? 'px-[3px] py-0' : 'px-[6px] py-0',
          ].join(' ')}
          style={buildComicStackedEdgesStyle(palette, false, isV1)}
        >
          <div className="relative flex items-stretch overflow-hidden">
            <ComicPageSurface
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
        'w-[1580px] px-14 pt-8 pb-14 select-none book-spread-root',
        mobileFluid ? 'book-mobile-fluid' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={outerBgStyle}
    >
      {/* Titre global BD incliné au-dessus de l'album */}
      {sheet.sheetTitle.trim().length > 0 && (
        <header className="text-center mb-5">
          <h1
            className="font-comic-display uppercase tracking-[0.06em] text-[54px] leading-none inline-block book-sheet-title"
            style={{
              color: palette.ribbonBg,
              textShadow: titleShadow,
              transform: 'rotate(-1deg)',
            }}
          >
            {sheet.sheetTitle}
          </h1>
        </header>
      )}

      {/* Tranche de pages BD blanche/crème uniquement sur les bords gauche & droit (jamais haut/bas) */}
      <div
        className={[
          'relative book-page-edges',
          isV1 ? 'px-[4px] py-0' : 'px-[8px] py-0',
        ].join(' ')}
        style={buildComicStackedEdgesStyle(palette, true, isV1)}
      >
        {/* Double page BD ouverte */}
        <div
          data-book-spread-pages="true"
          className="relative flex items-stretch overflow-hidden book-spread-row"
        >
          <ComicPageSurface
            sheet={sheet}
            pageIndex={leftPageIndex}
            side="left"
            pageSlot="left"
            sections={leftSections}
            showStats={showLeftStats}
            pageTitle={pages[leftPageIndex]?.title}
          />

          <ComicPageSurface
            sheet={sheet}
            pageIndex={rightPageIndex}
            side="right"
            pageSlot="right"
            sections={rightSections}
            showStats={showRightStats}
            pageTitle={pages[rightPageIndex]?.title}
            isBlankTrailingPage={!hasRightPageContent}
          />

          {/* Pli central réaliste et sobre */}
          <div
            data-book-spine="true"
            className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[56px] z-20"
            style={{
              background:
                'linear-gradient(90deg, rgba(20, 20, 20, 0) 0%, rgba(20, 20, 20, 0.05) 26%, rgba(20, 20, 20, 0.16) 44%, rgba(16, 14, 12, 0.34) 50%, rgba(20, 20, 20, 0.16) 56%, rgba(20, 20, 20, 0.05) 74%, rgba(20, 20, 20, 0) 100%)',
            }}
          />
          <div
            data-book-spine="true"
            className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[1.5px] z-20"
            style={{
              backgroundColor: 'rgba(20, 20, 20, 0.48)',
            }}
          />
        </div>

        {/* Placement "bottom" : bandeau statistiques BD pleine largeur en bas de double-page */}
        {showBottomStats && (
          <div
            data-book-bottom-stats-page={statsPageIndex}
            className="relative z-30 px-6 py-4 flex justify-center overflow-hidden book-bottom-stats"
            style={{
              backgroundColor: palette.paperBg,
              backgroundImage:
                !isV1 && comicPaperTexture ? comicPaperTexture : undefined,
              backgroundRepeat: !isV1 && comicPaperTexture ? 'repeat' : undefined,
              backgroundSize:
                !isV1 && comicPaperTexture ? '256px 256px' : undefined,
              borderTop: `2.5px solid ${palette.ink}`,
            }}
          >
            <div className="w-full max-w-[920px]">
              <StatsBlock
                title={sheet.statsTitle}
                stats={sheet.stats}
                density={sheet.layoutDensity}
                columns={sheet.stats.length >= 3 ? 2 : 1}
                align="center"
                variant="comic"
                themeVersion={themeVersion}
                comicAccent={sheet.runeAccent}
                orphanAlign={sheet.statsOrphanAlign}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
