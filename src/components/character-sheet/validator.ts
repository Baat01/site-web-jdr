import {
  DEFAULT_CUSTOM_THEME_CONFIG,
  clampFontScale,
  type BackgroundFitMode,
  type CharacterSheet,
  type ColumnTarget,
  type ColumnsCount,
  type ContrastVeilTone,
  type CustomThemeConfig,
  type JsonImportResult,
  type LayoutDensity,
  type OrphanAlign,
  type RuneAccent,
  type Section,
  type SectionOrphanAlign,
  type SheetPage,
  type SheetTheme,
  type Skill,
  type StatItem,
  type StatsPlacement,
  type ThemeVersion,
} from './types';

const MAX_JSON_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 Mo

const VALID_THEMES: readonly SheetTheme[] = [
  'grimoire',
  'scroll',
  'system',
  'comic',
  'custom',
];
const VALID_DENSITIES: readonly LayoutDensity[] = [
  'comfortable',
  'compact',
  'ultra-compact',
];
const VALID_STATS_PLACEMENTS: readonly StatsPlacement[] = [
  'left',
  'right',
  'bottom',
];
const VALID_COLUMN_TARGETS: readonly ColumnTarget[] = ['left', 'right', 'auto'];
const VALID_COLUMNS_COUNTS: readonly ColumnsCount[] = [1, 2, 3, 4];
const VALID_RUNE_ACCENTS: readonly RuneAccent[] = [
  'cyan',
  'violet',
  'gold',
  'crimson',
  'emerald',
];
const VALID_FIT_MODES: readonly BackgroundFitMode[] = [
  'cover',
  'stretch',
  'contain',
];
const VALID_VEIL_TONES: readonly ContrastVeilTone[] = ['light', 'dark'];
const VALID_THEME_VERSIONS: readonly ThemeVersion[] = ['v1', 'v2'];
const VALID_ORPHAN_ALIGNS: readonly OrphanAlign[] = ['center', 'left'];
const VALID_SECTION_ORPHAN_ALIGNS: readonly SectionOrphanAlign[] = [
  'inherit',
  'center',
  'left',
];

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${randomPart}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string | number>(
  value: unknown,
  allowed: readonly T[],
): value is T {
  return allowed.includes(value as T);
}

function parseCustomThemeConfig(raw: unknown): CustomThemeConfig | undefined {
  if (!isRecord(raw)) return undefined;
  const rawPadding = isRecord(raw.padding) ? raw.padding : {};
  const toNumber = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;

  return {
    padding: {
      top: toNumber(rawPadding.top, DEFAULT_CUSTOM_THEME_CONFIG.padding.top),
      right: toNumber(rawPadding.right, DEFAULT_CUSTOM_THEME_CONFIG.padding.right),
      bottom: toNumber(rawPadding.bottom, DEFAULT_CUSTOM_THEME_CONFIG.padding.bottom),
      left: toNumber(rawPadding.left, DEFAULT_CUSTOM_THEME_CONFIG.padding.left),
    },
    brightness: toNumber(raw.brightness, DEFAULT_CUSTOM_THEME_CONFIG.brightness),
    opacity: toNumber(raw.opacity, DEFAULT_CUSTOM_THEME_CONFIG.opacity),
    fitMode: isOneOf(raw.fitMode, VALID_FIT_MODES)
      ? raw.fitMode
      : DEFAULT_CUSTOM_THEME_CONFIG.fitMode,
    overlayOpacity: toNumber(
      raw.overlayOpacity,
      DEFAULT_CUSTOM_THEME_CONFIG.overlayOpacity ?? 20,
    ),
    overlayTone: isOneOf(raw.overlayTone, VALID_VEIL_TONES)
      ? raw.overlayTone
      : (DEFAULT_CUSTOM_THEME_CONFIG.overlayTone ?? 'light'),
  };
}

export function validateCharacterSheetJson(raw: unknown): JsonImportResult {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      return {
        ok: false,
        error: 'JSON invalide : impossible de parser le fichier.',
      };
    }
  }

  if (!isRecord(parsed)) {
    return {
      ok: false,
      error: 'Format invalide : la racine du JSON doit être un objet.',
    };
  }

  if (parsed.kind === 'jdr-sheets-pack') {
    return {
      ok: false,
      error:
        'Ce fichier est un pack multi-fiches. Exportez une fiche individuelle (.json) depuis Skill Sheet pour l’importer ici.',
    };
  }

  if (typeof parsed.sheetTitle !== 'string') {
    return {
      ok: false,
      error: 'Champ manquant ou invalide : "sheetTitle" doit être une chaîne.',
    };
  }

  if (!isOneOf(parsed.theme, VALID_THEMES)) {
    return {
      ok: false,
      error:
        'Champ invalide : "theme" doit être "grimoire", "scroll", "system", "comic" ou "custom".',
    };
  }

  if (!isOneOf(parsed.layoutDensity, VALID_DENSITIES)) {
    return {
      ok: false,
      error:
        'Champ invalide : "layoutDensity" doit être "comfortable", "compact" ou "ultra-compact".',
    };
  }

  if (!isOneOf(parsed.statsPlacement, VALID_STATS_PLACEMENTS)) {
    return {
      ok: false,
      error: 'Champ invalide : "statsPlacement" doit être "left", "right" ou "bottom".',
    };
  }

  if (typeof parsed.statsTitle !== 'string') {
    return {
      ok: false,
      error: 'Champ manquant ou invalide : "statsTitle" doit être une chaîne.',
    };
  }

  if (!Array.isArray(parsed.stats)) {
    return {
      ok: false,
      error: 'Champ manquant ou invalide : "stats" doit être un tableau.',
    };
  }

  if (!Array.isArray(parsed.sections)) {
    return {
      ok: false,
      error: 'Champ manquant ou invalide : "sections" doit être un tableau.',
    };
  }

  const stats: StatItem[] = [];
  for (let i = 0; i < parsed.stats.length; i += 1) {
    const item = parsed.stats[i];
    if (
      !isRecord(item) ||
      typeof item.label !== 'string' ||
      typeof item.value !== 'string'
    ) {
      return {
        ok: false,
        error: `Statistique #${i + 1} invalide : "label" et "value" doivent être des chaînes.`,
      };
    }
    stats.push({
      id:
        typeof item.id === 'string' && item.id.trim().length > 0
          ? item.id
          : generateId('stat'),
      label: item.label,
      value: item.value,
    });
  }

  const sections: Section[] = [];
  for (let sIdx = 0; sIdx < parsed.sections.length; sIdx += 1) {
    const rawSection = parsed.sections[sIdx];
    if (
      !isRecord(rawSection) ||
      typeof rawSection.title !== 'string' ||
      !isOneOf(rawSection.columnTarget, VALID_COLUMN_TARGETS) ||
      !isOneOf(rawSection.columnsCount, VALID_COLUMNS_COUNTS) ||
      !Array.isArray(rawSection.skills)
    ) {
      return {
        ok: false,
        error: `Section #${sIdx + 1} invalide : vérifiez "title", "columnTarget", "columnsCount" et "skills".`,
      };
    }

    const skills: Skill[] = [];
    for (let kIdx = 0; kIdx < rawSection.skills.length; kIdx += 1) {
      const rawSkill = rawSection.skills[kIdx];
      if (
        !isRecord(rawSkill) ||
        typeof rawSkill.name !== 'string' ||
        typeof rawSkill.description !== 'string' ||
        (rawSkill.iconDataUrl !== null && typeof rawSkill.iconDataUrl !== 'string')
      ) {
        return {
          ok: false,
          error: `Compétence #${kIdx + 1} de la section "${rawSection.title}" invalide.`,
        };
      }

      skills.push({
        id:
          typeof rawSkill.id === 'string' && rawSkill.id.trim().length > 0
            ? rawSkill.id
            : generateId('skill'),
        name: rawSkill.name,
        ...(typeof rawSkill.shortDescription === 'string' &&
        rawSkill.shortDescription.trim().length > 0
          ? { shortDescription: rawSkill.shortDescription }
          : {}),
        description: rawSkill.description,
        iconDataUrl: rawSkill.iconDataUrl,
        ...(typeof rawSkill.isFeatured === 'boolean'
          ? { isFeatured: rawSkill.isFeatured }
          : {}),
        ...(typeof rawSkill.isCompact === 'boolean'
          ? { isCompact: rawSkill.isCompact }
          : {}),
        ...(typeof rawSkill.fontScale === 'number' && Number.isFinite(rawSkill.fontScale)
          ? { fontScale: clampFontScale(rawSkill.fontScale) }
          : {}),
        ...(typeof rawSkill.titleFontScale === 'number' &&
        Number.isFinite(rawSkill.titleFontScale)
          ? { titleFontScale: clampFontScale(rawSkill.titleFontScale) }
          : {}),
        ...(typeof rawSkill.descFontScale === 'number' &&
        Number.isFinite(rawSkill.descFontScale)
          ? { descFontScale: clampFontScale(rawSkill.descFontScale) }
          : {}),
      });
    }

    sections.push({
      id:
        typeof rawSection.id === 'string' && rawSection.id.trim().length > 0
          ? rawSection.id
          : generateId('sec'),
      title: rawSection.title,
      columnTarget: rawSection.columnTarget,
      columnsCount: rawSection.columnsCount,
      skills,
      ...(typeof rawSection.pageIndex === 'number' &&
      Number.isInteger(rawSection.pageIndex) &&
      rawSection.pageIndex >= 0
        ? { pageIndex: rawSection.pageIndex }
        : {}),
      ...(typeof rawSection.fontScale === 'number' && Number.isFinite(rawSection.fontScale)
        ? { fontScale: clampFontScale(rawSection.fontScale) }
        : {}),
      ...(typeof rawSection.titleFontScale === 'number' &&
      Number.isFinite(rawSection.titleFontScale)
        ? { titleFontScale: clampFontScale(rawSection.titleFontScale) }
        : {}),
      ...(typeof rawSection.descFontScale === 'number' &&
      Number.isFinite(rawSection.descFontScale)
        ? { descFontScale: clampFontScale(rawSection.descFontScale) }
        : {}),
      ...(isOneOf(rawSection.orphanAlign, VALID_SECTION_ORPHAN_ALIGNS)
        ? { orphanAlign: rawSection.orphanAlign }
        : {}),
    });
  }

  let parsedPages: SheetPage[] | undefined;
  if (Array.isArray(parsed.pages) && parsed.pages.length > 0) {
    const validPages: SheetPage[] = [];
    for (const rawPage of parsed.pages) {
      if (isRecord(rawPage)) {
        validPages.push({
          id:
            typeof rawPage.id === 'string' && rawPage.id.trim().length > 0
              ? rawPage.id
              : generateId('page'),
          ...(typeof rawPage.title === 'string' && rawPage.title.trim().length > 0
            ? { title: rawPage.title }
            : {}),
        });
      }
    }
    if (validPages.length > 0) parsedPages = validPages;
  }

  const parsedCustomCfg = parseCustomThemeConfig(parsed.customThemeConfig);

  const sheet: CharacterSheet = {
    id:
      typeof parsed.id === 'string' && parsed.id.trim().length > 0
        ? parsed.id
        : generateId('sheet'),
    sheetTitle: parsed.sheetTitle,
    theme: parsed.theme,
    layoutDensity: parsed.layoutDensity,
    statsPlacement: parsed.statsPlacement,
    statsTitle: parsed.statsTitle,
    stats,
    sections,
    ...(parsedPages ? { pages: parsedPages } : {}),
    ...(typeof parsed.statsPageIndex === 'number' &&
    Number.isInteger(parsed.statsPageIndex) &&
    parsed.statsPageIndex >= 0
      ? { statsPageIndex: parsed.statsPageIndex }
      : {}),
    ...(typeof parsed.compactSkillMode === 'boolean'
      ? { compactSkillMode: parsed.compactSkillMode }
      : {}),
    ...(typeof parsed.showShortDescription === 'boolean'
      ? { showShortDescription: parsed.showShortDescription }
      : {}),
    ...(typeof parsed.customBackgroundUrl === 'string'
      ? { customBackgroundUrl: parsed.customBackgroundUrl }
      : {}),
    ...(typeof parsed.characterName === 'string'
      ? { characterName: parsed.characterName }
      : {}),
    ...(typeof parsed.themeId === 'string' ? { themeId: parsed.themeId } : {}),
    ...(isOneOf(parsed.themeVersion, VALID_THEME_VERSIONS)
      ? { themeVersion: parsed.themeVersion }
      : {}),
    ...(isOneOf(parsed.runeAccent, VALID_RUNE_ACCENTS)
      ? { runeAccent: parsed.runeAccent }
      : {}),
    ...(parsedCustomCfg ? { customThemeConfig: parsedCustomCfg } : {}),
    ...(typeof parsed.skillFontScale === 'number' && Number.isFinite(parsed.skillFontScale)
      ? { skillFontScale: clampFontScale(parsed.skillFontScale) }
      : {}),
    ...(typeof parsed.skillTitleFontScale === 'number' &&
    Number.isFinite(parsed.skillTitleFontScale)
      ? { skillTitleFontScale: clampFontScale(parsed.skillTitleFontScale) }
      : {}),
    ...(typeof parsed.skillDescFontScale === 'number' &&
    Number.isFinite(parsed.skillDescFontScale)
      ? { skillDescFontScale: clampFontScale(parsed.skillDescFontScale) }
      : {}),
    ...(isOneOf(parsed.orphanAlign, VALID_ORPHAN_ALIGNS)
      ? { orphanAlign: parsed.orphanAlign }
      : {}),
    ...(isOneOf(parsed.statsOrphanAlign, VALID_ORPHAN_ALIGNS)
      ? { statsOrphanAlign: parsed.statsOrphanAlign }
      : {}),
  };

  return { ok: true, sheet };
}

export async function readAndValidateSheetFile(file: File): Promise<JsonImportResult> {
  if (file.size > MAX_JSON_FILE_SIZE_BYTES) {
    return {
      ok: false,
      error: 'Le fichier dépasse la taille maximale autorisée (25 Mo).',
    };
  }
  try {
    const text = await file.text();
    return validateCharacterSheetJson(text);
  } catch {
    return {
      ok: false,
      error: 'Impossible de lire le fichier JSON sélectionné.',
    };
  }
}
