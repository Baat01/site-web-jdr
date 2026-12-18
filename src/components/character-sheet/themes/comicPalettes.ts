import type { RuneAccent } from '../types';

export interface ComicPalette {
  id: RuneAccent;
  label: string;
  ribbonBg: string;
  accentBg: string;
  accentDark: string;
  accentLight: string;
  ink: string;
  paperBg: string;
  cardBg: string;
  benDayDot: string;
  pageEdgeLight: string;
  pageEdgeDark: string;
  outerGlow: string;
}

export const COMIC_PALETTES: Record<RuneAccent, ComicPalette> = {
  crimson: {
    id: 'crimson',
    label: 'Comics Classique',
    ribbonBg: '#f6c927',
    accentBg: '#d63638',
    accentDark: '#991b1b',
    accentLight: '#fca5a5',
    ink: '#141414',
    paperBg: '#fbf5e6',
    cardBg: '#fffdf7',
    benDayDot: '#e7d7b4',
    pageEdgeLight: '#f4edd9',
    pageEdgeDark: '#bfb59f',
    outerGlow: 'rgba(246, 201, 39, 0.05)',
  },
  cyan: {
    id: 'cyan',
    label: 'Super-Héros Bleu/Or',
    ribbonBg: '#f6c927',
    accentBg: '#2563eb',
    accentDark: '#1d4ed8',
    accentLight: '#93c5fd',
    ink: '#141414',
    paperBg: '#fbf5e6',
    cardBg: '#fffdf7',
    benDayDot: '#d7e2f4',
    pageEdgeLight: '#f4edd9',
    pageEdgeDark: '#bfb59f',
    outerGlow: 'rgba(37, 99, 235, 0.06)',
  },
  violet: {
    id: 'violet',
    label: 'Anti-Héros / Vilain',
    ribbonBg: '#e8d838',
    accentBg: '#7c3aed',
    accentDark: '#5b21b6',
    accentLight: '#c4b5fd',
    ink: '#141414',
    paperBg: '#fbf5e6',
    cardBg: '#fffdf7',
    benDayDot: '#dfd3ef',
    pageEdgeLight: '#f4edd9',
    pageEdgeDark: '#bfb59f',
    outerGlow: 'rgba(124, 58, 237, 0.06)',
  },
  emerald: {
    id: 'emerald',
    label: 'Pulp / Aventure',
    ribbonBg: '#f4c430',
    accentBg: '#15803d',
    accentDark: '#14532d',
    accentLight: '#86efac',
    ink: '#141414',
    paperBg: '#faf4e4',
    cardBg: '#fffdf7',
    benDayDot: '#d5e4d2',
    pageEdgeLight: '#f4edd9',
    pageEdgeDark: '#bfb59f',
    outerGlow: 'rgba(21, 128, 61, 0.06)',
  },
  gold: {
    id: 'gold',
    label: 'Noir / Sin City',
    ribbonBg: '#f3d263',
    accentBg: '#b45309',
    accentDark: '#78350f',
    accentLight: '#fcd34d',
    ink: '#141414',
    paperBg: '#f2ede1',
    cardBg: '#faf7f0',
    benDayDot: '#dcd3c0',
    pageEdgeLight: '#ebe4d3',
    pageEdgeDark: '#b3aa96',
    outerGlow: 'rgba(243, 210, 99, 0.045)',
  },
};

export function getComicPalette(accent?: RuneAccent): ComicPalette {
  if (accent && accent in COMIC_PALETTES) {
    return COMIC_PALETTES[accent];
  }
  return COMIC_PALETTES.crimson;
}

/**
 * Contour d'encre noir net + ombre portée franche décalée,
 * 100 % compatible html-to-image (sans -webkit-text-stroke).
 */
export function buildComicTitleOutlineShadow(inkColor = '#141414'): string {
  return [
    `-2px -2px 0 ${inkColor}`,
    `0 -2px 0 ${inkColor}`,
    `2px -2px 0 ${inkColor}`,
    `-2px 0 0 ${inkColor}`,
    `2px 0 0 ${inkColor}`,
    `-2px 2px 0 ${inkColor}`,
    `0 2px 0 ${inkColor}`,
    `2px 2px 0 ${inkColor}`,
    `5px 5px 0 ${inkColor}`,
  ].join(', ');
}

/**
 * Trame Ben-Day régulière via radial-gradient CSS (compatible html-to-image).
 */
export function buildBenDayDotBackground(
  dotColor: string,
  sizePx = 7
): {
  backgroundImage: string;
  backgroundSize: string;
} {
  return {
    backgroundImage: `radial-gradient(${dotColor} 1.45px, transparent 1.65px)`,
    backgroundSize: `${sizePx}px ${sizePx}px`,
  };
}
