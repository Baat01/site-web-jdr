import fs from 'node:fs';
import path from 'node:path';
import { FALSE_POSITIVE_NAME_RX } from './npc-matching';

export interface ParsedStudent {
  slug: string;
  name: string;
  rank: number | null;
  initial_score: number | null;
  school_class: string;
  race: string | null;
  race_confirmed: boolean;
  // Toujours NULL côté public lors du seed (anti-spoiler)
  deity: null;
  deity_tier: null;
  deity_confirmed: false;
  role_title: string | null;
  tags: string[];
  gmNotes: {
    inspiration_ref: string | null;
    gm_deity: string | null;
    gm_deity_tier: 'Majeur' | 'Mineur' | 'Aucun' | null;
    gm_race: string | null;
    gm_rank?: number | null;
    gm_stats: Record<string, number>;
    gm_backstory: string | null;
    gm_personality: string | null;
    gm_abilities: string | null;
    secret_notes: string | null;
  };
}

/**
 * Exactement 32 élèves dont la race publique est révélée dès le départ (race_confirmed = true).
 * Tous les autres élèves et tous les PNJ ont race = NULL ("Inconnue") par défaut.
 */
export const REVEALED_RACE_STUDENT_SLUGS = new Set<string>([
  'gojelion',
  'admond-traphine',
  'illisio',
  'midori',
  'stath',
  'yuron',
  'te-ruhag',
  'reinhold',
  'lah-ciaoy',
  'taelith',
  'karnan',
  'kairen',
  'folmed-nalrifk',
  'quanns-igovol',
  'sharalei',
  'elyor',
  'rimeil-rhulur',
  'yuuki',
  'kayn',
  'alexander',
  'strix',
  'sphirion',
  'nohara',
  'adahorn-elathana',
  'chun-ciaoy',
  'kairu',
  'yugo',
  'raelyn',
  'etsuko',
  'lios',
  'kath',
  'shioh-aon',
]);

// Couvertures publiques forcées (ex: Kayn affiché "Gobelin" alors que gm_race = "Mi-Gobelin / Mi-Aasimar")
export const PUBLIC_RACE_OVERRIDES: Record<string, string> = {
  kayn: 'Gobelin',
};

// Races MJ officielles absentes du bloc Shining Diamond de Personnages.md (issues des fiches PJ / Alexander / Isana)
export const OFFICIAL_STUDENT_GM_RACES: Record<string, string> = {
  illisio: 'Changelin',
  kayn: 'Mi-Gobelin / Mi-Aasimar',
  alexander: 'Kitsune',
  lios: 'Humain',
  isana: 'Vampire',
};

// Légendes publiques officielles de la Stèle Top 10 (zéro prouesse spoiler)
export const TOP10_PUBLIC_LEGENDS: Record<number, string> = {
  1: "Sa voix serait celle d'un dieu. Certains prêtent serment rien qu'en croisant son regard.",
  2: "On dit qu'il fait taire les prières, et que les apôtres fuient à son approche.",
  3: 'Sans magie ni bénédiction, il a battu les plus grands. Une légende forgée à mains nues.',
  4: 'Il traverse les saisons sans les troubler. Là où il marche, même les bêtes retiennent leur souffle.',
  5: "Certains dragons murmurent encore son nom avec révérence. D'autres prétendent qu'il fut là avant tout.",
  6: 'Il est dit que là où il passe, il ne reste que ruines et néant. Même les plus braves évitent de croiser son chemin.',
  7: "Ses pas résonnent comme des tambours de guerre. Il ne combat que pour graver l'avenir dans le feu.",
  8: "On lui attribue les plus grands secrets de l'Art. On raconte qu'elle a l'œil sur tout, mais rares sont ceux qui l'ont un jour aperçue.",
  9: "Peu parlent de lui, et c'est peut-être ce silence qui empêche une guerre d'éclater.",
  10: "Là où il paraît, l'ordre renaît. Pour des millions de fidèles, son regard suffit à apaiser les conflits.",
};

export interface ParsedTop10Power {
  rank: number;
  slug: string;
  title: string;
  name: string;
  epithet: string | null;
  race: string | null;
  affiliation: string | null;
  public_lore: string | null;
  revealed_lore: string | null;
  logo_path: string;
  silhouette_path: string;
  illustration_path: string;
  gmSecrets: {
    true_name: string | null;
    inspiration_ref: string | null;
    secret_notes: string | null;
  };
}

export type NpcStatus = 'Vivant' | 'Disparu' | 'Décédé' | 'Inconnu';

export interface ParsedNpc {
  slug: string;
  name: string;
  category: string;
  role_title: string | null;
  affiliation: string | null;
  race: string | null;
  race_confirmed: boolean;
  status: NpcStatus;
  public_summary: string | null;
  is_revealed: false;
  aliases: string[];
  gmNotes: {
    gm_summary: string | null;
    gm_backstory: string | null;
    gm_personality: string | null;
    gm_abilities: string | null;
    gm_stats: Record<string, number>;
    gm_deity: string | null;
    gm_race: string | null;
    inspiration_ref: string | null;
    secret_notes: string | null;
    source_section: string;
  };
}

export type EntityType = 'student' | 'npc' | 'power';
export type RelationType =
  | 'Allié'
  | 'Rival'
  | 'Ennemi'
  | 'Famille'
  | 'Maître / Élève'
  | 'Amour'
  | 'Mentor'
  | 'Collègue'
  | 'Suspect'
  | 'Autre';

export interface ParsedRelation {
  relation_key: string;
  source_type: EntityType;
  source_slug: string;
  source_name: string;
  target_type: EntityType;
  target_slug: string;
  target_name: string;
  relation_type: RelationType;
  label: string;
  description: string | null;
  is_bidirectional: boolean;
  visibility: 'gm_only';
}

export interface UnresolvedRelation {
  source_name: string;
  target_raw: string;
  relation_type: RelationType;
  label: string;
  reason: string;
}

export interface ParsedOrganization {
  slug: string;
  name: string;
  org_type: string;
  public_summary: string | null;
  tags: string[];
  is_revealed: false;
  gmNotes: {
    gm_summary: string | null;
    secret_notes: string | null;
    source_section: string;
  };
  members: {
    member_key: string;
    entity_type: 'student' | 'npc' | 'power';
    entity_slug: string;
    role_in_org: string | null;
  }[];
}

export interface ParsedTournamentMatchSeed {
  round_number: number;
  match_number: number;
  round_label: string;
  participant_a_seed: number | null;
  participant_b_seed: number | null;
  winner_seed: number | null;
  score_a: number | null;
  score_b: number | null;
  status: 'pending' | 'completed' | 'forfeit' | 'double_forfeit';
  forfeit_side: 'a' | 'b' | 'both' | null;
  match_note: string | null;
}

export interface ParsedTournamentSeed {
  slug: string;
  title: string;
  subtitle: string;
  status: 'completed' | 'ongoing' | 'upcoming';
  description: string;
  challonge_url: string;
  official_note: string | null;
  is_interactive: boolean;
  display_order: number;
  gm_secret_notes: string | null;
  stages: {
    stage_order: number;
    slug: string;
    title: string;
    stage_type: 'presentation' | 'elimination' | 'repechage' | 'draft_bracket';
    description: string;
    rules_markdown: string | null;
    target_eliminations: number | null;
    target_repicks: number | null;
    is_visible_to_players: boolean;
  }[];
  participants: {
    display_name: string;
    student_slug: string | null;
    school_class: string;
    rank: number | null;
    seed?: number | null;
    no_portrait?: boolean;
    smash_info: string | null;
  }[];
  matches?: ParsedTournamentMatchSeed[];
  smashLoadouts?: {
    character_name: string;
    student_slug: string | null;
    main_characters: string[];
    side_characters: { name: string; used: boolean }[];
  }[];
  draftSlots: {
    slot_number: number;
    slot_name: string;
    slot_color: string;
    pick_order: number;
    seed_positions: number[];
  }[];
}

export function findMarkdownPath(): string {
  const direct = path.resolve('data-import/personnages.md');
  if (fs.existsSync(direct)) return direct;

  const infoJdr = path.resolve('data-import/Info JDR');
  if (fs.existsSync(infoJdr)) {
    const walk = (dir: string): string | null => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) {
          const hit = walk(p);
          if (hit) return hit;
        } else if (
          /^Personnages\b.*\.md$/i.test(e.name) &&
          !/Personnages Joueurs/i.test(e.name)
        ) {
          const head = fs.readFileSync(p, 'utf8').slice(0, 4000);
          if (head.includes('# Personnages')) {
            return p;
          }
        }
      }
      return null;
    };
    const found = walk(infoJdr);
    if (found) return found;
  }

  const dataImportDir = path.resolve('data-import');
  if (fs.existsSync(dataImportDir)) {
    const entries = fs.readdirSync(dataImportDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory() && entry.name.startsWith('ExportBlock')) {
        const subDir = path.join(dataImportDir, entry.name);
        const mdFile = fs.readdirSync(subDir).find((f) => f.toLowerCase().endsWith('.md'));
        if (mdFile) return path.join(subDir, mdFile);
      }
    }
  }

  throw new Error('Fichier personnages.md introuvable dans data-import/.');
}

export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeRace(raw: string): string {
  const cleaned = raw
    .replace(/\?/g, '')
    .replace(/’/g, "'")
    .trim();

  const lower = cleaned.toLowerCase();
  if (lower === 'humain' || lower === 'humaine') return 'Humain';
  if (lower === 'demi elfe' || lower === 'demi-elfe') return 'Demi-Elfe';
  if (lower === 'demi orc' || lower === 'demi-orc') return 'Demi-Orc';
  if (lower === 'demi kitsune' || lower === 'demi-kitsune') return 'Demi-Kitsune';
  if (lower.includes('mi aasimar') && lower.includes('humain')) return 'Mi-Aasimar / Mi-Humain';
  if (lower.includes('homme rat')) return 'Croisé Homme-Rat / Vampire';
  if (lower === 'elfe') return 'Elfe';
  if (lower === 'nain') return 'Nain';
  if (lower === 'vampire') return 'Vampire';
  if (lower === 'démon' || lower === 'demon') return 'Démon';
  if (lower === 'kitsune') return 'Kitsune';
  if (lower === 'pixie') return 'Pixie';
  if (lower === 'halfelin') return 'Halfelin';
  if (lower === 'drakéide' || lower === 'drakeide') return 'Drakéide';
  if (lower === 'aasimar') return 'Aasimar';
  if (lower === 'changelin') return 'Changelin';

  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function normalizeDeity(raw: string): {
  deity: string | null;
  tier: 'Majeur' | 'Mineur' | 'Aucun' | null;
} {
  let text = raw.replace(/’/g, "'").replace(/^- /, '').trim();
  const lower = text.toLowerCase();

  if (!text || lower === 'pas de dieu' || lower === 'aucun' || lower === 'aucun dieu') {
    return { deity: null, tier: 'Aucun' };
  }

  let tier: 'Majeur' | 'Mineur' | 'Aucun' | null = null;
  if (/\(majeur\)/i.test(text)) {
    tier = 'Majeur';
    text = text.replace(/\(majeur\)/gi, '').trim();
  } else if (/\(mineur\)/i.test(text)) {
    tier = 'Mineur';
    text = text.replace(/\(mineur\)/gi, '').trim();
  }

  text = text
    .replace(/^Dieux\b/i, 'Dieu')
    .replace(/^Dieu des mathématique\b/i, 'Dieu des mathématiques')
    .replace(/enthropie/gi, 'entropie')
    .replace(/\s+/g, ' ')
    .trim();

  return { deity: text, tier };
}

function extractStatValue(raw: string): number | null {
  const match = raw.match(/-?\d+/);
  return match ? parseInt(match[0], 10) : null;
}

function minIndent(blockLines: string[]): string {
  const nonEmpty = blockLines.filter((l) => l.trim().length > 0);
  if (nonEmpty.length === 0) return '';
  const min = Math.min(...nonEmpty.map((l) => l.match(/^ */)?.[0].length ?? 0));
  return nonEmpty.map((l) => l.slice(min)).join('\n').trim();
}

// ============================================================================
// 1. PARSER ÉLÈVES (Shining Diamond) — Divinités déplacées vers student_gm_notes
// ============================================================================

export function parseStudents(mdPath = findMarkdownPath()): ParsedStudent[] {
  const lines = fs.readFileSync(mdPath, 'utf8').split(/\r?\n/);

  const startIdx = lines.findIndex((l) => /^ {12}- Classe A\b/.test(l));
  const endIdx = lines.findIndex((l, idx) => idx > startIdx && /^ {12}- Personnel\b/.test(l));

  if (startIdx === -1 || endIdx === -1) {
    throw new Error('Impossible de localiser les classes de Shining Diamond dans le Markdown.');
  }

  let currentClass = '';
  const rawEntries: { cls: string; header: string; bodyLines: string[] }[] = [];

  for (let i = startIdx; i < endIdx; i++) {
    const line = lines[i];
    const classMatch = line.match(/^ {12}- (Classe [A-Z])\s*$/);
    if (classMatch) {
      currentClass = classMatch[1];
      continue;
    }

    if (!currentClass) continue;

    if (currentClass === 'Classe A') {
      if (/^ {16}- (Raynes|Reussite|Shulifen)/i.test(line)) {
        continue;
      }
      const stuMatch = line.match(/^ {20}- (.+)$/);
      if (stuMatch) {
        const text = stuMatch[1].trim();
        if (/^\d+-\d+$/.test(text)) continue;
        rawEntries.push({ cls: currentClass, header: text, bodyLines: [] });
        continue;
      }
      if (rawEntries.length > 0 && rawEntries[rawEntries.length - 1].cls === 'Classe A') {
        rawEntries[rawEntries.length - 1].bodyLines.push(line);
      }
    } else {
      const stuMatch = line.match(/^ {16}- (.+)$/);
      if (stuMatch) {
        const text = stuMatch[1].trim();
        if (/^(Thème|Seraph Of The End)/i.test(text)) continue;
        rawEntries.push({ cls: currentClass, header: text, bodyLines: [] });
        continue;
      }
      if (rawEntries.length > 0 && rawEntries[rawEntries.length - 1].cls === currentClass) {
        rawEntries[rawEntries.length - 1].bodyLines.push(line);
      }
    }
  }

  const usedSlugs = new Set<string>();
  const students: ParsedStudent[] = [];

  for (const entry of rawEntries) {
    let rawHeader = entry.header.trim();
    let rank: number | null = null;
    let initialScore: number | null = null;
    let inspirationRef: string | null = null;
    const tags: string[] = [];

    if (entry.cls === 'Classe A') {
      const scoreMatch = rawHeader.match(/\s+-\s+(\d+)\s*\((\d+)\)\s*$/);
      if (scoreMatch) {
        initialScore = parseInt(scoreMatch[1], 10);
        rank = parseInt(scoreMatch[2], 10);
        rawHeader = rawHeader.slice(0, scoreMatch.index).trim();
      }
    }

    const parenMatch = rawHeader.match(/\(([^)]+)\)\s*$/);
    if (parenMatch) {
      inspirationRef = parenMatch[1].trim();
      rawHeader = rawHeader.slice(0, parenMatch.index).trim();
    }

    let cleanName = rawHeader;
    if (/oreilles de loup/i.test(cleanName)) {
      cleanName = cleanName.replace(/,\s*oreilles de loup/i, '').trim();
      tags.push('Oreilles de loup');
    }

    cleanName = cleanName.replace(/\s+/g, ' ').trim();

    let race: string | null = null;
    let gmDeity: string | null = null;
    let gmDeityTier: 'Majeur' | 'Mineur' | 'Aucun' | null = null;
    let roleTitle: string | null = null;

    const gmStats: Record<string, number> = {};
    const backstoryLines: string[] = [];
    const personalityLines: string[] = [];
    const abilityLines: string[] = [];
    const secretLines: string[] = [];

    let sectionMode: 'none' | 'stats' | 'personality' | 'abilities' | 'backstory' | 'deity_detail' =
      'none';

    for (let j = 0; j < entry.bodyLines.length; j++) {
      const rawLine = entry.bodyLines[j];
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      if (/^\[.+\]\(https:\/\/app\.notion\.com/.test(trimmed)) continue;

      const indent = rawLine.match(/^ */)?.[0].length ?? 0;
      const baseIndent = entry.cls === 'Classe A' ? 24 : 20;

      if (indent <= baseIndent + 2) {
        sectionMode = 'none';

        const raceMatch = trimmed.match(/^- \*{0,2}Race\*{0,2}\s*:\s*(.+)$/i);
        if (raceMatch) {
          race = normalizeRace(raceMatch[1]);
          continue;
        }

        const classifMatch = trimmed.match(/^- \*{0,2}Classement initial\*{0,2}\s*:\s*(.*)$/i);
        if (classifMatch) {
          const val = classifMatch[1].trim();
          const twoNums = val.match(/^(\d+)\s*\((\d+)\)/);
          const oneNum = val.match(/^(\d+)/);
          if (twoNums) {
            initialScore = parseInt(twoNums[1], 10);
            rank = parseInt(twoNums[2], 10);
          } else if (oneNum) {
            rank = parseInt(oneNum[1], 10);
          }
          continue;
        }

        const roleMatch = trimmed.match(/^- \*{0,2}Classe\*{0,2}\s*:\s*(.+)$/i);
        if (roleMatch) {
          roleTitle = roleMatch[1].trim();
          continue;
        }

        const zingaiMatch = trimmed.match(/^- (Zingai de .+)$/i);
        if (zingaiMatch) {
          roleTitle = zingaiMatch[1].trim();
          tags.push('Zingai');
          continue;
        }

        const deityColonMatch = trimmed.match(/^- \*{0,2}(?:Dieux?|Déesse)\*{0,2}\s*:\s*(.*)$/i);
        if (deityColonMatch) {
          const val = deityColonMatch[1].trim();
          if (val) {
            const norm = normalizeDeity(val);
            gmDeity = norm.deity;
            gmDeityTier = norm.tier;
          } else {
            sectionMode = 'deity_detail';
          }
          continue;
        }

        if (/^- (?:Pas de dieu|Aucun dieu)/i.test(trimmed)) {
          gmDeity = null;
          gmDeityTier = 'Aucun';
          continue;
        }

        if (/^- (?:Dieux?|Déesse)\b/i.test(trimmed)) {
          const content = trimmed.replace(/^- /, '').trim();
          if (content.length > 6) {
            const norm = normalizeDeity(content);
            gmDeity = norm.deity;
            gmDeityTier = norm.tier;
            sectionMode = 'deity_detail';
          } else {
            sectionMode = 'deity_detail';
          }
          continue;
        }

        const hpDirect = trimmed.match(/^- \*{0,2}HP\*{0,2}\s*:\s*(.+)$/i);
        if (hpDirect) {
          const v = extractStatValue(hpDirect[1]);
          if (v !== null) gmStats.hp = v;
          continue;
        }
        const reussiteDirect = trimmed.match(/^- \*{0,2}Réussite\*{0,2}\s*:\s*(.+)$/i);
        if (reussiteDirect) {
          const v = extractStatValue(reussiteDirect[1]);
          if (v !== null) gmStats.reussite = v;
          continue;
        }
        const statDirect = trimmed.match(
          /^- \*{0,2}(Dextérité|Mental|Physique|Social)\*{0,2}\s*:\s*(.+)$/i,
        );
        if (statDirect) {
          const v = extractStatValue(statDirect[2]);
          if (v !== null) {
            const key = statDirect[1]
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '');
            gmStats[key] = v;
          }
          continue;
        }

        if (/^- \*{0,2}Stats\*{0,2}\s*:?\s*$/i.test(trimmed)) {
          sectionMode = 'stats';
          continue;
        }
        if (/^- \*{0,2}(?:Personnalité|Personalité|Caractère)\*{0,2}\s*:?\s*$/i.test(trimmed)) {
          sectionMode = 'personality';
          continue;
        }
        if (/^- \*{0,2}(?:Compétences|Attaques)\*{0,2}\s*:?\s*$/i.test(trimmed)) {
          sectionMode = 'abilities';
          continue;
        }
        if (/^- \*{0,2}Backstory\*{0,2}\s*:?\s*$/i.test(trimmed)) {
          sectionMode = 'backstory';
          continue;
        }
        const inlineBackstory = trimmed.match(/^- \*{0,2}Backstory\*{0,2}\s*:\s*(.+)$/i);
        if (inlineBackstory) {
          backstoryLines.push(inlineBackstory[1].trim());
          continue;
        }

        if (
          /^- (?:Amol|Escrime|Ruse|Droit|Passif|Métamorphose|Revêtement)/i.test(trimmed) ||
          /^\*{2}.+\*{2}/.test(trimmed.replace(/^- /, ''))
        ) {
          abilityLines.push(rawLine);
        } else {
          backstoryLines.push(rawLine);
        }
        continue;
      }

      if (sectionMode === 'stats') {
        const statSub = trimmed.match(
          /^- \*{0,2}(Dextérité|Mental|Physique|Social|Réussite|HP)\*{0,2}\s*:\s*(.+)$/i,
        );
        if (statSub) {
          const v = extractStatValue(statSub[2]);
          if (v !== null) {
            const key = statSub[1]
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '');
            gmStats[key] = v;
          }
          continue;
        }
      }

      if (sectionMode === 'deity_detail') {
        const headingDeity = trimmed.match(/^###\s*\*{0,2}(.+?)\*{0,2}\s*$/);
        if (headingDeity && !gmDeity) {
          gmDeity = headingDeity[1].trim();
        }
        abilityLines.push(rawLine);
        continue;
      }

      if (sectionMode === 'personality') {
        personalityLines.push(rawLine);
        continue;
      }

      if (sectionMode === 'abilities') {
        abilityLines.push(rawLine);
        continue;
      }

      if (sectionMode === 'backstory') {
        backstoryLines.push(rawLine);
        continue;
      }

      if (gmDeity && indent > baseIndent + 2) {
        abilityLines.push(rawLine);
      } else {
        secretLines.push(rawLine);
      }
    }

    // Normalisation canonique (arbitrages officiels v5/v6)
    let canonicalName = cleanName;
    let canonicalRank: number | null = rank;
    let gmRank: number | null = null;
    if (/^Admon Traphine$/i.test(canonicalName)) {
      canonicalName = 'Admond Traphine';
    } else if (/^Rael Leukos$/i.test(canonicalName)) {
      // Nom public strictement "Illisio" sans "Leukos" (anti-spoiler)
      canonicalName = 'Illisio';
      secretLines.unshift(
        "[Identité secrète] Illisio (Leukos) remplace le vrai Rael Leukos au rang #5 de l'académie (le vrai Rael est enregistré en fiche PNJ cachée côté MJ).",
      );
    } else if (/^Isariel$/i.test(canonicalName)) {
      canonicalName = 'Isana';
      canonicalRank = null;
      gmRank = 0;
      secretLines.unshift(
        '[Rang secret] Rang réel : #0 (non révélé aux joueurs tant que le MJ ne déclenche pas la révélation).',
      );
    } else if (/^Kim Nak[- ]Ho$/i.test(canonicalName)) {
      canonicalName = 'Kim Nak-Oh';
    }

    // Retirer Baku et Lilin (Linlin) des élèves : ce sont des Zingai (transférés dans parseNpcs)
    if (/^(baku|lilin|linlin)$/i.test(canonicalName)) {
      continue;
    }

    let slug = slugify(canonicalName) || `student-${students.length + 1}`;
    if (usedSlugs.has(slug)) {
      slug = `${slug}-${slugify(entry.cls)}`;
    }
    usedSlugs.add(slug);

    const gmRace = OFFICIAL_STUDENT_GM_RACES[slug] ?? race ?? null;
    const isRaceRevealed = REVEALED_RACE_STUDENT_SLUGS.has(slug);
    const publicRace = isRaceRevealed ? (PUBLIC_RACE_OVERRIDES[slug] ?? gmRace) : null;

    students.push({
      slug,
      name: canonicalName,
      rank: canonicalRank,
      initial_score: initialScore,
      school_class: entry.cls,
      race: publicRace,
      race_confirmed: isRaceRevealed && Boolean(publicRace),
      deity: null,
      deity_tier: null,
      deity_confirmed: false,
      role_title: roleTitle,
      tags,
      gmNotes: {
        inspiration_ref: inspirationRef,
        gm_deity: gmDeity,
        gm_deity_tier: gmDeityTier,
        gm_race: gmRace,
        gm_rank: gmRank,
        gm_stats: gmStats,
        gm_backstory: backstoryLines.length ? minIndent(backstoryLines) : null,
        gm_personality: personalityLines.length ? minIndent(personalityLines) : null,
        gm_abilities: abilityLines.length ? minIndent(abilityLines) : null,
        secret_notes: secretLines.length ? minIndent(secretLines) : null,
      },
    });
  }

  return students;
}

// ============================================================================
// 2. PARSER TOP 10
// ============================================================================

export function parseTop10(mdPath = findMarkdownPath()): ParsedTop10Power[] {
  const lines = fs.readFileSync(mdPath, 'utf8').split(/\r?\n/);
  const startIdx = lines.findIndex((l) => /^ {4}- 10 Plus Puissants\s*$/.test(l));
  if (startIdx === -1) {
    throw new Error('Section "10 Plus Puissants" introuvable dans le Markdown.');
  }

  const blocks: { rank: number; header: string; lines: string[] }[] = [];
  for (let i = startIdx + 1; i < lines.length; i++) {
    const l = lines[i];
    if (/^\[Personnages Joueurs\]/.test(l)) break;
    const rankMatch = l.match(/^ {8}- (\d+)\s*:\s*(.+)$/);
    if (rankMatch) {
      blocks.push({
        rank: parseInt(rankMatch[1], 10),
        header: rankMatch[2].trim(),
        lines: [],
      });
      continue;
    }
    if (blocks.length > 0) {
      blocks[blocks.length - 1].lines.push(l);
    }
  }

  const CANONICAL: Record<
    number,
    {
      title: string;
      slug: string;
      name: string;
      epithet: string;
      race: string;
      affiliation: string;
      logo: string;
      charSlug: string;
      trueName: string | null;
      inspirationRef: string;
      revealedLore: string;
    }
  > = {
    1: {
      title: "God's Voice",
      slug: 'gods-voice',
      name: 'Guitaël',
      epithet: 'Émissaire sacré de Solinar',
      race: 'Aasimar',
      affiliation: 'Cité Céleste / Culte de Solinar',
      logo: 'images/top10/logo/gods-voice.webp',
      charSlug: 'guitael',
      trueName: null,
      inspirationRef: 'Guitane',
      revealedLore:
        "Messager vivant du Dieu majeur de la Lumière Solinar, Guitaël a grandi dans une cité céleste et parle parfois avec la voix de son dieu.",
    },
    2: {
      title: 'God Slayer',
      slug: 'god-slayer',
      name: 'Bellenephia',
      epithet: 'Le Chasseur d’Apôtres',
      race: 'Démon',
      affiliation: 'Solitaire (désolidarisé du Royaume des Démons)',
      logo: 'images/top10/logo/god-slayer.webp',
      charSlug: 'belkhor',
      trueName: 'Ran Bellenephia (couverture : Mr. Penguin)',
      inspirationRef: 'Orsted',
      revealedLore:
        'Figure solitaire et redoutée originaire du royaume des démons, sans culte ni patrie connue.',
    },
    3: {
      title: 'Fist God',
      slug: 'fist-god',
      name: 'Han Junwoo',
      epithet: 'Sommet des Arts Martiaux',
      race: 'Humain (75 ans)',
      affiliation: 'Royaume de Krirjas',
      logo: 'images/top10/logo/fist-god.webp',
      charSlug: 'han-junwoo',
      trueName: null,
      inspirationRef: 'Han Chun-woo',
      revealedLore:
        "Originaire du royaume de Krirjas, Han Junwoo ne tire aucun pouvoir des dieux et maîtrise les arts martiaux au plus haut niveau. Il sauva jadis le directeur de Shining Diamond.",
    },
    4: {
      title: 'Wandering God',
      slug: 'wandering-god',
      name: 'Shiragael',
      epithet: "L'Ermite de l'Hiver",
      race: 'Fenrir',
      affiliation: 'Aucune (Vagabond)',
      logo: 'images/top10/logo/wandering-god.webp',
      charSlug: 'shiragael',
      trueName: null,
      inspirationRef: 'Sesshōmaru (Inuyasha)',
      revealedLore:
        "Être millénaire autrefois vénéré comme un dieu-loup de l'hiver. Il parcourt le monde discrètement et ne tue que lorsqu'il est traqué.",
    },
    5: {
      title: 'Dragon God',
      slug: 'dragon-god',
      name: "Vaal'zaroth",
      epithet: "Souffle d'Origine",
      race: 'Dragon Originel',
      affiliation: 'Aucune (Vénéré par les Dragons et Drakéides)',
      logo: 'images/top10/logo/dragon-god.webp',
      charSlug: 'vaal-zaroth',
      trueName: null,
      inspirationRef: 'Zeno Zoldyck',
      revealedLore:
        "Plus vieil être vivant de la planète. Sans royaume ni culte, son aura seule maintient son rang sur la stèle depuis des âges immémoriaux.",
    },
    6: {
      title: 'Calamity God',
      slug: 'calamity-god',
      name: 'Yzhalor',
      epithet: 'Ombre des Abysses',
      race: 'Kracken',
      affiliation: 'Aucune (Errant)',
      logo: 'images/top10/logo/calamity-god.webp',
      charSlug: 'yzhalor',
      trueName: null,
      inspirationRef: 'Yhwach',
      revealedLore:
        'Autrefois invoqué par un culte perdu puis libéré, sa simple présence déclenche tempêtes et raz-de-marée. On lui attribue la chute de Capjeras.',
    },
    7: {
      title: 'War God',
      slug: 'war-god',
      name: "Zorak'hul",
      epithet: 'Seigneur de Conquête',
      race: 'Demi-Orc',
      affiliation: 'Empire Demi-Orc / Culte de Gorthak',
      logo: 'images/top10/logo/war-god.webp',
      charSlug: 'zorak-hul',
      trueName: null,
      inspirationRef: 'Zodd',
      revealedLore:
        'Dirigeant expansionniste du royaume demi-orc et apôtre de Gorthak, dieu de la guerre, du feu et de la conquête.',
    },
    8: {
      title: 'Magic God',
      slug: 'magic-god',
      name: 'Astrelya',
      epithet: 'Reine des Elfes',
      race: 'Elfe',
      affiliation: 'Sanctuaire Céleste',
      logo: 'images/top10/logo/magic-god.webp',
      charSlug: 'astrely',
      trueName: 'Lya / Elarwen / Astrelya',
      inspirationRef: 'Kurisu',
      revealedLore:
        'Souveraine elfe distante du monde matériel, elle dirige une bibliothèque vivante suspendue dans les cieux et observe chaque percée théorique de la magie.',
    },
    9: {
      title: 'Demon God',
      slug: 'demon-god',
      name: 'Calborak',
      epithet: 'Roi Démon Enchaîné',
      race: 'Démon',
      affiliation: "Royaume de Remeh'Seloba",
      logo: 'images/top10/logo/demon-god.webp',
      charSlug: 'calborak',
      trueName: null,
      inspirationRef: "Caver (I'm not that kind of talent)",
      revealedLore:
        "Souverain du royaume de Remeh'Seloba, Calborak a scellé ses propres pouvoirs destructeurs sous des chaînes visibles pour contenir les factions bellicistes.",
    },
    10: {
      title: 'Judgement God',
      slug: 'judgement-god',
      name: 'Erius',
      epithet: 'Souverain Pontife',
      race: 'Humain',
      affiliation: "Église d'Érios / Royaume d'Érios",
      logo: 'images/top10/logo/judgement-god.webp',
      charSlug: 'erius',
      trueName: null,
      inspirationRef: 'Julius',
      revealedLore:
        'Pape de la plus vaste religion du continent et apôtre lié au Jugement, perçu par des millions de fidèles comme un sauveur.',
    },
  };

  return blocks.map((b) => {
    const meta = CANONICAL[b.rank];
    if (!meta) throw new Error(`Rang Top 10 inconnu : ${b.rank}`);

    const proseLines: string[] = [];
    const bulletLines: string[] = [];
    let foundFirstParagraph = false;

    for (const rawLine of b.lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      if (!foundFirstParagraph && !trimmed.startsWith('-')) {
        proseLines.push(trimmed);
        foundFirstParagraph = true;
      } else {
        bulletLines.push(rawLine);
      }
    }

    let oldPublicLore = proseLines.join(' ').trim() || null;
    if (b.rank === 8 && oldPublicLore) {
      oldPublicLore = oldPublicLore.replace(/\bElarwen\b/g, 'Astrelya');
    }

    const secretParts: string[] = [];
    if (bulletLines.length) secretParts.push(minIndent(bulletLines));
    if (oldPublicLore) secretParts.push(`[Archive v6 — ancien public_lore] ${oldPublicLore}`);
    if (meta.revealedLore) secretParts.push(`[Archive v6 — ancien revealed_lore] ${meta.revealedLore}`);

    return {
      rank: b.rank,
      slug: meta.slug,
      title: meta.title,
      name: meta.name,
      epithet: meta.epithet,
      race: meta.race,
      affiliation: meta.affiliation,
      public_lore: TOP10_PUBLIC_LEGENDS[b.rank] ?? oldPublicLore,
      revealed_lore: null,
      logo_path: meta.logo,
      silhouette_path: `images/top10/silhouette/${meta.charSlug}.webp`,
      illustration_path: `images/top10/illustration/${meta.charSlug}.webp`,
      gmSecrets: {
        true_name: meta.trueName,
        inspiration_ref: meta.inspirationRef,
        secret_notes: secretParts.length ? secretParts.join('\n\n') : null,
      },
    };
  });
}

// ============================================================================
// 3. PARSER PNJ UNIFIÉS (Hors Élèves & Top 10)
// ============================================================================

interface RawNpcCandidate {
  rawHeader: string;
  category: string;
  affiliation: string;
  defaultRole: string | null;
  sourceSection: string;
  bodyLines: string[];
  aliases?: string[];
  overrideName?: string;
  inspirationRef?: string | null;
}

const SKIP_DESCRIPTIVE_HEADERS = [
  /^5 anciens\b/i,
  /^basé à la frontière/i,
  /^salaire bas/i,
  /^divisé en plusieurs/i,
  /^la faction des /i,
  /^la fille du chef/i,
  /^nombre de reliques/i,
  /^kayn en a/i,
  /^participants du tournois/i,
  /^traits de personnalité/i,
  /^école se basant/i,
  /^rebelles de krirjas/i,
  /^chef$/i,
  /^adjoints?$/i,
  /^corps$/i,
  /^mission de/i,
  /^centre d['’]opération/i,
  /^but /i,
  /^13 sections/i,
  /^organisation /i,
  /^21 arcanes/i,
  /^stopper kurohoshi/i,
  /^la police internationnale est/i,
  /^grade$/i,
];

function isDescriptiveNonNpc(text: string): boolean {
  const clean = text.replace(/\*\*/g, '').trim();
  if (clean.length > 95) return true;
  if (SKIP_DESCRIPTIVE_HEADERS.some((rx) => rx.test(clean))) return true;
  return false;
}

function collectBlocksAtIndent(
  lines: string[],
  startLine1Based: number,
  endLine1Based: number,
  targetIndent: number,
): { header: string; bodyLines: string[] }[] {
  const res: { header: string; bodyLines: string[] }[] = [];
  const rx = new RegExp(`^ {${targetIndent}}- (.+)$`);
  const stopRx = new RegExp(`^ {0,${Math.max(0, targetIndent - 4)}}- `);

  for (let i = startLine1Based - 1; i < Math.min(endLine1Based, lines.length); i++) {
    const line = lines[i];
    if (res.length > 0 && stopRx.test(line)) {
      break;
    }
    const m = line.match(rx);
    if (m) {
      res.push({ header: m[1].trim(), bodyLines: [] });
    } else if (res.length > 0) {
      res[res.length - 1].bodyLines.push(line);
    }
  }
  return res;
}

function cleanNpcNameAndMeta(rawHeader: string): {
  name: string;
  inspirationRef: string | null;
  status: NpcStatus;
  inlineRole: string | null;
} {
  let text = rawHeader.replace(/\*\*/g, '').trim();
  let status: NpcStatus = 'Vivant';

  if (/\(morte?\)|\(décédée?\)/i.test(text)) {
    status = 'Décédé';
    text = text.replace(/\((?:morte?|décédée?)\)/gi, '').trim();
  } else if (/\(disparue?\)/i.test(text)) {
    status = 'Disparu';
    text = text.replace(/\(disparue?\)/gi, '').trim();
  }

  let inlineRole: string | null = null;
  let inspirationRef: string | null = null;

  const dashSplit = text.split(/\s+[–-]\s+/);
  if (dashSplit.length >= 2 && dashSplit[0].length < 45) {
    text = dashSplit[0].trim();
    inlineRole = dashSplit.slice(1).join(' – ').trim();
  }

  const eqMatch = text.match(/\s*=\s*(.+)$/);
  if (eqMatch) {
    inlineRole = eqMatch[1].trim();
    text = text.slice(0, eqMatch.index).trim();
  }

  const roleSuffixMatch = text.match(
    /\s+(cuisinier|femme cuisto|bibliothécaire|sécurité|service postal)\s*$/i,
  );
  if (roleSuffixMatch) {
    inlineRole = roleSuffixMatch[1].trim();
    text = text.slice(0, roleSuffixMatch.index).trim();
  }

  const parenMatch = text.match(/\(([^)]+)\)\s*$/);
  if (parenMatch) {
    const inside = parenMatch[1].trim();
    if (/^(patriarche|réceptionniste|commentateur|valet|prof\??)/i.test(inside)) {
      inlineRole = inside.replace(/\?/g, '').trim();
    } else if (!/^alias /i.test(inside)) {
      inspirationRef = inside;
    }
    text = text.slice(0, parenMatch.index).trim();
  }

  const innerParen = text.match(/\(([^)]+)\)\s*$/);
  if (innerParen && /patriarche|ans/i.test(innerParen[1])) {
    inlineRole = inlineRole || innerParen[1].trim();
    text = text.slice(0, innerParen.index).trim();
  }

  return {
    name: text.replace(/\s+/g, ' ').trim(),
    inspirationRef,
    status,
    inlineRole,
  };
}

function collectBlocksFromLines(
  srcLines: string[],
  targetIndent: number,
): { header: string; bodyLines: string[] }[] {
  const res: { header: string; bodyLines: string[] }[] = [];
  const rx = new RegExp(`^ {${targetIndent}}- (.+)$`);
  const stopRx = new RegExp(`^ {0,${Math.max(0, targetIndent - 4)}}- `);

  for (const line of srcLines) {
    if (res.length > 0 && stopRx.test(line)) {
      break;
    }
    const m = line.match(rx);
    if (m) {
      res.push({ header: m[1].trim(), bodyLines: [] });
    } else if (res.length > 0) {
      res[res.length - 1].bodyLines.push(line);
    }
  }
  return res;
}

function findSectionRange(
  lines: string[],
  headerRx: RegExp,
  headerIndent: number,
): [number, number] | null {
  const startIdx = lines.findIndex((l) => headerRx.test(l));
  if (startIdx === -1) return null;
  const stopRx = new RegExp(`^ {0,${headerIndent}}- `);
  let endIdx = lines.length;
  for (let i = startIdx + 1; i < lines.length; i++) {
    if (stopRx.test(lines[i])) {
      endIdx = i;
      break;
    }
  }
  return [startIdx, endIdx];
}

export const NPC_CANONICAL_MERGE_KEY: Record<string, string> = {
  'john smith': 'cid',
  'gehrman sparrow': 'klein moretty',
  rudger: 'heatcliff',
  kratos: 'kaelen pegnory',
  toshin: 'tobi',
  vajeon: 'varedhel',
  soichiro: 'shosuke',
  linebeck: 'steinbeck',
  okabe: 'okada rentaro',
  elena: 'helene',
  zealdinium: 'zealdinim',
  'yutia bloodia': 'yutia bludia',
  rael: 'rael leukos',
};

const SYNC_OWNED_NPC_KEYS = new Set(['sarah', 'yuro']);

const INLINE_MENTION_CHARACTERS: {
  name: string;
  anchorRx: RegExp;
  category: string;
  affiliation: string;
  defaultRole: string;
  sourceSection: string;
}[] = [
  {
    name: 'Erivan',
    anchorRx: /^\s*- \*\*Erivan\s*:\*\*\s*(.+)$/,
    category: "Pays de l'Ouest",
    affiliation: 'Aylenor · Patron of Villain Big 7',
    defaultRole: 'Membre des Patron of Villain Big 7',
    sourceSection: "Pays de l'Ouest > Aylenor · Patron of Villain Big 7 (mention)",
  },
];

export const NPC_EXCLUDED_KEYS = new Set([
  'thorsfin claudo',
  'thorsfin',
  'illusio',
  'toshin',
  'kratos',
]);

function normalizeLookupKey(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/’/g, "'")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function parseNpcs(
  mdPath: string,
  students: ParsedStudent[],
  top10: ParsedTop10Power[],
): ParsedNpc[] {
  const lines = fs.readFileSync(mdPath, 'utf8').split(/\r?\n/);

  const studentNames = new Set(students.map((s) => normalizeLookupKey(s.name)));
  const top10Names = new Set(top10.map((p) => normalizeLookupKey(p.name)));
  studentNames.add('illusio');
  studentNames.add('illisio');
  studentNames.add('isariel');
  studentNames.add('admon traphine');
  studentNames.add('toshin');
  top10Names.add('ywach');
  top10Names.add('belkhor');
  top10Names.add('astrely');

  const candidates: RawNpcCandidate[] = [];

  const westSections: { start: number; end: number; indent: number; affiliation: string }[] = [
    { start: 6, end: 8, indent: 12, affiliation: 'Eriasta (Religieux)' },
    { start: 10, end: 11, indent: 12, affiliation: 'Aylenor (Humains)' },
    { start: 13, end: 145, indent: 16, affiliation: 'Aylenor · Patron of Villain Big 7' },
    { start: 147, end: 148, indent: 12, affiliation: "Sa'Renval" },
    { start: 158, end: 228, indent: 12, affiliation: 'Valarkin (Martial)' },
    { start: 233, end: 341, indent: 20, affiliation: 'Valarkin · Secte du Mont Hua' },
    { start: 343, end: 344, indent: 12, affiliation: 'Duskaran (Vampires)' },
    { start: 346, end: 347, indent: 12, affiliation: 'Magashira (Magie)' },
    { start: 349, end: 407, indent: 16, affiliation: 'Magashira · Blue Pegasus' },
    { start: 409, end: 410, indent: 12, affiliation: 'Unorak (Commerce Terrestre)' },
    { start: 412, end: 412, indent: 12, affiliation: 'Vatyros (Transfuges)' },
    { start: 414, end: 415, indent: 12, affiliation: 'Mytheas (Aasimar)' },
    { start: 417, end: 418, indent: 12, affiliation: 'Hermarnos (Recherches Magiques)' },
    { start: 420, end: 421, indent: 12, affiliation: 'Tilvokh (Recherches Technologiques)' },
    { start: 423, end: 424, indent: 12, affiliation: 'Andemar (Commerce Maritime)' },
    { start: 426, end: 430, indent: 12, affiliation: 'Bylanthes' },
    { start: 434, end: 534, indent: 20, affiliation: 'Thalanor · Université' },
    { start: 535, end: 620, indent: 16, affiliation: 'Thalanor · Université' },
  ];

  for (const sec of westSections) {
    for (const blk of collectBlocksAtIndent(lines, sec.start, sec.end, sec.indent)) {
      if (isDescriptiveNonNpc(blk.header)) continue;
      candidates.push({
        rawHeader: blk.header,
        category: "Pays de l'Ouest",
        affiliation: sec.affiliation,
        defaultRole: null,
        sourceSection: `Pays de l'Ouest > ${sec.affiliation}`,
        bodyLines: blk.bodyLines,
      });
    }
  }

  const nobleSections: { start: number; end: number; affiliation: string }[] = [
    { start: 624, end: 760, affiliation: 'Famille Ducale Leukos' },
    { start: 762, end: 871, affiliation: 'Famille Ducale Pegnory' },
    { start: 897, end: 898, affiliation: 'Famille Polignac' },
    { start: 900, end: 909, affiliation: 'Famille Royale de Krirjas' },
  ];
  for (const sec of nobleSections) {
    for (const blk of collectBlocksAtIndent(lines, sec.start, sec.end, 16)) {
      if (isDescriptiveNonNpc(blk.header)) continue;
      candidates.push({
        rawHeader: blk.header,
        category: 'Noblesse de Krirjas',
        affiliation: sec.affiliation,
        defaultRole: null,
        sourceSection: `Royaume de Krirjas > ${sec.affiliation}`,
        bodyLines: blk.bodyLines,
      });
    }
  }

  // Famille Ducale Astares (Kitsune) — localisée dynamiquement par titre
  const astaresRange = findSectionRange(lines, /^ {12}- Famille Astares \(Kitsune\)/, 12);
  if (astaresRange) {
    const astaresLines = lines.slice(astaresRange[0] + 1, astaresRange[1]);
    for (const factionBlk of collectBlocksFromLines(astaresLines, 20)) {
      const factionName = factionBlk.header.replace(/\*\*/g, '').trim();
      for (const memberBlk of collectBlocksFromLines(factionBlk.bodyLines, 24)) {
        if (isDescriptiveNonNpc(memberBlk.header)) continue;
        candidates.push({
          rawHeader: memberBlk.header,
          category: 'Noblesse de Krirjas',
          affiliation: 'Famille Ducale Astares (Kitsune)',
          defaultRole: `Faction ${factionName}`,
          sourceSection: `Royaume de Krirjas > Famille Astares (Kitsune) > ${factionName}`,
          bodyLines: memberBlk.bodyLines,
        });
      }
    }
  }

  for (const blk of collectBlocksAtIndent(lines, 912, 1016, 16)) {
    const cleanHeader = blk.header.replace(/\*\*/g, '').trim();
    if (/^(Iron|Bronze|Silver|Gold|Platine|Diamant)$/i.test(cleanHeader)) {
      for (const sub of collectBlocksFromLines(blk.bodyLines, 20)) {
        candidates.push({
          rawHeader: sub.header,
          category: 'Arène de Krirjas',
          affiliation: 'Arène de Krirjas',
          defaultRole: `Compétiteur (Ligue ${cleanHeader})`,
          sourceSection: `Royaume de Krirjas > Arène > ${cleanHeader}`,
          bodyLines: sub.bodyLines,
        });
      }
      continue;
    }
    candidates.push({
      rawHeader: blk.header,
      category: 'Arène de Krirjas',
      affiliation: 'Arène de Krirjas',
      defaultRole: 'Compétiteur',
      sourceSection: 'Royaume de Krirjas > Arène',
      bodyLines: blk.bodyLines,
    });
  }
  for (const blk of collectBlocksAtIndent(lines, 1017, 1196, 12)) {
    candidates.push({
      rawHeader: blk.header,
      category: 'Arène de Krirjas',
      affiliation: 'Arène de Krirjas',
      defaultRole: null,
      sourceSection: 'Royaume de Krirjas > Arène',
      bodyLines: blk.bodyLines,
    });
  }

  const profSections: { start: number; end: number; role: string }[] = [
    { start: 1200, end: 1204, role: 'Professeur Responsable' },
    { start: 1206, end: 1383, role: 'Professeur Référent' },
    { start: 1385, end: 1577, role: 'Professeur à temps complet' },
    { start: 1579, end: 1598, role: 'Nouveau professeur' },
    { start: 1600, end: 1719, role: 'Professeur principal' },
  ];
  for (const sec of profSections) {
    for (const blk of collectBlocksAtIndent(lines, sec.start, sec.end, 20)) {
      if (isDescriptiveNonNpc(blk.header)) continue;
      candidates.push({
        rawHeader: blk.header,
        category: 'Shining Diamond (Staff)',
        affiliation: 'Académie Shining Diamond',
        defaultRole: sec.role,
        sourceSection: `Shining Diamond > ${sec.role}`,
        bodyLines: blk.bodyLines,
      });
    }
  }
  for (const blk of collectBlocksAtIndent(lines, 2660, 2712, 16)) {
    if (isDescriptiveNonNpc(blk.header)) continue;
    candidates.push({
      rawHeader: blk.header,
      category: 'Shining Diamond (Staff)',
      affiliation: 'Académie Shining Diamond',
      defaultRole: 'Personnel de l’Académie',
      sourceSection: 'Shining Diamond > Personnel',
      bodyLines: blk.bodyLines,
    });
  }

  for (const blk of collectBlocksAtIndent(lines, 2714, 3888, 12)) {
    if (/Cellule Vétérane/i.test(blk.header)) {
      candidates.push({
        rawHeader: 'Cellule Vétérane (Vatul, Sharina & Tarca)',
        overrideName: 'Vatul, Sharina & Tarca',
        category: 'Rebelles',
        affiliation: 'Armée Révolutionnaire de Krirjas',
        defaultRole: 'Cellule Vétérane de la Révolution',
        sourceSection: 'Royaume de Krirjas > Armée Révolutionnaire de Krirjas',
        bodyLines: blk.bodyLines,
        aliases: ['Vatul', 'Sharina', 'Tarca'],
      });
    } else {
      candidates.push({
        rawHeader: blk.header,
        category: 'Rebelles',
        affiliation: 'Armée Révolutionnaire de Krirjas',
        defaultRole: 'Rebelle masqué',
        sourceSection: 'Royaume de Krirjas > Armée Révolutionnaire de Krirjas',
        bodyLines: blk.bodyLines,
      });
    }
  }

  for (const blk of collectBlocksAtIndent(lines, 3890, 3913, 12)) {
    candidates.push({
      rawHeader: blk.header,
      category: 'Guildes',
      affiliation: 'Guilde des Aventuriers',
      defaultRole: 'Membre de la Guilde',
      sourceSection: 'Royaume de Krirjas > Guilde des aventuriers',
      bodyLines: blk.bodyLines,
    });
  }
  for (const blk of collectBlocksAtIndent(lines, 3915, 3931, 12)) {
    candidates.push({
      rawHeader: blk.header,
      category: 'Guildes',
      affiliation: 'Guilde des Marchands',
      defaultRole: 'Marchand',
      sourceSection: 'Royaume de Krirjas > Guilde des marchands',
      bodyLines: blk.bodyLines,
    });
  }

  let curDiv = '';
  let curKuroRole: 'Chef de division' | 'Adjoint de division' | '' = '';
  let kuroBlock: RawNpcCandidate | null = null;
  for (let i = 3934; i < 4315; i++) {
    const line = lines[i];
    const divM = line.match(/^ {12}- (Division [IVX]+)\s*$/);
    if (divM) {
      if (kuroBlock) candidates.push(kuroBlock);
      kuroBlock = null;
      curDiv = divM[1];
      curKuroRole = '';
      continue;
    }
    if (/^ {16}- Chef\s*$/.test(line)) {
      if (kuroBlock) candidates.push(kuroBlock);
      kuroBlock = null;
      curKuroRole = 'Chef de division';
      continue;
    }
    if (/^ {16}- Adjoints?\s*$/.test(line)) {
      if (kuroBlock) candidates.push(kuroBlock);
      kuroBlock = null;
      curKuroRole = 'Adjoint de division';
      continue;
    }
    if (/^ {16}- (Corps|Mission|Centre)/i.test(line)) {
      if (kuroBlock) candidates.push(kuroBlock);
      kuroBlock = null;
      curKuroRole = '';
      continue;
    }

    if (curKuroRole) {
      const m = line.match(/^ {20}- (.+)$/);
      if (m && !isDescriptiveNonNpc(m[1])) {
        if (kuroBlock) candidates.push(kuroBlock);
        kuroBlock = {
          rawHeader: m[1].trim(),
          category: 'KuroHoshi',
          affiliation: `KuroHoshi (${curDiv})`,
          defaultRole: curKuroRole,
          sourceSection: `KuroHoshi > ${curDiv}`,
          bodyLines: [],
        };
        continue;
      }
      if (kuroBlock) {
        kuroBlock.bodyLines.push(line);
      }
    }
  }
  if (kuroBlock) candidates.push(kuroBlock);

  for (const blk of collectBlocksAtIndent(lines, 4320, 4457, 8)) {
    if (isDescriptiveNonNpc(blk.header)) continue;
    candidates.push({
      rawHeader: blk.header,
      category: 'Unknown',
      affiliation: 'Unknown',
      defaultRole: 'Membre de Unknown',
      sourceSection: 'Unknown',
      bodyLines: blk.bodyLines,
    });
  }

  for (const blk of collectBlocksAtIndent(lines, 4462, 4644, 8)) {
    const arcana = blk.header;
    const firstSub = blk.bodyLines.find((l) => /^ {12}- /.test(l));
    if (!firstSub) continue;
    let memberName = firstSub.replace(/^ {12}- /, '').trim();
    const aliases = [arcana];
    if (/Gehrman Sparrow,\s*alias\s*Klein Moretty/i.test(memberName)) {
      memberName = 'Klein Moretty';
      aliases.push('Gehrman Sparrow');
    }
    candidates.push({
      rawHeader: memberName,
      category: 'Tarot Club',
      affiliation: 'Tarot Club',
      defaultRole: `Arcane : ${arcana}`,
      sourceSection: `Tarot Club > ${arcana}`,
      bodyLines: blk.bodyLines,
      aliases,
    });
  }

  for (const blk of collectBlocksAtIndent(lines, 4651, 4684, 8)) {
    let overrideName: string | undefined;
    const aliases: string[] = [];
    if (blk.header === 'Gamma') {
      overrideName = 'Luna';
      aliases.push('Gamma');
    }
    candidates.push({
      rawHeader: blk.header,
      overrideName,
      category: 'Shadow Garden',
      affiliation: 'Shadow Garden',
      defaultRole: 'Membre de Shadow Garden',
      sourceSection: 'Shadow Garden',
      bodyLines: blk.bodyLines,
      aliases,
    });
  }

  for (const blk of collectBlocksAtIndent(lines, 4712, 4871, 8)) {
    if (isDescriptiveNonNpc(blk.header)) continue;
    candidates.push({
      rawHeader: blk.header,
      category: 'Police Internationale',
      affiliation: 'Police Internationale',
      defaultRole: 'Agent de la Police Internationale',
      sourceSection: 'Police Internationale',
      bodyLines: blk.bodyLines,
    });
  }

  // Mentions inline en gras (ex: Erivan dans Patron of Villain Big 7)
  for (const inlineDef of INLINE_MENTION_CHARACTERS) {
    for (const line of lines) {
      const m = line.match(inlineDef.anchorRx);
      if (m) {
        candidates.push({
          rawHeader: inlineDef.name,
          overrideName: inlineDef.name,
          category: inlineDef.category,
          affiliation: inlineDef.affiliation,
          defaultRole: inlineDef.defaultRole,
          sourceSection: inlineDef.sourceSection,
          bodyLines: [m[1].trim()],
        });
        break;
      }
    }
  }

  // Section Dieux (localisée dynamiquement de "- Liste des Dieux" jusqu'à "- Arbre Généalogique Familles")
  const dieuxStartIdx = lines.findIndex((l) => /^ {8}- Liste des Dieux\s*$/i.test(l));
  const arbreStartIdx = lines.findIndex((l) => /^ {4}- Arbre Généalogique Familles\s*$/i.test(l));
  if (dieuxStartIdx !== -1 && arbreStartIdx !== -1 && arbreStartIdx > dieuxStartIdx) {
    const DEITY_LINE_RX = /^(Dieux?|D[ée]esse)\b/i;
    const DEITY_NAME_RX = /^[A-ZÀ-Ý][\p{L}'’\-]+( [A-ZÀ-Ý][\p{L}'’\-]+)?$/u;
    const groupStack: { ind: number; header: string }[] = [];

    for (let i = dieuxStartIdx + 1; i < arbreStartIdx; i++) {
      const m = lines[i].match(/^( *)- (.+)$/);
      if (!m) continue;
      const ind = m[1].length;
      const plain = m[2].replace(/\*\*/g, '').trim();
      while (groupStack.length && groupStack[groupStack.length - 1].ind >= ind) {
        groupStack.pop();
      }
      if (DEITY_LINE_RX.test(plain) && plain.includes(',')) {
        const lastComma = plain.lastIndexOf(',');
        const domain = plain.slice(0, lastComma).trim();
        const afterRaw = plain.slice(lastComma + 1).trim();
        const inspMatch = afterRaw.match(/\(([^)]+)\)\s*$/);
        const inspirationRef = inspMatch ? inspMatch[1].trim() : null;
        const cleanDeityName = afterRaw.replace(/\([^)]*\)/g, '').trim();
        if (DEITY_NAME_RX.test(cleanDeityName)) {
          const bodyLines: string[] = [];
          for (let j = i + 1; j < arbreStartIdx; j++) {
            const cm = lines[j].match(/^( *)- /);
            if (cm && cm[1].length <= ind) break;
            bodyLines.push(lines[j]);
          }
          const groupPath = groupStack.map((g) => g.header).join(' > ');
          candidates.push({
            rawHeader: cleanDeityName,
            overrideName: cleanDeityName,
            category: 'Panthéon / Divin',
            affiliation: '',
            defaultRole: domain,
            sourceSection: groupPath ? `Dieux > ${groupPath}` : 'Dieux',
            bodyLines,
            inspirationRef,
          });
        }
      }
      groupStack.push({ ind, header: plain });
    }
  }

  const unifiedByKey = new Map<string, ParsedNpc>();
  const usedSlugs = new Set<string>();

  for (const cand of candidates) {
    const meta = cleanNpcNameAndMeta(cand.rawHeader);
    let displayName = cand.overrideName || meta.name;
    let lookupKey = normalizeLookupKey(displayName);

    const extraAliases: string[] = [];
    if (/^john smith$/i.test(displayName)) displayName = 'John Smith';
    else if (/^okada rentaro$/i.test(displayName)) displayName = 'Okada';
    else if (/^elena$/i.test(displayName)) displayName = 'Hélène';
    else if (/^zealdinium$/i.test(displayName)) displayName = 'Zealdinim';
    else if (/^kim nak[- ]ho$/i.test(displayName)) {
      extraAliases.push('Kim Nak-Ho');
      displayName = 'Kim Nak-Oh';
    } else if (/^zeltiel\b/i.test(displayName)) {
      extraAliases.push(displayName, 'Zeltiel Pegnory');
      displayName = 'Zeltiel';
    } else if (/cassiop[eé]e.*selmore/i.test(displayName)) {
      extraAliases.push('Cassiopée Selmore', 'Cassie');
      displayName = 'Cassie Selmore';
    }
    lookupKey = normalizeLookupKey(displayName);

    if (
      FALSE_POSITIVE_NAME_RX.test(displayName) ||
      SYNC_OWNED_NPC_KEYS.has(lookupKey) ||
      NPC_EXCLUDED_KEYS.has(lookupKey) ||
      studentNames.has(lookupKey) ||
      top10Names.has(lookupKey)
    ) {
      continue;
    }

    const mergeKey = NPC_CANONICAL_MERGE_KEY[lookupKey] ?? lookupKey;
    const gmBody = minIndent(cand.bodyLines);

    let extractedRace: string | null = null;
    let extractedDeity: string | null = null;
    const stats: Record<string, number> = {};
    for (const rawLine of cand.bodyLines) {
      const t = rawLine.trim();
      const rm = t.match(/^- \*{0,2}Race\*{0,2}\s*:\s*(.+)$/i);
      if (rm && !extractedRace) extractedRace = normalizeRace(rm[1]);
      const dm = t.match(/^- \*{0,2}(?:Dieux?|Déesse)\*{0,2}\s*:\s*(.+)$/i);
      if (dm && !extractedDeity) extractedDeity = dm[1].trim();
      const sm = t.match(/^- \*{0,2}(Dextérité|Mental|Physique|Social|Réussite|HP)\*{0,2}\s*:\s*(.+)$/i);
      if (sm) {
        const v = extractStatValue(sm[2]);
        if (v !== null) {
          stats[
            sm[1]
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
          ] = v;
        }
      }
    }

    const existing = unifiedByKey.get(mergeKey);
    if (existing) {
      if (cand.aliases) {
        existing.aliases = [...new Set([...existing.aliases, ...cand.aliases])];
      }
      if (!existing.aliases.includes(displayName) && displayName !== existing.name) {
        existing.aliases.push(displayName);
      }
      if (meta.inspirationRef && !existing.gmNotes.inspiration_ref) {
        existing.gmNotes.inspiration_ref = meta.inspirationRef;
      }
      if (extractedDeity && !existing.gmNotes.gm_deity) {
        existing.gmNotes.gm_deity = extractedDeity;
      }
      existing.gmNotes.source_section += ` | ${cand.sourceSection}`;
      const extraBlock = `[${cand.sourceSection} — Rôle: ${meta.inlineRole || cand.defaultRole || '—'}]\n${gmBody}`;
      existing.gmNotes.secret_notes = existing.gmNotes.secret_notes
        ? `${existing.gmNotes.secret_notes}\n\n${extraBlock}`
        : extraBlock;
      continue;
    }

    let slug = slugify(displayName) || `npc-${unifiedByKey.size + 1}`;
    if (usedSlugs.has(slug)) {
      slug = `${slug}-${slugify(cand.category)}`;
    }
    usedSlugs.add(slug);

    const isSecretFaction = ['KuroHoshi', 'Unknown', 'Shadow Garden', 'Tarot Club'].includes(
      cand.category,
    );

    unifiedByKey.set(mergeKey, {
      slug,
      name: displayName,
      category: cand.category,
      role_title: isSecretFaction ? null : meta.inlineRole || cand.defaultRole,
      affiliation: isSecretFaction ? null : cand.affiliation || null,
      // Toutes les races PNJ sont inconnues côté public par défaut (anti-spoiler)
      race: null,
      race_confirmed: false,
      status: meta.status,
      public_summary: null,
      is_revealed: false,
      aliases: [...new Set([...(cand.aliases ?? []), ...extraAliases])],
      gmNotes: {
        gm_summary: `${cand.sourceSection}${meta.inlineRole || cand.defaultRole ? ` · ${meta.inlineRole || cand.defaultRole}` : ''}`,
        gm_backstory: gmBody || null,
        gm_personality: null,
        gm_abilities: null,
        gm_stats: stats,
        gm_deity: extractedDeity,
        gm_race: extractedRace,
        inspiration_ref: cand.inspirationRef ?? meta.inspirationRef,
        secret_notes: isSecretFaction
          ? `Faction : ${cand.affiliation} (${meta.inlineRole || cand.defaultRole || 'Membre'})`
          : null,
        source_section: cand.sourceSection,
      },
    });
  }

  // Normaliser et garantir le vrai Rael Leukos comme PNJ caché côté MJ (hors classement de l'école)
  const existingRael = unifiedByKey.get('rael leukos');
  if (existingRael) {
    existingRael.name = 'Rael Leukos';
    existingRael.slug = 'rael-leukos';
    existingRael.category = 'Noblesse de Krirjas';
    existingRael.affiliation = 'Famille Ducale Leukos';
    existingRael.role_title = 'Héritier de la Famille Ducale Leukos';
    existingRael.race = null;
    existingRael.race_confirmed = false;
    existingRael.is_revealed = false;
    existingRael.aliases = [...new Set([...existingRael.aliases, 'Rael'])];
    if (!existingRael.gmNotes.gm_race) existingRael.gmNotes.gm_race = 'Elfe';
  } else {
    unifiedByKey.set('rael leukos', {
      slug: 'rael-leukos',
      name: 'Rael Leukos',
      category: 'Noblesse de Krirjas',
      role_title: 'Héritier de la Famille Ducale Leukos',
      affiliation: 'Famille Ducale Leukos',
      race: null,
      race_confirmed: false,
      status: 'Disparu',
      public_summary: null,
      is_revealed: false,
      aliases: ['Rael'],
      gmNotes: {
        gm_summary: 'Vrai Rael Leukos — remplacé à l’académie par Illisio (#5).',
        gm_backstory:
          "Le vrai Rael Leukos n'est plus présent à l'académie Shining Diamond. Son identité a été échangée au classement par Illisio.",
        gm_personality: null,
        gm_abilities: null,
        gm_stats: {},
        gm_deity: null,
        gm_race: 'Elfe',
        inspiration_ref: null,
        secret_notes:
          '[Anti-spoiler] Les élèves et joueurs ignorent que le rang #5 (Illisio) et le vrai Rael Leukos sont deux personnes distinctes.',
        source_section: 'Arbitrage MJ v5 > Famille Ducale Leukos',
      },
    });
  }

  // Transférer Baku et Lilin (Linlin) en PNJ Zingai (retirés des élèves en v6)
  if (!unifiedByKey.has('baku')) {
    unifiedByKey.set('baku', {
      slug: 'baku',
      name: 'Baku',
      category: 'Zingai',
      role_title: 'Zingai',
      affiliation: null,
      race: null,
      race_confirmed: false,
      status: 'Vivant',
      public_summary: null,
      is_revealed: false,
      aliases: [],
      gmNotes: {
        gm_summary: 'Zingai lié à Tobi (retiré de la liste des élèves — v6).',
        gm_backstory: 'Zingai compagnon de Tobi.',
        gm_personality: null,
        gm_abilities: null,
        gm_stats: {},
        gm_deity: null,
        gm_race: 'Zingai',
        inspiration_ref: null,
        secret_notes: '[v6] Baku est un Zingai, pas un élève de Shining Diamond.',
        source_section: 'Arbitrage MJ v6 > Zingai',
      },
    });
  }
  if (!unifiedByKey.has('lilin')) {
    unifiedByKey.set('lilin', {
      slug: 'lilin',
      name: 'Lilin',
      category: 'Zingai',
      role_title: 'Zingai',
      affiliation: null,
      race: null,
      race_confirmed: false,
      status: 'Vivant',
      public_summary: null,
      is_revealed: false,
      aliases: ['Linlin'],
      gmNotes: {
        gm_summary: 'Zingai lié à Mahiru Hiruma (retiré de la liste des élèves — v6).',
        gm_backstory: 'Zingai lié à Mahiru Hiruma (relation toxique).',
        gm_personality: null,
        gm_abilities: null,
        gm_stats: {},
        gm_deity: null,
        gm_race: 'Zingai',
        inspiration_ref: null,
        secret_notes: '[v6] Lilin (Linlin) est un Zingai, pas un élève de Shining Diamond.',
        source_section: 'Arbitrage MJ v6 > Zingai',
      },
    });
  }

  // Ajouter Lya et Cleodia (dignitaires d'Ostraelys) — cachées par défaut jusqu'au seed v7
  if (!unifiedByKey.has('lya')) {
    unifiedByKey.set('lya', {
      slug: 'lya',
      name: 'Lya',
      category: "Banquet d'Ostraelys",
      role_title: 'Invitée au Banquet des Raretés',
      affiliation: null,
      race: null,
      race_confirmed: false,
      status: 'Vivant',
      public_summary: null,
      is_revealed: false,
      aliases: [],
      gmNotes: {
        gm_summary: 'Alias civil au Banquet d’Ostraelys (secret Top 10 #8).',
        gm_backstory: 'Identité civile utilisée lors du Banquet des Raretés d’Ostraelys.',
        gm_personality: null,
        gm_abilities: null,
        gm_stats: {},
        gm_deity: null,
        gm_race: 'Elfe',
        inspiration_ref: null,
        secret_notes: '[Anti-spoiler] Ne jamais révéler son lien avec le Top 10 #8 (Astrelya) côté public.',
        source_section: "Arbitrage MJ v7 > Banquet d'Ostraelys",
      },
    });
  }
  if (!unifiedByKey.has('cleodia')) {
    unifiedByKey.set('cleodia', {
      slug: 'cleodia',
      name: 'Cleodia',
      category: "Pays de l'Ouest",
      role_title: 'Représentante d’Hermarnos',
      affiliation: 'Hermarnos',
      race: null,
      race_confirmed: false,
      status: 'Vivant',
      public_summary: null,
      is_revealed: false,
      aliases: [],
      gmNotes: {
        gm_summary: 'Représentante d’Hermarnos au Banquet des Raretés d’Ostraelys.',
        gm_backstory: null,
        gm_personality: null,
        gm_abilities: null,
        gm_stats: {},
        gm_deity: null,
        gm_race: null,
        inspiration_ref: null,
        secret_notes: null,
        source_section: "Arbitrage MJ v7 > Banquet d'Ostraelys",
      },
    });
  }

  return [...unifiedByKey.values()];
}

// ============================================================================
// 4. PARSER RELATIONS (gm_only) — Blocs explicites + Arbre & Fiches
// ============================================================================

interface EntityRef {
  type: EntityType;
  slug: string;
  name: string;
}

export function parseRelations(
  mdPath: string,
  students: ParsedStudent[],
  npcs: ParsedNpc[],
  top10: ParsedTop10Power[],
): { resolved: ParsedRelation[]; unresolved: UnresolvedRelation[] } {
  const index = new Map<string, EntityRef>();

  for (const s of students) {
    index.set(normalizeLookupKey(s.name), { type: 'student', slug: s.slug, name: s.name });
  }
  for (const p of top10) {
    index.set(normalizeLookupKey(p.name), {
      type: 'power',
      slug: String(p.rank),
      name: `${p.name} (#${p.rank})`,
    });
    index.set(normalizeLookupKey(p.title), {
      type: 'power',
      slug: String(p.rank),
      name: `${p.name} (#${p.rank})`,
    });
  }
  for (const n of npcs) {
    index.set(normalizeLookupKey(n.name), { type: 'npc', slug: n.slug, name: n.name });
    for (const alias of n.aliases) {
      const k = normalizeLookupKey(alias);
      if (!index.has(k)) {
        index.set(k, { type: 'npc', slug: n.slug, name: n.name });
      }
    }
  }

  const MANUAL_ALIASES: Record<string, string> = {
    rael: 'rael leukos',
    isariel: 'isana',
    toshin: 'tobi',
    admon: 'admond traphine',
    'admon traphine': 'admond traphine',
    hermione: 'herma kursk',
    kratos: 'kaelen pegnory',
    dravosk: 'xavier dravosk',
    okada: 'okada',
    'okada rentaro': 'okada',
    shadow: 'cid',
    belkhor: 'bellenephia',
    astrely: 'astrelya',
    'mr. penguin': 'mr penguin',
  };

  function resolveName(raw: string): EntityRef | null {
    const k = normalizeLookupKey(raw);
    const mapped = MANUAL_ALIASES[k] ?? k;
    return index.get(mapped) ?? null;
  }

  const resolved: ParsedRelation[] = [];
  const unresolved: UnresolvedRelation[] = [];
  const seenKeys = new Set<string>();

  function addLink(
    srcName: string,
    tgtRaw: string,
    relationType: RelationType,
    label: string,
    description: string | null,
    isBidirectional = true,
  ) {
    const src = resolveName(srcName);
    const tgt = resolveName(tgtRaw);
    if (!src) {
      unresolved.push({
        source_name: srcName,
        target_raw: tgtRaw,
        relation_type: relationType,
        label,
        reason: `Source "${srcName}" introuvable`,
      });
      return;
    }
    if (!tgt) {
      unresolved.push({
        source_name: src.name,
        target_raw: tgtRaw,
        relation_type: relationType,
        label,
        reason: `Cible "${tgtRaw}" absente des fiches élèves/PNJ/Top 10`,
      });
      return;
    }
    if (src.type === tgt.type && src.slug === tgt.slug) return;

    const pair = [`${src.type}:${src.slug}`, `${tgt.type}:${tgt.slug}`].sort();
    const key = isBidirectional
      ? `${pair[0]}__${pair[1]}__${slugify(relationType)}`
      : `${src.type}:${src.slug}__${tgt.type}:${tgt.slug}__${slugify(relationType)}`;

    if (seenKeys.has(key)) return;
    seenKeys.add(key);

    resolved.push({
      relation_key: key,
      source_type: src.type,
      source_slug: src.slug,
      source_name: src.name,
      target_type: tgt.type,
      target_slug: tgt.slug,
      target_name: tgt.name,
      relation_type: relationType,
      label,
      description,
      is_bidirectional: isBidirectional,
      visibility: 'gm_only',
    });
  }

  // 1. Blocs "Relation :" explicites
  addLink('Yuna', 'Illisio', 'Amour', 'Amoureuse (hors arène)', 'Confiance mutuelle née en dehors des combats.', false);
  addLink('Tobi', 'Baku', 'Allié', 'Duo très complice', "S'entend très bien avec Baku malgré leurs personnalités opposées.", true);
  addLink('Tobi', 'Aeshara', 'Famille', 'Sœur adoptive', 'Très protecteur envers sa sœur adoptive Aeshara.', true);
  addLink('Mahiru Hiruma', 'Sunao Fuchi', 'Famille', 'Demi-frère', 'Le surnomme « Grand et Mignon », protecteur envers lui.', true);
  addLink('Mahiru Hiruma', 'Tobi', 'Allié', 'Amitié à sens unique', 'Le taquine sans relâche alors que Tobi l’ignore.', false);
  addLink('Mahiru Hiruma', 'Lilin', 'Collègue', 'Sa Shingai (relation toxique)', 'Lilin est liée à Mahiru et critique sans cesse ses excès.', true);

  // 2. Liens familiaux & allégeances structurées issus des fiches & de l'Arbre Généalogique
  addLink('Midori', 'Stath', 'Famille', 'Jumeaux royaux de Krirjas', 'Frère et sœur jumeaux héritiers de la famille royale.', true);
  addLink('Krir 15th', 'Stath', 'Famille', 'Père / Fils royal', null, false);
  addLink('Krir 15th', 'Midori', 'Famille', 'Père / Fille royale', null, false);
  addLink('Lah Ciaoy', 'Chun Ciaoy', 'Famille', 'Demi-frères adoptifs', 'Originaires d’une famille noble d’Aimlish.', true);
  addLink('Taelith', 'Sharalei', 'Famille', 'Sœurs adoptives', null, true);
  addLink('Herma Kursk', 'Sharalei', 'Famille', 'Mère adoptive / Fille', null, true);
  addLink('Yataro', 'Isana', 'Allié', 'Serviteur dévoué', 'Libéré par Isana, lui a juré allégeance.', false);
  addLink('Yuuki', 'Shosuke', 'Famille', 'Fils / Père (Cuisiniers)', null, true);
  addLink('Yuuki', 'Tamera', 'Famille', 'Fils / Mère (Cuisiniers)', null, true);
  addLink('Adahorn Elathana', 'Bisec', 'Famille', 'Frères', null, true);
  addLink('Reinhold', 'Rael Leukos', 'Famille', 'Branche extérieure / Admiration', 'Plus grand espoir de la branche extérieure des Leukos, admire Rael.', false);
  addLink('Aebalar', 'Varedhel', 'Famille', 'Patriarche / Fils (Leukos)', null, false);
  addLink('Aebalar', 'Urijor', 'Famille', 'Patriarche / Fils (Leukos)', null, false);
  addLink('Varedhel', 'Rael Leukos', 'Famille', 'Famille Leukos', null, true);
  addLink('Darieth', 'Rael Leukos', 'Famille', 'Famille Leukos', null, true);
  addLink('Vaxalim', 'Rael Leukos', 'Rival', 'Rivalité interne Leukos', "S'entend mal avec Rael.", true);
  addLink('Stivig redmaul', 'Xavier Dravosk', 'Maître / Élève', 'Ancien élève fidèle', 'Loyauté indéfectible envers le directeur Dravosk.', false);
  addLink('Han Junwoo', 'Xavier Dravosk', 'Allié', 'Sauveur il y a 40 ans', 'A sauvé la vie du directeur de Shining Diamond 40 ans plus tôt.', true);
  addLink('Rimeil Rhulur', 'Okada', 'Mentor', 'Recueillie après son trauma', 'Okada l’a recueillie enfant après son traumatisme à Érius.', false);
  addLink('Mr. Penguin', 'Bellenephia', 'Autre', 'Identité secrète', 'Couverture de Ran Bellenephia au sein de la Police Internationale.', true);
  addLink('Kaelen Pegnory', 'Folmed Nalrifk', 'Mentor', 'Sauveur', 'A sauvé Folmed et son frère dans la rue.', false);
  addLink('Baku', 'Tobi', 'Collègue', 'Zingai de Tobi', null, false);

  void mdPath;

  return { resolved, unresolved };
}

// ============================================================================
// 5. PARSER ORGANISATIONS & MEMBRES (cachées par défaut, membres gm_only)
// ============================================================================

export function parseOrganizations(
  students: ParsedStudent[],
  npcs: ParsedNpc[],
  top10: ParsedTop10Power[],
): ParsedOrganization[] {
  const orgDefs: {
    name: string;
    org_type: string;
    public_summary: string;
    tags: string[];
    source_section: string;
    secret_notes: string | null;
    matchNpc: (n: ParsedNpc) => boolean;
    includeStudents?: boolean;
    extraPowerRanks?: { rank: number; role: string }[];
  }[] = [
    {
      name: 'Académie Shining Diamond',
      org_type: 'Académie',
      public_summary:
        "Plus grande académie de magie et de combat du royaume de Krirjas, fondée par Xavier Dravosk il y a environ 80 ans.",
      tags: ['Krirjas', 'Éducation', 'Magie'],
      source_section: 'Shining Diamond',
      secret_notes:
        "Certains professeurs (Shigeru, Heatcliff) sont affiliés à des organisations secrètes. Contient une pièce secrète réservée au directeur.",
      matchNpc: (n) => n.category === 'Shining Diamond (Staff)',
      includeStudents: true,
    },
    {
      name: 'Famille Ducale Leukos',
      org_type: 'Famille noble',
      public_summary: "Grande famille ducale elfe du royaume de Krirjas.",
      tags: ['Krirjas', 'Elfes', 'Noblesse'],
      source_section: 'Royaume de Krirjas > Famille Ducale Leukos',
      secret_notes: "Leur majordome John Smith / Minoru est secrètement lié à Shadow Garden.",
      matchNpc: (n) => n.gmNotes.source_section.includes('Famille Ducale Leukos'),
    },
    {
      name: 'Famille Ducale Pegnory',
      org_type: 'Famille noble',
      public_summary: "La plus influente des 4 familles ducales du royaume de Krirjas (Aasimars).",
      tags: ['Krirjas', 'Aasimar', 'Noblesse'],
      source_section: 'Royaume de Krirjas > Famille Ducale Pegnory',
      secret_notes: "Crise majeure déclenchée durant l'Arc 6.",
      matchNpc: (n) => n.gmNotes.source_section.includes('Famille Ducale Pegnory'),
    },
    {
      name: 'Famille Royale de Krirjas',
      org_type: 'Gouvernement',
      public_summary: "Maison souveraine du royaume de Krirjas (roi Krir 15th).",
      tags: ['Krirjas', 'Royauté'],
      source_section: 'Royaume de Krirjas > Famille Royale',
      secret_notes: null,
      matchNpc: (n) => n.gmNotes.source_section.includes('Famille Royale'),
    },
    {
      name: 'Arène de Krirjas',
      org_type: 'Institution',
      public_summary: "Colisée majeur de la capitale accueillant combats et spectacles.",
      tags: ['Krirjas', 'Combat'],
      source_section: 'Royaume de Krirjas > Arène',
      secret_notes: null,
      matchNpc: (n) => n.category === 'Arène de Krirjas',
    },
    {
      name: 'Guilde des Aventuriers',
      org_type: 'Guilde',
      public_summary: "Guilde continentale coordonnant contrats, quêtes et sécurité.",
      tags: ['Guilde', 'Krirjas'],
      source_section: 'Royaume de Krirjas > Guilde des aventuriers',
      secret_notes: "Ciblée par la Division VIII de KuroHoshi.",
      matchNpc: (n) => n.gmNotes.source_section.includes('Guilde des aventuriers'),
    },
    {
      name: 'Guilde des Marchands',
      org_type: 'Guilde',
      public_summary: "Principale guilde commerciale du royaume de Krirjas, dirigée par Steinbeck.",
      tags: ['Guilde', 'Commerce'],
      source_section: 'Royaume de Krirjas > Guilde des marchands',
      secret_notes: 'Chef officiel : Steinbeck.',
      matchNpc: (n) => n.gmNotes.source_section.includes('Guilde des marchands'),
    },
    {
      name: 'Armée Révolutionnaire de Krirjas',
      org_type: 'Faction',
      public_summary: "Mouvement clandestin opposé à la couronne de Krirjas.",
      tags: ['Clandestin', 'Krirjas'],
      source_section: 'Royaume de Krirjas > Armée Révolutionnaire de Krirjas',
      secret_notes: "Utilisée comme corps d'action par la Division I de KuroHoshi.",
      matchNpc: (n) => n.category === 'Rebelles',
    },
    {
      name: 'Police Internationale',
      org_type: 'Gouvernement',
      public_summary: "Organisme d'élite œuvrant pour la paix et les enquêtes internationales.",
      tags: ['Ordre', 'International'],
      source_section: 'Police Internationale',
      secret_notes: "Mr. Penguin est secrètement Bellenephia (#2 Top 10 / Ran Bellenephia).",
      matchNpc: (n) => n.category === 'Police Internationale',
    },
    {
      name: 'Secte du Mont Hua',
      org_type: 'Secte martiale',
      public_summary: "École martiale renommée du royaume de Valarkin.",
      tags: ['Valarkin', 'Arts martiaux'],
      source_section: 'Pays de l’Ouest > Secte du Mont Hua',
      secret_notes: null,
      matchNpc: (n) => n.gmNotes.source_section.includes('Secte du Mont Hua'),
    },
    {
      name: 'Blue Pegasus',
      org_type: 'Guilde',
      public_summary: "Guilde de mages originaire de Magashira.",
      tags: ['Magashira', 'Magie'],
      source_section: 'Pays de l’Ouest > Blue Pegasus',
      secret_notes: null,
      matchNpc: (n) => n.gmNotes.source_section.includes('Blue Pegasus'),
    },
    {
      name: 'Patron of Villain Big 7',
      org_type: 'Faction',
      public_summary: "Groupe d'élite opérant depuis le royaume d'Aylenor.",
      tags: ['Aylenor'],
      source_section: 'Pays de l’Ouest > Patron of Villain Big 7',
      secret_notes: null,
      matchNpc: (n) => n.gmNotes.source_section.includes('Patron of Villain Big 7'),
    },
    {
      name: 'Université de Thalanor',
      org_type: 'Académie',
      public_summary: "Université étrangère participant au tournoi intercontinental.",
      tags: ['Thalanor', 'Éducation'],
      source_section: 'Pays de l’Ouest > Thalanor',
      secret_notes: null,
      matchNpc: (n) => n.gmNotes.source_section.includes('Thalanor'),
    },
    {
      name: 'KuroHoshi',
      org_type: 'Organisation secrète',
      public_summary: "Mystérieuse organisation occulte divisée en 13 sections.",
      tags: ['Secret', 'Antagoniste'],
      source_section: 'KuroHoshi',
      secret_notes:
        "13 divisions (chefs et adjoints) œuvrant pour la domination mondiale / fin du monde. Erius (#10) et Ywach (#6) sont impliqués.",
      matchNpc: (n) =>
        n.category === 'KuroHoshi' || n.gmNotes.source_section.includes('KuroHoshi'),
      extraPowerRanks: [
        { rank: 10, role: 'Chef Division VII' },
        { rank: 6, role: 'Chef Division II' },
      ],
    },
    {
      name: 'Unknown',
      org_type: 'Organisation secrète',
      public_summary: "Collectif mystérieux aux membres identifiés par des noms littéraires.",
      tags: ['Secret', 'Reliques'],
      source_section: 'Unknown',
      secret_notes:
        "But : briser les liens entre les dieux et le monde réel grâce aux pierres du créateur originel.",
      matchNpc: (n) => n.category === 'Unknown' || n.gmNotes.source_section.includes('Unknown'),
    },
    {
      name: 'Tarot Club',
      org_type: 'Organisation secrète',
      public_summary: "Cercle secret rassemblant les 21 arcanes majeurs.",
      tags: ['Secret', 'Arcanes'],
      source_section: 'Tarot Club',
      secret_notes: "But affiché : entraide ; but secret : stopper KuroHoshi.",
      matchNpc: (n) =>
        n.category === 'Tarot Club' || n.gmNotes.source_section.includes('Tarot Club'),
    },
    {
      name: 'Shadow Garden',
      org_type: 'Organisation secrète',
      public_summary: "Organisation clandestine basée à Tereval.",
      tags: ['Secret', 'Tereval'],
      source_section: 'Shadow Garden',
      secret_notes: "Dirigée par Cid (majordome des Leukos).",
      matchNpc: (n) =>
        n.category === 'Shadow Garden' || n.gmNotes.source_section.includes('Shadow Garden'),
    },
  ];

  const validPowerRanks = new Set(top10.map((p) => p.rank));

  return orgDefs.map((def) => {
    const slug = slugify(def.name);
    const members: ParsedOrganization['members'] = [];
    const seen = new Set<string>();

    for (const npc of npcs.filter(def.matchNpc)) {
      const mKey = `${slug}__npc__${npc.slug}`;
      if (!seen.has(mKey)) {
        seen.add(mKey);
        members.push({
          member_key: mKey,
          entity_type: 'npc',
          entity_slug: npc.slug,
          role_in_org: npc.role_title || null,
        });
      }
    }

    if (def.includeStudents) {
      for (const stu of students) {
        const mKey = `${slug}__student__${stu.slug}`;
        if (!seen.has(mKey)) {
          seen.add(mKey);
          members.push({
            member_key: mKey,
            entity_type: 'student',
            entity_slug: stu.slug,
            role_in_org: stu.school_class,
          });
        }
      }
    }

    for (const extra of def.extraPowerRanks || []) {
      if (validPowerRanks.has(extra.rank)) {
        const mKey = `${slug}__power__${extra.rank}`;
        if (!seen.has(mKey)) {
          seen.add(mKey);
          members.push({
            member_key: mKey,
            entity_type: 'power',
            entity_slug: String(extra.rank),
            role_in_org: extra.role,
          });
        }
      }
    }

    return {
      slug,
      name: def.name,
      org_type: def.org_type,
      public_summary: def.public_summary,
      tags: def.tags,
      is_revealed: false,
      gmNotes: {
        gm_summary: `${def.org_type} — ${members.length} membre(s) référencé(s)`,
        secret_notes: def.secret_notes,
        source_section: def.source_section,
      },
      members,
    };
  });
}

// ============================================================================
// 6. DONNÉES DE SEED DES 4 TOURNOIS (Dont Interclasse Session 5 interactif)
// ============================================================================

export function buildTournamentsSeedData(students: ParsedStudent[]): ParsedTournamentSeed[] {
  const byNorm = new Map<string, ParsedStudent>();
  students.forEach((s) => {
    byNorm.set(normalizeLookupKey(s.name), s);
  });

  const MANUAL_STU_ALIAS: Record<string, string> = {
    admond: 'admond traphine',
    admon: 'admond traphine',
    rael: 'illisio',
    illisio: 'illisio',
    'illisio leukos': 'illisio',
    isariel: 'isana',
    isana: 'isana',
    toshin: 'tobi',
    mahiru: 'mahiru hiruma',
    kairu: 'kairu',
  };

  function resolveStu(label: string): ParsedStudent | null {
    const k = normalizeLookupKey(label);
    return byNorm.get(MANUAL_STU_ALIAS[k] ?? k) ?? byNorm.get(k) ?? null;
  }

  // Les 32 qualifiés officiels listés dans "Tournois Interclasse"
  // Anti-spoiler : smash_info reste NULL en public ; les fiches Smash sont stockées dans tournament_smash_loadouts
  const raw32: { name: string; cls: string }[] = [
    // Classe A (7)
    { name: 'Admond', cls: 'Classe A' },
    { name: 'Stath', cls: 'Classe A' },
    { name: 'Strix', cls: 'Classe A' },
    { name: 'Etsuko', cls: 'Classe A' },
    { name: 'Kayn', cls: 'Classe A' },
    { name: 'Lios', cls: 'Classe A' },
    { name: 'Illisio', cls: 'Classe A' },
    // Classe K (5)
    { name: 'Isana', cls: 'Classe K' },
    { name: 'Yataro', cls: 'Classe K' },
    { name: 'Reinhold', cls: 'Classe K' },
    { name: 'Goro', cls: 'Classe K' },
    { name: 'Yuuki', cls: 'Classe K' },
    // Classe J (3)
    { name: 'Gojelion', cls: 'Classe J' },
    { name: 'Yugo', cls: 'Classe J' },
    { name: 'Nohara', cls: 'Classe J' },
    // Classe M (3)
    { name: 'Lumen', cls: 'Classe M' },
    { name: 'Thalara', cls: 'Classe M' },
    { name: 'Kaïren', cls: 'Classe M' },
    // Classe I (3)
    { name: 'Noctarys', cls: 'Classe I' },
    { name: 'Shiruku', cls: 'Classe I' },
    { name: 'Kaetsune', cls: 'Classe I' },
    // Classe T (4)
    { name: 'Elyor', cls: 'Classe T' },
    { name: 'Serenya', cls: 'Classe T' },
    { name: 'Yuron', cls: 'Classe T' },
    { name: 'Kairu', cls: 'Classe T' },
    // Classe S (3)
    { name: 'Yujirou', cls: 'Classe S' },
    { name: 'Mikasae', cls: 'Classe S' },
    { name: 'Virelith', cls: 'Classe S' },
    // Classe P (4)
    { name: 'Tobi', cls: 'Classe P' },
    { name: 'Aeshara', cls: 'Classe P' },
    { name: 'Solan', cls: 'Classe P' },
    { name: 'Elio', cls: 'Classe P' },
  ];

  const interclasseParticipants = raw32.map((entry) => {
    const stu = resolveStu(entry.name);
    return {
      display_name: stu?.name ?? entry.name,
      student_slug: stu?.slug ?? null,
      school_class: stu?.school_class ?? entry.cls,
      rank: stu?.rank ?? null,
      smash_info: null,
    };
  });

  // 15 fiches Smash validées (Illisio, Kayn et Lios volontairement laissés vides)
  const rawSmashLoadouts: {
    name: string;
    lookup?: string;
    main: string[];
    sides: string[];
  }[] = [
    // 12 élèves du Top 32
    { name: 'Isana', main: ['Joker'], sides: ['Bayonetta', 'Corrin'] },
    { name: 'Yuuki', main: ['Mr. Game & Watch'], sides: ['Kirby', 'Pac-Man'] },
    { name: 'Tobi', main: ['Kazuya'], sides: ['Ryu', 'Banjo & Kazooie'] },
    { name: 'Gojelion', main: ['Mewtwo'], sides: ['Palutena', 'Bayonetta'] },
    { name: 'Yataro', main: ['Sephiroth'], sides: ['Cloud', 'Meta Knight'] },
    { name: 'Lumen', main: ['Daraen'], sides: ['Zelda', 'Palutena'] },
    { name: 'Noctarys', main: ['Samus'], sides: ['Byleth', 'Shulk'] },
    { name: 'Yuron', main: ['Héros'], sides: ['Lucas', 'Zelda'] },
    { name: 'Admond Traphine', lookup: 'Admond', main: ['Pyra/Mythra'], sides: ['Zelda', 'Young Link'] },
    { name: 'Stath', main: ['Marth'], sides: ['Corrin', 'Sora'] },
    { name: 'Reinhold', main: ['Chrom'], sides: ['Ike', 'Link'] },
    { name: 'Etsuko', main: ['Wolf'], sides: ['Félinferno', 'Captain Falcon'] },
    // 3 candidats hors Top 32 (auto-rattachés s'ils sont repêchés en LCQ)
    { name: 'Mahiru Hiruma', lookup: 'Mahiru', main: ['Rosalina & Luma'], sides: ['Bayonetta', 'Ice Climbers'] },
    { name: 'Akifumi', main: ['Roy'], sides: ['Pyra/Mythra', 'Sora'] },
    { name: 'Alexander', main: ['Fox'], sides: ['Lucario', 'Little Mac'] },
  ];

  const interclasseSmashLoadouts = rawSmashLoadouts.map((entry) => {
    const stu = resolveStu(entry.lookup ?? entry.name);
    return {
      character_name: entry.name,
      student_slug: stu?.slug ?? null,
      main_characters: entry.main,
      side_characters: entry.sides.map((name) => ({ name, used: false })),
    };
  });

  const makeSeededParticipant = (
    seed: number,
    displayName: string,
    lookupName: string,
    schoolClass: string,
    opts: { noLink?: boolean } = {},
  ) => {
    if (opts.noLink) {
      // Anti-spoiler strict (ex: Rael Leukos historique != fiche d'Illisio)
      return {
        display_name: displayName,
        student_slug: null,
        school_class: schoolClass,
        rank: null,
        seed,
        no_portrait: true,
        smash_info: null,
      };
    }
    const stu = resolveStu(lookupName);
    if (!stu) {
      throw new Error(`Participant tournoi introuvable dans parseStudents() : "${lookupName}" (affiché "${displayName}")`);
    }
    return {
      display_name: displayName,
      student_slug: stu.slug,
      school_class: stu.school_class ?? schoolClass,
      rank: stu.rank ?? null,
      seed,
      no_portrait: false,
      smash_info: null,
    };
  };

  // === Tournoi de la Classe A : 19 participants (seeds 1..19), 18 matchs ===
  const classAParticipants = [
    makeSeededParticipant(1, 'Stath', 'Stath', 'Classe A'),
    makeSeededParticipant(2, 'Kayn', 'Kayn', 'Classe A'),
    makeSeededParticipant(3, 'Te Ruhag', 'Te Ruhag', 'Classe A'),
    makeSeededParticipant(4, 'Folmed Nalrifk', 'Folmed Nalrifk', 'Classe A'),
    makeSeededParticipant(5, 'Etsuko', 'Etsuko', 'Classe A'),
    makeSeededParticipant(6, 'Karnan', 'Karnan', 'Classe A'),
    makeSeededParticipant(7, 'Kath', 'Kath', 'Classe A'),
    makeSeededParticipant(8, 'Strix', 'Strix', 'Classe A'),
    makeSeededParticipant(9, 'Lah Ciaoy', 'Lah Ciaoy', 'Classe A'),
    makeSeededParticipant(10, 'Adahorn', 'Adahorn Elathana', 'Classe A'),
    makeSeededParticipant(11, 'Admond Traphine', 'Admond Traphine', 'Classe A'),
    makeSeededParticipant(12, 'Rimeil Rhulur', 'Rimeil Rhulur', 'Classe A'),
    makeSeededParticipant(13, 'Lios', 'Lios', 'Classe A'),
    makeSeededParticipant(14, 'Rael Leukos', 'Rael Leukos', 'Classe A', { noLink: true }),
    makeSeededParticipant(15, 'Quanns Igovol', 'Quanns Igovol', 'Classe A'),
    makeSeededParticipant(16, 'Alexander', 'Alexander', 'Classe A'),
    makeSeededParticipant(17, 'Chun Ciaoy', 'Chun Ciaoy', 'Classe A'),
    makeSeededParticipant(18, 'Sharalei', 'Sharalei', 'Classe A'),
    makeSeededParticipant(19, 'Shioh Aon', 'Shioh Aon', 'Classe A'),
  ];

  const classAMatches: ParsedTournamentMatchSeed[] = [
    // Tour 1 — Barrages (3 matchs)
    { round_number: 1, match_number: 1, round_label: 'Tour 1 — Barrages', participant_a_seed: 16, participant_b_seed: 17, winner_seed: 16, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 1, match_number: 2, round_label: 'Tour 1 — Barrages', participant_a_seed: 15, participant_b_seed: 18, winner_seed: 15, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 1, match_number: 3, round_label: 'Tour 1 — Barrages', participant_a_seed: 14, participant_b_seed: 19, winner_seed: 14, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    // Tour 2 — Huitièmes de finale (8 matchs, ordre exact de haut en bas)
    { round_number: 2, match_number: 1, round_label: 'Huitièmes de Finale', participant_a_seed: 1, participant_b_seed: 16, winner_seed: 1, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 2, match_number: 2, round_label: 'Huitièmes de Finale', participant_a_seed: 8, participant_b_seed: 9, winner_seed: 8, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 2, match_number: 3, round_label: 'Huitièmes de Finale', participant_a_seed: 4, participant_b_seed: 13, winner_seed: 13, score_a: 0, score_b: 1, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 2, match_number: 4, round_label: 'Huitièmes de Finale', participant_a_seed: 5, participant_b_seed: 12, winner_seed: 5, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 2, match_number: 5, round_label: 'Huitièmes de Finale', participant_a_seed: 2, participant_b_seed: 15, winner_seed: 2, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 2, match_number: 6, round_label: 'Huitièmes de Finale', participant_a_seed: 7, participant_b_seed: 10, winner_seed: 7, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 2, match_number: 7, round_label: 'Huitièmes de Finale', participant_a_seed: 3, participant_b_seed: 14, winner_seed: 14, score_a: 0, score_b: 1, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 2, match_number: 8, round_label: 'Huitièmes de Finale', participant_a_seed: 6, participant_b_seed: 11, winner_seed: 11, score_a: 0, score_b: 1, status: 'completed', forfeit_side: null, match_note: null },
    // Tour 3 — Quarts de finale (4 matchs)
    { round_number: 3, match_number: 1, round_label: 'Quarts de Finale', participant_a_seed: 1, participant_b_seed: 8, winner_seed: 1, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 3, match_number: 2, round_label: 'Quarts de Finale', participant_a_seed: 13, participant_b_seed: 5, winner_seed: 13, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 3, match_number: 3, round_label: 'Quarts de Finale', participant_a_seed: 2, participant_b_seed: 7, winner_seed: 7, score_a: 0, score_b: 1, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 3, match_number: 4, round_label: 'Quarts de Finale', participant_a_seed: 14, participant_b_seed: 11, winner_seed: 11, score_a: 0, score_b: 1, status: 'completed', forfeit_side: null, match_note: null },
    // Tour 4 — Demi-finales (2 matchs)
    { round_number: 4, match_number: 1, round_label: 'Demi-Finales', participant_a_seed: 1, participant_b_seed: 13, winner_seed: 1, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 4, match_number: 2, round_label: 'Demi-Finales', participant_a_seed: 7, participant_b_seed: 11, winner_seed: 7, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    // Tour 5 — Finale
    { round_number: 5, match_number: 1, round_label: 'Finale', participant_a_seed: 1, participant_b_seed: 7, winner_seed: 1, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
  ];

  // === Tournoi Classe A vs Classe K (Session 2) : 16 participants (seeds 1..16), 15 matchs ===
  const classAvsKParticipants = [
    makeSeededParticipant(1, 'Goro', 'Goro', 'Classe K'),
    makeSeededParticipant(2, 'Stath', 'Stath', 'Classe A'),
    makeSeededParticipant(3, 'Yataro', 'Yataro', 'Classe K'),
    makeSeededParticipant(4, 'Kath', 'Kath', 'Classe A'),
    makeSeededParticipant(5, 'Rael Leukos', 'Rael Leukos', 'Classe A', { noLink: true }),
    makeSeededParticipant(6, 'Lios', 'Lios', 'Classe A'),
    makeSeededParticipant(7, 'Taelith', 'Taelith', 'Classe K'),
    makeSeededParticipant(8, 'Admond Traphine', 'Admond Traphine', 'Classe A'),
    makeSeededParticipant(9, 'Raelyn', 'Raelyn', 'Classe K'),
    makeSeededParticipant(10, 'Kayn', 'Kayn', 'Classe A'),
    makeSeededParticipant(11, 'Yuuki', 'Yuuki', 'Classe K'),
    makeSeededParticipant(12, 'Akifumi', 'Akifumi', 'Classe K'),
    makeSeededParticipant(13, 'Reinhold', 'Reinhold', 'Classe K'),
    makeSeededParticipant(14, 'Etsuko', 'Etsuko', 'Classe A'),
    makeSeededParticipant(15, 'Midori', 'Midori', 'Classe K'),
    makeSeededParticipant(16, 'Strix', 'Strix', 'Classe A'),
  ];

  const classAvsKMatches: ParsedTournamentMatchSeed[] = [
    // Tour 1 — Huitièmes de finale (8 matchs)
    { round_number: 1, match_number: 1, round_label: 'Huitièmes de Finale', participant_a_seed: 1, participant_b_seed: 16, winner_seed: 1, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 1, match_number: 2, round_label: 'Huitièmes de Finale', participant_a_seed: 8, participant_b_seed: 9, winner_seed: 8, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 1, match_number: 3, round_label: 'Huitièmes de Finale', participant_a_seed: 4, participant_b_seed: 13, winner_seed: 13, score_a: 0, score_b: 1, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 1, match_number: 4, round_label: 'Huitièmes de Finale', participant_a_seed: 5, participant_b_seed: 12, winner_seed: 5, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 1, match_number: 5, round_label: 'Huitièmes de Finale', participant_a_seed: 2, participant_b_seed: 15, winner_seed: 15, score_a: 0, score_b: 1, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 1, match_number: 6, round_label: 'Huitièmes de Finale', participant_a_seed: 7, participant_b_seed: 10, winner_seed: 10, score_a: 0, score_b: 1, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 1, match_number: 7, round_label: 'Huitièmes de Finale', participant_a_seed: 3, participant_b_seed: 14, winner_seed: 3, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 1, match_number: 8, round_label: 'Huitièmes de Finale', participant_a_seed: 6, participant_b_seed: 11, winner_seed: 6, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    // Tour 2 — Quarts de finale (4 matchs)
    { round_number: 2, match_number: 1, round_label: 'Quarts de Finale', participant_a_seed: 1, participant_b_seed: 8, winner_seed: null, score_a: null, score_b: null, status: 'double_forfeit', forfeit_side: 'both', match_note: 'Double élimination — Goro et Admond éliminés tous les deux' },
    { round_number: 2, match_number: 2, round_label: 'Quarts de Finale', participant_a_seed: 13, participant_b_seed: 5, winner_seed: 13, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 2, match_number: 3, round_label: 'Quarts de Finale', participant_a_seed: 15, participant_b_seed: 10, winner_seed: 10, score_a: 0, score_b: 1, status: 'completed', forfeit_side: null, match_note: null },
    { round_number: 2, match_number: 4, round_label: 'Quarts de Finale', participant_a_seed: 3, participant_b_seed: 6, winner_seed: 3, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: null },
    // Tour 3 — Demi-finales (2 matchs)
    { round_number: 3, match_number: 1, round_label: 'Demi-Finales', participant_a_seed: 3, participant_b_seed: 13, winner_seed: 3, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: 'Changement d’arbre suite à la double élimination Goro / Admond' },
    { round_number: 3, match_number: 2, round_label: 'Demi-Finales', participant_a_seed: 10, participant_b_seed: null, winner_seed: 10, score_a: null, score_b: null, status: 'forfeit', forfeit_side: 'b', match_note: 'Bye — Accès direct en finale suite à la double élimination Goro / Admond' },
    // Tour 4 — Finale
    { round_number: 4, match_number: 1, round_label: 'Finale', participant_a_seed: 10, participant_b_seed: 3, winner_seed: 10, score_a: 1, score_b: 0, status: 'completed', forfeit_side: null, match_note: 'Finale interrompue par l’irruption d’un chat dans l’arène — Yataro quitte le combat, victoire de Kayn' },
  ];

  return [
    {
      slug: 'tournoi-classe-a',
      title: 'Tournoi de la Classe A',
      subtitle: 'Sélections internes — 19 participants (Top 8)',
      status: 'completed',
      description:
        "Premier tournoi interne de l'Académie Shining Diamond destiné à sélectionner les 8 représentants de la Classe A pour affronter la Classe K.\n\n• 1er : Stath (40 pts)\n• 2e : Kath (30 pts)\n• 3e : Lios (25 pts)\n• 4e : 20 pts · 5e–8e : 10 pts",
      challonge_url: 'https://challonge.com/mdjo59e1/module',
      official_note: 'Tournoi remporté par le prince Stath face à Kath (1–0), avec Lios à la 3e place.',
      is_interactive: false,
      display_order: 1,
      gm_secret_notes: null,
      stages: [],
      participants: classAParticipants,
      matches: classAMatches,
      draftSlots: [],
    },
    {
      slug: 'tournoi-classe-a-vs-k',
      title: 'Tournoi Classe A vs Classe K',
      subtitle: 'Session 2 — 16 participants (8 vs 8)',
      status: 'completed',
      description:
        "Affrontement officiel opposant les 8 représentants de la Classe A à la Classe K. La tête d'affiche de la Classe K (Isana) était absente pour cause de maladie et remplacée par Raelyn.\n\nRécompense du vainqueur : une faveur d'un professeur de l'académie.",
      challonge_url: 'https://challonge.com/vtd7w58u/module',
      official_note:
        'Quart de finale #1 : double élimination entre Goro et Admond Traphine. L’arbre a été réorganisé en demi-finale : Yataro a battu Reinhold (1–0) tandis que Kayn est passé directement en finale (Bye), avant de remporter la finale face à Yataro (interrompue par un chat dans l’arène). Isana (Classe K) était absent car malade, remplacé par Raelyn.',
      is_interactive: false,
      display_order: 2,
      gm_secret_notes:
        "La finale fut interrompue de manière inattendue par l'apparition d'un chat dans l'arène.",
      stages: [],
      participants: classAvsKParticipants,
      matches: classAvsKMatches,
      draftSlots: [],
    },
    {
      slug: 'tournoi-interclasse',
      title: 'Tournoi Interclasse',
      subtitle: 'Session 5 — 32 qualifiés → Top 16',
      status: 'ongoing',
      description:
        "Grande compétition interclasse de Shining Diamond départageant les 32 survivants du Battle Royale à travers 3 épreuves avant la grande phase finale en arbre Top 16 (Smash, draft par 4 capitaines).",
      challonge_url: 'https://challonge.com/rdrekoi7/module',
      official_note:
        '32 qualifiés → Roaring Knight (-8) → MK Worlds (-12, 12 qualifiés directs) → Kirby Air Riders LCQ (+4 repêchés) → Draft & Arbre Top 16.',
      is_interactive: true,
      display_order: 3,
      gm_secret_notes:
        "Ordre de draft officiel (Challonge) : Baptiste (MJ) > Kylian (Illisio) > Elliot (Kayn) > Paul (Lios). Chacun choisit 4 élèves (seeds [1,7,12,14], [2,5,11,16], [3,8,10,13], [4,6,9,15]).",
      stages: [
        {
          stage_order: 0,
          slug: 'presentation-32',
          title: 'Présentation des 32 Qualifiés',
          stage_type: 'presentation',
          description:
            'Les 32 élèves qualifiés issus des 8 classes de Shining Diamond s’apprêtent à entrer dans les épreuves finales du Tournoi Interclasse.',
          rules_markdown:
            '- **32 participants** répartis entre les classes A, K, J, M, I, T, S et P.\n- Objectif : atteindre le **Top 16** pour la phase finale en élimination directe (Bo3, Finale Bo5).',
          target_eliminations: null,
          target_repicks: null,
          is_visible_to_players: true,
        },
        {
          stage_order: 1,
          slug: 'roaring-knight',
          title: 'Épreuve 1 — Roaring Knight',
          stage_type: 'elimination',
          description:
            'Première épreuve éliminatoire : les 8 derniers participants au classement de cette épreuve sont éliminés.',
          rules_markdown:
            '- **Quota d’éliminations :** 8 élèves (32 → 24).\n- **Jet d’équipement initial :**\n  - Réussite critique : *Shadow Mantle* sur Susie (8 - 8 - 10)\n  - Réussite : *Shadow Mantle* sur Ralsei (7 - 7 - 7)\n  - Échec : Sans *Shadow Mantle* (4 - 5 - 5)\n  - Échec critique : Rien (2 - 2 - 5)\n- **Conditions de victoire (Wincon) :** 3 tours = win · 2 tours / 3 attaques = win · 2 tours / 2 attaques = roulette.',
          target_eliminations: 8,
          target_repicks: null,
          is_visible_to_players: true,
        },
        {
          stage_order: 2,
          slug: 'mk-worlds',
          title: 'Épreuve 2 — MK Worlds',
          stage_type: 'elimination',
          description:
            'Deuxième épreuve sur 4 courses : les 12 meilleurs accèdent directement au Top 16 ; les 12 derniers basculent vers le repêchage.',
          rules_markdown:
            '- **Quota d’éliminations (envoyés en LCQ) :** 12 élèves (24 → 12 qualifiés directs).\n- **Format :** 4 courses (1 choix par participant).\n- **Circuits par défaut :**\n  1. Whistlestop Summit\n  2. Salty Salty Speedway\n  3. Ghost Valley 2\n  4. Cheep Cheep Falls',
          target_eliminations: 12,
          target_repicks: null,
          is_visible_to_players: false,
        },
        {
          stage_order: 3,
          slug: 'kirby-air-riders-lcq',
          title: 'Épreuve 3 — Kirby Air Riders (LCQ)',
          stage_type: 'repechage',
          description:
            'Épreuve de rattrapage (Last Chance Qualifier) ouverte à tous — éliminés des Épreuves 1 & 2 ainsi que candidats hors Top 32 — pour les 4 dernières places du Top 16.',
          rules_markdown:
            '- **Places à repêcher :** 4 candidats (12 qualifiés directs + 4 repêchés = **16 finalistes**).\n- **Ouvert à tous :** les élèves éliminés à *Roaring Knight* ou *MK Worlds*, **ainsi que** n’importe quel candidat hors Top 32 (élève, PNJ ou participant ajouté à la volée par le MJ).\n- **Phase 1 :** 3 lobbies de 6 joueurs — les 2 derniers de chaque lobby sont éliminés.\n- **Phase 2 :** 2 lobbies de 6 joueurs — le **Top 2 de chaque lobby** est qualifié pour le Top 16 !',
          target_eliminations: null,
          target_repicks: 4,
          is_visible_to_players: false,
        },
        {
          stage_order: 4,
          slug: 'draft-top-16',
          title: 'Phase Finale — Draft & Arbre Top 16',
          stage_type: 'draft_bracket',
          description:
            'Les 4 capitaines draftent tour à tour les 16 finalistes. Chaque pick place automatiquement le combattant à son seed exact dans l’arbre à élimination directe.',
          rules_markdown:
            '- **Format :** Arbre Top 16 à élimination directe (**Single Elimination**).\n- **Tous les matchs en Bo3**, **Grande Finale en Bo5**.\n- **Draft :** 4 capitaines (4 picks chacun), placement automatique selon l’ordre exact des seeds (`1v16, 8v9, 4v13, 5v12, 2v15, 7v10, 3v14, 6v11`).',
          target_eliminations: null,
          target_repicks: null,
          is_visible_to_players: false,
        },
      ],
      participants: interclasseParticipants,
      smashLoadouts: interclasseSmashLoadouts,
      draftSlots: [
        { slot_number: 1, slot_name: 'Baptiste (MJ)', slot_color: '#fbbf24', pick_order: 1, seed_positions: [1, 7, 12, 14] },
        { slot_number: 2, slot_name: 'Kylian (Illisio)', slot_color: '#a78bfa', pick_order: 2, seed_positions: [2, 5, 11, 16] },
        { slot_number: 3, slot_name: 'Elliot (Kayn)', slot_color: '#00d2ff', pick_order: 3, seed_positions: [3, 8, 10, 13] },
        { slot_number: 4, slot_name: 'Paul (Lios)', slot_color: '#34d399', pick_order: 4, seed_positions: [4, 6, 9, 15] },
      ],
    },
    {
      slug: 'tournoi-intercontinental',
      title: 'Tournoi Intercontinental',
      subtitle: 'Arc 6 — À venir à Eriasta',
      status: 'upcoming',
      description:
        "Compétition majeure réunissant les meilleures académies du continent à Eriasta. L'équipe de Shining Diamond sera encadrée par le professeur Okada.",
      challonge_url: 'https://challonge.com/3rd6awrr/module',
      official_note: 'Les qualifications et la composition définitive de l’équipe auront lieu après le Tournoi Interclasse.',
      is_interactive: false,
      display_order: 4,
      gm_secret_notes:
        "Arc 6 (MJ uniquement) : voyage vers Eriasta, attaque de bandits, visite de la police, lettre des parents d'Illisio & mort du patriarche Leukos à la fin du tournoi, urgence chez les Pegnory.",
      stages: [],
      participants: [],
      draftSlots: [],
    },
  ];
}
