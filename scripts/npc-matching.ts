/**
 * Helpers partagés de normalisation et de matching des PNJ
 * (utilisés par l'audit, sync-gm-updates.ts et seed-supabase.ts).
 */

export const FALSE_POSITIVE_NAME_RX =
  /^(Iron|Bronze|Silver|Gold|Platine|Diamant|MC|Infos?|Stats?|Personnalit[ée]|Comp[ée]tences?|Chef|Adjoints?|Corps|Design|Backstory|Hobby|Relation)$/i;

export function npcMatchKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/’/g, "'")
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface NpcIndexRow {
  id: string;
  slug: string;
  name: string;
}

export interface NpcIndex<T extends NpcIndexRow> {
  bySlug: Map<string, T>;
  byKey: Map<string, T>;
  rows: T[];
}

export function buildNpcIndex<T extends NpcIndexRow>(rows: T[]): NpcIndex<T> {
  const bySlug = new Map<string, T>();
  const byKey = new Map<string, T>();
  for (const row of rows) {
    if (row.slug) {
      bySlug.set(row.slug.toLowerCase(), row);
      const slugKey = npcMatchKey(row.slug.replace(/-/g, ' '));
      if (slugKey && !byKey.has(slugKey)) byKey.set(slugKey, row);
    }
    const nameKey = npcMatchKey(row.name);
    if (nameKey && !byKey.has(nameKey)) byKey.set(nameKey, row);
  }
  return { bySlug, byKey, rows };
}

export function findNpcRow<T extends NpcIndexRow>(
  index: NpcIndex<T>,
  target: { slug?: string | null; name: string; aliases?: string[] },
): T | undefined {
  const slugLower = target.slug?.toLowerCase();
  if (slugLower) {
    const exact = index.bySlug.get(slugLower);
    if (exact) return exact;
  }

  const nameKey = npcMatchKey(target.name);
  if (nameKey) {
    const byName = index.byKey.get(nameKey);
    if (byName) return byName;
  }

  for (const alias of target.aliases ?? []) {
    const ak = npcMatchKey(alias);
    if (ak) {
      const byAlias = index.byKey.get(ak);
      if (byAlias) return byAlias;
    }
  }

  // Attrape les anciens slugs suffixés, ex: "zeltiel-patriarche-499-ans"
  if (slugLower) {
    const prefix = `${slugLower}-`;
    const prefixed = index.rows.find((r) => r.slug?.toLowerCase().startsWith(prefix));
    if (prefixed) return prefixed;
  }

  return undefined;
}
