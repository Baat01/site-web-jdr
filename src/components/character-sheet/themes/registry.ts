import type { SkillCardVariant } from '../components/canvas/SkillCard';
import type {
  CharacterSheet,
  PaddingConfig,
  SheetTheme,
} from '../types';

export type ThemeEngineKind =
  | 'procedural-grimoire'
  | 'procedural-scroll'
  | 'procedural-system'
  | 'procedural-comic'
  | 'asset-sliced'
  | 'asset-custom';

export type SliceOrientation = 'vertical' | 'horizontal';

export interface SliceAssetConfig {
  orientation: SliceOrientation;
  /** Chemin relatif à public/ (ex: "./themes/grimoire-vieux/top.png" ou "left.png") */
  startSrc: string;
  /** Tranche centrale répétée en repeat-y (vertical) ou repeat-x (horizontal) */
  middleSrc: string;
  /** Chemin relatif à public/ (ex: "./themes/grimoire-vieux/bottom.png" ou "right.png") */
  endSrc: string;
  /** Marges intérieures garantissant que le texte ne chevauche jamais les bordures */
  safePadding: PaddingConfig;
  layoutMode: 'double-page' | 'multi-column';
  minWidth: number;
  textTone: 'dark' | 'light';
}

export interface ThemeDefinition {
  id: string;
  name: string;
  description: string;
  baseTheme: SheetTheme;
  kind: ThemeEngineKind;
  cardVariant: SkillCardVariant;
  supportsRuneAccent?: boolean;
  slices?: SliceAssetConfig;
}

export const DEFAULT_THEME_ID_BY_BASE: Record<SheetTheme, string> = {
  grimoire: 'procedural-grimoire',
  scroll: 'procedural-scroll',
  system: 'procedural-system',
  comic: 'procedural-comic',
  custom: 'asset-custom',
};

export const THEME_REGISTRY: readonly ThemeDefinition[] = [
  {
    id: 'procedural-grimoire',
    name: 'Grimoire Runique',
    description:
      'Double page parchemin avec reliure centrale et bordures runiques vectorielles extensibles.',
    baseTheme: 'grimoire',
    kind: 'procedural-grimoire',
    cardVariant: 'grimoire',
    supportsRuneAccent: true,
  },
  {
    id: 'procedural-scroll',
    name: 'Parchemin Impérial',
    description:
      'Parchemin horizontal à rouleaux latéraux, bandeaux dorés et colonnes flexibles.',
    baseTheme: 'scroll',
    kind: 'procedural-scroll',
    cardVariant: 'scroll',
    supportsRuneAccent: false,
  },
  {
    id: 'procedural-system',
    name: 'Fenêtre Système (Style RPG / ORV)',
    description:
      'Interface holographique verticale à cadre octogonal lumineux, jauges HUD et cartes biseautées (1 à 4 colonnes).',
    baseTheme: 'system',
    kind: 'procedural-system',
    cardVariant: 'system',
    supportsRuneAccent: true,
  },
  {
    id: 'procedural-comic',
    name: 'BD / Comics',
    description:
      'Double page bande dessinée à cases encrées, trames Ben-Day, rubans inclinés et badges d’action.',
    baseTheme: 'comic',
    kind: 'procedural-comic',
    cardVariant: 'comic',
    supportsRuneAccent: true,
  },
  {
    id: 'asset-custom',
    name: 'Fond Personnalisé',
    description:
      'Importez votre propre image de fond avec marges, luminosité, opacité et recadrage réglables.',
    baseTheme: 'custom',
    kind: 'asset-custom',
    cardVariant: 'neutral',
    supportsRuneAccent: false,
  },
  // Exemple pour ajouter un thème découpé en 3 tranches depuis public/themes/<theme-id>/ :
  // Voir public/themes/README.md
  // {
  //   id: 'sliced-grimoire-example',
  //   name: 'Grimoire Illustré (3 tranches)',
  //   description: 'Thème local à 3 tranches (top.png / middle.png / bottom.png).',
  //   baseTheme: 'grimoire',
  //   kind: 'asset-sliced',
  //   cardVariant: 'grimoire',
  //   slices: {
  //     orientation: 'vertical',
  //     startSrc: './themes/grimoire-example/top.png',
  //     middleSrc: './themes/grimoire-example/middle.png',
  //     endSrc: './themes/grimoire-example/bottom.png',
  //     safePadding: { top: 84, right: 72, bottom: 84, left: 72 },
  //     layoutMode: 'double-page',
  //     minWidth: 1480,
  //     textTone: 'dark',
  //   },
  // },
];

export function getThemeById(themeId: string): ThemeDefinition | undefined {
  return THEME_REGISTRY.find((theme) => theme.id === themeId);
}

export function getThemeDefinition(sheet: CharacterSheet): ThemeDefinition {
  if (sheet.themeId) {
    const byId = getThemeById(sheet.themeId);
    if (byId) {
      return byId;
    }
  }

  const fallbackId = DEFAULT_THEME_ID_BY_BASE[sheet.theme];
  return getThemeById(fallbackId) ?? THEME_REGISTRY[0];
}
