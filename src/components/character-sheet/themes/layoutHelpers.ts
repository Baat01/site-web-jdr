import type { CSSProperties } from 'react';
import type {
  CharacterSheet,
  ColumnsCount,
  LayoutDensity,
  OrphanAlign,
  Section,
  SectionOrphanAlign,
  SheetPage,
} from '../types';
import { getThemeDefinition } from './registry';

export interface SectionDensityClasses {
  sectionTitleClass: string;
  sectionTitleMarginClass: string;
  sectionStackGapClass: string;
  gapXPx: number;
  gapYPx: number;
}

export const SECTION_DENSITY_CLASSES: Record<
  LayoutDensity,
  SectionDensityClasses
> = {
  comfortable: {
    sectionTitleClass: 'text-[28px] leading-[1.1]',
    sectionTitleMarginClass: 'mb-3.5',
    sectionStackGapClass: 'space-y-7',
    gapXPx: 20,
    gapYPx: 16,
  },
  compact: {
    sectionTitleClass: 'text-[24px] leading-[1.1]',
    sectionTitleMarginClass: 'mb-2.5',
    sectionStackGapClass: 'space-y-5',
    gapXPx: 16,
    gapYPx: 12,
  },
  'ultra-compact': {
    sectionTitleClass: 'text-[21px] leading-[1.1]',
    sectionTitleMarginClass: 'mb-2',
    sectionStackGapClass: 'space-y-4',
    gapXPx: 12,
    gapYPx: 10,
  },
};

export function getSkillFlexContainerStyle(
  density: LayoutDensity
): CSSProperties {
  const { gapXPx, gapYPx } = SECTION_DENSITY_CLASSES[density];
  return {
    columnGap: `${gapXPx}px`,
    rowGap: `${gapYPx}px`,
    ['--grid-gap' as string]: `${gapXPx}px`,
  };
}

export function getSkillFlexItemStyle(
  columnsCount: ColumnsCount,
  isFeatured?: boolean
): CSSProperties {
  if (isFeatured || columnsCount === 1) {
    return {
      width: '100%',
      flexGrow: 0,
      flexShrink: 0,
    };
  }

  if (columnsCount === 2) {
    return {
      width: 'calc((100% - var(--grid-gap)) / 2)',
      flexGrow: 0,
      flexShrink: 0,
    };
  }

  if (columnsCount === 3) {
    return {
      width: 'calc((100% - 2 * var(--grid-gap)) / 3)',
      flexGrow: 0,
      flexShrink: 0,
    };
  }

  return {
    width: 'calc((100% - 3 * var(--grid-gap)) / 4)',
    flexGrow: 0,
    flexShrink: 0,
  };
}

export function resolveOrphanJustifyClass(
  sectionAlign?: SectionOrphanAlign,
  sheetAlign?: OrphanAlign
): 'justify-center' | 'justify-start' {
  const resolved: OrphanAlign =
    sectionAlign && sectionAlign !== 'inherit'
      ? sectionAlign
      : (sheetAlign ?? 'center');
  return resolved === 'left' ? 'justify-start' : 'justify-center';
}

function estimateSectionWeight(section: Section): number {
  const skillsWeight = section.skills.reduce((sum, skill) => {
    const descLines = Math.max(
      1,
      skill.description.split('\n').length,
      Math.ceil(skill.description.length / 75)
    );
    const weight = skill.isFeatured
      ? 2.4 + descLines * 0.4
      : 1 + descLines * 0.35;
    return sum + weight;
  }, 0);

  return 1.8 + skillsWeight / section.columnsCount;
}

export function splitSectionsForDoublePage(sections: Section[]): {
  left: Section[];
  right: Section[];
} {
  const left: Section[] = [];
  const right: Section[] = [];
  let leftWeight = 0;
  let rightWeight = 0;

  // 1. Placer d'abord les sections explicitement assignées à gauche ou droite
  const autoSections: Section[] = [];
  for (const section of sections) {
    if (section.columnTarget === 'left') {
      left.push(section);
      leftWeight += estimateSectionWeight(section);
    } else if (section.columnTarget === 'right') {
      right.push(section);
      rightWeight += estimateSectionWeight(section);
    } else {
      autoSections.push(section);
    }
  }

  // 2. Répartir intelligemment les sections "auto" pour équilibrer la hauteur des 2 pages
  for (const section of autoSections) {
    const weight = estimateSectionWeight(section);
    if (leftWeight <= rightWeight) {
      left.push(section);
      leftWeight += weight;
    } else {
      right.push(section);
      rightWeight += weight;
    }
  }

  return { left, right };
}

/**
 * Détermine si le thème actif affiche par défaut en double-page (Grimoire / asset-sliced double-page).
 */
export function isDoublePageTheme(sheet: CharacterSheet): boolean {
  const themeDef = getThemeDefinition(sheet);
  if (
    themeDef.kind === 'procedural-grimoire' ||
    themeDef.kind === 'procedural-comic'
  ) {
    return true;
  }
  if (themeDef.kind === 'asset-sliced') {
    return themeDef.slices?.layoutMode === 'double-page';
  }
  return false;
}

export function getMinPageCountForSheet(sheet: CharacterSheet): number {
  return isDoublePageTheme(sheet) ? 2 : 1;
}

/**
 * Retourne la liste normalisée des pages de la fiche sans casser la rétrocompatibilité
 * des anciens JSON dépourvus de `pages`.
 */
export function getSheetPages(sheet: CharacterSheet): SheetPage[] {
  const minCount = getMinPageCountForSheet(sheet);

  if (Array.isArray(sheet.pages) && sheet.pages.length > 0) {
    return sheet.pages;
  }

  let maxReferencedIndex = minCount - 1;
  if (
    typeof sheet.statsPageIndex === 'number' &&
    Number.isInteger(sheet.statsPageIndex) &&
    sheet.statsPageIndex >= 0
  ) {
    maxReferencedIndex = Math.max(maxReferencedIndex, sheet.statsPageIndex);
  }
  for (const section of sheet.sections) {
    if (
      typeof section.pageIndex === 'number' &&
      Number.isInteger(section.pageIndex) &&
      section.pageIndex >= 0
    ) {
      maxReferencedIndex = Math.max(maxReferencedIndex, section.pageIndex);
    }
  }

  const totalCount = Math.max(minCount, maxReferencedIndex + 1);
  return Array.from({ length: totalCount }, (_, index) => ({
    id: `default-page-${index + 1}`,
  }));
}

export function resolveStatsPageIndex(
  sheet: CharacterSheet,
  pageCount?: number
): number {
  const totalPages = pageCount ?? getSheetPages(sheet).length;
  const maxIdx = Math.max(0, totalPages - 1);

  if (
    typeof sheet.statsPageIndex === 'number' &&
    Number.isInteger(sheet.statsPageIndex) &&
    sheet.statsPageIndex >= 0
  ) {
    return Math.min(sheet.statsPageIndex, maxIdx);
  }

  if (isDoublePageTheme(sheet) && sheet.statsPlacement === 'right') {
    return Math.min(1, maxIdx);
  }

  return 0;
}

export interface DistributedSheetPages {
  pages: SheetPage[];
  sectionsByPage: Section[][];
  sectionPageMap: Map<string, number>;
  statsPageIndex: number;
  isDoublePage: boolean;
  spreadCount: number;
}

/**
 * Répartit toutes les sections et le bloc Statistiques sur les pages de la fiche.
 * 100 % rétrocompatible avec `columnTarget` ('left' | 'right' | 'auto') et `statsPlacement`.
 */
export function distributeSheetByPages(
  sheet: CharacterSheet
): DistributedSheetPages {
  const isDoublePage = isDoublePageTheme(sheet);
  const pages = getSheetPages(sheet);
  const pageCount = pages.length;
  const maxIdx = Math.max(0, pageCount - 1);

  const sectionsByPage: Section[][] = Array.from(
    { length: pageCount },
    () => []
  );
  const sectionPageMap = new Map<string, number>();

  if (isDoublePage) {
    const legacySections: Section[] = [];

    for (const section of sheet.sections) {
      if (
        typeof section.pageIndex === 'number' &&
        Number.isInteger(section.pageIndex) &&
        section.pageIndex >= 0
      ) {
        const clamped = Math.min(section.pageIndex, maxIdx);
        sectionsByPage[clamped].push(section);
        sectionPageMap.set(section.id, clamped);
      } else {
        legacySections.push(section);
      }
    }

    if (legacySections.length > 0) {
      const { left, right } = splitSectionsForDoublePage(legacySections);
      const rightIdx = Math.min(1, maxIdx);
      for (const s of left) {
        sectionsByPage[0].push(s);
        sectionPageMap.set(s.id, 0);
      }
      for (const s of right) {
        sectionsByPage[rightIdx].push(s);
        sectionPageMap.set(s.id, rightIdx);
      }

      // Conserve l'ordre initial des sections à l'intérieur de la page 0 et 1
      const orderIndex = new Map<string, number>();
      sheet.sections.forEach((s, idx) => orderIndex.set(s.id, idx));
      sectionsByPage[0].sort(
        (a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0)
      );
      if (rightIdx !== 0) {
        sectionsByPage[rightIdx].sort(
          (a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0)
        );
      }
    }
  } else {
    for (const section of sheet.sections) {
      const targetIdx =
        typeof section.pageIndex === 'number' &&
        Number.isInteger(section.pageIndex) &&
        section.pageIndex >= 0
          ? Math.min(section.pageIndex, maxIdx)
          : 0;
      sectionsByPage[targetIdx].push(section);
      sectionPageMap.set(section.id, targetIdx);
    }
  }

  const statsPageIndex = resolveStatsPageIndex(sheet, pageCount);
  const spreadCount = isDoublePage ? Math.ceil(pageCount / 2) : pageCount;

  return {
    pages,
    sectionsByPage,
    sectionPageMap,
    statsPageIndex,
    isDoublePage,
    spreadCount,
  };
}

export function getPageLabel(
  pageIndex: number,
  page: SheetPage | undefined,
  isDoublePage: boolean,
  compact = false
): string {
  const num = pageIndex + 1;
  const sideTag = isDoublePage ? (pageIndex % 2 === 0 ? ' (G)' : ' (D)') : '';
  const base = compact ? `P${num}${sideTag}` : `Page ${num}${sideTag}`;
  const title = page?.title?.trim();
  return title ? `${base} — ${title}` : base;
}
