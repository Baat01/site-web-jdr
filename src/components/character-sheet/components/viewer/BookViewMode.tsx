import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Eye,
  EyeOff,
  Maximize,
  Maximize2,
  Minimize,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CharacterSheet } from '../../types';
import { SheetCanvas } from '../canvas/SheetCanvas';

export interface BookViewModeProps {
  sheet: CharacterSheet;
  activePageIndex: number;
  onChangePageIndex: (nextPageIndex: number) => void;
  isMobileViewport: boolean;
  onExit: () => void;
}

function clampZoom(value: number): number {
  return Math.round(Math.max(0.5, Math.min(1.5, value)) * 100) / 100;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function BookViewMode({
  sheet,
  activePageIndex,
  onChangePageIndex,
  isMobileViewport,
  onExit,
}: BookViewModeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [fitToScreen, setFitToScreen] = useState(true);
  const [effectiveZoom, setEffectiveZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isHudHidden, setIsHudHidden] = useState(false);

  const canUseFullscreen =
    typeof document !== 'undefined' &&
    Boolean(document.fullscreenEnabled);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const hasDetailModal = Boolean(
        document.querySelector('[data-skill-detail-modal="true"]')
      );

      if (event.key === 'Escape') {
        if (hasDetailModal) {
          return;
        }
        event.preventDefault();
        if (isHudHidden) {
          setIsHudHidden(false);
          return;
        }
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        }
        onExit();
        return;
      }

      if (
        (event.key === 'h' || event.key === 'H') &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey &&
        !hasDetailModal &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        setIsHudHidden((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isHudHidden, onExit]);

  const handleToggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      }
    } catch {
      // Ignorer proprement si bloqué par le navigateur (ex: iOS Safari)
    }
  };

  const handleExitClick = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    onExit();
  };

  const displayName =
    sheet.characterName?.trim() || sheet.sheetTitle.trim() || 'Grimoire JDR';

  return (
    <div
      ref={containerRef}
      data-view-mode-overlay="true"
      data-hud-hidden={isHudHidden ? 'true' : 'false'}
      role="dialog"
      aria-modal="true"
      aria-label="Mode Vue plein écran (lecture seule)"
      className="fixed inset-0 z-50 bg-[#070609] text-slate-100 flex flex-col overflow-hidden"
    >
      {/* Barre supérieure sobre (masquée quand le HUD est caché) */}
      {!isHudHidden && (
        <header
          data-view-mode-header="true"
          className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5 py-2 border-b border-slate-800/80 bg-[#09080d]/95 backdrop-blur-md"
        >
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-display text-xs sm:text-sm font-semibold tracking-wider text-parchment-100 truncate">
              {displayName}
            </span>
            <span className="hidden sm:inline-block rounded-full border border-slate-800 bg-slate-900/90 px-2 py-0.5 text-[10px] font-medium text-slate-400">
              Mode Vue · Lecture seule
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Contrôles de zoom sur desktop uniquement */}
            {!isMobileViewport && (
              <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950/90 px-1.5 py-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setFitToScreen(false);
                    setZoom(clampZoom(effectiveZoom - 0.1));
                  }}
                  aria-label="Zoom arrière"
                  className="p-1 rounded text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-1 text-[11px] font-mono text-slate-300 min-w-[40px] text-center">
                  {Math.round(effectiveZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFitToScreen(false);
                    setZoom(clampZoom(effectiveZoom + 0.1));
                  }}
                  aria-label="Zoom avant"
                  className="p-1 rounded text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setFitToScreen((prev) => !prev)}
                  className={[
                    'inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded transition-colors',
                    fitToScreen
                      ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800',
                  ].join(' ')}
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Ajuster</span>
                </button>
              </div>
            )}

            <button
              type="button"
              data-toggle-hud="true"
              onClick={() => setIsHudHidden(true)}
              title="Masquer les barres d'interface (H)"
              aria-label="Masquer le HUD"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-600 hover:text-white transition-colors"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Masquer HUD</span>
            </button>

            {canUseFullscreen && !isMobileViewport && (
              <button
                type="button"
                onClick={() => void handleToggleFullscreen()}
                title={
                  isFullscreen
                    ? 'Quitter le plein écran navigateur'
                    : 'Plein écran navigateur'
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-600 hover:text-white transition-colors"
              >
                {isFullscreen ? (
                  <Minimize className="w-3.5 h-3.5" />
                ) : (
                  <Maximize className="w-3.5 h-3.5" />
                )}
                <span className="hidden md:inline">Plein écran</span>
              </button>
            )}

            <button
              type="button"
              data-exit-view-mode="true"
              onClick={handleExitClick}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/25 hover:border-amber-400 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Quitter le mode Vue</span>
              <span className="sm:hidden">Quitter</span>
            </button>
          </div>
        </header>
      )}

      {/* Tout petit bouton discret semi-transparent pour réafficher le HUD */}
      {isHudHidden && (
        <button
          type="button"
          data-restore-hud="true"
          onClick={() => setIsHudHidden(false)}
          title="Afficher le HUD (H)"
          aria-label="Afficher le HUD (H)"
          className="fixed top-3 right-3 z-[60] rounded-full border border-slate-700/70 bg-slate-950/75 p-2 text-slate-200 opacity-25 hover:opacity-100 focus:opacity-100 shadow-lg transition-opacity duration-150"
        >
          <Eye className="w-4 h-4" />
        </button>
      )}

      {/* Canvas lecture seule plein écran */}
      <SheetCanvas
        sheet={sheet}
        zoom={zoom}
        fitToScreen={fitToScreen}
        activePageIndex={activePageIndex}
        onChangePageIndex={onChangePageIndex}
        readOnly={true}
        hideNavigationHud={isHudHidden}
        isMobileViewport={isMobileViewport}
        onEffectiveZoomChange={setEffectiveZoom}
      />
    </div>
  );
}
