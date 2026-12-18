import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { findMarkdownPath, parseNpcs, parseStudents, parseTop10 } from './parse-markdown';
import {
  buildPortraitMapFromLocalAndSheet,
  normalizeCharacterName,
  parseSheetEntries,
  resolvePortraitForName,
} from './portrait-utils';

dotenv.config({ path: path.resolve('.env.local') });
dotenv.config({ path: path.resolve('.env') });

const TARGETS = [
  { challongeId: 'mdjo59e1', slug: 'tournoi-classe-a', title: 'Tournoi de la Classe A' },
  { challongeId: 'vtd7w58u', slug: 'tournoi-classe-a-vs-k', title: 'Tournoi Classe A vs Classe K' },
  { challongeId: 'rdrekoi7', slug: 'tournoi-interclasse', title: 'Tournoi Interclasse' },
  { challongeId: '3rd6awrr', slug: 'tournoi-intercontinental', title: 'Tournoi Intercontinental' },
];

const LOCAL_DIR = path.resolve('data-import/challonge');
const OUT_FILE = path.resolve('scripts/data/challonge-brackets.json');
const shouldPush = process.argv.includes('--push');

export interface ImportedChallongeParticipant {
  challongeId: number;
  name: string;
  seed: number | null;
  student_slug: string | null;
  npc_slug: string | null;
  avatar_url: string | null;
}

export interface ImportedChallongeMatch {
  round_number: number;
  match_number: number;
  round_label: string | null;
  player1_name: string | null;
  player2_name: string | null;
  winner_name: string | null;
  score_a: number | null;
  score_b: number | null;
  status: 'pending' | 'completed' | 'forfeit' | 'double_forfeit';
  forfeit_side: 'a' | 'b' | 'both' | null;
  match_note: string | null;
}

export interface ImportedChallongeBracket {
  challongeId: string;
  slug: string;
  title: string;
  participants: ImportedChallongeParticipant[];
  matches: ImportedChallongeMatch[];
}

function extractInitialStoreState(html: string): Record<string, unknown> | null {
  const m = html.match(/window\._initialStoreState\s*=\s*(\{[\s\S]*?\});\s*(?:<\/script>|window\.)/);
  if (!m) return null;
  try {
    return JSON.parse(m[1]) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function parseChallongeStore(
  raw: Record<string, unknown>,
  target: (typeof TARGETS)[number],
  studentByNorm: Map<string, { slug: string; name: string }>,
  npcByNorm: Map<string, { slug: string; name: string }>,
  portraitMap: Map<string, string>,
): ImportedChallongeBracket | null {
  const store = (raw.TournamentStore ?? raw) as Record<string, unknown>;
  const rawMatchesByRound = store.matches_by_round as Record<string, unknown[]> | undefined;
  const rawParticipants = (store.participants ?? []) as Record<string, unknown>[];

  if (!rawMatchesByRound && !Array.isArray(store.matches)) return null;

  const participantById = new Map<number, ImportedChallongeParticipant>();
  const participants: ImportedChallongeParticipant[] = [];

  const registerParticipant = (id: number, name: string, seed: number | null) => {
    if (participantById.has(id)) return;
    const norm = normalizeCharacterName(name);
    const stu = studentByNorm.get(norm);
    const npc = !stu ? npcByNorm.get(norm) : undefined;
    const entry: ImportedChallongeParticipant = {
      challongeId: id,
      name,
      seed,
      student_slug: stu?.slug ?? null,
      npc_slug: npc?.slug ?? null,
      avatar_url: resolvePortraitForName(stu?.name ?? npc?.name ?? name, portraitMap),
    };
    participantById.set(id, entry);
    participants.push(entry);
  };

  for (const rp of rawParticipants) {
    const p = (rp.participant ?? rp) as Record<string, unknown>;
    const id = Number(p.id);
    const name = String(p.display_name || p.name || '').trim();
    const seed = p.seed !== undefined && p.seed !== null ? Number(p.seed) : null;
    if (id && name) registerParticipant(id, name, seed);
  }

  const matches: ImportedChallongeMatch[] = [];
  if (rawMatchesByRound) {
    const roundKeys = Object.keys(rawMatchesByRound)
      .map(Number)
      .filter((n) => n > 0)
      .sort((a, b) => a - b);

    for (const rk of roundKeys) {
      const roundList = (rawMatchesByRound[String(rk)] ?? []) as Record<string, unknown>[];
      roundList.forEach((rm, idx) => {
        const m = (rm.match ?? rm) as Record<string, unknown>;
        const p1 = (m.player1 as Record<string, unknown> | undefined);
        const p2 = (m.player2 as Record<string, unknown> | undefined);
        const p1Id = Number(m.player1_id ?? p1?.id ?? 0);
        const p2Id = Number(m.player2_id ?? p2?.id ?? 0);
        const wId = Number(m.winner_id ?? 0);

        if (p1Id && p1?.display_name) {
          registerParticipant(p1Id, String(p1.display_name), p1.seed ? Number(p1.seed) : null);
        }
        if (p2Id && p2?.display_name) {
          registerParticipant(p2Id, String(p2.display_name), p2.seed ? Number(p2.seed) : null);
        }

        const scores = String(m.scores_csv || '')
          .split(',')[0]
          ?.split('-')
          .map((x) => (x.trim() !== '' && !Number.isNaN(Number(x)) ? Number(x) : null));

        const p1Name = p1Id ? participantById.get(p1Id)?.name ?? null : null;
        const p2Name = p2Id ? participantById.get(p2Id)?.name ?? null : null;
        const wName = wId ? participantById.get(wId)?.name ?? null : null;

        matches.push({
          round_number: rk,
          match_number: idx + 1,
          round_label: null,
          player1_name: p1Name,
          player2_name: p2Name,
          winner_name: wName,
          score_a: scores?.[0] ?? null,
          score_b: scores?.[1] ?? null,
          status: wName ? 'completed' : 'pending',
          forfeit_side: null,
          match_note: null,
        });
      });
    }
  }

  return {
    challongeId: target.challongeId,
    slug: target.slug,
    title: target.title,
    participants,
    matches,
  };
}

async function main() {
  const mdPath = findMarkdownPath();
  const students = parseStudents(mdPath);
  const top10 = parseTop10(mdPath);
  const npcs = parseNpcs(mdPath, students, top10);
  const sheetEntries = parseSheetEntries();
  const portraitMap = buildPortraitMapFromLocalAndSheet(sheetEntries, { includeGmAliases: false });

  const studentByNorm = new Map(students.map((s) => [normalizeCharacterName(s.name), { slug: s.slug, name: s.name }]));
  const npcByNorm = new Map(npcs.map((n) => [normalizeCharacterName(n.name), { slug: n.slug, name: n.name }]));

  const imported: ImportedChallongeBracket[] = [];
  const blockedIds: string[] = [];

  for (const target of TARGETS) {
    const localHtml = path.join(LOCAL_DIR, `${target.challongeId}.html`);
    const localJson = path.join(LOCAL_DIR, `${target.challongeId}.json`);
    let parsedRaw: Record<string, unknown> | null = null;
    let sourceLabel = '';

    if (fs.existsSync(localJson)) {
      parsedRaw = JSON.parse(fs.readFileSync(localJson, 'utf8')) as Record<string, unknown>;
      sourceLabel = localJson;
    } else if (fs.existsSync(localHtml)) {
      const html = fs.readFileSync(localHtml, 'utf8');
      parsedRaw = extractInitialStoreState(html);
      sourceLabel = localHtml;
    } else {
      try {
        const res = await fetch(`https://challonge.com/${target.challongeId}`, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          },
        });
        const text = await res.text();
        if (
          res.status === 403 ||
          /cf-browser-verification|Just a moment|challenge-platform|turnstile/i.test(text)
        ) {
          blockedIds.push(target.challongeId);
          console.warn(
            `[BLOQUÉ CLOUDFLARE] ${target.title} (${target.challongeId}) : HTTP ${res.status}.`,
          );
          continue;
        }
        parsedRaw = extractInitialStoreState(text);
        sourceLabel = `https://challonge.com/${target.challongeId}`;
      } catch (err) {
        blockedIds.push(target.challongeId);
        console.warn(
          `[ERREUR RÉSEAU] ${target.title} (${target.challongeId}) :`,
          err instanceof Error ? err.message : err,
        );
        continue;
      }
    }

    if (!parsedRaw) {
      console.warn(`[INCOMPATIBLE] Impossible d'extraire _initialStoreState depuis ${sourceLabel}`);
      continue;
    }

    const bracket = parseChallongeStore(parsedRaw, target, studentByNorm, npcByNorm, portraitMap);
    if (!bracket) {
      console.warn(`[VIDE] Aucun match trouvé pour ${target.challongeId}`);
      continue;
    }

    imported.push(bracket);
    console.log(
      `[OK] ${target.title} (${target.challongeId}) : ${bracket.participants.length} participants, ${bracket.matches.length} matchs.`,
    );
  }

  if (blockedIds.length > 0) {
    console.log('\n=== CHALLONGE PROTÉGÉ PAR CLOUDFLARE ===');
    console.log(
      `Les brackets suivants bloquent l'accès automatique (403 Cloudflare) : ${blockedIds.join(', ')}`,
    );
    console.log('Pour les importer manuellement en 1 minute :');
    console.log(`  1. Ouvrez chaque lien dans votre navigateur :`);
    for (const id of blockedIds) {
      console.log(`     - https://challonge.com/${id}`);
    }
    console.log(`  2. Faites Ctrl+S -> "Page Web, HTML uniquement" dans :`);
    console.log(`     ${LOCAL_DIR}\\<id>.html`);
    console.log('  3. Relancez ensuite : npm.cmd run import:challonge');
    console.log('     (Aucune iframe Challonge ne sera utilisée : les arbres restent 100% natifs ORV.)');
  }

  if (imported.length > 0) {
    fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
    fs.writeFileSync(OUT_FILE, JSON.stringify(imported, null, 2), 'utf8');
    console.log(`\n[OK] Export enregistré dans ${OUT_FILE}`);
  }

  if (shouldPush && imported.length > 0) {
    const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
      console.error('SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY requis pour --push.');
      process.exit(1);
    }
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: stuRows } = await supabase.from('students').select('id, slug');
    const stuIdBySlug = new Map((stuRows ?? []).map((s) => [s.slug as string, s.id as string]));
    const { data: npcRows } = await supabase.from('npcs').select('id, slug');
    const npcIdBySlug = new Map((npcRows ?? []).map((n) => [n.slug as string, n.id as string]));

    for (const br of imported) {
      const { data: tRow } = await supabase
        .from('tournaments')
        .select('id')
        .eq('slug', br.slug)
        .maybeSingle();
      if (!tRow) continue;
      const tid = tRow.id as string;

      await supabase.from('tournament_matches').delete().eq('tournament_id', tid);
      await supabase.from('tournament_participants').delete().eq('tournament_id', tid);

      const { data: insertedParts } = await supabase
        .from('tournament_participants')
        .insert(
          br.participants.map((p) => ({
            tournament_id: tid,
            student_id: p.student_slug ? stuIdBySlug.get(p.student_slug) ?? null : null,
            npc_id: p.npc_slug ? npcIdBySlug.get(p.npc_slug) ?? null : null,
            display_name: p.name,
            seed: p.seed,
            avatar_url: p.avatar_url,
          })),
        )
        .select('id, display_name');

      const pIdByName = new Map(
        (insertedParts ?? []).map((r) => [r.display_name as string, r.id as string]),
      );

      if (br.matches.length > 0) {
        await supabase.from('tournament_matches').insert(
          br.matches.map((m) => ({
            tournament_id: tid,
            round_number: m.round_number,
            match_number: m.match_number,
            round_label: m.round_label,
            participant_a_id: m.player1_name ? pIdByName.get(m.player1_name) ?? null : null,
            participant_b_id: m.player2_name ? pIdByName.get(m.player2_name) ?? null : null,
            winner_id: m.winner_name ? pIdByName.get(m.winner_name) ?? null : null,
            score_a: m.score_a,
            score_b: m.score_b,
            status: m.status,
            forfeit_side: m.forfeit_side,
            match_note: m.match_note,
          })),
        );
      }
      console.log(`[PUSH OK] ${br.title} synchronisé dans Supabase.`);
    }
  }
}

main().catch((err) => {
  console.error('Échec import-challonge :', err);
  process.exit(1);
});
