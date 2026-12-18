-- ============================================================================
-- Migration incrémentale v2 -> v3 (100 % idempotente)
-- À exécuter dans le SQL Editor de Supabase si vous avez déjà appliqué la v2.
-- Ajoute :
--   - Chantier 1 : character_image_registry + RPC lookup_character_portrait
--   - Chantier 2 : organizations, organization_gm_notes, organization_members + extension entity_relations
--   - Chantier 3 : tournaments, tournament_gm_notes, tournament_stages, tournament_participants,
--                  tournament_draft_picks, tournament_matches + RPC submit_tournament_draft_pick
--   - Chantier 4 : character_sheets (RLS stricte : propriétaire + ADMIN)
-- ============================================================================

-- ============================================================================
-- 1. Chantier 1 : Registre des portraits & RPC auto-résolution anti-spoiler
-- ============================================================================

CREATE OR REPLACE FUNCTION public.normalize_character_name(input TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT trim(
    regexp_replace(
      lower(
        translate(
          coalesce(input, ''),
          'àáâãäåçèéêëìíîïñòóôõöùúûüýÿÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝ''’-_',
          'aaaaaaceeeeiiiinooooouuuuyyAAAAAACEEEEIIIINOOOOOUUUUY   '
        )
      ),
      '\s+',
      ' ',
      'g'
    )
  );
$$;

CREATE TABLE IF NOT EXISTS public.character_image_registry (
  normalized_name TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  image_url TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('url', 'original')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_character_image_registry_updated_at ON public.character_image_registry;
CREATE TRIGGER trg_character_image_registry_updated_at
  BEFORE UPDATE ON public.character_image_registry
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.character_image_registry ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "character_image_registry_admin_only" ON public.character_image_registry;
CREATE POLICY "character_image_registry_admin_only"
  ON public.character_image_registry
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE OR REPLACE FUNCTION public.lookup_character_portrait(character_name TEXT)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_norm TEXT;
  v_url TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  v_norm := public.normalize_character_name(character_name);
  IF v_norm = '' THEN
    RETURN NULL;
  END IF;

  SELECT image_url
  INTO v_url
  FROM public.character_image_registry
  WHERE normalized_name = v_norm
  LIMIT 1;

  RETURN v_url;
END;
$$;

REVOKE ALL ON FUNCTION public.lookup_character_portrait(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_character_portrait(TEXT) TO authenticated;

-- ============================================================================
-- 2. Chantier 2 : Organisations, Membres & Extension entity_relations
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  org_type TEXT NOT NULL DEFAULT 'Faction',
  logo_url TEXT,
  public_summary TEXT,
  player_notes TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}',
  is_revealed BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_organizations_type ON public.organizations (org_type);
CREATE INDEX IF NOT EXISTS idx_organizations_is_revealed ON public.organizations (is_revealed);

DROP TRIGGER IF EXISTS trg_organizations_updated_at ON public.organizations;
CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "organizations_select_revealed_or_admin" ON public.organizations;
CREATE POLICY "organizations_select_revealed_or_admin"
  ON public.organizations
  FOR SELECT
  USING (is_revealed = true OR public.is_admin());

DROP POLICY IF EXISTS "organizations_insert_authenticated" ON public.organizations;
CREATE POLICY "organizations_insert_authenticated"
  ON public.organizations
  FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (auth.role() = 'authenticated' AND is_revealed = true)
  );

DROP POLICY IF EXISTS "organizations_update_revealed_or_admin" ON public.organizations;
CREATE POLICY "organizations_update_revealed_or_admin"
  ON public.organizations
  FOR UPDATE
  USING (
    public.is_admin()
    OR (auth.role() = 'authenticated' AND is_revealed = true)
  )
  WITH CHECK (
    public.is_admin()
    OR (auth.role() = 'authenticated' AND is_revealed = true)
  );

DROP POLICY IF EXISTS "organizations_delete_admin" ON public.organizations;
CREATE POLICY "organizations_delete_admin"
  ON public.organizations
  FOR DELETE
  USING (public.is_admin());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pg_publication.pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'organizations'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.organizations;
    END IF;
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.organization_gm_notes (
  organization_id UUID PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  gm_summary TEXT,
  secret_notes TEXT,
  source_section TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_organization_gm_notes_updated_at ON public.organization_gm_notes;
CREATE TRIGGER trg_organization_gm_notes_updated_at
  BEFORE UPDATE ON public.organization_gm_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.organization_gm_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "organization_gm_notes_admin_only" ON public.organization_gm_notes;
CREATE POLICY "organization_gm_notes_admin_only"
  ON public.organization_gm_notes
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_key TEXT UNIQUE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('student', 'npc', 'power')),
  entity_id TEXT NOT NULL,
  role_in_org TEXT,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'gm_only')),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_org_members_org_id ON public.organization_members (organization_id);
CREATE INDEX IF NOT EXISTS idx_org_members_entity ON public.organization_members (entity_type, entity_id);

DROP TRIGGER IF EXISTS trg_organization_members_updated_at ON public.organization_members;
CREATE TRIGGER trg_organization_members_updated_at
  BEFORE UPDATE ON public.organization_members
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "org_members_select_public_or_admin" ON public.organization_members;
CREATE POLICY "org_members_select_public_or_admin"
  ON public.organization_members
  FOR SELECT
  USING (visibility = 'public' OR public.is_admin());

DROP POLICY IF EXISTS "org_members_insert_auth" ON public.organization_members;
CREATE POLICY "org_members_insert_auth"
  ON public.organization_members
  FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (auth.role() = 'authenticated' AND visibility = 'public')
  );

DROP POLICY IF EXISTS "org_members_update_auth" ON public.organization_members;
CREATE POLICY "org_members_update_auth"
  ON public.organization_members
  FOR UPDATE
  USING (
    public.is_admin()
    OR (auth.role() = 'authenticated' AND visibility = 'public')
  )
  WITH CHECK (
    public.is_admin()
    OR (auth.role() = 'authenticated' AND visibility = 'public')
  );

DROP POLICY IF EXISTS "org_members_delete_auth" ON public.organization_members;
CREATE POLICY "org_members_delete_auth"
  ON public.organization_members
  FOR DELETE
  USING (
    public.is_admin()
    OR (auth.role() = 'authenticated' AND visibility = 'public')
  );

-- Extension des contraintes CHECK de entity_relations pour inclure 'organization', 'Membre', 'Chef'
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'entity_relations_source_type_check') THEN
    ALTER TABLE public.entity_relations DROP CONSTRAINT entity_relations_source_type_check;
  END IF;
  ALTER TABLE public.entity_relations
    ADD CONSTRAINT entity_relations_source_type_check
    CHECK (source_type IN ('student', 'npc', 'power', 'organization'));

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'entity_relations_target_type_check') THEN
    ALTER TABLE public.entity_relations DROP CONSTRAINT entity_relations_target_type_check;
  END IF;
  ALTER TABLE public.entity_relations
    ADD CONSTRAINT entity_relations_target_type_check
    CHECK (target_type IN ('student', 'npc', 'power', 'organization'));

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'entity_relations_relation_type_check') THEN
    ALTER TABLE public.entity_relations DROP CONSTRAINT entity_relations_relation_type_check;
  END IF;
  ALTER TABLE public.entity_relations
    ADD CONSTRAINT entity_relations_relation_type_check
    CHECK (
      relation_type IN (
        'Allié',
        'Rival',
        'Ennemi',
        'Famille',
        'Maître / Élève',
        'Amour',
        'Mentor',
        'Collègue',
        'Suspect',
        'Membre',
        'Chef',
        'Autre'
      )
    );
END;
$$;

-- ============================================================================
-- 3. Chantier 3 : Tournois (Multi-tournois + Interclasse interactif + Draft)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.tournaments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('completed', 'ongoing', 'upcoming')),
  description TEXT,
  banner_url TEXT,
  challonge_url TEXT,
  official_note TEXT,
  is_interactive BOOLEAN NOT NULL DEFAULT false,
  current_stage_index INTEGER NOT NULL DEFAULT 0,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_tournaments_updated_at ON public.tournaments;
CREATE TRIGGER trg_tournaments_updated_at
  BEFORE UPDATE ON public.tournaments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tournaments_select_all" ON public.tournaments;
CREATE POLICY "tournaments_select_all"
  ON public.tournaments
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "tournaments_admin_write" ON public.tournaments;
CREATE POLICY "tournaments_admin_write"
  ON public.tournaments
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.tournament_gm_notes (
  tournament_id UUID PRIMARY KEY REFERENCES public.tournaments(id) ON DELETE CASCADE,
  secret_notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_tournament_gm_notes_updated_at ON public.tournament_gm_notes;
CREATE TRIGGER trg_tournament_gm_notes_updated_at
  BEFORE UPDATE ON public.tournament_gm_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tournament_gm_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tournament_gm_notes_admin_only" ON public.tournament_gm_notes;
CREATE POLICY "tournament_gm_notes_admin_only"
  ON public.tournament_gm_notes
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.tournament_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  stage_order INTEGER NOT NULL,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  stage_type TEXT NOT NULL CHECK (stage_type IN ('presentation', 'elimination', 'repechage', 'draft_bracket')),
  description TEXT,
  rules_markdown TEXT,
  image_url TEXT,
  target_eliminations INTEGER,
  target_repicks INTEGER,
  is_visible_to_players BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tournament_id, stage_order)
);

DROP TRIGGER IF EXISTS trg_tournament_stages_updated_at ON public.tournament_stages;
CREATE TRIGGER trg_tournament_stages_updated_at
  BEFORE UPDATE ON public.tournament_stages
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tournament_stages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tournament_stages_select_visible_or_admin" ON public.tournament_stages;
CREATE POLICY "tournament_stages_select_visible_or_admin"
  ON public.tournament_stages
  FOR SELECT
  USING (is_visible_to_players = true OR public.is_admin());

DROP POLICY IF EXISTS "tournament_stages_admin_write" ON public.tournament_stages;
CREATE POLICY "tournament_stages_admin_write"
  ON public.tournament_stages
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.tournament_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  student_id UUID REFERENCES public.students(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  school_class TEXT,
  rank INTEGER,
  avatar_url TEXT,
  eliminated_at_stage_order INTEGER,
  repeched_at_stage_order INTEGER,
  seed INTEGER,
  drafted_by_slot INTEGER CHECK (drafted_by_slot IS NULL OR drafted_by_slot BETWEEN 1 AND 4),
  smash_info TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tournament_participants_tid ON public.tournament_participants (tournament_id);

DROP TRIGGER IF EXISTS trg_tournament_participants_updated_at ON public.tournament_participants;
CREATE TRIGGER trg_tournament_participants_updated_at
  BEFORE UPDATE ON public.tournament_participants
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tournament_participants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tournament_participants_select_all" ON public.tournament_participants;
CREATE POLICY "tournament_participants_select_all"
  ON public.tournament_participants
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "tournament_participants_admin_write" ON public.tournament_participants;
CREATE POLICY "tournament_participants_admin_write"
  ON public.tournament_participants
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.tournament_draft_picks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  slot_number INTEGER NOT NULL CHECK (slot_number BETWEEN 1 AND 4),
  slot_name TEXT NOT NULL,
  slot_color TEXT NOT NULL,
  assigned_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  pick_order INTEGER NOT NULL DEFAULT 1,
  seed_positions INTEGER[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tournament_id, slot_number)
);

DROP TRIGGER IF EXISTS trg_tournament_draft_picks_updated_at ON public.tournament_draft_picks;
CREATE TRIGGER trg_tournament_draft_picks_updated_at
  BEFORE UPDATE ON public.tournament_draft_picks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tournament_draft_picks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tournament_draft_picks_select_all" ON public.tournament_draft_picks;
CREATE POLICY "tournament_draft_picks_select_all"
  ON public.tournament_draft_picks
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "tournament_draft_picks_admin_write" ON public.tournament_draft_picks;
CREATE POLICY "tournament_draft_picks_admin_write"
  ON public.tournament_draft_picks
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.tournament_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 4),
  match_number INTEGER NOT NULL CHECK (match_number BETWEEN 1 AND 8),
  participant_a_id UUID REFERENCES public.tournament_participants(id) ON DELETE SET NULL,
  participant_b_id UUID REFERENCES public.tournament_participants(id) ON DELETE SET NULL,
  winner_id UUID REFERENCES public.tournament_participants(id) ON DELETE SET NULL,
  score_a INTEGER,
  score_b INTEGER,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tournament_id, round_number, match_number)
);

DROP TRIGGER IF EXISTS trg_tournament_matches_updated_at ON public.tournament_matches;
CREATE TRIGGER trg_tournament_matches_updated_at
  BEFORE UPDATE ON public.tournament_matches
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tournament_matches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tournament_matches_select_all" ON public.tournament_matches;
CREATE POLICY "tournament_matches_select_all"
  ON public.tournament_matches
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "tournament_matches_admin_write" ON public.tournament_matches;
CREATE POLICY "tournament_matches_admin_write"
  ON public.tournament_matches
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- RPC pour permettre aux capitaines assignés (ou au MJ) de draft un élève dans le Top 16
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
  v_seed_pairs INTEGER[] := ARRAY[1, 16, 8, 9, 5, 12, 4, 13, 6, 11, 3, 14, 7, 10, 2, 15];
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
    -- Ordre serpent ou cyclique simple (1, 2, 3, 4, 1, 2, 3, 4...)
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

  -- Trouve le prochain seed libre assigné à ce slot
  SELECT s INTO v_next_seed
  FROM unnest(v_slot.seed_positions) AS s
  WHERE NOT EXISTS (
    SELECT 1 FROM public.tournament_participants tp
    WHERE tp.tournament_id = p_tournament_id AND tp.seed = s
  )
  LIMIT 1;

  IF v_next_seed IS NULL THEN
    -- Fallback : premier seed libre 1..16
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

  -- Placement automatique dans l'arbre Round 1 selon v_seed_pairs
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

DO $$
DECLARE
  tbl TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pg_publication.pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY ARRAY[
      'tournaments',
      'tournament_stages',
      'tournament_participants',
      'tournament_draft_picks',
      'tournament_matches'
    ] LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      END IF;
    END LOOP;
  END IF;
END;
$$;

-- ============================================================================
-- 4. Chantier 4 : Fiches de Personnage (Mode Vue Skill Sheet, privé par joueur)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.character_sheets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  character_name TEXT,
  sheet_data JSONB NOT NULL,
  assigned_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_character_sheets_assigned_user ON public.character_sheets (assigned_user_id);

DROP TRIGGER IF EXISTS trg_character_sheets_updated_at ON public.character_sheets;
CREATE TRIGGER trg_character_sheets_updated_at
  BEFORE UPDATE ON public.character_sheets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.character_sheets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "character_sheets_select_own_or_admin" ON public.character_sheets;
CREATE POLICY "character_sheets_select_own_or_admin"
  ON public.character_sheets
  FOR SELECT
  USING (public.is_admin() OR assigned_user_id = auth.uid());

DROP POLICY IF EXISTS "character_sheets_insert_admin" ON public.character_sheets;
CREATE POLICY "character_sheets_insert_admin"
  ON public.character_sheets
  FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "character_sheets_update_admin" ON public.character_sheets;
CREATE POLICY "character_sheets_update_admin"
  ON public.character_sheets
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "character_sheets_delete_admin" ON public.character_sheets;
CREATE POLICY "character_sheets_delete_admin"
  ON public.character_sheets
  FOR DELETE
  USING (public.is_admin());
