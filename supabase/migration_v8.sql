-- ============================================================================
-- Migration v8 : Remplacement intégral et exact des deux tournois historiques
--                ("Tournoi de la Classe A" et "Tournoi Classe A vs Classe K").
-- Idempotente : réexécutable sans risque sur v7.
-- Ne touche PAS au Tournoi Interclasse, au Tournoi Intercontinental ni aux
-- données des joueurs.
-- Anti-spoiler : "Rael Leukos" reste sans student_id, sans npc_id et sans
-- avatar_url (aucun lien public vers Illisio).
-- ============================================================================

DO $$
DECLARE
  v_tid_ca UUID;
  v_tid_avsk UUID;
  v_p_id UUID;
  v_pa UUID;
  v_pb UUID;
  v_pw UUID;
  v_rec RECORD;
BEGIN
  -- --------------------------------------------------------------------------
  -- 1. TOURNOI DE LA CLASSE A (19 participants, 18 matchs, Single Elimination)
  -- --------------------------------------------------------------------------
  INSERT INTO public.tournaments (
    slug, title, subtitle, status, description, challonge_url, official_note,
    is_interactive, is_visible_to_players, display_order
  )
  VALUES (
    'tournoi-classe-a',
    'Tournoi de la Classe A',
    'Sélections internes — 19 participants (Top 8)',
    'completed',
    E'Premier tournoi interne de l''Académie Shining Diamond destiné à sélectionner les 8 représentants de la Classe A pour affronter la Classe K.\n\n• 1er : Stath (40 pts)\n• 2e : Kath (30 pts)\n• 3e : Lios (25 pts)\n• 4e : 20 pts · 5e–8e : 10 pts',
    'https://challonge.com/mdjo59e1/module',
    'Tournoi remporté par le prince Stath face à Kath (1–0), avec Lios à la 3e place.',
    false,
    true,
    1
  )
  ON CONFLICT (slug) DO UPDATE SET
    subtitle = EXCLUDED.subtitle,
    status = 'completed',
    is_visible_to_players = true,
    official_note = EXCLUDED.official_note,
    updated_at = now()
  RETURNING id INTO v_tid_ca;

  DELETE FROM public.tournament_matches WHERE tournament_id = v_tid_ca;
  DELETE FROM public.tournament_participants WHERE tournament_id = v_tid_ca;

  FOR v_rec IN
    SELECT * FROM (VALUES
      (1,  'Stath',           'stath',            'Classe A', false),
      (2,  'Kayn',            'kayn',             'Classe A', false),
      (3,  'Te Ruhag',        'te-ruhag',         'Classe A', false),
      (4,  'Folmed Nalrifk',  'folmed-nalrifk',   'Classe A', false),
      (5,  'Etsuko',          'etsuko',           'Classe A', false),
      (6,  'Karnan',          'karnan',           'Classe A', false),
      (7,  'Kath',            'kath',             'Classe A', false),
      (8,  'Strix',           'strix',            'Classe A', false),
      (9,  'Lah Ciaoy',       'lah-ciaoy',        'Classe A', false),
      (10, 'Adahorn',         'adahorn-elathana', 'Classe A', false),
      (11, 'Admond Traphine', 'admond-traphine',  'Classe A', false),
      (12, 'Rimeil Rhulur',   'rimeil-rhulur',    'Classe A', false),
      (13, 'Lios',            'lios',             'Classe A', false),
      (14, 'Rael Leukos',     NULL,               'Classe A', true),
      (15, 'Quanns Igovol',   'quanns-igovol',    'Classe A', false),
      (16, 'Alexander',       'alexander',        'Classe A', false),
      (17, 'Chun Ciaoy',      'chun-ciaoy',       'Classe A', false),
      (18, 'Sharalei',        'sharalei',         'Classe A', false),
      (19, 'Shioh Aon',       'shioh-aon',        'Classe A', false)
    ) AS t(seed, display_name, stu_slug, fallback_class, no_link)
  LOOP
    IF v_rec.no_link THEN
      INSERT INTO public.tournament_participants (
        tournament_id, student_id, npc_id, display_name, school_class, rank, avatar_url, seed
      ) VALUES (
        v_tid_ca, NULL, NULL, v_rec.display_name, v_rec.fallback_class, NULL, NULL, v_rec.seed
      );
    ELSE
      INSERT INTO public.tournament_participants (
        tournament_id, student_id, npc_id, display_name, school_class, rank, avatar_url, seed
      )
      SELECT
        v_tid_ca, s.id, NULL, v_rec.display_name, COALESCE(s.school_class, v_rec.fallback_class),
        s.rank, s.avatar_url, v_rec.seed
      FROM public.students s
      WHERE s.slug = v_rec.stu_slug
      LIMIT 1;

      IF NOT FOUND THEN
        INSERT INTO public.tournament_participants (
          tournament_id, student_id, npc_id, display_name, school_class, rank, avatar_url, seed
        ) VALUES (
          v_tid_ca, NULL, NULL, v_rec.display_name, v_rec.fallback_class, NULL, NULL, v_rec.seed
        );
      END IF;
    END IF;
  END LOOP;

  FOR v_rec IN
    SELECT * FROM (VALUES
      -- Tour 1 — Barrages (3 matchs)
      (1, 1, 'Tour 1 — Barrages',   16, 17, 16, 1, 0, 'completed', NULL, NULL),
      (1, 2, 'Tour 1 — Barrages',   15, 18, 15, 1, 0, 'completed', NULL, NULL),
      (1, 3, 'Tour 1 — Barrages',   14, 19, 14, 1, 0, 'completed', NULL, NULL),
      -- Tour 2 — Huitièmes de finale (8 matchs, ordre exact de haut en bas)
      (2, 1, 'Huitièmes de Finale',  1, 16,  1, 1, 0, 'completed', NULL, NULL),
      (2, 2, 'Huitièmes de Finale',  8,  9,  8, 1, 0, 'completed', NULL, NULL),
      (2, 3, 'Huitièmes de Finale',  4, 13, 13, 0, 1, 'completed', NULL, NULL),
      (2, 4, 'Huitièmes de Finale',  5, 12,  5, 1, 0, 'completed', NULL, NULL),
      (2, 5, 'Huitièmes de Finale',  2, 15,  2, 1, 0, 'completed', NULL, NULL),
      (2, 6, 'Huitièmes de Finale',  7, 10,  7, 1, 0, 'completed', NULL, NULL),
      (2, 7, 'Huitièmes de Finale',  3, 14, 14, 0, 1, 'completed', NULL, NULL),
      (2, 8, 'Huitièmes de Finale',  6, 11, 11, 0, 1, 'completed', NULL, NULL),
      -- Tour 3 — Quarts de finale (4 matchs)
      (3, 1, 'Quarts de Finale',     1,  8,  1, 1, 0, 'completed', NULL, NULL),
      (3, 2, 'Quarts de Finale',    13,  5, 13, 1, 0, 'completed', NULL, NULL),
      (3, 3, 'Quarts de Finale',     2,  7,  7, 0, 1, 'completed', NULL, NULL),
      (3, 4, 'Quarts de Finale',    14, 11, 11, 0, 1, 'completed', NULL, NULL),
      -- Tour 4 — Demi-finales (2 matchs)
      (4, 1, 'Demi-Finales',         1, 13,  1, 1, 0, 'completed', NULL, NULL),
      (4, 2, 'Demi-Finales',         7, 11,  7, 1, 0, 'completed', NULL, NULL),
      -- Tour 5 — Finale
      (5, 1, 'Finale',               1,  7,  1, 1, 0, 'completed', NULL, NULL)
    ) AS m(round_no, match_no, round_label, seed_a, seed_b, seed_w, score_a, score_b, status, forfeit_side, note)
  LOOP
    SELECT id INTO v_pa FROM public.tournament_participants WHERE tournament_id = v_tid_ca AND seed = v_rec.seed_a LIMIT 1;
    SELECT id INTO v_pb FROM public.tournament_participants WHERE tournament_id = v_tid_ca AND seed = v_rec.seed_b LIMIT 1;
    SELECT id INTO v_pw FROM public.tournament_participants WHERE tournament_id = v_tid_ca AND seed = v_rec.seed_w LIMIT 1;

    INSERT INTO public.tournament_matches (
      tournament_id, round_number, match_number, round_label,
      participant_a_id, participant_b_id, winner_id,
      score_a, score_b, status, forfeit_side, match_note
    ) VALUES (
      v_tid_ca, v_rec.round_no, v_rec.match_no, v_rec.round_label,
      v_pa, v_pb, v_pw,
      v_rec.score_a, v_rec.score_b, v_rec.status, v_rec.forfeit_side, v_rec.note
    );
  END LOOP;

  -- --------------------------------------------------------------------------
  -- 2. TOURNOI CLASSE A vs CLASSE K (16 participants, 15 matchs, Session 2)
  -- --------------------------------------------------------------------------
  INSERT INTO public.tournaments (
    slug, title, subtitle, status, description, challonge_url, official_note,
    is_interactive, is_visible_to_players, display_order
  )
  VALUES (
    'tournoi-classe-a-vs-k',
    'Tournoi Classe A vs Classe K',
    'Session 2 — 16 participants (8 vs 8)',
    'completed',
    E'Affrontement officiel opposant les 8 représentants de la Classe A à la Classe K. La tête d''affiche de la Classe K (Isana) était absente pour cause de maladie et remplacée par Raelyn.\n\nRécompense du vainqueur : une faveur d''un professeur de l''académie.',
    'https://challonge.com/vtd7w58u/module',
    '1re demi-finale : Admond était absent et Reinhold a déclaré forfait/abandon. Kayn a remporté l’autre demi-finale face à Yataro puis le tournoi par forfait en finale. Isana (Classe K) était absent car malade, remplacé par Raelyn.',
    false,
    true,
    2
  )
  ON CONFLICT (slug) DO UPDATE SET
    subtitle = EXCLUDED.subtitle,
    status = 'completed',
    is_visible_to_players = true,
    official_note = EXCLUDED.official_note,
    updated_at = now()
  RETURNING id INTO v_tid_avsk;

  DELETE FROM public.tournament_matches WHERE tournament_id = v_tid_avsk;
  DELETE FROM public.tournament_participants WHERE tournament_id = v_tid_avsk;

  FOR v_rec IN
    SELECT * FROM (VALUES
      (1,  'Goro',            'goro',            'Classe K', false),
      (2,  'Stath',           'stath',           'Classe A', false),
      (3,  'Yataro',          'yataro',          'Classe K', false),
      (4,  'Kath',            'kath',            'Classe A', false),
      (5,  'Rael Leukos',     NULL,              'Classe A', true),
      (6,  'Lios',            'lios',            'Classe A', false),
      (7,  'Taelith',         'taelith',         'Classe K', false),
      (8,  'Admond Traphine', 'admond-traphine', 'Classe A', false),
      (9,  'Raelyn',          'raelyn',          'Classe K', false),
      (10, 'Kayn',            'kayn',            'Classe A', false),
      (11, 'Yuuki',           'yuuki',           'Classe K', false),
      (12, 'Akifumi',         'akifumi',         'Classe K', false),
      (13, 'Reinhold',        'reinhold',        'Classe K', false),
      (14, 'Etsuko',          'etsuko',          'Classe A', false),
      (15, 'Midori',          'midori',          'Classe K', false),
      (16, 'Strix',           'strix',           'Classe A', false)
    ) AS t(seed, display_name, stu_slug, fallback_class, no_link)
  LOOP
    IF v_rec.no_link THEN
      INSERT INTO public.tournament_participants (
        tournament_id, student_id, npc_id, display_name, school_class, rank, avatar_url, seed
      ) VALUES (
        v_tid_avsk, NULL, NULL, v_rec.display_name, v_rec.fallback_class, NULL, NULL, v_rec.seed
      );
    ELSE
      INSERT INTO public.tournament_participants (
        tournament_id, student_id, npc_id, display_name, school_class, rank, avatar_url, seed
      )
      SELECT
        v_tid_avsk, s.id, NULL, v_rec.display_name, COALESCE(s.school_class, v_rec.fallback_class),
        s.rank, s.avatar_url, v_rec.seed
      FROM public.students s
      WHERE s.slug = v_rec.stu_slug
      LIMIT 1;

      IF NOT FOUND THEN
        INSERT INTO public.tournament_participants (
          tournament_id, student_id, npc_id, display_name, school_class, rank, avatar_url, seed
        ) VALUES (
          v_tid_avsk, NULL, NULL, v_rec.display_name, v_rec.fallback_class, NULL, NULL, v_rec.seed
        );
      END IF;
    END IF;
  END LOOP;

  FOR v_rec IN
    SELECT * FROM (VALUES
      -- Tour 1 — Huitièmes de finale (8 matchs)
      (1, 1, 'Huitièmes de Finale',  1, 16,  1,    1,    0,    'completed',      NULL,   NULL),
      (1, 2, 'Huitièmes de Finale',  8,  9,  8,    1,    0,    'completed',      NULL,   NULL),
      (1, 3, 'Huitièmes de Finale',  4, 13, 13,    0,    1,    'completed',      NULL,   NULL),
      (1, 4, 'Huitièmes de Finale',  5, 12,  5,    1,    0,    'completed',      NULL,   NULL),
      (1, 5, 'Huitièmes de Finale',  2, 15, 15,    0,    1,    'completed',      NULL,   NULL),
      (1, 6, 'Huitièmes de Finale',  7, 10, 10,    0,    1,    'completed',      NULL,   NULL),
      (1, 7, 'Huitièmes de Finale',  3, 14,  3,    1,    0,    'completed',      NULL,   NULL),
      (1, 8, 'Huitièmes de Finale',  6, 11,  6,    1,    0,    'completed',      NULL,   NULL),
      -- Tour 2 — Quarts de finale (4 matchs)
      (2, 1, 'Quarts de Finale',     1,  8,  8,    0,    1,    'completed',      NULL,   NULL),
      (2, 2, 'Quarts de Finale',    13,  5, 13,    1,    0,    'completed',      NULL,   NULL),
      (2, 3, 'Quarts de Finale',    15, 10, 10,    0,    1,    'completed',      NULL,   NULL),
      (2, 4, 'Quarts de Finale',     3,  6,  3,    1,    0,    'completed',      NULL,   NULL),
      -- Tour 3 — Demi-finales (2 matchs)
      (3, 1, 'Demi-Finales',         8, 13, NULL, NULL, NULL,  'double_forfeit', 'both', 'Admond absent · Reinhold abandon/forfait'),
      (3, 2, 'Demi-Finales',        10,  3, 10,    1,    0,    'completed',      NULL,   NULL),
      -- Tour 4 — Finale
      (4, 1, 'Finale',              10, NULL, 10, NULL, NULL,  'forfeit',        'b',    'Victoire par forfait — la demi-finale Kayn vs Yataro a fait office de finale')
    ) AS m(round_no, match_no, round_label, seed_a, seed_b, seed_w, score_a, score_b, status, forfeit_side, note)
  LOOP
    v_pa := NULL;
    v_pb := NULL;
    v_pw := NULL;
    IF v_rec.seed_a IS NOT NULL THEN
      SELECT id INTO v_pa FROM public.tournament_participants WHERE tournament_id = v_tid_avsk AND seed = v_rec.seed_a LIMIT 1;
    END IF;
    IF v_rec.seed_b IS NOT NULL THEN
      SELECT id INTO v_pb FROM public.tournament_participants WHERE tournament_id = v_tid_avsk AND seed = v_rec.seed_b LIMIT 1;
    END IF;
    IF v_rec.seed_w IS NOT NULL THEN
      SELECT id INTO v_pw FROM public.tournament_participants WHERE tournament_id = v_tid_avsk AND seed = v_rec.seed_w LIMIT 1;
    END IF;

    INSERT INTO public.tournament_matches (
      tournament_id, round_number, match_number, round_label,
      participant_a_id, participant_b_id, winner_id,
      score_a, score_b, status, forfeit_side, match_note
    ) VALUES (
      v_tid_avsk, v_rec.round_no, v_rec.match_no, v_rec.round_label,
      v_pa, v_pb, v_pw,
      v_rec.score_a, v_rec.score_b, v_rec.status, v_rec.forfeit_side, v_rec.note
    );
  END LOOP;

  -- Nettoyer la variable inutilisée si besoin
  v_p_id := NULL;
END;
$$;
