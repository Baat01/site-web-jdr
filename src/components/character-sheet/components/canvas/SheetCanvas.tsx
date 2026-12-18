import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ComicPageSurface } from '../../themes/ComicTheme';
import { GrimoirePageSurface } from '../../themes/GrimoireTheme';
import {
  distributeSheetByPages,
  getPageLabel,
} from '../../themes/layoutHelpers';
import { getThemeDefinition } from '../../themes/registry';
import type { CharacterSheet } from '../../types';
import { CanvasInteractionProvider } from './CanvasInteractionContext';
import { SkillDetailModal } from './SkillDetailModal';
import { ThemeRenderer } from './ThemeRenderer';

export interface SheetCanvasProps {
  sheet: CharacterSheet;
  zoom: number;
  fitToScreen: boolean;
  activePageIndex: number;
  onChangePageIndex: (nextPageIndex: number) => void;
  readOnly?: boolean;
  hideNavigationHud?: boolean;
  isMobileViewport?: boolean;
  onEffectiveZoomChange?: (effectiveZoom: number) => void;
  onSelectSkill?: (sectionId: string, skillId: string) => void;
  onSelectStats?: () => void;
  sheetRef?: RefObject<HTMLDivElement | null>;
}

const VIEWPORT_PADDING = 48;
const PAGE_TURN_DURATION_MS = 500;

interface PageTurnState {
  direction: 'next' | 'prev';
  fromView: number;
  toView: number;
  nonce: number;
}

interface OverlayBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function SheetCanvas({
  sheet,
  zoom,
  fitToScreen,
  activePageIndex,
  onChangePageIndex,
  readOnly = false,
  hideNavigationHud = false,
  isMobileViewport = false,
  onEffectiveZoomChange,
  onSelectSkill,
  onSelectStats,
  sheetRef,
}: SheetCanvasProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const distributed = useMemo(() => distributeSheetByPages(sheet), [sheet]);
  const themeDef = useMemo(() => getThemeDefinition(sheet), [sheet]);
  const isComicTheme = themeDef.kind === 'procedural-comic';
  const isDoublePage3DEligible =
    themeDef.kind === 'procedural-grimoire' || isComicTheme;

  const isDoublePageView = distributed.isDoublePage && !isMobileViewport;
  const totalPages = distributed.pages.length;
  const totalViews = isDoublePageView
    ? distributed.spreadCount
    : totalPages;

  const clampedPageIndex = Math.max(0, Math.min(activePageIndex, totalPages - 1));
  const currentView = isDoublePageView
    ? Math.floor(clampedPageIndex / 2)
    : clampedPageIndex;

  const [detailTarget, setDetailTarget] = useState<{
    sectionId: string;
    skillId: string;
  } | null>(null);

  const handleOpenSkillDetail = useCallback(
    (sectionId: string, skillId: string) => {
      setDetailTarget({ sectionId, skillId });
    },
    []
  );

  const interactionValue = useMemo(
    () =>
      readOnly
        ? {
            readOnly: true,
            compactSkillMode: Boolean(sheet.compactSkillMode),
            onOpenSkillDetail: handleOpenSkillDetail,
          }
        : {
            readOnly: false,
            compactSkillMode: Boolean(sheet.compactSkillMode),
            onSelectSkill,
            onOpenSkillDetail: handleOpenSkillDetail,
            onSelectStats,
          },
    [
      readOnly,
      sheet.compactSkillMode,
      handleOpenSkillDetail,
      onSelectSkill,
      onSelectStats,
    ]
  );

  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [naturalSize, setNaturalSize] = useState({ width: 1520, height: 920 });
  const [pageTurn, setPageTurn] = useState<PageTurnState | null>(null);
  const [flipBox, setFlipBox] = useState<OverlayBox | null>(null);

  const prevSheetIdRef = useRef<string>(sheet.id);
  const prevViewRef = useRef<number>(currentView);

  // Réinitialise l'animation lors d'un changement de personnage
  useEffect(() => {
    if (prevSheetIdRef.current !== sheet.id) {
      prevSheetIdRef.current = sheet.id;
      prevViewRef.current = currentView;
      setPageTurn(null);
      setDetailTarget(null);
    }
  }, [sheet.id, currentView]);

  // Déclenche l'animation 3D lorsqu'on change de page/feuillet
  useEffect(() => {
    const previousView = prevViewRef.current;
    if (previousView === currentView) return;
    prevViewRef.current = currentView;

    if (previousView >= totalViews || currentView >= totalViews) {
      setPageTurn(null);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setPageTurn(null);
      return;
    }

    const direction: 'next' | 'prev' =
      currentView > previousView ? 'next' : 'prev';
    const turn: PageTurnState = {
      direction,
      fromView: previousView,
      toView: currentView,
      nonce: Date.now() + Math.random(),
    };
    setPageTurn(turn);

    const timer = window.setTimeout(() => {
      setPageTurn((curr) => (curr?.nonce === turn.nonce ? null : curr));
    }, PAGE_TURN_DURATION_MS);

    return () => window.clearTimeout(timer);
  }, [currentView, totalViews]);

  useLayoutEffect(() => {
    const viewportEl = viewportRef.current;
    const contentEl = contentRef.current;
    if (!viewportEl || !contentEl) return;

    const updateViewport = () => {
      setViewportSize({
        width: viewportEl.clientWidth,
        height: viewportEl.clientHeight,
      });
    };

    const updateContent = () => {
      const nextWidth = contentEl.offsetWidth;
      const nextHeight = contentEl.offsetHeight;
      if (nextWidth > 0 && nextHeight > 0) {
        setNaturalSize((prev) =>
          prev.width === nextWidth && prev.height === nextHeight
            ? prev
            : { width: nextWidth, height: nextHeight }
        );
      }
    };

    updateViewport();
    updateContent();

    const observer = new ResizeObserver(() => {
      updateViewport();
      updateContent();
    });

    observer.observe(viewportEl);
    observer.observe(contentEl);

    return () => observer.disconnect();
  }, [isMobileViewport, totalViews]);

  let effectiveZoom = zoom;
  if (isMobileViewport) {
    effectiveZoom = 1;
  } else if (
    fitToScreen &&
    viewportSize.width > VIEWPORT_PADDING &&
    viewportSize.height > VIEWPORT_PADDING &&
    naturalSize.width > 0 &&
    naturalSize.height > 0
  ) {
    const scaleX = (viewportSize.width - VIEWPORT_PADDING) / naturalSize.width;
    if (themeDef.kind === 'procedural-system') {
      // Le thème Système est vertical : ajuster en largeur pour conserver un scroll vertical lisible
      effectiveZoom = Math.max(0.45, Math.min(scaleX, 1.05));
    } else {
      const scaleY = (viewportSize.height - VIEWPORT_PADDING) / naturalSize.height;
      effectiveZoom = Math.max(0.35, Math.min(scaleX, scaleY, 1.25));
    }
  }

  useEffect(() => {
    onEffectiveZoomChange?.(effectiveZoom);
  }, [effectiveZoom, onEffectiveZoomChange]);

  // Mesure exacte de la boîte double-page pour l'overlay 3D (Grimoire / BD)
  useLayoutEffect(() => {
    if (!pageTurn || !isDoublePageView || !isDoublePage3DEligible) {
      setFlipBox(null);
      return;
    }

    const contentEl = contentRef.current;
    const spreadPagesEl = contentEl?.querySelector(
      '[data-book-spread-pages="true"]'
    ) as HTMLElement | null;

    if (!contentEl || !spreadPagesEl) {
      setFlipBox(null);
      return;
    }

    const contentRect = contentEl.getBoundingClientRect();
    const pagesRect = spreadPagesEl.getBoundingClientRect();
    const scale = effectiveZoom > 0 ? effectiveZoom : 1;

    setFlipBox({
      top: (pagesRect.top - contentRect.top) / scale,
      left: (pagesRect.left - contentRect.left) / scale,
      width: pagesRect.width / scale,
      height: pagesRect.height / scale,
    });
  }, [pageTurn, isDoublePageView, isDoublePage3DEligible, effectiveZoom]);

  const goToView = useCallback(
    (targetView: number) => {
      const clampedView = Math.max(0, Math.min(targetView, totalViews - 1));
      if (clampedView === currentView) return;
      const nextPageIdx = isDoublePageView ? clampedView * 2 : clampedView;
      onChangePageIndex(Math.min(nextPageIdx, totalPages - 1));
    },
    [currentView, isDoublePageView, onChangePageIndex, totalPages, totalViews]
  );

  const canGoPrev = currentView > 0;
  const canGoNext = currentView < totalViews - 1;

  const scaledWidth = Math.ceil(naturalSize.width * effectiveZoom);
  const scaledHeight = Math.ceil(naturalSize.height * effectiveZoom);

  // Calcul des faces recto / verso pour l'animation 3D double-page (Grimoire / BD)
  const renderGrimoireFlipOverlay = () => {
    if (!pageTurn || !flipBox || !isDoublePageView || !isDoublePage3DEligible) {
      return null;
    }

    const fromLeftIdx = pageTurn.fromView * 2;
    const fromRightIdx = fromLeftIdx + 1;
    const toLeftIdx = pageTurn.toView * 2;
    const toRightIdx = toLeftIdx + 1;

    const frontPageIdx =
      pageTurn.direction === 'next' ? fromRightIdx : fromLeftIdx;
    const backPageIdx =
      pageTurn.direction === 'next' ? toLeftIdx : toRightIdx;
    const frontSide: 'left' | 'right' =
      pageTurn.direction === 'next' ? 'right' : 'left';
    const backSide: 'left' | 'right' =
      pageTurn.direction === 'next' ? 'left' : 'right';

    const frontIsBlank = frontPageIdx >= totalPages;
    const backIsBlank = backPageIdx >= totalPages;

    const frontSurfaceProps = {
      sheet,
      pageIndex: frontPageIdx,
      side: frontSide,
      sections: frontIsBlank
        ? []
        : (distributed.sectionsByPage[frontPageIdx] ?? []),
      showStats:
        !frontIsBlank &&
        sheet.statsPlacement !== 'bottom' &&
        distributed.statsPageIndex === frontPageIdx &&
        sheet.stats.length > 0,
      pageTitle: distributed.pages[frontPageIdx]?.title,
      isBlankTrailingPage: frontIsBlank,
    };

    const backSurfaceProps = {
      sheet,
      pageIndex: backPageIdx,
      side: backSide,
      sections: backIsBlank
        ? []
        : (distributed.sectionsByPage[backPageIdx] ?? []),
      showStats:
        !backIsBlank &&
        sheet.statsPlacement !== 'bottom' &&
        distributed.statsPageIndex === backPageIdx &&
        sheet.stats.length > 0,
      pageTitle: distributed.pages[backPageIdx]?.title,
      isBlankTrailingPage: backIsBlank,
    };

    return (
      <div
        key={pageTurn.nonce}
        data-export-ignore="true"
        aria-hidden="true"
        className="pointer-events-none absolute z-40 book-perspective"
        style={{
          top: `${flipBox.top}px`,
          left: `${flipBox.left}px`,
          width: `${flipBox.width}px`,
          height: `${flipBox.height}px`,
        }}
      >
        <div
          className={[
            'book-flip-leaf',
            pageTurn.direction === 'next'
              ? 'book-flip-leaf-next'
              : 'book-flip-leaf-prev',
          ].join(' ')}
        >
          <div className="book-flip-face">
            {isComicTheme ? (
              <ComicPageSurface {...frontSurfaceProps} />
            ) : (
              <GrimoirePageSurface {...frontSurfaceProps} />
            )}
            <div className="book-flip-spine-shadow" />
          </div>

          <div className="book-flip-face book-flip-face-back">
            {isComicTheme ? (
              <ComicPageSurface {...backSurfaceProps} />
            ) : (
              <GrimoirePageSurface {...backSurfaceProps} />
            )}
            <div className="book-flip-spine-shadow" />
          </div>
        </div>
      </div>
    );
  };

  const singleTurnAnimClass =
    pageTurn && (!isDoublePageView || !isDoublePage3DEligible)
      ? pageTurn.direction === 'next'
        ? 'book-single-turn-next'
        : 'book-single-turn-prev'
      : '';

  const currentRangeLabel = isDoublePageView
    ? (() => {
        const leftNum = currentView * 2 + 1;
        const rightNum = Math.min(leftNum + 1, totalPages);
        return leftNum === rightNum
          ? `Page ${leftNum} / ${totalPages}`
          : `Pages ${leftNum}–${rightNum} / ${totalPages}`;
      })()
    : `Page ${currentView + 1} / ${totalPages}`;

  return (
    <div
      ref={viewportRef}
      className={[
        'relative flex-1 min-h-0 overflow-auto flex flex-col',
        isMobileViewport
          ? hideNavigationHud
            ? 'p-2 pb-6'
            : 'p-2 pb-20'
          : hideNavigationHud
            ? 'p-6 pb-8'
            : 'p-6 pb-20',
      ].join(' ')}
      style={{
        backgroundColor: '#070609',
      }}
    >
      {/* Flèches explicites de changement de page (masquées si HUD caché) */}
      {!hideNavigationHud && totalViews > 1 && canGoPrev && (
        <button
          type="button"
          data-export-ignore="true"
          data-page-prev="true"
          onClick={() => goToView(currentView - 1)}
          aria-label="Page précédente"
          title="Page précédente"
          className={[
            'fixed top-1/2 -translate-y-1/2 z-30 rounded-full border border-slate-700/80 bg-slate-950/80 backdrop-blur-md text-slate-200 hover:border-amber-400/70 hover:text-amber-200 shadow-2xl transition-all',
            isMobileViewport ? 'left-2 p-2' : 'left-auto ml-2 p-2.5',
          ].join(' ')}
          style={
            !isMobileViewport
              ? {
                  position: 'sticky',
                  alignSelf: 'flex-start',
                  top: '50%',
                  marginBottom: '-44px',
                }
              : undefined
          }
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      )}

      {!hideNavigationHud && totalViews > 1 && canGoNext && (
        <button
          type="button"
          data-export-ignore="true"
          data-page-next="true"
          onClick={() => goToView(currentView + 1)}
          aria-label="Page suivante"
          title="Page suivante"
          className={[
            'z-30 rounded-full border border-slate-700/80 bg-slate-950/80 backdrop-blur-md text-slate-200 hover:border-amber-400/70 hover:text-amber-200 shadow-2xl transition-all',
            isMobileViewport ? 'fixed right-2 top-1/2 -translate-y-1/2 p-2' : 'mr-2 p-2.5',
          ].join(' ')}
          style={
            !isMobileViewport
              ? {
                  position: 'sticky',
                  alignSelf: 'flex-end',
                  top: '50%',
                  marginBottom: '-44px',
                }
              : undefined
          }
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      )}

      {/* Boîte dimensionnée à la taille réelle après zoom (overflow-hidden évite les scrollbars parasites en mode Ajuster) */}
      <div
        className={[
          'relative m-auto shrink-0',
          isMobileViewport ? 'w-full flex justify-center' : 'overflow-hidden',
        ].join(' ')}
        style={
          isMobileViewport
            ? undefined
            : {
                width: `${scaledWidth}px`,
                height: `${scaledHeight}px`,
              }
        }
      >
        <div
          className={isMobileViewport ? 'w-full flex justify-center' : 'absolute top-0 left-0'}
          style={
            isMobileViewport
              ? undefined
              : {
                  transform: `scale(${effectiveZoom})`,
                  transformOrigin: 'top left',
                }
          }
        >
          {/* Nœud DOM capturé à l'échelle 1:1 par html-to-image */}
          <div
            ref={(node) => {
              contentRef.current = node;
              if (sheetRef && 'current' in sheetRef) {
                (sheetRef as { current: HTMLDivElement | null }).current = node;
              }
            }}
            className={[
              isMobileViewport ? 'w-full flex justify-center' : 'w-max relative',
              singleTurnAnimClass,
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <CanvasInteractionProvider value={interactionValue}>
              <ThemeRenderer
                sheet={sheet}
                viewIndex={currentView}
                singlePageIndex={isMobileViewport ? clampedPageIndex : undefined}
                mobileFluid={isMobileViewport}
              />
              {renderGrimoireFlipOverlay()}
            </CanvasInteractionProvider>
          </div>
        </div>
      </div>

      {/* Barre de pagination explicite centrée en bas (exclue de l'export PNG et masquée si HUD caché) */}
      {!hideNavigationHud && totalViews > 1 && (
        <nav
          data-export-ignore="true"
          data-pagination-bar="true"
          aria-label="Pagination du grimoire"
          className={[
            'z-30 mx-auto mt-3 flex items-center gap-1.5 rounded-full border border-slate-800/90 bg-slate-950/90 backdrop-blur-md px-3 py-1.5 shadow-2xl max-w-full overflow-x-auto',
            readOnly ? 'fixed bottom-4 left-1/2 -translate-x-1/2' : 'sticky bottom-2',
          ].join(' ')}
        >
          <button
            type="button"
            onClick={() => goToView(currentView - 1)}
            disabled={!canGoPrev}
            aria-label="Page précédente"
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 hover:text-amber-200 disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <span
            data-pagination-label="true"
            className="px-1.5 text-xs font-display font-semibold tracking-wider text-parchment-100 whitespace-nowrap"
          >
            {currentRangeLabel}
          </span>

          {/* Pastilles / sommaire cliquable */}
          <div className="flex items-center gap-1 px-1">
            {Array.from({ length: totalViews }, (_, vIdx) => {
              const isActive = vIdx === currentView;
              const pillLabel = isDoublePageView
                ? (() => {
                    const p1 = vIdx * 2 + 1;
                    const p2 = Math.min(p1 + 1, totalPages);
                    return p1 === p2 ? `${p1}` : `${p1}-${p2}`;
                  })()
                : `${vIdx + 1}`;
              const pageTitle = isDoublePageView
                ? [
                    getPageLabel(
                      vIdx * 2,
                      distributed.pages[vIdx * 2],
                      true,
                      true
                    ),
                    vIdx * 2 + 1 < totalPages
                      ? getPageLabel(
                          vIdx * 2 + 1,
                          distributed.pages[vIdx * 2 + 1],
                          true,
                          true
                        )
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' | ')
                : getPageLabel(vIdx, distributed.pages[vIdx], false);

              return (
                <button
                  key={vIdx}
                  type="button"
                  onClick={() => goToView(vIdx)}
                  title={pageTitle}
                  aria-label={`Aller à ${pageTitle}`}
                  aria-current={isActive ? 'page' : undefined}
                  className={[
                    'rounded-full px-2 py-0.5 text-[11px] font-mono transition-colors whitespace-nowrap',
                    isActive
                      ? 'bg-amber-500/25 border border-amber-400/70 text-amber-200 font-semibold'
                      : 'border border-slate-800 bg-slate-900/90 text-slate-400 hover:border-slate-700 hover:text-slate-200',
                  ].join(' ')}
                >
                  {pillLabel}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => goToView(currentView + 1)}
            disabled={!canGoNext}
            aria-label="Page suivante"
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 hover:text-amber-200 disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </nav>
      )}
      {/* Modale thématisée de détail de compétence (Mode Compact) */}
      {(() => {
        if (!detailTarget) return null;
        const targetSection = sheet.sections.find(
          (s) => s.id === detailTarget.sectionId
        );
        const targetSkill = targetSection?.skills.find(
          (k) => k.id === detailTarget.skillId
        );
        if (!targetSection || !targetSkill) return null;
        return (
          <SkillDetailModal
            sheet={sheet}
            section={targetSection}
            skill={targetSkill}
            readOnly={readOnly}
            onClose={() => setDetailTarget(null)}
            onEditInEditor={
              !readOnly && onSelectSkill
                ? () => {
                    const secId = targetSection.id;
                    const skId = targetSkill.id;
                    setDetailTarget(null);
                    onSelectSkill(secId, skId);
                  }
                : undefined
            }
          />
        );
      })()}
    </div>
  );
}
