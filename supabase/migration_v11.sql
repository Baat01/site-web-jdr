-- ============================================================================
-- MIGRATION v11 — Tournoi A vs K corrigé, LCQ Kirby Air Riders ouvert à tous
-- & Fiches Smash protégées RLS (visibles uniquement après les 16 picks de draft)
-- Script 100 % idempotent : aucune donnée joueur écrasée.
-- ============================================================================

-- 1. Colonnes LCQ wildcard sur public.tournament_participants
ALTER TABLE public.tournament_participants
  ADD COLUMN IF NOT EXISTS entered_at_stage_order INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.tournament_participants
  ADD COLUMN IF NOT EXISTS is_lcq_wildcard BOOLEAN NOT NULL DEFAULT false;

-- Retirer toute ancienne donnée publique smash_info (anti-spoiler avant la draft)
UPDATE public.tournament_participants
SET smash_info = NULL
WHERE smash_info IS NOT NULL;

-- 2. Correction officielle de la fin du Tournoi Classe A vs Classe K
--    (QF #1 double élimination Goro/Admond, DF #1 Yataro 1–0 Reinhold,
--     DF #2 Kayn Bye, Finale Kayn 1–0 Yataro avec interruption du chat ;
--     Rael Leukos strictement isolé sans lien ni portrait)
DO $$
DECLARE
  v_tid UUID;
  v_p_goro UUID;
  v_p_admond UUID;
  v_p_yataro UUID;
  v_p_reinhold UUID;
  v_p_kayn UUID;
  v_p_rael UUID;
BEGIN
  SELECT id INTO v_tid
  FROM public.tournaments
  WHERE slug = 'tournoi-classe-a-vs-k'
  LIMIT 1;

  IF v_tid IS NULL THEN
    RAISE NOTICE 'Tournoi A vs K introuvable (slug = tournoi-classe-a-vs-k), correction ignorée.';
  ELSE
    SELECT id INTO v_p_goro FROM public.tournament_participants WHERE tournament_id = v_tid AND seed = 1 LIMIT 1;
    SELECT id INTO v_p_admond FROM public.tournament_participants WHERE tournament_id = v_tid AND seed = 8 LIMIT 1;
    SELECT id INTO v_p_yataro FROM public.tournament_participants WHERE tournament_id = v_tid AND seed = 3 LIMIT 1;
    SELECT id INTO v_p_reinhold FROM public.tournament_participants WHERE tournament_id = v_tid AND seed = 13 LIMIT 1;
    SELECT id INTO v_p_kayn FROM public.tournament_participants WHERE tournament_id = v_tid AND seed = 10 LIMIT 1;
    SELECT id INTO v_p_rael FROM public.tournament_participants WHERE tournament_id = v_tid AND seed = 5 LIMIT 1;

    -- Anti-spoiler strict sur Rael Leukos
    IF v_p_rael IS NOT NULL THEN
      UPDATE public.tournament_participants
      SET student_id = NULL, npc_id = NULL, avatar_url = NULL
      WHERE id = v_p_rael;
    END IF;

    -- Note officielle publique du tournoi (inclut la mention du chat)
    UPDATE public.tournaments
    SET official_note = 'Quart de finale #1 : double élimination entre Goro et Admond Traphine. L’arbre a été réorganisé en demi-finale : Yataro a battu Reinhold (1–0) tandis que Kayn est passé directement en finale (Bye), avant de remporter la finale face à Yataro (interrompue par un chat dans l’arène). Isana (Classe K) était absent car malade, remplacé par Raelyn.'
    WHERE id = v_tid;

    -- Quart de finale #1 : Double élimination Goro vs Admond Traphine
    UPDATE public.tournament_matches
    SET
      round_label = 'Quarts de Finale',
      participant_a_id = v_p_goro,
      participant_b_id = v_p_admond,
      winner_id = NULL,
      score_a = NULL,
      score_b = NULL,
      status = 'double_forfeit',
      forfeit_side = 'both',
      match_note = 'Double élimination — Goro et Admond éliminés tous les deux'
    WHERE tournament_id = v_tid AND round_number = 2 AND match_number = 1;

    -- Demi-finale #1 : Changement d'arbre → Yataro vs Reinhold (1–0)
    UPDATE public.tournament_matches
    SET
      round_label = 'Demi-Finales',
      participant_a_id = v_p_yataro,
      participant_b_id = v_p_reinhold,
      winner_id = v_p_yataro,
      score_a = 1,
      score_b = 0,
      status = 'completed',
      forfeit_side = NULL,
      match_note = 'Changement d’arbre suite à la double élimination Goro / Admond'
    WHERE tournament_id = v_tid AND round_number = 3 AND match_number = 1;

    -- Demi-finale #2 : Kayn exempt (Bye)
    UPDATE public.tournament_matches
    SET
      round_label = 'Demi-Finales',
      participant_a_id = v_p_kayn,
      participant_b_id = NULL,
      winner_id = v_p_kayn,
      score_a = NULL,
      score_b = NULL,
      status = 'forfeit',
      forfeit_side = 'b',
      match_note = 'Bye — Accès direct en finale suite à la double élimination Goro / Admond'
    WHERE tournament_id = v_tid AND round_number = 3 AND match_number = 2;

    -- Finale : Kayn vs Yataro (1–0, interruption du chat dans l'arène)
    UPDATE public.tournament_matches
    SET
      round_label = 'Finale',
      participant_a_id = v_p_kayn,
      participant_b_id = v_p_yataro,
      winner_id = v_p_kayn,
      score_a = 1,
      score_b = 0,
      status = 'completed',
      forfeit_side = NULL,
      match_note = 'Finale interrompue par l’irruption d’un chat dans l’arène — Yataro quitte le combat, victoire de Kayn'
    WHERE tournament_id = v_tid AND round_number = 4 AND match_number = 1;

    RAISE NOTICE 'Arbre du Tournoi Classe A vs Classe K mis à jour (%).', v_tid;
  END IF;
END;
$$;

-- 3. Mise à jour des règles de l'épreuve LCQ Kirby Air Riders (ouverte à tous)
DO $$
DECLARE
  v_tid UUID;
BEGIN
  SELECT id INTO v_tid
  FROM public.tournaments
  WHERE slug = 'tournoi-interclasse'
  LIMIT 1;

  IF v_tid IS NOT NULL THEN
    UPDATE public.tournament_stages
    SET
      description = 'Épreuve de rattrapage (Last Chance Qualifier) ouverte à tous — éliminés des Épreuves 1 & 2 ainsi que candidats hors Top 32 — pour les 4 dernières places du Top 16.',
      rules_markdown = E'- **Places à repêcher :** 4 candidats (12 qualifiés directs + 4 repêchés = **16 finalistes**).\n- **Ouvert à tous :** les élèves éliminés à *Roaring Knight* ou *MK Worlds*, **ainsi que** n’importe quel candidat hors Top 32 (élève, PNJ ou participant ajouté à la volée par le MJ).\n- **Phase 1 :** 3 lobbies de 6 joueurs — les 2 derniers de chaque lobby sont éliminés.\n- **Phase 2 :** 2 lobbies de 6 joueurs — le **Top 2 de chaque lobby** est qualifié pour le Top 16 !'
    WHERE tournament_id = v_tid
      AND slug = 'kirby-air-riders-lcq';
  END IF;
END;
$$;

-- 4. Nouvelle table public.tournament_smash_loadouts (RLS stricte post-draft)
CREATE TABLE IF NOT EXISTS public.tournament_smash_loadouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  participant_id UUID REFERENCES public.tournament_participants(id) ON DELETE CASCADE,
  student_id UUID REFERENCES public.students(id) ON DELETE SET NULL,
  character_name TEXT NOT NULL,
  main_characters TEXT[] NOT NULL DEFAULT '{}',
  side_characters JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tournament_id, character_name)
);

CREATE INDEX IF NOT EXISTS idx_tournament_smash_loadouts_tid
  ON public.tournament_smash_loadouts (tournament_id);
CREATE INDEX IF NOT EXISTS idx_tournament_smash_loadouts_pid
  ON public.tournament_smash_loadouts (participant_id);

DROP TRIGGER IF EXISTS trg_tournament_smash_loadouts_updated_at ON public.tournament_smash_loadouts;
CREATE TRIGGER trg_tournament_smash_loadouts_updated_at
  BEFORE UPDATE ON public.tournament_smash_loadouts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tournament_smash_loadouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tournament_smash_loadouts_select_after_draft_or_admin" ON public.tournament_smash_loadouts;
CREATE POLICY "tournament_smash_loadouts_select_after_draft_or_admin"
  ON public.tournament_smash_loadouts
  FOR SELECT
  USING (
    public.is_admin()
    OR (
      EXISTS (
        SELECT 1 FROM public.tournaments t
        WHERE t.id = tournament_smash_loadouts.tournament_id
          AND t.is_visible_to_players = true
          AND t.status IN ('completed', 'ongoing')
      )
      AND (
        SELECT COUNT(*)
        FROM public.tournament_participants tp
        WHERE tp.tournament_id = tournament_smash_loadouts.tournament_id
          AND tp.drafted_by_slot IS NOT NULL
      ) >= 16
    )
  );

DROP POLICY IF EXISTS "tournament_smash_loadouts_admin_write" ON public.tournament_smash_loadouts;
CREATE POLICY "tournament_smash_loadouts_admin_write"
  ON public.tournament_smash_loadouts
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Activation Realtime sur tournament_smash_loadouts
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pg_publication.pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'tournament_smash_loadouts'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.tournament_smash_loadouts;
    END IF;
  END IF;
END;
$$;

-- 5. Seed idempotent des 15 fiches Smash validées (AUCUN loadout pour Illisio, Kayn, Lios)
DO $$
DECLARE
  v_tid UUID;
  v_item RECORD;
  v_pid UUID;
  v_sid UUID;
BEGIN
  SELECT id INTO v_tid
  FROM public.tournaments
  WHERE slug = 'tournoi-interclasse'
  LIMIT 1;

  IF v_tid IS NULL THEN
    RAISE NOTICE 'Tournoi Interclasse introuvable (slug = tournoi-interclasse), seed Smash ignoré.';
    RETURN;
  END IF;

  FOR v_item IN
    SELECT *
    FROM (VALUES
      -- 12 élèves du Top 32
      ('Isana',           ARRAY['Joker'],             '[{"name":"Bayonetta","used":false},{"name":"Corrin","used":false}]'::jsonb),
      ('Yuuki',           ARRAY['Mr. Game & Watch'],  '[{"name":"Kirby","used":false},{"name":"Pac-Man","used":false}]'::jsonb),
      ('Tobi',            ARRAY['Kazuya'],            '[{"name":"Ryu","used":false},{"name":"Banjo & Kazooie","used":false}]'::jsonb),
      ('Gojelion',        ARRAY['Mewtwo'],            '[{"name":"Palutena","used":false},{"name":"Bayonetta","used":false}]'::jsonb),
      ('Yataro',          ARRAY['Sephiroth'],         '[{"name":"Cloud","used":false},{"name":"Meta Knight","used":false}]'::jsonb),
      ('Lumen',           ARRAY['Daraen'],            '[{"name":"Zelda","used":false},{"name":"Palutena","used":false}]'::jsonb),
      ('Noctarys',        ARRAY['Samus'],             '[{"name":"Byleth","used":false},{"name":"Shulk","used":false}]'::jsonb),
      ('Yuron',           ARRAY['Héros'],             '[{"name":"Lucas","used":false},{"name":"Zelda","used":false}]'::jsonb),
      ('Admond Traphine', ARRAY['Pyra/Mythra'],       '[{"name":"Zelda","used":false},{"name":"Young Link","used":false}]'::jsonb),
      ('Stath',           ARRAY['Marth'],             '[{"name":"Corrin","used":false},{"name":"Sora","used":false}]'::jsonb),
      ('Reinhold',        ARRAY['Chrom'],             '[{"name":"Ike","used":false},{"name":"Link","used":false}]'::jsonb),
      ('Etsuko',          ARRAY['Wolf'],              '[{"name":"Félinferno","used":false},{"name":"Captain Falcon","used":false}]'::jsonb),
      -- 3 candidats hors Top 32 (auto-rattachés s'ils sont repêchés en LCQ)
      ('Mahiru Hiruma',   ARRAY['Rosalina & Luma'],   '[{"name":"Bayonetta","used":false},{"name":"Ice Climbers","used":false}]'::jsonb),
      ('Akifumi',         ARRAY['Roy'],               '[{"name":"Pyra/Mythra","used":false},{"name":"Sora","used":false}]'::jsonb),
      ('Alexander',       ARRAY['Fox'],               '[{"name":"Lucario","used":false},{"name":"Little Mac","used":false}]'::jsonb)
    ) AS t(character_name, main_characters, side_characters)
  LOOP
    SELECT id INTO v_pid
    FROM public.tournament_participants
    WHERE tournament_id = v_tid
      AND lower(display_name) = lower(v_item.character_name)
    LIMIT 1;

    SELECT id INTO v_sid
    FROM public.students
    WHERE lower(name) = lower(v_item.character_name)
       OR (v_item.character_name = 'Akifumi' AND lower(name) LIKE 'akifumi%')
       OR (v_item.character_name = 'Mahiru Hiruma' AND lower(name) LIKE 'mahiru%')
    ORDER BY (lower(name) = lower(v_item.character_name)) DESC
    LIMIT 1;

    INSERT INTO public.tournament_smash_loadouts (
      tournament_id, participant_id, student_id, character_name, main_characters, side_characters
    )
    VALUES (
      v_tid, v_pid, v_sid, v_item.character_name, v_item.main_characters, v_item.side_characters
    )
    ON CONFLICT (tournament_id, character_name) DO UPDATE
    SET
      participant_id = COALESCE(public.tournament_smash_loadouts.participant_id, EXCLUDED.participant_id),
      student_id = COALESCE(public.tournament_smash_loadouts.student_id, EXCLUDED.student_id);
  END LOOP;

  RAISE NOTICE 'Migration v11 terminée : 15 fiches Smash initialisées (Illisio, Kayn, Lios volontairement laissés vides).';
END;
$$;
