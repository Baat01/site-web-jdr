import path from 'node:path';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import {
  buildTournamentsSeedData,
  findMarkdownPath,
  parseNpcs,
  parseOrganizations,
  parseRelations,
  parseStudents,
  parseTop10,
} from './parse-markdown';
import {
  buildPortraitMapFromLocalAndSheet,
  parseSheetEntries,
  resolvePortraitForName,
} from './portrait-utils';
import { buildNpcIndex, findNpcRow } from './npc-matching';

dotenv.config({ path: path.resolve('.env.local') });
dotenv.config({ path: path.resolve('.env') });

const isDryRun = process.argv.includes('--dry-run');

async function main() {
  const mdPath = findMarkdownPath();
  console.log(`Source Markdown : ${mdPath}`);

  const students = parseStudents(mdPath);
  const top10 = parseTop10(mdPath);
  const npcs = parseNpcs(mdPath, students, top10);
  const organizations = parseOrganizations(students, npcs, top10);
  const tournaments = buildTournamentsSeedData(students);
  let portraitMap = new Map<string, string>();
  let npcPortraitMap = new Map<string, string>();
  try {
    const sheetEntries = parseSheetEntries();
    portraitMap = buildPortraitMapFromLocalAndSheet(sheetEntries, { includeGmAliases: true });
    // Anti-spoiler strict : jamais d'alias GM/Top 10 sur les portraits PNJ (ex: Lya)
    npcPortraitMap = buildPortraitMapFromLocalAndSheet(sheetEntries, { includeGmAliases: false });
  } catch {
    console.warn('[WARN] Export HTML Google Sheet absent : seed sans auto-portraits.');
  }
  const getPortrait = (name: string) =>
    resolvePortraitForName(name, portraitMap, { includeGmAliases: true });
  const getSafeNpcPortrait = (name: string) => {
    const p = resolvePortraitForName(name, npcPortraitMap, { includeGmAliases: false });
    if (!p || p.startsWith('images/top10/')) return null;
    return p;
  };
  const { resolved: relations, unresolved: unresolvedRelations } = parseRelations(
    mdPath,
    students,
    npcs,
    top10,
  );

  console.log(`\n=== RÉSUMÉ PARSING COMPLET ===`);
  console.log(`Élèves parsés : ${students.length} (divinités publiques = NULL)`);
  console.log(`Puissances Top 10 : ${top10.length}`);
  console.log(`PNJ unifiés (cachés par défaut) : ${npcs.length}`);
  console.log(`Organisations (cachées par défaut) : ${organizations.length}`);
  console.log(
    `Membres d'organisations (gm_only) : ${organizations.reduce((sum, o) => sum + o.members.length, 0)}`,
  );
  console.log(
    `Tournois : ${tournaments.length} (Interclasse : ${tournaments.find((t) => t.slug === 'tournoi-interclasse')?.participants.length ?? 0} participants, ${tournaments.find((t) => t.slug === 'tournoi-interclasse')?.stages.length ?? 0} étapes)`,
  );
  console.log(`Relations gm_only résolues : ${relations.length}`);
  console.log(`Relations non rattachées : ${unresolvedRelations.length}`);

  if (unresolvedRelations.length > 0) {
    console.log('\n--- Relations non rattachées (informatif) ---');
    unresolvedRelations.forEach((u) => {
      console.log(`  [IGNORE] ${u.source_name} -> ${u.target_raw} (${u.relation_type})`);
    });
  }

  if (isDryRun) {
    console.log('\n=== ORGANISATIONS (échantillon) ===');
    organizations.slice(0, 6).forEach((o) => {
      console.log(`  - ${o.name} [${o.org_type}] (${o.members.length} membres)`);
    });
    console.log('\n=== TOURNOIS ===');
    tournaments.forEach((t) => {
      console.log(
        `  - ${t.title} [${t.status}] interactive=${t.is_interactive} stages=${t.stages.length} participants=${t.participants.length}`,
      );
    });
    console.log('\nMode --dry-run terminé : aucune écriture Supabase effectuée.');
    return;
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      'Erreur : SUPABASE_URL (ou VITE_SUPABASE_URL) et SUPABASE_SERVICE_ROLE_KEY sont requis.',
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Top 10
  const { data: existingTop10, error: fetchTop10Err } = await supabase
    .from('top10_powers')
    .select('rank, is_revealed, custom_image_url');
  if (fetchTop10Err) throw fetchTop10Err;
  const existingTop10Map = new Map((existingTop10 ?? []).map((r) => [r.rank as number, r]));

  const { error: upsertTop10Err } = await supabase.from('top10_powers').upsert(
    top10.map((p) => {
      const prev = existingTop10Map.get(p.rank);
      return {
        rank: p.rank,
        slug: p.slug,
        title: p.title,
        name: p.name,
        epithet: p.epithet,
        race: p.race,
        affiliation: p.affiliation,
        public_lore: p.public_lore,
        revealed_lore: p.revealed_lore,
        logo_path: p.logo_path,
        silhouette_path: p.silhouette_path,
        illustration_path: p.illustration_path,
        custom_image_url: prev?.custom_image_url ?? null,
        is_revealed: prev?.is_revealed ?? false,
      };
    }),
    { onConflict: 'rank' },
  );
  if (upsertTop10Err) throw upsertTop10Err;

  await supabase.from('top10_gm_secrets').upsert(
    top10.map((p) => ({
      power_rank: p.rank,
      true_name: p.gmSecrets.true_name,
      inspiration_ref: p.gmSecrets.inspiration_ref,
      secret_notes: p.gmSecrets.secret_notes,
    })),
    { onConflict: 'power_rank' },
  );
  console.log('[OK] Top 10 + secrets MJ importés.');

  // 2. Élèves (divinités publiques NULL, préserve confirmations/notes/avatars existants)
  const { data: existingStudents } = await supabase
    .from('students')
    .select('slug, avatar_url, player_notes, deity, deity_tier, deity_confirmed, race, race_confirmed');
  const existingStuMap = new Map((existingStudents ?? []).map((r) => [r.slug as string, r]));

  const { data: upsertedStudents, error: upsertStuErr } = await supabase
    .from('students')
    .upsert(
      students.map((s) => {
        const prev = existingStuMap.get(s.slug);
        return {
          slug: s.slug,
          name: s.name,
          rank: s.rank,
          initial_score: s.initial_score,
          school_class: s.school_class,
          race: prev?.race_confirmed || prev?.race ? prev.race : s.race,
          race_confirmed: prev?.race_confirmed ? true : s.race_confirmed,
          deity: prev?.deity ?? null,
          deity_tier: prev?.deity_tier ?? null,
          deity_confirmed: prev?.deity_confirmed ?? false,
          role_title: s.role_title,
          tags: s.tags,
          avatar_url: prev?.avatar_url ?? getPortrait(s.name),
          player_notes: prev?.player_notes ?? null,
        };
      }),
      { onConflict: 'slug' },
    )
    .select('id, slug, avatar_url');
  if (upsertStuErr) throw upsertStuErr;

  const studentIdBySlug = new Map((upsertedStudents ?? []).map((r) => [r.slug as string, r.id as string]));
  const studentAvatarBySlug = new Map(
    (upsertedStudents ?? []).map((r) => [r.slug as string, (r.avatar_url as string | null) ?? null]),
  );

  const gmStudentRows = students
    .map((s) => {
      const id = studentIdBySlug.get(s.slug);
      if (!id) return null;
      return {
        student_id: id,
        inspiration_ref: s.gmNotes.inspiration_ref,
        gm_deity: s.gmNotes.gm_deity,
        gm_deity_tier: s.gmNotes.gm_deity_tier,
        gm_race: s.gmNotes.gm_race,
        gm_rank: s.gmNotes.gm_rank ?? null,
        gm_stats: s.gmNotes.gm_stats,
        gm_backstory: s.gmNotes.gm_backstory,
        gm_personality: s.gmNotes.gm_personality,
        gm_abilities: s.gmNotes.gm_abilities,
        secret_notes: s.gmNotes.secret_notes,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);
  const { error: gmStuErr } = await supabase
    .from('student_gm_notes')
    .upsert(gmStudentRows, { onConflict: 'student_id' });
  if (gmStuErr) throw gmStuErr;
  console.log(`[OK] ${students.length} élèves + student_gm_notes importés.`);

  // 3. PNJ (non-destructif : ne jamais écraser les champs publics/visibilité existants)
  const { data: existingNpcs } = await supabase
    .from('npcs')
    .select('id, slug, name, category, role_title, affiliation, status, public_summary, player_notes, is_revealed, revealed_to_user_ids, avatar_url, race, race_confirmed, created_by');
  type ExistingNpc = {
    id: string;
    slug: string;
    name: string;
    category: string;
    role_title: string | null;
    affiliation: string | null;
    status: string;
    public_summary: string | null;
    player_notes: string | null;
    is_revealed: boolean;
    revealed_to_user_ids: string[] | null;
    avatar_url: string | null;
    race: string | null;
    race_confirmed: boolean;
    created_by: string | null;
  };
  const existingNpcList = (existingNpcs ?? []) as ExistingNpc[];
  const existingNpcIdx = buildNpcIndex(existingNpcList);
  const npcIdBySlug = new Map<string, string>();
  let seededNewNpcs = 0;

  for (const n of npcs) {
    const prev = findNpcRow(existingNpcIdx, { slug: n.slug, name: n.name, aliases: n.aliases });
    let npcId: string;

    if (prev) {
      npcId = prev.id;
      if (prev.created_by === null && !prev.avatar_url) {
        const p = getSafeNpcPortrait(n.name);
        if (p) {
          await supabase.from('npcs').update({ avatar_url: p }).eq('id', prev.id);
        }
      }
    } else {
      const { data: created, error: cErr } = await supabase
        .from('npcs')
        .insert({
          slug: n.slug,
          name: n.name,
          category: n.category,
          role_title: n.role_title,
          affiliation: n.affiliation,
          race: null,
          race_confirmed: false,
          status: n.status,
          avatar_url: getSafeNpcPortrait(n.name),
          public_summary: null,
          player_notes: null,
          is_revealed: false,
          revealed_to_user_ids: [],
          created_by: null,
        })
        .select('id')
        .single();
      if (cErr || !created) throw cErr ?? new Error(`Échec insertion PNJ ${n.name}`);
      npcId = created.id as string;
      seededNewNpcs++;
    }

    npcIdBySlug.set(n.slug, npcId);

    const { data: curGm } = await supabase
      .from('npc_gm_notes')
      .select('*')
      .eq('npc_id', npcId)
      .maybeSingle();

    if (!curGm) {
      await supabase.from('npc_gm_notes').insert({
        npc_id: npcId,
        gm_summary: n.gmNotes.gm_summary,
        gm_backstory: n.gmNotes.gm_backstory,
        gm_personality: n.gmNotes.gm_personality,
        gm_abilities: n.gmNotes.gm_abilities,
        gm_stats: n.gmNotes.gm_stats,
        gm_deity: n.gmNotes.gm_deity,
        gm_race: n.gmNotes.gm_race,
        inspiration_ref: n.gmNotes.inspiration_ref,
        secret_notes: n.gmNotes.secret_notes,
        source_section: n.gmNotes.source_section,
      });
    } else {
      const gmPatch: Record<string, unknown> = {};
      if (!curGm.gm_summary && n.gmNotes.gm_summary) gmPatch.gm_summary = n.gmNotes.gm_summary;
      if (!curGm.gm_backstory && n.gmNotes.gm_backstory) gmPatch.gm_backstory = n.gmNotes.gm_backstory;
      if (!curGm.gm_personality && n.gmNotes.gm_personality) gmPatch.gm_personality = n.gmNotes.gm_personality;
      if (!curGm.gm_abilities && n.gmNotes.gm_abilities) gmPatch.gm_abilities = n.gmNotes.gm_abilities;
      if (!curGm.gm_deity && n.gmNotes.gm_deity) gmPatch.gm_deity = n.gmNotes.gm_deity;
      if (!curGm.gm_race && n.gmNotes.gm_race) gmPatch.gm_race = n.gmNotes.gm_race;
      if (!curGm.inspiration_ref && n.gmNotes.inspiration_ref) gmPatch.inspiration_ref = n.gmNotes.inspiration_ref;
      if (!curGm.secret_notes && n.gmNotes.secret_notes) gmPatch.secret_notes = n.gmNotes.secret_notes;
      if (!curGm.source_section && n.gmNotes.source_section) gmPatch.source_section = n.gmNotes.source_section;
      if (Object.keys(gmPatch).length > 0) {
        await supabase.from('npc_gm_notes').update(gmPatch).eq('npc_id', npcId);
      }
    }
  }
  console.log(`[OK] ${npcs.length} PNJ traités (${seededNewNpcs} nouveaux cachés, existants préservés).`);

  // 4. Organisations & Membres
  const { data: existingOrgs } = await supabase
    .from('organizations')
    .select('slug, is_revealed, logo_url, player_notes, public_summary');
  const existingOrgMap = new Map((existingOrgs ?? []).map((r) => [r.slug as string, r]));

  const { data: upsertedOrgs, error: orgErr } = await supabase
    .from('organizations')
    .upsert(
      organizations.map((o) => {
        const prev = existingOrgMap.get(o.slug);
        return {
          slug: o.slug,
          name: o.name,
          org_type: o.org_type,
          logo_url: prev?.logo_url ?? null,
          public_summary: prev?.public_summary ?? o.public_summary,
          player_notes: prev?.player_notes ?? null,
          tags: o.tags,
          is_revealed: prev?.is_revealed ?? false,
        };
      }),
      { onConflict: 'slug' },
    )
    .select('id, slug');
  if (orgErr) throw orgErr;

  const orgIdBySlug = new Map((upsertedOrgs ?? []).map((r) => [r.slug as string, r.id as string]));

  const resolveEntityId = (type: 'student' | 'npc' | 'power', slug: string): string | null => {
    if (type === 'power') return slug;
    if (type === 'student') return studentIdBySlug.get(slug) ?? null;
    return npcIdBySlug.get(slug) ?? null;
  };

  await supabase.from('organization_gm_notes').upsert(
    organizations
      .map((o) => {
        const id = orgIdBySlug.get(o.slug);
        if (!id) return null;
        return {
          organization_id: id,
          gm_summary: o.gmNotes.gm_summary,
          secret_notes: o.gmNotes.secret_notes,
          source_section: o.gmNotes.source_section,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null),
    { onConflict: 'organization_id' },
  );

  const memberRows = organizations.flatMap((o) => {
    const orgId = orgIdBySlug.get(o.slug);
    if (!orgId) return [];
    return o.members
      .map((m) => {
        const entityId = resolveEntityId(m.entity_type, m.entity_slug);
        if (!entityId) return null;
        return {
          member_key: m.member_key,
          organization_id: orgId,
          entity_type: m.entity_type,
          entity_id: entityId,
          role_in_org: m.role_in_org,
          visibility: 'gm_only' as const,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);
  });

  if (memberRows.length > 0) {
    const { error: memErr } = await supabase
      .from('organization_members')
      .upsert(memberRows, { onConflict: 'member_key' });
    if (memErr) throw memErr;
  }
  console.log(`[OK] ${organizations.length} organisations + ${memberRows.length} membres gm_only importés.`);

  // 5. Relations (gm_only)
  const relationRows = relations
    .map((r) => {
      const sourceId = resolveEntityId(r.source_type as 'student' | 'npc' | 'power', r.source_slug);
      const targetId = resolveEntityId(r.target_type as 'student' | 'npc' | 'power', r.target_slug);
      if (!sourceId || !targetId) return null;
      return {
        relation_key: r.relation_key,
        source_type: r.source_type,
        source_id: sourceId,
        target_type: r.target_type,
        target_id: targetId,
        relation_type: r.relation_type,
        label: r.label,
        description: r.description,
        is_bidirectional: r.is_bidirectional,
        visibility: r.visibility,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  if (relationRows.length > 0) {
    const { error: relErr } = await supabase
      .from('entity_relations')
      .upsert(relationRows, { onConflict: 'relation_key' });
    if (relErr) throw relErr;
  }
  console.log(`[OK] ${relationRows.length} relations gm_only importées.`);

  // 6. Tournois (ne pas écraser l'avancement d'un tournoi déjà en cours)
  for (const t of tournaments) {
    const { data: existingT } = await supabase
      .from('tournaments')
      .select('id, current_stage_index, banner_url, is_visible_to_players')
      .eq('slug', t.slug)
      .maybeSingle();

    const { data: upsertedT, error: tErr } = await supabase
      .from('tournaments')
      .upsert(
        {
          slug: t.slug,
          title: t.title,
          subtitle: t.subtitle,
          status: t.status,
          description: t.description,
          challonge_url: t.challonge_url,
          official_note: t.official_note,
          is_interactive: t.is_interactive,
          is_visible_to_players:
            existingT?.is_visible_to_players ??
            (t.status === 'completed' || t.status === 'ongoing'),
          display_order: t.display_order,
          banner_url: existingT?.banner_url ?? null,
          current_stage_index: existingT?.current_stage_index ?? 0,
        },
        { onConflict: 'slug' },
      )
      .select('id')
      .single();
    if (tErr) throw tErr;

    const tournamentId = upsertedT.id as string;

    if (t.gm_secret_notes) {
      await supabase.from('tournament_gm_notes').upsert(
        { tournament_id: tournamentId, secret_notes: t.gm_secret_notes },
        { onConflict: 'tournament_id' },
      );
    }

    if (t.stages.length > 0) {
      const { data: existingStages } = await supabase
        .from('tournament_stages')
        .select('stage_order, is_visible_to_players, image_url')
        .eq('tournament_id', tournamentId);
      const stMap = new Map((existingStages ?? []).map((s) => [s.stage_order as number, s]));

      await supabase.from('tournament_stages').upsert(
        t.stages.map((st) => {
          const prev = stMap.get(st.stage_order);
          return {
            tournament_id: tournamentId,
            stage_order: st.stage_order,
            slug: st.slug,
            title: st.title,
            stage_type: st.stage_type,
            description: st.description,
            rules_markdown: st.rules_markdown,
            image_url: prev?.image_url ?? null,
            target_eliminations: st.target_eliminations,
            target_repicks: st.target_repicks,
            is_visible_to_players: prev?.is_visible_to_players ?? st.is_visible_to_players,
          };
        }),
        { onConflict: 'tournament_id,stage_order' },
      );
    }

    // Participants : seed uniquement si la table est encore vide pour ce tournoi (préserve les éliminations)
    const participantIdBySeed = new Map<number, string>();
    if (t.participants.length > 0) {
      const { data: existingParts } = await supabase
        .from('tournament_participants')
        .select('id, seed')
        .eq('tournament_id', tournamentId);

      if ((existingParts?.length ?? 0) === 0) {
        const { data: insertedParts, error: pErr } = await supabase
          .from('tournament_participants')
          .insert(
            t.participants.map((p) => ({
              tournament_id: tournamentId,
              student_id: p.student_slug ? studentIdBySlug.get(p.student_slug) ?? null : null,
              display_name: p.display_name,
              school_class: p.school_class,
              rank: p.rank,
              seed: p.seed ?? null,
              avatar_url: p.no_portrait
                ? null
                : (p.student_slug ? studentAvatarBySlug.get(p.student_slug) ?? null : null) ??
                  getPortrait(p.display_name),
              entered_at_stage_order: 0,
              is_lcq_wildcard: false,
              smash_info: null,
            })),
          )
          .select('id, seed');
        if (pErr) throw pErr;
        for (const row of insertedParts ?? []) {
          if (typeof row.seed === 'number') participantIdBySeed.set(row.seed, row.id as string);
        }
      } else {
        for (const row of existingParts ?? []) {
          if (typeof row.seed === 'number') participantIdBySeed.set(row.seed, row.id as string);
        }
      }
    }

    if (t.smashLoadouts && t.smashLoadouts.length > 0) {
      const { data: tpRows } = await supabase
        .from('tournament_participants')
        .select('id, display_name')
        .eq('tournament_id', tournamentId);
      const pidByName = new Map<string, string>();
      for (const r of (tpRows ?? []) as { id: string; display_name: string }[]) {
        pidByName.set(r.display_name.toLowerCase(), r.id);
      }

      for (const sl of t.smashLoadouts) {
        const pid = pidByName.get(sl.character_name.toLowerCase()) ?? null;
        const sid = sl.student_slug ? studentIdBySlug.get(sl.student_slug) ?? null : null;
        const { data: existingSl } = await supabase
          .from('tournament_smash_loadouts')
          .select('id, participant_id, student_id')
          .eq('tournament_id', tournamentId)
          .eq('character_name', sl.character_name)
          .maybeSingle();

        if (!existingSl) {
          await supabase.from('tournament_smash_loadouts').insert({
            tournament_id: tournamentId,
            participant_id: pid,
            student_id: sid,
            character_name: sl.character_name,
            main_characters: sl.main_characters,
            side_characters: sl.side_characters,
          });
        } else if ((!existingSl.participant_id && pid) || (!existingSl.student_id && sid)) {
          await supabase
            .from('tournament_smash_loadouts')
            .update({
              participant_id: existingSl.participant_id ?? pid,
              student_id: existingSl.student_id ?? sid,
            })
            .eq('id', existingSl.id);
        }
      }
    }

    if (t.draftSlots.length > 0) {
      const { count } = await supabase
        .from('tournament_draft_picks')
        .select('id', { count: 'exact', head: true })
        .eq('tournament_id', tournamentId);

      if ((count ?? 0) === 0) {
        await supabase.from('tournament_draft_picks').insert(
          t.draftSlots.map((sl) => ({
            tournament_id: tournamentId,
            slot_number: sl.slot_number,
            slot_name: sl.slot_name,
            slot_color: sl.slot_color,
            pick_order: sl.pick_order,
            seed_positions: sl.seed_positions,
          })),
        );
      }
    }

    if (t.matches && t.matches.length > 0) {
      const { count } = await supabase
        .from('tournament_matches')
        .select('id', { count: 'exact', head: true })
        .eq('tournament_id', tournamentId);

      if ((count ?? 0) === 0) {
        const matchRows = t.matches.map((m) => ({
          tournament_id: tournamentId,
          round_number: m.round_number,
          match_number: m.match_number,
          round_label: m.round_label,
          participant_a_id:
            m.participant_a_seed !== null
              ? participantIdBySeed.get(m.participant_a_seed) ?? null
              : null,
          participant_b_id:
            m.participant_b_seed !== null
              ? participantIdBySeed.get(m.participant_b_seed) ?? null
              : null,
          winner_id:
            m.winner_seed !== null ? participantIdBySeed.get(m.winner_seed) ?? null : null,
          score_a: m.score_a,
          score_b: m.score_b,
          status: m.status,
          forfeit_side: m.forfeit_side,
          match_note: m.match_note,
        }));
        const { error: mErr } = await supabase.from('tournament_matches').insert(matchRows);
        if (mErr) throw mErr;
      }
    } else if (t.is_interactive) {
      const { count } = await supabase
        .from('tournament_matches')
        .select('id', { count: 'exact', head: true })
        .eq('tournament_id', tournamentId);

      if ((count ?? 0) === 0) {
        const matchRows: { tournament_id: string; round_number: number; match_number: number }[] = [];
        for (let m = 1; m <= 8; m++) matchRows.push({ tournament_id: tournamentId, round_number: 1, match_number: m });
        for (let m = 1; m <= 4; m++) matchRows.push({ tournament_id: tournamentId, round_number: 2, match_number: m });
        for (let m = 1; m <= 2; m++) matchRows.push({ tournament_id: tournamentId, round_number: 3, match_number: m });
        matchRows.push({ tournament_id: tournamentId, round_number: 4, match_number: 1 });
        await supabase.from('tournament_matches').insert(matchRows);
      }
    }
  }
  console.log(`[OK] ${tournaments.length} tournois initialisés.`);
}

main().catch((err) => {
  console.error('Échec du seed Supabase :', err);
  process.exit(1);
});
