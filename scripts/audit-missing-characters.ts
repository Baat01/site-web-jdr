import fs from 'node:fs';
import path from 'node:path';
import {
  findMarkdownPath,
  NPC_CANONICAL_MERGE_KEY,
  NPC_EXCLUDED_KEYS,
  parseNpcs,
  parseStudents,
  parseTop10,
} from './parse-markdown';
import { FALSE_POSITIVE_NAME_RX, npcMatchKey } from './npc-matching';
import {
  buildPortraitMapFromLocalAndSheet,
  parseSheetEntries,
  resolvePortraitForName,
} from './portrait-utils';
import { VALIDATED_NEW_NPCS } from './sync-gm-updates';

const writeBaselineIdx = process.argv.indexOf('--write-baseline');
const baselineOutPath = writeBaselineIdx !== -1 ? process.argv[writeBaselineIdx + 1] : null;

const FIELD_LINE_RX =
  /^\s*- \*{0,2}(Race|Dieux?|Déesse|Âge|Dextérité|Physique|Mental|Social|HP|Classe|Personnalité|Compétences?|Apparence|Histoire|Backstory|Rang)\*{0,2}\s*:/i;

const GROUP_PARENT_RX =
  /^(Renard|Chien|Chat|Loup|Iron|Bronze|Silver|Gold|Platine|Diamant|Compétiteurs|Membres?|Participants.*)$/i;

const EXCLUDE_PREFIX_RX =
  /^(Classe|Famille|Division|Ligue|Faction|Thème|Valarkin|Magashira|Secte du Mont Hua|Élèves?|Blue Pegasus|Compétiteurs|Professeurs?|R[ée]f[ée]rents?|Temps complets|Nouveaux|Etudiants)\b/i;

const DEITY_LINE_RX = /^(Dieux?|D[ée]esse)\b/i;
const DEITY_NAME_RX = /^[A-ZÀ-Ý][\p{L}'’\-]+( [A-ZÀ-Ý][\p{L}'’\-]+)?$/u;

const NON_NAME_WORDS_RX =
  /^(Un|Une|Le|La|Les|Des|Du|De|En|Au|Aux|Et|Ou|Ce|Cette|Ces|Il|Elle|Son|Sa|Ses|Sur|Sous|Pour|Par|Sans|Avec|Dans|Tout|Tous|Toutes|Plus|Moins|Très|Bien|Mal|Non|Oui|Pas|Fin|But|Info|Infos|Type|Effet|Durée|Zone|Base|Up|Façade|Réelle|Gars|Chef|Ancien|Ancienne|Père|Mère|Sœur|Soeur|Frère|Fils|Fille|Prince|Princesse|Roi|Reine|Duc|Patriarche|Majordome|Membre|Vétéran|Prodige|Directeur|Bibliothécaire|Médecin|Medecin|Concierge|Sécurité|Seconde|Super|Comment|Ce|Liste|Future|Provoquer|Modifier|Contrôler|Maîtrise|Chasse|Effectue|Dégotter|Rassembler|Cherche|Destabiliser|Centre|Mission|Rebelles|Police|Guilde|Royaume|Pays|Organisation|Participants|Arène|Shining|Unknown|Tarot|Shadow|Dieux|Dieu|Déesse|Deesse|Arbre|Créateur|Divinit[ée]s?|Divinir[ée]s?|Panthéon|Concepts?|Élémentaires?|Élémentaire|Races?|Cavaliers|Titans|Maitre|Art|Émergentes?|Dérivés?|Anciennes?|Motivations|Hobby|Design|Lettre|Réponse|Ignore|Perd|Gagne|Subit|Libère|Agit|Parle|Téléportation|Vision|Période|Bataille|Assaut|Éveil|Faveur|Pragmatisme|Rigueur|Froideur|Manipulation|Poussière|Festins|Arômes|Rempart|Âme|Éclat|Lumière|Esprit|Fondation|Posture|Mur|Frappe|Épée|Percée|Lame|Tir|Air|Lévitation|Aerial|Constriction|Pas|Déflagration|Rugissement|Poing|Clinch|Projection|Fils|Trame|Section|Retrait|Danse|Accélération|Moisson|Tranchant|Amol|Métamorphose|Droit|Ruse|Escrime|Revêtement|Racontar|Intérieurement|Aspirations|Morale|Calme|Mystère|Déclic|Ton|Répliques|Monologues|Capacités|Déclencheurs|Multiplicateurs|Règles|Conditions|Réfraction|Répulsion|Ligne|Autres|Instinct|Entaille|Parade|Clause|Complément|Surnoms|Allure|Cadre|Foi|Vélocité|Magie|Flegmatique|Observatrice|Ouverte|Sensible|Armure|Mécanismes|Indépendance|Objectif|Refus|Reconversion|Apprentissage|Intérêt|Littérature|Gastronomie|Petits|Monsieur|Collègues|Showman|Arbitre|Courageux|Passionné|Résilient|Pragmatique|Discipliné|Stoïque|Indifférent|Froid|Détaché|Impassible|Malin|Obsessionnel|Cupide|Ingénieux|Prudent|Faible|Impulsif|Brutal|Insubordonné|Sanguain|Asocial|Pieux|Justicier|Loyal|Philosophe|Prêcheur|Endurcie|Vulnérable|Combative|Désespérée|Incomplète|Instable|Talentueux|Imprévisible|Impitoyable|Protecteur|Humble|Empathique|Passionné|Avide|Bienveillante|Nuancée|Maladroite|Sincère|Loyale|Encourageante|Dévoué|Compétent|Observateur|Éthique|Travailleuse|Érudite|Stratège|Obsessionnelle|Insécure|Altruiste|Érudite|Dracul|Icarus)\b/i;

function isValidCandidateName(raw: string): boolean {
  const clean = raw.trim();
  if (clean.length < 2 || clean.length > 40) return false;
  if (FALSE_POSITIVE_NAME_RX.test(clean)) return false;
  if (EXCLUDE_PREFIX_RX.test(clean)) return false;
  if (!/^[A-ZÀ-Ý]/.test(clean)) return false;
  const words = clean.split(/\s+/);
  if (words.length < 1 || words.length > 4) return false;
  if (NON_NAME_WORDS_RX.test(words[0]) && words.length > 1) return false;
  // Eviter des adjectifs / phrases descriptives
  if (/[?!;«»"]/.test(clean)) return false;
  if (/\b(de|du|des|pour|avec|sans|qui|que|est|sont|fait|peut|plus|moins|tous|toutes|dans)\b/i.test(clean)) {
    // Autoriser particule noble courte uniquement (ex: "de", "von") si nom propre 3+ mots
    if (!/\b(von|de|du)\b/i.test(clean) || words.length < 3) return false;
  }
  return true;
}

function extractBaseName(header: string): string {
  const cleaned = header.replace(/\*\*/g, '').trim();
  const split = cleaned.split(/\s+[–-]\s+|=|\(|:/)[0].trim();
  return split.replace(/\s+/g, ' ').trim();
}

interface CandidateRecord {
  line: number;
  kind: 'K1' | 'K2' | 'K3' | 'K4' | 'K5';
  name: string;
  section: string;
  status: 'OK' | 'MANQUANT' | 'EXCLU' | 'A_TRANCHER';
  source?: string;
  reason?: string;
}

function main() {
  const mdPath = findMarkdownPath();
  const lines = fs.readFileSync(mdPath, 'utf8').split(/\r?\n/);

  const students = parseStudents(mdPath);
  const top10 = parseTop10(mdPath);
  const parsedNpcs = parseNpcs(mdPath, students, top10);
  const portraitMap = buildPortraitMapFromLocalAndSheet(parseSheetEntries(), {
    includeGmAliases: false,
  });

  // Index des noms connus
  const knownSourceByKey = new Map<string, string>();
  const registerKnown = (raw: string | null | undefined, source: string) => {
    if (!raw) return;
    const k = npcMatchKey(raw);
    if (k && !knownSourceByKey.has(k)) knownSourceByKey.set(k, source);
  };

  for (const s of students) registerKnown(s.name, 'student');
  for (const al of ['isariel', 'admon traphine', 'illusio', 'rael leukos', 'toshin']) {
    registerKnown(al, 'student-alias');
  }

  for (const p of top10) registerKnown(p.name, `top10 #${p.rank}`);
  for (const al of ['belkhor', 'astrely', 'ywach']) registerKnown(al, 'top10-alias');

  for (const n of parsedNpcs) {
    registerKnown(n.name, `parse:${n.category}`);
    for (const a of n.aliases ?? []) registerKnown(a, `parse-alias:${n.name}`);
  }

  const FAMILY_SUFFIX_RX = /\s+(pegnory|leukos|astares|polignac)$/i;
  for (const d of VALIDATED_NEW_NPCS) {
    registerKnown(d.name, `sync:${d.category}`);
    for (const a of d.aliases ?? []) registerKnown(a, `sync-alias:${d.name}`);
    if (FAMILY_SUFFIX_RX.test(d.name)) {
      const firstWord = d.name.split(/\s+/)[0];
      if (firstWord && firstWord.length >= 3) registerKnown(firstWord, `sync-short:${d.name}`);
    }
  }

  for (const mk of Object.keys(NPC_CANONICAL_MERGE_KEY)) {
    registerKnown(mk, `merge->${NPC_CANONICAL_MERGE_KEY[mk]}`);
  }
  for (const [alias, source] of [
    ['yutia bloodia', 'alias:Yutia Bludia'],
    ['ren akatsuki', 'alias:Ren'],
    ['okada rentaro', 'alias:Okada'],
    ['cassiopee', 'alias:Cassie Selmore'],
    ['cassiopee selmore', 'alias:Cassie Selmore'],
  ] as const) {
    registerKnown(alias, source);
  }

  const studentOnlyKeys = new Set(students.map((s) => npcMatchKey(s.name)));

  // Repérer les plages spéciales
  const dieuxStart = lines.findIndex((l) => /^ {8}- Liste des Dieux\s*$/i.test(l));
  const arbreStart = lines.findIndex((l) => /^ {4}- Arbre Généalogique Familles\s*$/i.test(l));
  const top10Start = lines.findIndex((l) => /^ {4}- 10 Plus Puissants\s*$/i.test(l));

  // Pré-compter les puces inline bold par parent pour K4
  const stackPre: { ind: number; lineIdx: number; header: string }[] = [];
  const inlineChildrenByParent = new Map<number, { line: number; name: string; known: boolean }[]>();
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^( *)- (.+)$/);
    if (!m) continue;
    const ind = m[1].length;
    const raw = m[2].trim();
    while (stackPre.length && stackPre[stackPre.length - 1].ind >= ind) stackPre.pop();
    const bm = raw.match(/^\*\*([A-ZÀ-Ý][^*:]{1,40}?)\s*:\*\*\s*(.+)$/);
    if (bm && stackPre.length > 0) {
      const parentLine = stackPre[stackPre.length - 1].lineIdx;
      const base = extractBaseName(bm[1]);
      if (base.split(/\s+/).length <= 3) {
        const arr = inlineChildrenByParent.get(parentLine) ?? [];
        arr.push({ line: i + 1, name: base, known: knownSourceByKey.has(npcMatchKey(base)) });
        inlineChildrenByParent.set(parentLine, arr);
      }
    }
    stackPre.push({ ind, lineIdx: i, header: raw.replace(/\*\*/g, '').trim() });
  }

  // Parcours complet
  const stack: { ind: number; lineIdx: number; header: string }[] = [];
  const records: CandidateRecord[] = [];
  const seenKeyLine = new Set<string>();
  const homonyms: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    if (top10Start !== -1 && i >= top10Start) break; // Ignorer 10 Plus Puissants
    const m = lines[i].match(/^( *)- (.+)$/);
    if (!m) continue;
    const ind = m[1].length;
    const raw = m[2].trim();
    const plain = raw.replace(/\*\*/g, '').trim();

    while (stack.length && stack[stack.length - 1].ind >= ind) stack.pop();
    const parent = stack[stack.length - 1];
    const pathHeaders = stack.map((p) => p.header);
    const section = pathHeaders.slice(1, 4).join(' > ') || 'Racine';

    const inDieux = dieuxStart !== -1 && arbreStart !== -1 && i > dieuxStart && i < arbreStart;
    const inAstares = pathHeaders.some((h) => /Famille Astares/i.test(h));
    const inClasse =
      ind === 16 &&
      parent &&
      /^Classe [A-Z]$/i.test(parent.header) &&
      !/^(Etudiants|Thème|Seraph)/i.test(plain);

    const recordCandidate = (
      kind: CandidateRecord['kind'],
      candName: string,
      overrideReason?: string,
    ) => {
      const k = npcMatchKey(candName);
      if (!k) return;
      const dedupeKey = `${kind}:${k}:${section}`;
      if (seenKeyLine.has(dedupeKey)) return;
      seenKeyLine.add(dedupeKey);

      if (kind === 'K5') {
        records.push({
          line: i + 1,
          kind,
          name: candName,
          section,
          status: 'A_TRANCHER',
          reason: 'Note libre sous Classe X (à trancher / non-personnage)',
        });
        return;
      }

      if (NPC_EXCLUDED_KEYS.has(k)) {
        records.push({
          line: i + 1,
          kind,
          name: candName,
          section,
          status: 'EXCLU',
          reason: 'Exclu par arbitrage MJ',
        });
        return;
      }

      const src = knownSourceByKey.get(k);
      if (src) {
        if (src === 'student' && !/Shining Diamond/i.test(section) && studentOnlyKeys.has(k)) {
          homonyms.push(`${candName} (L${i + 1}, ${section}) — homonyme d’un élève`);
        }
        records.push({ line: i + 1, kind, name: candName, section, status: 'OK', source: src });
        return;
      }

      // Aussi vérifier si le prénom + suffixe famille existe dans known
      const matchPrefix = [...knownSourceByKey.keys()].find(
        (kk) => kk === k || (kk.startsWith(`${k} `) && FAMILY_SUFFIX_RX.test(kk)),
      );
      if (matchPrefix) {
        records.push({
          line: i + 1,
          kind,
          name: candName,
          section,
          status: 'OK',
          source: knownSourceByKey.get(matchPrefix),
        });
        return;
      }

      const reason =
        overrideReason ??
        (kind === 'K3'
          ? 'Section Dieux non parsée'
          : kind === 'K2' && inAstares
            ? 'Famille Astares absente des plages nobleSections'
            : kind === 'K2' && parent && /^(Iron|Bronze|Silver|Gold|Platine|Diamant)$/i.test(parent.header)
              ? `Indentation ${ind} sous palier de ligue « ${parent.header} » (le parser lit 16 → capture « ${parent.header} » à tort)`
              : kind === 'K4'
                ? 'Mention inline en gras (pas une puce de fiche)'
                : 'Hors des plages de lignes codées en dur de parseNpcs()');

      records.push({
        line: i + 1,
        kind,
        name: candName,
        section,
        status: 'MANQUANT',
        reason,
      });
    };

    // K3 : Dieux nommés
    if (inDieux && DEITY_LINE_RX.test(plain) && plain.includes(',')) {
      const lastComma = plain.lastIndexOf(',');
      const after = plain.slice(lastComma + 1).replace(/\([^)]*\)/g, '').trim();
      if (DEITY_NAME_RX.test(after)) {
        recordCandidate('K3', after);
      }
      stack.push({ ind, lineIdx: i, header: plain });
      continue;
    }

    // K5 : Notes libres sous Classe X
    if (inClasse && !/^[A-ZÀ-Ý][a-zà-ÿ]+(\s+\(.+\))?$/.test(plain)) {
      // Vérifier si c'est un élève connu avant de marquer K5
      const base = extractBaseName(plain);
      if (!knownSourceByKey.has(npcMatchKey(base))) {
        recordCandidate('K5', plain);
      }
      stack.push({ ind, lineIdx: i, header: plain });
      continue;
    }

    // K4 : Mention inline en gras (si au moins 2 frères inline correspondent à des persos connus)
    const inlineMatch = raw.match(/^\*\*([A-ZÀ-Ý][^*:]{1,40}?)\s*:\*\*\s*(.+)$/);
    if (inlineMatch && parent) {
      const siblings = inlineChildrenByParent.get(parent.lineIdx) ?? [];
      const knownSibs = siblings.filter((s) => s.known).length;
      const base = extractBaseName(inlineMatch[1]);
      if (knownSibs >= 2 && isValidCandidateName(base)) {
        recordCandidate('K4', base);
      }
      stack.push({ ind, lineIdx: i, header: plain });
      continue;
    }

    // K2 : Membre sous groupe (Astares factions / paliers de ligue / Compétiteurs)
    if (!inDieux && ind >= 16 && parent && GROUP_PARENT_RX.test(parent.header)) {
      const base = extractBaseName(plain);
      if (isValidCandidateName(base) && !/^(Liste|Anciennes|Personnalité|Infos|Compétences|Ce qu)/i.test(base)) {
        recordCandidate('K2', base);
        stack.push({ ind, lineIdx: i, header: plain });
        continue;
      }
    }

    // K1 : Fiche avec champs caractéristiques dans ses descendants (<= 60 lignes)
    if (!inDieux && ind >= 8) {
      const base = extractBaseName(plain);
      if (isValidCandidateName(base)) {
        let hasField = false;
        for (let j = i + 1; j < Math.min(lines.length, i + 60); j++) {
          const cm = lines[j].match(/^( *)- /);
          if (!cm) continue;
          if (cm[1].length <= ind) break;
          if (FIELD_LINE_RX.test(lines[j])) {
            hasField = true;
            break;
          }
        }
        if (hasField && !NON_NAME_WORDS_RX.test(base.split(/\s+/)[0])) {
          recordCandidate('K1', base);
        }
      }
    }

    stack.push({ ind, lineIdx: i, header: plain });
  }

  // Faux positifs dans le parse actuel
  const parseFalsePositives = parsedNpcs.filter((n) => FALSE_POSITIVE_NAME_RX.test(n.name));

  // Doublons d'alias intra-parse (nom simple == prénom d'un autre PNJ en Leukos/Pegnory/Astares/Polignac)
  const familyFullNames = parsedNpcs.filter((n) => FAMILY_SUFFIX_RX.test(n.name));
  const intraParseDuplicates: string[] = [];
  for (const n of parsedNpcs) {
    if (/\s/.test(n.name.trim())) continue;
    const nk = npcMatchKey(n.name);
    const full = familyFullNames.find((f) => npcMatchKey(f.name.split(/\s+/)[0]) === nk);
    if (full && full.slug !== n.slug) {
      intraParseDuplicates.push(`« ${n.name} » (${n.slug}) ↔ « ${full.name} » (${full.slug})`);
    }
  }

  // Union dédupliquée PNJ MJ (parse ∪ VALIDATED_NEW_NPCS)
  const unionMap = new Map<string, { name: string; category: string; source: string; hasPortrait: boolean }>();
  const aliasToKey = new Map<string, string>();
  for (const n of parsedNpcs) {
    const k = npcMatchKey(n.name);
    const hasPortrait = Boolean(
      resolvePortraitForName(n.name, portraitMap, { includeGmAliases: false }),
    );
    unionMap.set(k, { name: n.name, category: n.category, source: 'parse', hasPortrait });
    aliasToKey.set(k, k);
    for (const a of n.aliases ?? []) {
      const ak = npcMatchKey(a);
      if (ak) aliasToKey.set(ak, k);
    }
  }
  for (const d of VALIDATED_NEW_NPCS) {
    const dk = npcMatchKey(d.name);
    const existingKey =
      aliasToKey.get(dk) ??
      (d.aliases ?? []).map((a) => aliasToKey.get(npcMatchKey(a))).find(Boolean);
    if (existingKey && unionMap.has(existingKey)) continue;
    const hasPortrait = Boolean(
      resolvePortraitForName(d.name, portraitMap, { includeGmAliases: false }),
    );
    unionMap.set(dk, { name: d.name, category: d.category, source: 'sync', hasPortrait });
    aliasToKey.set(dk, dk);
    for (const a of d.aliases ?? []) {
      const ak = npcMatchKey(a);
      if (ak) aliasToKey.set(ak, dk);
    }
  }

  const unionList = [...unionMap.values()];
  const unionWithPortrait = unionList.filter((x) => x.hasPortrait).length;
  const unionWithoutPortrait = unionList.length - unionWithPortrait;

  if (baselineOutPath) {
    const abs = path.resolve(baselineOutPath);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, JSON.stringify(unionList, null, 2), 'utf8');
    console.log(`[BASELINE] ${unionList.length} PNJ MJ écrits dans ${abs}`);
  }

  const missing = records.filter((r) => r.status === 'MANQUANT');
  const toDecide = records.filter((r) => r.status === 'A_TRANCHER');

  console.log('\n=== AUDIT EXHAUSTIF DES PERSONNAGES (Personnages ...md) ===');
  console.log(`Source : ${mdPath}`);
  console.log(`Total lignes : ${lines.length}`);
  console.log('\n--- Totaux actuels ---');
  console.log(`  Élèves (parseStudents)         : ${students.length}`);
  console.log(`  Top 10 (parseTop10)            : ${top10.length}`);
  console.log(`  PNJ parse-markdown             : ${parsedNpcs.length}`);
  console.log(`  PNJ VALIDATED_NEW_NPCS (sync)  : ${VALIDATED_NEW_NPCS.length}`);
  console.log(`  Union PNJ MJ dédupliquée       : ${unionList.length} (${unionWithPortrait} avec portrait, ${unionWithoutPortrait} sans portrait)`);
  console.log(`  Total personnages MJ           : ${students.length + top10.length + unionList.length}`);

  console.log('\n--- Note infrastructure ---');
  console.log("  `sync:gm` n'insère que VALIDATED_NEW_NPCS ; les PNJ parse-markdown ne sont insérés que par `seed`.");

  console.log(`\n--- Personnages MANQUANTS (${missing.length}) ---`);
  const missingBySec = new Map<string, CandidateRecord[]>();
  for (const r of missing) {
    const arr = missingBySec.get(r.section) ?? [];
    arr.push(r);
    missingBySec.set(r.section, arr);
  }
  for (const [sec, list] of missingBySec) {
    console.log(`\n  [${sec}] (${list.length})`);
    for (const r of list) {
      const p = resolvePortraitForName(r.name, portraitMap, { includeGmAliases: false });
      console.log(`    - L${r.line} [${r.kind}] ${r.name} | portrait=${p ? 'OUI' : 'NON'} | ${r.reason}`);
    }
  }

  console.log(`\n--- Faux positifs détectés dans le parse actuel (${parseFalsePositives.length}) ---`);
  for (const fp of parseFalsePositives) {
    console.log(`  - ${fp.name} (slug=${fp.slug}, cat=${fp.category})`);
  }

  console.log(`\n--- Doublons d'alias intra-parse (${intraParseDuplicates.length}) ---`);
  for (const d of intraParseDuplicates) console.log(`  - ${d}`);

  console.log(`\n--- Homonymes sautés car élèves (${homonyms.length}) ---`);
  for (const h of homonyms) console.log(`  - ${h}`);

  console.log(`\n--- À trancher / non-personnages (${toDecide.length}) ---`);
  for (const t of toDecide) console.log(`  - L${t.line} [${t.section}] ${t.name}`);

  console.log('\nAudit terminé (lecture seule).');
}

main();
