-- ============================================================================
-- MIGRATION v9 — Ordre exact des seeds et du placement Top 16 (Tournoi Interclasse)
-- Script 100 % idempotent : aligne Challonge (1v16, 8v9, 4v13, 5v12, 2v15,
-- 7v10, 3v14, 6v11) et les 4 capitaines (Baptiste, Kylian, Elliot, Paul).
-- Préserve assigned_user_id ainsi que toutes les données joueurs/tournois.
-- ============================================================================

-- 1. Mettre à jour la fonction RPC submit_tournament_draft_pick avec le nouvel ordre des seeds
CREATE OR REPLACE FUNCTION public.submit_tournament_draft_pick(
  p_tournament_id UUID,
  p_participant_id UUID,
  p_slot_number INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID;
  v_is_admin BOOLEAN;
  v_total_picked INTEGER;
  v_expected_order INTEGER;
  v_slot RECORD;
  v_participant RECORD;
  v_next_seed INTEGER;
  v_match_num INTEGER;
  v_is_side_a BOOLEAN;
  v_seed_pairs INTEGER[] := ARRAY[1, 16, 8, 9, 4, 13, 5, 12, 2, 15, 7, 10, 3, 14, 6, 11];
  v_pair_idx INTEGER;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  v_is_admin := public.is_admin();

  SELECT * INTO v_participant
  FROM public.tournament_participants
  WHERE id = p_participant_id AND tournament_id = p_tournament_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Participant introuvable dans ce tournoi.';
  END IF;

  IF v_participant.eliminated_at_stage_order IS NOT NULL AND v_participant.repeched_at_stage_order IS NULL THEN
    RAISE EXCEPTION 'Ce participant est éliminé et ne fait pas partie du Top 16.';
  END IF;

  IF v_participant.drafted_by_slot IS NOT NULL THEN
    RAISE EXCEPTION 'Ce participant a déjà été choisi.';
  END IF;

  SELECT COUNT(*) INTO v_total_picked
  FROM public.tournament_participants
  WHERE tournament_id = p_tournament_id
    AND drafted_by_slot IS NOT NULL;

  IF v_is_admin AND p_slot_number IS NOT NULL THEN
    SELECT * INTO v_slot
    FROM public.tournament_draft_picks
    WHERE tournament_id = p_tournament_id AND slot_number = p_slot_number;
  ELSE
    v_expected_order := (v_total_picked % 4) + 1;
    SELECT * INTO v_slot
    FROM public.tournament_draft_picks
    WHERE tournament_id = p_tournament_id AND pick_order = v_expected_order
    LIMIT 1;
  END IF;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Slot de draft introuvable.';
  END IF;

  IF NOT v_is_admin AND v_slot.assigned_user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Ce n''est pas encore votre tour de draft.';
  END IF;

  SELECT s INTO v_next_seed
  FROM unnest(v_slot.seed_positions) AS s
  WHERE NOT EXISTS (
    SELECT 1 FROM public.tournament_participants tp
    WHERE tp.tournament_id = p_tournament_id AND tp.seed = s
  )
  LIMIT 1;

  IF v_next_seed IS NULL THEN
    SELECT gs INTO v_next_seed
    FROM generate_series(1, 16) AS gs
    WHERE NOT EXISTS (
      SELECT 1 FROM public.tournament_participants tp
      WHERE tp.tournament_id = p_tournament_id AND tp.seed = gs
    )
    LIMIT 1;
  END IF;

  UPDATE public.tournament_participants
  SET drafted_by_slot = v_slot.slot_number, seed = v_next_seed
  WHERE id = p_participant_id;

  SELECT idx INTO v_pair_idx
  FROM generate_subscripts(v_seed_pairs, 1) AS idx
  WHERE v_seed_pairs[idx] = v_next_seed
  LIMIT 1;

  IF v_pair_idx IS NOT NULL THEN
    v_match_num := ((v_pair_idx - 1) / 2) + 1;
    v_is_side_a := ((v_pair_idx - 1) % 2) = 0;

    IF v_is_side_a THEN
      UPDATE public.tournament_matches
      SET participant_a_id = p_participant_id, winner_id = NULL
      WHERE tournament_id = p_tournament_id AND round_number = 1 AND match_number = v_match_num;
    ELSE
      UPDATE public.tournament_matches
      SET participant_b_id = p_participant_id, winner_id = NULL
      WHERE tournament_id = p_tournament_id AND round_number = 1 AND match_number = v_match_num;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'slot_number', v_slot.slot_number,
    'seed', v_next_seed,
    'match_number', v_match_num
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_tournament_draft_pick(UUID, UUID, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_tournament_draft_pick(UUID, UUID, INTEGER) TO authenticated;

-- 2. Aligner les 4 capitaines et ré-aligner les matchs Round 1 déjà seedés du Tournoi Interclasse
DO $$
DECLARE
  v_tid UUID;
  v_seed_pairs INTEGER[] := ARRAY[1, 16, 8, 9, 4, 13, 5, 12, 2, 15, 7, 10, 3, 14, 6, 11];
  v_match_num INTEGER;
  v_seed_a INTEGER;
  v_seed_b INTEGER;
  v_pa UUID;
  v_pb UUID;
BEGIN
  SELECT id INTO v_tid
  FROM public.tournaments
  WHERE slug = 'tournoi-interclasse'
  LIMIT 1;

  IF v_tid IS NULL THEN
    RAISE NOTICE 'Tournoi Interclasse introuvable (slug = tournoi-interclasse), aucune ligne modifiée.';
    RETURN;
  END IF;

  -- Upsert des 4 capitaines (en préservant assigned_user_id s'il existe déjà)
  INSERT INTO public.tournament_draft_picks (tournament_id, slot_number, slot_name, slot_color, pick_order, seed_positions)
  VALUES
    (v_tid, 1, 'Baptiste (MJ)',    '#fbbf24', 1, ARRAY[1, 7, 12, 14]),
    (v_tid, 2, 'Kylian (Illisio)', '#a78bfa', 2, ARRAY[2, 5, 11, 16]),
    (v_tid, 3, 'Elliot (Kayn)',    '#00d2ff', 3, ARRAY[3, 8, 10, 13]),
    (v_tid, 4, 'Paul (Lios)',      '#34d399', 4, ARRAY[4, 6, 9, 15])
  ON CONFLICT (tournament_id, slot_number) DO UPDATE
  SET
    slot_name = EXCLUDED.slot_name,
    slot_color = EXCLUDED.slot_color,
    pick_order = EXCLUDED.pick_order,
    seed_positions = EXCLUDED.seed_positions,
    updated_at = NOW();

  -- Mettre à jour les règles descriptives de l'étape Draft Top 16 si elle existe
  UPDATE public.tournament_stages
  SET rules_markdown = E'- **Format :** Arbre Top 16 à élimination directe (**Single Elimination**).\n- **Tous les matchs en Bo3**, **Grande Finale en Bo5**.\n- **Draft :** 4 capitaines (4 picks chacun), placement automatique selon l’ordre exact des seeds (`1v16, 8v9, 4v13, 5v12, 2v15, 7v10, 3v14, 6v11`).'
  WHERE tournament_id = v_tid
    AND slug = 'draft-top-16';

  -- Ré-aligner les slots Round 1 des matchs selon le nouvel ordre v_seed_pairs
  -- pour les participants qui ont déjà un seed entre 1 et 16 (sans toucher aux tours suivants)
  IF EXISTS (
    SELECT 1 FROM public.tournament_participants
    WHERE tournament_id = v_tid AND seed BETWEEN 1 AND 16
  ) THEN
    FOR v_match_num IN 1..8 LOOP
      v_seed_a := v_seed_pairs[(v_match_num - 1) * 2 + 1];
      v_seed_b := v_seed_pairs[(v_match_num - 1) * 2 + 2];

      SELECT id INTO v_pa
      FROM public.tournament_participants
      WHERE tournament_id = v_tid AND seed = v_seed_a
      LIMIT 1;

      SELECT id INTO v_pb
      FROM public.tournament_participants
      WHERE tournament_id = v_tid AND seed = v_seed_b
      LIMIT 1;

      UPDATE public.tournament_matches
      SET
        participant_a_id = v_pa,
        participant_b_id = v_pb,
        winner_id = CASE
          WHEN winner_id IN (v_pa, v_pb) THEN winner_id
          ELSE NULL
        END
      WHERE tournament_id = v_tid
        AND round_number = 1
        AND match_number = v_match_num;
    END LOOP;
  END IF;

  RAISE NOTICE 'Migration v9 appliquée avec succès sur tournoi-interclasse (%).', v_tid;
END;
$$;
