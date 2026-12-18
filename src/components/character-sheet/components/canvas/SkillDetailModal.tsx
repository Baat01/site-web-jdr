import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Edit3, Sparkles, X } from 'lucide-react';
import {
  buildBenDayDotBackground,
  getComicPalette,
} from '../../themes/comicPalettes';
import { getProceduralTextures } from '../../themes/proceduralTextures';
import { getThemeDefinition } from '../../themes/registry';
import {
  buildBevelClipPaths,
  getSystemPalette,
} from '../../themes/systemPalettes';
import type { CharacterSheet, RuneAccent, Section, Skill } from '../../types';
import {
  getSkillIconFrameInnerStyle,
  getSkillIconFrameOuterStyle,
  type SkillCardVariant,
} from './SkillCard';

export interface SkillDetailModalProps {
  sheet: CharacterSheet;
  section: Section;
  skill: Skill;
  readOnly: boolean;
  onClose: () => void;
  onEditInEditor?: () => void;
}

const GRIMOIRE_ACCENT_COLORS: Record<
  RuneAccent,
  { border: string; badgeBg: string; badgeText: string; glow: string }
> = {
  cyan: {
    border: 'rgba(56, 189, 248, 0.55)',
    badgeBg: 'rgba(14, 165, 233, 0.18)',
    badgeText: '#7dd3fc',
    glow: 'rgba(56, 189, 248, 0.25)',
  },
  violet: {
    border: 'rgba(168, 85, 247, 0.55)',
    badgeBg: 'rgba(168, 85, 247, 0.18)',
    badgeText: '#d8b4fe',
    glow: 'rgba(168, 85, 247, 0.25)',
  },
  gold: {
    border: 'rgba(234, 179, 8, 0.55)',
    badgeBg: 'rgba(234, 179, 8, 0.18)',
    badgeText: '#fde68a',
    glow: 'rgba(234, 179, 8, 0.22)',
  },
  crimson: {
    border: 'rgba(244, 63, 94, 0.55)',
    badgeBg: 'rgba(244, 63, 94, 0.18)',
    badgeText: '#fda4af',
    glow: 'rgba(244, 63, 94, 0.25)',
  },
  emerald: {
    border: 'rgba(16, 185, 129, 0.55)',
    badgeBg: 'rgba(16, 185, 129, 0.18)',
    badgeText: '#6ee7b7',
    glow: 'rgba(16, 185, 129, 0.25)',
  },
};

export function SkillDetailModal({
  sheet,
  section,
  skill,
  readOnly,
  onClose,
  onEditInEditor,
}: SkillDetailModalProps) {
  const themeDef = getThemeDefinition(sheet);
  const isSystem = themeDef.kind === 'procedural-system';
  const isScroll = themeDef.kind === 'procedural-scroll';
  const isComic = themeDef.kind === 'procedural-comic';
  const accent = sheet.runeAccent ?? (isComic ? 'crimson' : 'cyan');
  const sysPalette = getSystemPalette(accent);
  const comicPalette = getComicPalette(accent);
  const isV1 = (sheet.themeVersion ?? 'v2') === 'v1';
  const grimoireTone = GRIMOIRE_ACCENT_COLORS[accent] ?? GRIMOIRE_ACCENT_COLORS.violet;

  const iconVariant: SkillCardVariant = isSystem
    ? 'system'
    : isComic
      ? 'comic'
      : isScroll
        ? 'scroll'
        : 'grimoire';

  useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [onClose]);

  const cleanSectionTitle = section.title.trim().replace(/\s*:+\s*$/, '');
  const shortDesc = skill.shortDescription?.trim() ?? '';

  if (isComic) {
    const { comicPaperTexture } = getProceduralTextures();
    const benDayStyle = buildBenDayDotBackground(comicPalette.benDayDot, 7);

    return createPortal(
      <div
        data-skill-detail-modal="true"
        data-export-ignore="true"
        role="dialog"
        aria-modal="true"
        aria-label={`Détail de ${skill.name}`}
        onClick={onClose}
        className="fixed inset-0 z-[70] bg-black/80 p-3 sm:p-6 flex items-center justify-center"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden"
          style={{
            backgroundColor: comicPalette.paperBg,
            backgroundImage:
              !isV1 && comicPaperTexture ? comicPaperTexture : undefined,
            backgroundRepeat: !isV1 && comicPaperTexture ? 'repeat' : undefined,
            backgroundSize:
              !isV1 && comicPaperTexture ? '256px 256px' : undefined,
            border: `3px solid ${comicPalette.ink}`,
            boxShadow: `8px 8px 0 ${comicPalette.ink}`,
          }}
        >
          {/* Bandeau supérieur tramé Ben-Day avec ruban jaune + pastille rouge × */}
          <header
            className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3"
            style={{
              backgroundColor: comicPalette.paperBg,
              ...(isV1 ? {} : benDayStyle),
              borderBottom: `2.5px solid ${comicPalette.ink}`,
            }}
          >
            <div
              className="inline-flex items-center px-3.5 py-0.5 max-w-[calc(100%-44px)]"
              style={{
                backgroundColor: comicPalette.ribbonBg,
                border: `2.5px solid ${comicPalette.ink}`,
                boxShadow: `3px 3px 0 ${comicPalette.ink}`,
                transform: 'rotate(-1.2deg)',
              }}
            >
              <span
                className="font-comic-display text-base sm:text-lg uppercase tracking-[0.06em] truncate"
                style={{ color: comicPalette.ink }}
              >
                {skill.name || 'Compétence sans titre'}
              </span>
            </div>

            <button
              type="button"
              data-close-skill-detail="true"
              onClick={onClose}
              aria-label="Fermer les détails de la compétence"
              className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-white transition-transform hover:scale-105"
              style={{
                backgroundColor: comicPalette.accentBg,
                border: `2.5px solid ${comicPalette.ink}`,
                boxShadow: `2px 2px 0 ${comicPalette.ink}`,
              }}
            >
              <X className="w-4 h-4 stroke-[2.8]" />
            </button>
          </header>

          {/* Contenu scrollable */}
          <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar p-4 sm:p-6 space-y-4">
            <div className="flex items-start gap-4">
              <div
                className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 overflow-hidden"
                style={{
                  border: `3px solid ${comicPalette.ink}`,
                  boxShadow: `4px 4px 0 ${comicPalette.ink}`,
                  backgroundColor: comicPalette.cardBg,
                }}
              >
                {skill.iconDataUrl ? (
                  <img
                    src={skill.iconDataUrl}
                    alt={skill.name}
                    className="w-full h-full object-cover block"
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center"
                    style={{ backgroundColor: comicPalette.paperBg }}
                  >
                    <Sparkles
                      className="w-9 h-9"
                      style={{ color: comicPalette.accentBg }}
                    />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {cleanSectionTitle && (
                    <span
                      className="font-comic-title font-extrabold uppercase tracking-[0.06em] text-[11px] px-2 py-0.5"
                      style={{
                        backgroundColor: comicPalette.ribbonBg,
                        color: comicPalette.ink,
                        border: `2px solid ${comicPalette.ink}`,
                      }}
                    >
                      {cleanSectionTitle}
                    </span>
                  )}
                  {skill.isFeatured && (
                    <span
                      className="inline-flex items-center gap-1 font-comic-title font-extrabold uppercase tracking-[0.06em] text-[11px] px-2 py-0.5 text-white"
                      style={{
                        backgroundColor: comicPalette.accentBg,
                        border: `2px solid ${comicPalette.ink}`,
                      }}
                    >
                      <Sparkles className="w-3 h-3" />
                      Compétence Signature
                    </span>
                  )}
                </div>

                <h2
                  className="font-comic-title font-extrabold italic uppercase text-2xl leading-tight break-words pr-1"
                  style={{ color: comicPalette.ink }}
                >
                  {skill.name || 'Compétence sans titre'}
                </h2>

                {shortDesc && (
                  <p className="font-comic-body font-bold text-sm text-[#3c3328] leading-snug">
                    {shortDesc}
                  </p>
                )}
              </div>
            </div>

            <div
              className="p-3.5 sm:p-4"
              style={{
                backgroundColor: comicPalette.cardBg,
                border: `2px solid ${comicPalette.ink}`,
                boxShadow: `3px 3px 0 ${comicPalette.ink}`,
              }}
            >
              {skill.description.trim().length > 0 ? (
                <p className="font-comic-body font-bold text-[15px] leading-relaxed text-[#141414] whitespace-pre-line break-words">
                  {skill.description}
                </p>
              ) : (
                <p className="font-comic-body text-xs italic text-[#6d5940]">
                  Aucune description détaillée renseignée.
                </p>
              )}
            </div>
          </div>

          {/* Pied */}
          <footer
            className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-3 flex-wrap"
            style={{
              backgroundColor: comicPalette.paperBg,
              borderTop: `2px solid ${comicPalette.ink}`,
            }}
          >
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 font-comic-title font-bold uppercase tracking-wider text-xs transition-transform hover:-translate-y-0.5"
              style={{
                backgroundColor: comicPalette.cardBg,
                color: comicPalette.ink,
                border: `2px solid ${comicPalette.ink}`,
                boxShadow: `2px 2px 0 ${comicPalette.ink}`,
              }}
            >
              Fermer
            </button>

            {!readOnly && onEditInEditor && (
              <button
                type="button"
                data-edit-skill-from-modal="true"
                onClick={onEditInEditor}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 font-comic-title font-extrabold uppercase tracking-wider text-xs transition-transform hover:-translate-y-0.5"
                style={{
                  backgroundColor: comicPalette.ribbonBg,
                  color: comicPalette.ink,
                  border: `2px solid ${comicPalette.ink}`,
                  boxShadow: `3px 3px 0 ${comicPalette.ink}`,
                }}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Modifier dans l&apos;éditeur</span>
              </button>
            )}
          </footer>
        </div>
      </div>,
      document.body
    );
  }

  if (isSystem) {
    const panelBevel = buildBevelClipPaths(14, 2);

    return createPortal(
      <div
        data-skill-detail-modal="true"
        data-export-ignore="true"
        role="dialog"
        aria-modal="true"
        aria-label={`Détail de ${skill.name}`}
        onClick={onClose}
        className="fixed inset-0 z-[70] bg-black/80 p-3 sm:p-6 flex items-center justify-center"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xl max-h-[88vh] p-[2px]"
          style={{
            clipPath: panelBevel.outer,
            background: sysPalette.featuredCardBorderGrad,
          }}
        >
          <div
            className="w-full max-h-[calc(88vh-4px)] flex flex-col overflow-hidden"
            style={{
              clipPath: panelBevel.inner,
              background: sysPalette.panelBg,
              boxShadow: `inset 0 0 18px ${sysPalette.cardInnerGlow}`,
            }}
          >
            {/* Barre de fenêtre Système */}
            <header
              className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b"
              style={{ borderColor: sysPalette.borderInner }}
            >
              <div className="min-w-0 flex items-center gap-2">
                <span
                  className="font-system text-xs sm:text-sm font-bold uppercase tracking-[0.12em] truncate"
                  style={{
                    color: sysPalette.bright,
                    textShadow: `0 0 10px ${sysPalette.glow}`,
                  }}
                >
                  &lt; DÉTAIL DE COMPÉTENCE &gt;
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  aria-hidden="true"
                  className="hidden sm:flex w-5 h-5 border items-center justify-center font-system text-[11px] font-bold"
                  style={{
                    borderColor: sysPalette.cardBorder,
                    color: sysPalette.bright,
                    backgroundColor: 'rgba(8, 22, 42, 0.72)',
                  }}
                >
                  &minus;
                </span>
                <span
                  aria-hidden="true"
                  className="hidden sm:flex w-5 h-5 border items-center justify-center font-system text-[10px] font-bold"
                  style={{
                    borderColor: sysPalette.cardBorder,
                    color: sysPalette.bright,
                    backgroundColor: 'rgba(8, 22, 42, 0.72)',
                  }}
                >
                  &#9633;
                </span>
                <button
                  type="button"
                  data-close-skill-detail="true"
                  onClick={onClose}
                  aria-label="Fermer les détails de la compétence"
                  className="w-6 h-6 border flex items-center justify-center font-system text-xs font-bold transition-opacity hover:opacity-100 opacity-90"
                  style={{
                    borderColor: sysPalette.borderOuter,
                    color: sysPalette.bright,
                    backgroundColor: 'rgba(8, 22, 42, 0.9)',
                    boxShadow: `0 0 8px ${sysPalette.glow}`,
                  }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </header>

            {/* Contenu scrollable */}
            <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar p-4 sm:p-6 space-y-4">
              <div className="flex items-start gap-4">
                <div
                  className="w-24 h-24 sm:w-28 sm:h-28 p-[4px] rounded-[4px] shrink-0"
                  style={getSkillIconFrameOuterStyle('system', Boolean(skill.isFeatured), accent)}
                >
                  <div
                    className="w-full h-full rounded-[2px] overflow-hidden flex items-center justify-center"
                    style={getSkillIconFrameInnerStyle('system', accent)}
                  >
                    {skill.iconDataUrl ? (
                      <img
                        src={skill.iconDataUrl}
                        alt={skill.name}
                        className="w-full h-full object-cover block"
                      />
                    ) : (
                      <Sparkles
                        className="w-8 h-8 opacity-65"
                        style={{ color: sysPalette.mutedText }}
                      />
                    )}
                  </div>
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    {cleanSectionTitle && (
                      <span
                        className="font-system text-[10.5px] font-semibold uppercase tracking-[0.12em] px-2 py-0.5 border"
                        style={{
                          borderColor: sysPalette.borderInner,
                          color: sysPalette.mutedText,
                          backgroundColor: 'rgba(8, 22, 42, 0.6)',
                        }}
                      >
                        {cleanSectionTitle}
                      </span>
                    )}
                    {skill.isFeatured && (
                      <span
                        className="inline-flex items-center gap-1 font-system text-[10.5px] font-bold uppercase tracking-[0.1em] px-2 py-0.5 border"
                        style={{
                          borderColor: sysPalette.borderOuter,
                          color: sysPalette.bright,
                          backgroundColor: sysPalette.glow,
                        }}
                      >
                        <Sparkles className="w-3 h-3" />
                        Compétence Signature
                      </span>
                    )}
                  </div>

                  <h2
                    className="font-system font-bold uppercase tracking-[0.05em] text-xl sm:text-2xl leading-tight break-words"
                    style={{
                      color: sysPalette.bright,
                      textShadow: `0 0 12px ${sysPalette.glow}`,
                    }}
                  >
                    [ {skill.name || 'Compétence sans titre'} ]
                  </h2>

                  {shortDesc && (
                    <p
                      className="font-hud text-sm font-medium leading-snug"
                      style={{ color: sysPalette.mutedText }}
                    >
                      {shortDesc}
                    </p>
                  )}
                </div>
              </div>

              <div
                className="rounded border p-3.5 sm:p-4"
                style={{
                  borderColor: sysPalette.borderInner,
                  background: sysPalette.cardBg,
                }}
              >
                {skill.description.trim().length > 0 ? (
                  <p
                    className="font-sans text-sm leading-relaxed whitespace-pre-line break-words"
                    style={{ color: sysPalette.softText }}
                  >
                    {skill.description}
                  </p>
                ) : (
                  <p
                    className="text-xs italic"
                    style={{ color: sysPalette.mutedText }}
                  >
                    Aucune description détaillée renseignée.
                  </p>
                )}
              </div>
            </div>

            {/* Pied */}
            <footer
              className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t flex-wrap"
              style={{ borderColor: sysPalette.borderInner }}
            >
              <button
                type="button"
                onClick={onClose}
                className="rounded border px-3 py-1.5 font-system text-xs font-semibold uppercase tracking-wider transition-colors"
                style={{
                  borderColor: sysPalette.cardBorder,
                  color: sysPalette.softText,
                  backgroundColor: 'rgba(8, 22, 42, 0.75)',
                }}
              >
                Fermer
              </button>

              {!readOnly && onEditInEditor && (
                <button
                  type="button"
                  data-edit-skill-from-modal="true"
                  onClick={onEditInEditor}
                  className="inline-flex items-center gap-1.5 rounded border px-3.5 py-1.5 font-system text-xs font-bold uppercase tracking-wider transition-colors"
                  style={{
                    borderColor: sysPalette.borderOuter,
                    color: sysPalette.bright,
                    backgroundColor: sysPalette.glow,
                    boxShadow: `0 0 12px ${sysPalette.glow}`,
                  }}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Modifier dans l&apos;éditeur</span>
                </button>
              )}
            </footer>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // Habillage Parchemin Impérial ou Grimoire / Classique
  return createPortal(
    <div
      data-skill-detail-modal="true"
      data-export-ignore="true"
      role="dialog"
      aria-modal="true"
      aria-label={`Détail de ${skill.name}`}
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/80 p-3 sm:p-6 flex items-center justify-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-lg overflow-hidden shadow-2xl"
        style={
          isScroll
            ? {
                background: 'linear-gradient(180deg, #edeae2 0%, #dfd9cb 100%)',
                border: '2px solid #967223',
                boxShadow: '0 24px 60px rgba(0, 0, 0, 0.85)',
              }
            : {
                background: 'linear-gradient(180deg, #e7dac0 0%, #d5c09b 100%)',
                border: `2px solid ${grimoireTone.border}`,
                boxShadow: `0 0 28px ${grimoireTone.glow}, 0 24px 60px rgba(0, 0, 0, 0.88)`,
              }
        }
      >
        {/* Bandeau décoratif supérieur */}
        <header
          className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5"
          style={
            isScroll
              ? {
                  background:
                    'linear-gradient(180deg, #c79c30 0%, #e7cb65 48%, #b38922 100%)',
                  borderBottom: '1px solid #755613',
                }
              : {
                  background:
                    'linear-gradient(180deg, #272225 0%, #171416 100%)',
                  borderBottom: `1.5px solid ${grimoireTone.border}`,
                }
          }
        >
          <span
            className={[
              'font-display text-xs sm:text-sm font-bold uppercase tracking-[0.1em] truncate',
              isScroll ? 'text-[#2b1f09]' : 'text-[#efe1c2]',
            ].join(' ')}
          >
            {cleanSectionTitle || 'Détail de compétence'}
          </span>

          <button
            type="button"
            data-close-skill-detail="true"
            onClick={onClose}
            aria-label="Fermer les détails de la compétence"
            className={[
              'p-1 rounded transition-colors',
              isScroll
                ? 'text-[#2b1f09] hover:bg-black/10'
                : 'text-[#e6d5b2] hover:bg-white/10',
            ].join(' ')}
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Contenu scrollable */}
        <div className="flex-1 min-h-0 overflow-y-auto editor-scrollbar p-4 sm:p-6 space-y-4">
          <div className="flex items-start gap-4">
            <div
              className="w-24 h-24 sm:w-28 sm:h-28 p-[4px] rounded-[5px] shrink-0"
              style={getSkillIconFrameOuterStyle(
                iconVariant,
                Boolean(skill.isFeatured)
              )}
            >
              <div
                className="w-full h-full rounded-[2px] overflow-hidden flex items-center justify-center"
                style={getSkillIconFrameInnerStyle(iconVariant)}
              >
                {skill.iconDataUrl ? (
                  <img
                    src={skill.iconDataUrl}
                    alt={skill.name}
                    className="w-full h-full object-cover block"
                  />
                ) : (
                  <Sparkles className="w-8 h-8 text-[#9a8462] opacity-75" />
                )}
              </div>
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              {skill.isFeatured && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-display font-bold uppercase tracking-wider"
                  style={
                    isScroll
                      ? {
                          backgroundColor: 'rgba(166, 124, 30, 0.16)',
                          border: '1px solid rgba(133, 94, 16, 0.45)',
                          color: '#5a3f09',
                        }
                      : {
                          backgroundColor: '#241e21',
                          border: `1px solid ${grimoireTone.border}`,
                          color: grimoireTone.badgeText,
                        }
                  }
                >
                  <Sparkles className="w-3 h-3" />
                  Compétence Signature
                </span>
              )}

              <h2 className="font-display font-small-caps font-bold text-2xl leading-tight text-[#17110b] break-words">
                {skill.name || 'Compétence sans titre'}
              </h2>

              {shortDesc && (
                <p className="font-sans text-xs sm:text-sm font-medium italic text-[#4d3c28] leading-snug">
                  {shortDesc}
                </p>
              )}
            </div>
          </div>

          <div
            className="rounded-md border p-3.5 sm:p-4"
            style={{
              backgroundColor: 'rgba(255, 250, 238, 0.45)',
              borderColor: 'rgba(107, 84, 52, 0.35)',
            }}
          >
            {skill.description.trim().length > 0 ? (
              <p className="font-sans text-sm leading-relaxed text-[#221912] whitespace-pre-line break-words">
                {skill.description}
              </p>
            ) : (
              <p className="text-xs italic text-[#6d5940]">
                Aucune description détaillée renseignée.
              </p>
            )}
          </div>
        </div>

        {/* Pied */}
        <footer
          className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-t flex-wrap"
          style={{
            backgroundColor: 'rgba(24, 18, 12, 0.08)',
            borderColor: 'rgba(92, 70, 42, 0.25)',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#6e583b]/50 bg-[#1d1712]/10 px-3 py-1.5 text-xs font-medium text-[#2c2116] hover:bg-[#1d1712]/20 transition-colors"
          >
            Fermer
          </button>

          {!readOnly && onEditInEditor && (
            <button
              type="button"
              data-edit-skill-from-modal="true"
              onClick={onEditInEditor}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#4a3721] bg-[#241c15] px-3.5 py-1.5 text-xs font-semibold text-[#f3e5c5] hover:bg-[#33271c] transition-colors shadow"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Modifier dans l&apos;éditeur</span>
            </button>
          )}
        </footer>
      </div>
    </div>,
    document.body
  );
}
