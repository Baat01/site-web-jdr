import {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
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
import { getSystemPalette, type SystemPalette } from './systemPalettes';

export interface SystemThemeProps {
  sheet: CharacterSheet;
  pageIndex?: number;
  mobileFluid?: boolean;
}

function buildTechGridBg(color: string): string {
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44">',
    `<path d="M44 0H0V44" fill="none" stroke="${color}" stroke-width="0.6" stroke-opacity="0.12"/>`,
    `<circle cx="0" cy="0" r="1" fill="${color}" fill-opacity="0.18"/>`,
    '</svg>',
  ].join('');
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function buildOctagonPoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cut: number
): string {
  const pts: [number, number][] = [
    [x1 + cut, y1],
    [x2 - cut, y1],
    [x2, y1 + cut],
    [x2, y2 - cut],
    [x2 - cut, y2],
    [x1 + cut, y2],
    [x1, y2 - cut],
    [x1, y1 + cut],
  ];
  return pts
    .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
    .join(' ');
}

function buildDiamondPath(cx: number, cy: number, r: number): string {
  return `M ${cx.toFixed(2)} ${(cy - r).toFixed(2)} L ${(cx + r).toFixed(2)} ${cy.toFixed(2)} L ${cx.toFixed(2)} ${(cy + r).toFixed(2)} L ${(cx - r).toFixed(2)} ${cy.toFixed(2)} Z`;
}

function buildSideTicksMarkup(
  width: number,
  height: number,
  pad: number,
  inCut: number,
  gap: number
): { leftBars: [number, number, number][]; rightBars: [number, number, number][] } {
  const topLimit = pad + inCut + 30;
  const botLimit = height - pad - inCut - 30;
  const leftBars: [number, number, number][] = [];
  const rightBars: [number, number, number][] = [];
  if (botLimit <= topLimit + 40) {
    return { leftBars, rightBars };
  }

  const leftX = pad + gap * 0.5 - 0.75;
  const rightX = width - pad - gap * 0.5 - 0.75;
  const step = 120;
  const midY = height / 2;

  const yCenters: number[] = [midY];
  for (let offset = step; midY - offset >= topLimit || midY + offset <= botLimit; offset += step) {
    if (midY - offset >= topLimit) yCenters.push(midY - offset);
    if (midY + offset <= botLimit) yCenters.push(midY + offset);
  }

  for (const yc of yCenters) {
    leftBars.push([leftX, yc - 14, 1.5]);
    leftBars.push([leftX, yc + 6, 1.5]);
    rightBars.push([rightX, yc - 14, 1.5]);
    rightBars.push([rightX, yc + 6, 1.5]);
  }

  return { leftBars, rightBars };
}

function SystemWindowButtons({ palette }: { palette: SystemPalette }) {
  const btnStyle: CSSProperties = {
    borderColor: palette.cardBorder,
    color: palette.bright,
    backgroundColor: palette.windowBtnBg,
    boxShadow: `0 0 6px ${palette.glow}`,
  };

  return (
    <div
      className="flex items-center gap-1.5 select-none pointer-events-none"
      aria-hidden="true"
    >
      <span
        className="w-5 h-5 border flex items-center justify-center font-system text-[11px] font-bold leading-none"
        style={btnStyle}
      >
        &minus;
      </span>
      <span
        className="w-5 h-5 border flex items-center justify-center font-system text-[10px] font-bold leading-none"
        style={btnStyle}
      >
        &#9633;
      </span>
      <span
        className="w-5 h-5 border flex items-center justify-center font-system text-[11px] font-bold leading-none"
        style={btnStyle}
      >
        &times;
      </span>
    </div>
  );
}

function SystemSectionBlock({
  section,
  sheet,
  palette,
}: {
  section: Section;
  sheet: CharacterSheet;
  palette: SystemPalette;
}) {
  const density = sheet.layoutDensity;
  const densityClasses = SECTION_DENSITY_CLASSES[density];
  const orphanJustifyClass = resolveOrphanJustifyClass(
    section.orphanAlign,
    sheet.orphanAlign
  );

  const cleanTitle =
    section.title.trim().replace(/\s*:+\s*$/, '') || 'SECTION';

  return (
    <section className="w-full min-w-0">
      {/* En-tête de section centré avec filets lumineux dégradés */}
      <div
        className={[
          'flex items-center gap-3',
          densityClasses.sectionTitleMarginClass,
        ].join(' ')}
      >
        <div
          className="flex-1 h-[1.5px]"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${palette.primary} 100%)`,
          }}
        />
        <h2
          className="font-system font-bold uppercase tracking-[0.1em] text-center whitespace-nowrap"
          style={{
            fontSize:
              density === 'ultra-compact'
                ? '17px'
                : density === 'compact'
                  ? '19px'
                  : '21px',
            color: palette.bright,
            textShadow: `0 0 10px ${palette.glow}`,
          }}
        >
          &lt; {cleanTitle} &gt;
        </h2>
        <div
          className="flex-1 h-[1.5px]"
          style={{
            background: `linear-gradient(90deg, ${palette.primary} 0%, transparent 100%)`,
          }}
        />
      </div>

      {section.skills.length > 0 ? (
        <div
          className={`flex flex-wrap ${orphanJustifyClass} items-stretch book-skills-grid`}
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
              variant="system"
              textTone="light"
              compactMode={resolveSkillCompact(skill, sheet)}
              showShortDescription={sheet.showShortDescription ?? true}
              systemAccent={palette.id}
              style={getSkillFlexItemStyle(
                section.columnsCount,
                skill.isFeatured
              )}
            />
          ))}
        </div>
      ) : (
        <p
          className="text-xs italic text-center py-2"
          style={{ color: palette.mutedText }}
        >
          Aucune compétence dans cette section.
        </p>
      )}
    </section>
  );
}

export function SystemTheme({
  sheet,
  pageIndex = 0,
  mobileFluid = false,
}: SystemThemeProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const themeVersion: ThemeVersion = sheet.themeVersion ?? 'v2';
  const isV1 = themeVersion === 'v1';
  const accent = sheet.runeAccent ?? 'cyan';
  const palette = getSystemPalette(accent);
  const v1TechGridBg = isV1 ? buildTechGridBg(palette.primary) : '';

  const frameRef = useRef<HTMLDivElement | null>(null);
  const [frameSize, setFrameSize] = useState<{ width: number; height: number }>(
    () => ({
      width: mobileFluid ? 520 : 968,
      height: mobileFluid ? 520 : 760,
    })
  );

  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;

    const measure = () => {
      const nextW = Math.round(el.offsetWidth);
      const nextH = Math.round(el.offsetHeight);
      if (nextW > 0 && nextH > 0) {
        setFrameSize((prev) =>
          prev.width === nextW && prev.height === nextH
            ? prev
            : { width: nextW, height: nextH }
        );
      }
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [mobileFluid]);

  const { pages, sectionsByPage, statsPageIndex } =
    distributeSheetByPages(sheet);
  const clampedPageIdx = Math.max(
    0,
    Math.min(pageIndex, Math.max(0, pages.length - 1))
  );
  const pageSections = sectionsByPage[clampedPageIdx] ?? [];
  const showStatsHere =
    sheet.stats.length > 0 && statsPageIndex === clampedPageIdx;
  const pageTitle = pages[clampedPageIdx]?.title?.trim();
  const showPageFooter = pages.length > 1 || Boolean(pageTitle);

  const densityClasses = SECTION_DENSITY_CLASSES[sheet.layoutDensity];

  const mainTitleClean =
    sheet.sheetTitle.trim().replace(/^[<\s]+|[>\s]+$/g, '') ||
    'COMPÉTENCES JDR';
  const characterSubtitle = sheet.characterName?.trim();

  // Géométrie octogonale exacte à 45° au pixel près
  const W = Math.max(180, frameSize.width);
  const H = Math.max(180, frameSize.height);
  const pad = mobileFluid ? 8 : 12;
  const c1 = mobileFluid ? 18 : 26;
  const gap = mobileFluid ? 7 : 9;

  const geometry = useMemo(() => {
    const x1 = pad;
    const y1 = pad;
    const x2 = W - pad;
    const y2 = H - pad;

    const inX1 = x1 + gap;
    const inY1 = y1 + gap;
    const inX2 = x2 - gap;
    const inY2 = y2 - gap;
    // Distance perpendiculaire exacte = gap entre les chanfreins 45°
    const inCut = Math.max(
      4,
      c1 + gap * (Math.SQRT2 - 1) - gap
    );

    const outerPts = buildOctagonPoints(x1, y1, x2, y2, c1);
    const innerPts = buildOctagonPoints(inX1, inY1, inX2, inY2, inCut);

    // Centre exact des losanges décoratifs dans la bande biseautée des 4 coins
    const m = c1 / 2 + gap / (2 * Math.SQRT2);
    const cornerDiamonds = [
      buildDiamondPath(x1 + m, y1 + m, mobileFluid ? 2.1 : 2.6),
      buildDiamondPath(x2 - m, y1 + m, mobileFluid ? 2.1 : 2.6),
      buildDiamondPath(x2 - m, y2 - m, mobileFluid ? 2.1 : 2.6),
      buildDiamondPath(x1 + m, y2 - m, mobileFluid ? 2.1 : 2.6),
    ];

    // Micro-pixels subtils collés près des chanfreins extérieurs (strictement dans [0, W] × [0, H])
    const cornerMicroPixels: [number, number, number, number][] = [
      [x1 + 4, y1 + 4, 2.2, 0.42],
      [x2 - 6.2, y1 + 4, 2.2, 0.42],
      [x2 - 6.2, y2 - 6.2, 2.2, 0.36],
      [x1 + 4, y2 - 6.2, 2.2, 0.36],
    ];

    const { leftBars, rightBars } = buildSideTicksMarkup(
      W,
      H,
      pad,
      c1 + gap * (Math.SQRT2 - 1),
      gap
    );

    return {
      outerPts,
      innerPts,
      cornerDiamonds,
      cornerMicroPixels,
      leftBars,
      rightBars,
    };
  }, [W, H, pad, c1, gap, mobileFluid]);

  const bandGradId = `sys-band-${uid}`;
  const panelGradId = `sys-panel-${uid}`;
  const gridPatternId = `sys-grid-pat-${uid}`;
  const sheenGradId = `sys-sheen-${uid}`;
  const outerStrokeId = `sys-outer-stroke-${uid}`;
  const innerStrokeId = `sys-inner-stroke-${uid}`;

  return (
    <div
      data-book-spread={clampedPageIdx}
      data-system-accent={accent}
      data-theme-version={themeVersion}
      data-theme-root={`system-${uid}`}
      className={[
        mobileFluid
          ? 'w-full max-w-[540px] mx-auto px-3 pt-4 pb-8 book-mobile-fluid'
          : 'w-[1040px] px-10 pt-8 pb-12',
        'relative select-none book-system-root',
      ].join(' ')}
      style={
        isV1
          ? {
              backgroundImage: `${v1TechGridBg}, ${palette.v1BackdropRadial}`,
              backgroundRepeat: 'repeat, no-repeat',
              backgroundSize: '44px 44px, 100% 100%',
            }
          : {
              backgroundColor: '#070609',
              backgroundImage: palette.ambientHalo,
              backgroundRepeat: 'no-repeat',
            }
      }
    >
      {/* Fenêtre Système principale : unique SVG mesuré au pixel exact pour zéro décroché */}
      <div
        ref={frameRef}
        data-system-frame-box="true"
        className="relative w-full"
      >
        <svg
          data-system-frame-svg="true"
          data-pad={pad}
          data-c1={c1}
          data-gap={gap}
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          shapeRendering="geometricPrecision"
          className="pointer-events-none absolute inset-0 block"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={bandGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.bandStopTop} />
              <stop offset="52%" stopColor={palette.bandStopMid} />
              <stop offset="100%" stopColor={palette.bandStopBot} />
            </linearGradient>

            <linearGradient id={panelGradId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={isV1 ? palette.v1PanelStopTop : palette.panelStopTop}
              />
              <stop
                offset="52%"
                stopColor={isV1 ? palette.v1PanelStopMid : palette.panelStopMid}
              />
              <stop
                offset="100%"
                stopColor={isV1 ? palette.v1PanelStopBot : palette.panelStopBot}
              />
            </linearGradient>

            <pattern
              id={gridPatternId}
              width="44"
              height="44"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M44 0H0V44"
                fill="none"
                stroke={palette.primary}
                strokeWidth="0.65"
                strokeOpacity="0.11"
              />
              <circle
                cx="0"
                cy="0"
                r="1"
                fill={palette.primary}
                fillOpacity="0.18"
              />
            </pattern>

            <radialGradient id={sheenGradId} cx="50%" cy="6%" r="58%">
              <stop offset="0%" stopColor={palette.bright} stopOpacity="0.1" />
              <stop offset="55%" stopColor={palette.primary} stopOpacity="0.03" />
              <stop offset="100%" stopColor={palette.primary} stopOpacity="0" />
            </radialGradient>

            <linearGradient id={outerStrokeId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.strokeOuterTop} />
              <stop offset="52%" stopColor={palette.strokeOuterMid} />
              <stop offset="100%" stopColor={palette.strokeOuterBot} />
            </linearGradient>

            <linearGradient id={innerStrokeId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.strokeInnerTop} />
              <stop offset="52%" stopColor={palette.strokeInnerMid} />
              <stop offset="100%" stopColor={palette.strokeInnerBot} />
            </linearGradient>
          </defs>

          {/* 1. Bande biseautée entre les deux bordures */}
          <polygon
            data-sys-band="true"
            points={geometry.outerPts}
            fill={`url(#${bandGradId})`}
          />

          {/* 2. Intérieur principal suivant la même courbe de luminosité verticale */}
          <polygon
            data-sys-panel="true"
            points={geometry.innerPts}
            fill={`url(#${panelGradId})`}
          />

          {/* 3. Grille technologique confinée 100 % à l'intérieur de l'octogone (V2 uniquement) */}
          {!isV1 && (
            <polygon
              data-sys-grid="true"
              points={geometry.innerPts}
              fill={`url(#${gridPatternId})`}
            />
          )}

          {/* 4. Voile lumineux supérieur doux */}
          <polygon
            data-sys-sheen="true"
            points={geometry.innerPts}
            fill={`url(#${sheenGradId})`}
          />

          {/* 5. Halos vectoriels autour du polygone octogonal (épouse les coins à 45°) */}
          <polygon
            data-sys-glow1="true"
            points={geometry.outerPts}
            fill="none"
            stroke={palette.primary}
            strokeWidth={9}
            strokeOpacity={0.13}
            strokeLinejoin="miter"
          />
          <polygon
            data-sys-glow2="true"
            points={geometry.outerPts}
            fill="none"
            stroke={palette.primary}
            strokeWidth={4.5}
            strokeOpacity={0.26}
            strokeLinejoin="miter"
          />

          {/* 6. Double bordure octogonale continue au pixel exact */}
          <polygon
            data-sys-outer="true"
            points={geometry.outerPts}
            fill="none"
            stroke={`url(#${outerStrokeId})`}
            strokeWidth={2}
            strokeLinejoin="miter"
          />
          <polygon
            data-sys-inner="true"
            points={geometry.innerPts}
            fill="none"
            stroke={`url(#${innerStrokeId})`}
            strokeWidth={1.15}
            strokeLinejoin="miter"
          />

          {/* 7. Ornements géométriques parfaitement centrés sur le tracé */}
          <g data-sys-ornaments="true">
            {geometry.cornerDiamonds.map((d, idx) => (
              <path
                key={idx}
                d={d}
                fill={palette.bright}
                fillOpacity={0.78}
              />
            ))}
            {!isV1 &&
              geometry.cornerMicroPixels.map(([x, y, s, op], idx) => (
                <rect
                  key={`mp-${idx}`}
                  x={x}
                  y={y}
                  width={s}
                  height={s}
                  fill={palette.primary}
                  fillOpacity={op}
                />
              ))}
            {geometry.leftBars.map(([x, y, w], idx) => (
              <rect
                key={`l-${idx}`}
                x={x}
                y={y}
                width={w}
                height={10}
                fill={palette.bright}
                fillOpacity={0.42}
              />
            ))}
            {geometry.rightBars.map(([x, y, w], idx) => (
              <rect
                key={`r-${idx}`}
                x={x}
                y={y}
                width={w}
                height={10}
                fill={palette.bright}
                fillOpacity={0.42}
              />
            ))}
          </g>
        </svg>

        {/* Boutons fenêtre rétro [-] [□] [×] placés dans l'arête droite supérieure */}
        <div
          className={[
            'absolute z-20',
            mobileFluid ? 'top-[20px] right-[30px]' : 'top-[28px] right-[46px]',
          ].join(' ')}
        >
          <SystemWindowButtons palette={palette} />
        </div>

        {/* Zone de contenu holographique */}
        <div
          className={[
            'relative z-10 flex flex-col justify-between min-w-0',
            mobileFluid ? 'px-6 pt-10 pb-8' : 'px-11 pt-12 pb-10',
          ].join(' ')}
          style={{ minHeight: mobileFluid ? '460px' : '740px' }}
        >
          <div className="space-y-5">
            {/* En-tête < TITRE > + sous-titre [ NOM ] */}
            {(sheet.sheetTitle.trim().length > 0 || characterSubtitle) && (
              <header className="text-center space-y-1.5 pb-1">
                {sheet.sheetTitle.trim().length > 0 && (
                  <h1
                    className={[
                      'font-system font-bold uppercase tracking-[0.12em] leading-tight book-sheet-title',
                      mobileFluid ? 'text-[22px]' : 'text-[34px]',
                    ].join(' ')}
                    style={{
                      color: palette.bright,
                      textShadow: `0 0 16px ${palette.glowStrong}, 0 2px 6px rgba(0, 0, 0, 0.85)`,
                    }}
                  >
                    &lt; {mainTitleClean} &gt;
                  </h1>
                )}
                {characterSubtitle && (
                  <p
                    className="font-hud font-semibold uppercase tracking-[0.14em]"
                    style={{
                      fontSize: mobileFluid ? '13px' : '15px',
                      color: palette.mutedText,
                      textShadow: `0 0 8px ${palette.glow}`,
                    }}
                  >
                    [ {characterSubtitle} ]
                  </p>
                )}
              </header>
            )}

            {/* Stats placées en haut quand statsPlacement !== 'bottom' */}
            {showStatsHere && sheet.statsPlacement !== 'bottom' && (
              <StatsBlock
                title={sheet.statsTitle}
                stats={sheet.stats}
                density={sheet.layoutDensity}
                variant="system"
                systemAccent={accent}
                orphanAlign={sheet.statsOrphanAlign}
              />
            )}

            {/* Pile des sections */}
            <div className={densityClasses.sectionStackGapClass}>
              {pageSections.map((section) => (
                <SystemSectionBlock
                  key={section.id}
                  section={section}
                  sheet={sheet}
                  palette={palette}
                />
              ))}
            </div>
          </div>

          {/* Stats placées en bas quand statsPlacement === 'bottom' */}
          {showStatsHere && sheet.statsPlacement === 'bottom' && (
            <div className="mt-7 pt-2">
              <StatsBlock
                title={sheet.statsTitle}
                stats={sheet.stats}
                density={sheet.layoutDensity}
                variant="system"
                systemAccent={accent}
                orphanAlign={sheet.statsOrphanAlign}
              />
            </div>
          )}

          {/* Pied de fenêtre discret en multi-pages */}
          {showPageFooter && (
            <footer
              className="pt-5 text-center font-system text-[11px] font-semibold uppercase tracking-[0.14em]"
              style={{ color: palette.mutedText }}
            >
              [ ONGLET {clampedPageIdx + 1} / {pages.length}
              {pageTitle ? ` · ${pageTitle}` : ''} ]
            </footer>
          )}
        </div>
      </div>
    </div>
  );
}
