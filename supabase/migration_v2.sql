-- ============================================================================
-- Migration incrémentale v1 -> v2 (100 % idempotente)
-- À exécuter dans le SQL Editor de Supabase si vous avez déjà appliqué la v1.
-- ============================================================================

-- 1. Profils : permission can_edit_bingo_book + trigger anti-élévation
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS can_edit_bingo_book BOOLEAN NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.can_edit_bingo_book()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND (role = 'ADMIN' OR can_edit_bingo_book = true)
  );
$$;

CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Permission refusée : seul un ADMIN (MJ) peut modifier le rôle d''un profil.';
    END IF;
  END IF;

  IF NEW.can_edit_bingo_book IS DISTINCT FROM OLD.can_edit_bingo_book THEN
    IF auth.uid() IS NOT NULL
       AND NOT public.is_admin()
       AND current_setting('app.bypass_permission_trigger', true) IS DISTINCT FROM 'on' THEN
      RAISE EXCEPTION 'Permission refusée : seul un ADMIN (MJ) ou un token valide peut modifier can_edit_bingo_book.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles
  FOR INSERT
  WITH CHECK (auth.uid() = id AND role = 'USER' AND can_edit_bingo_book = false);

-- 2. Élèves : divinités masquées par défaut + saisissables par les joueurs
ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS deity_confirmed BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.student_gm_notes
  ADD COLUMN IF NOT EXISTS gm_deity TEXT;
ALTER TABLE public.student_gm_notes
  ADD COLUMN IF NOT EXISTS gm_deity_tier TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'student_gm_notes_gm_deity_tier_check'
  ) THEN
    ALTER TABLE public.student_gm_notes
      ADD CONSTRAINT student_gm_notes_gm_deity_tier_check
      CHECK (gm_deity_tier IS NULL OR gm_deity_tier IN ('Majeur', 'Mineur', 'Aucun'));
  END IF;
END;
$$;

-- Déplace les anciennes divinités non confirmées de v1 vers student_gm_notes et remet public.students à NULL
INSERT INTO public.student_gm_notes (student_id, gm_deity, gm_deity_tier)
SELECT id, deity, deity_tier
FROM public.students
WHERE (deity IS NOT NULL OR deity_tier IS NOT NULL)
  AND deity_confirmed = false
ON CONFLICT (student_id) DO UPDATE
SET
  gm_deity = COALESCE(public.student_gm_notes.gm_deity, EXCLUDED.gm_deity),
  gm_deity_tier = COALESCE(public.student_gm_notes.gm_deity_tier, EXCLUDED.gm_deity_tier);

UPDATE public.students
SET deity = NULL, deity_tier = NULL
WHERE deity_confirmed = false
  AND (deity IS NOT NULL OR deity_tier IS NOT NULL);

CREATE OR REPLACE FUNCTION public.protect_student_deity_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF (NEW.deity IS DISTINCT FROM OLD.deity) OR (NEW.deity_tier IS DISTINCT FROM OLD.deity_tier) THEN
      NEW.deity_confirmed := false;
    ELSIF NEW.deity_confirmed IS DISTINCT FROM OLD.deity_confirmed AND NEW.deity_confirmed = true THEN
      NEW.deity_confirmed := OLD.deity_confirmed;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_students_protect_deity_confirmed ON public.students;
CREATE TRIGGER trg_students_protect_deity_confirmed
  BEFORE UPDATE ON public.students
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_student_deity_confirmed();

DROP POLICY IF EXISTS "students_insert_authenticated" ON public.students;
CREATE POLICY "students_insert_authenticated"
  ON public.students
  FOR INSERT
  WITH CHECK (
    auth.role() = 'authenticated'
    AND (deity_confirmed = false OR public.is_admin())
  );

-- 3. Tokens d'accès Bingo Book & RPC redeem_bingo_token
CREATE TABLE IF NOT EXISTS public.access_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  permission TEXT NOT NULL DEFAULT 'bingo_book' CHECK (permission IN ('bingo_book')),
  label TEXT,
  max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses >= 1),
  uses_count INTEGER NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
  expires_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_access_tokens_updated_at ON public.access_tokens;
CREATE TRIGGER trg_access_tokens_updated_at
  BEFORE UPDATE ON public.access_tokens
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.access_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "access_tokens_admin_only" ON public.access_tokens;
CREATE POLICY "access_tokens_admin_only"
  ON public.access_tokens
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.token_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_id UUID NOT NULL REFERENCES public.access_tokens(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (token_id, user_id)
);

ALTER TABLE public.token_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "token_redemptions_select_own_or_admin" ON public.token_redemptions;
CREATE POLICY "token_redemptions_select_own_or_admin"
  ON public.token_redemptions
  FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "token_redemptions_admin_write" ON public.token_redemptions;
CREATE POLICY "token_redemptions_admin_write"
  ON public.token_redemptions
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE OR REPLACE FUNCTION public.redeem_bingo_token(token_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID;
  v_profile RECORD;
  v_token RECORD;
  v_clean_code TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour utiliser un code d''accès.';
  END IF;

  SELECT id, role, can_edit_bingo_book
  INTO v_profile
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil utilisateur introuvable.';
  END IF;

  IF v_profile.role = 'ADMIN' OR v_profile.can_edit_bingo_book = true THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_granted', true,
      'message', 'Vous disposez déjà des droits d''édition du Bingo Book.'
    );
  END IF;

  v_clean_code := UPPER(TRIM(COALESCE(token_code, '')));
  IF v_clean_code = '' THEN
    RAISE EXCEPTION 'Veuillez saisir un code d''accès valide.';
  END IF;

  SELECT *
  INTO v_token
  FROM public.access_tokens
  WHERE UPPER(code) = v_clean_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Code d''accès invalide ou introuvable.';
  END IF;

  IF NOT v_token.is_active THEN
    RAISE EXCEPTION 'Ce code d''accès a été révoqué par le MJ.';
  END IF;

  IF v_token.permission <> 'bingo_book' THEN
    RAISE EXCEPTION 'Type de permission non reconnu pour ce token.';
  END IF;

  IF v_token.expires_at IS NOT NULL AND v_token.expires_at <= now() THEN
    RAISE EXCEPTION 'Ce code d''accès a expiré.';
  END IF;

  IF v_token.uses_count >= v_token.max_uses THEN
    RAISE EXCEPTION 'Ce code d''accès a atteint sa limite d''utilisations.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.token_redemptions
    WHERE token_id = v_token.id AND user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'Vous avez déjà utilisé ce code d''accès.';
  END IF;

  INSERT INTO public.token_redemptions (token_id, user_id)
  VALUES (v_token.id, v_uid);

  UPDATE public.access_tokens
  SET uses_count = uses_count + 1
  WHERE id = v_token.id;

  PERFORM set_config('app.bypass_permission_trigger', 'on', true);

  UPDATE public.profiles
  SET can_edit_bingo_book = true
  WHERE id = v_uid;

  RETURN jsonb_build_object(
    'success', true,
    'already_granted', false,
    'message', 'Accès au Bingo Book débloqué !'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_bingo_token(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_bingo_token(TEXT) TO authenticated;

-- 4. Mise à jour des policies RLS sur codex_entries
DROP POLICY IF EXISTS "codex_select_shared_or_owner_or_admin" ON public.codex_entries;
DROP POLICY IF EXISTS "codex_select_authenticated_or_owner_or_admin" ON public.codex_entries;
CREATE POLICY "codex_select_authenticated_or_owner_or_admin"
  ON public.codex_entries
  FOR SELECT
  USING (
    (visibility = 'shared' AND auth.role() = 'authenticated')
    OR author_id = auth.uid()
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "codex_insert_authenticated" ON public.codex_entries;
DROP POLICY IF EXISTS "codex_insert_bingo_holder" ON public.codex_entries;
CREATE POLICY "codex_insert_bingo_holder"
  ON public.codex_entries
  FOR INSERT
  WITH CHECK (
    public.can_edit_bingo_book()
    AND author_id = auth.uid()
  );

DROP POLICY IF EXISTS "codex_update_owner_or_admin" ON public.codex_entries;
DROP POLICY IF EXISTS "codex_update_bingo_holder_or_admin" ON public.codex_entries;
CREATE POLICY "codex_update_bingo_holder_or_admin"
  ON public.codex_entries
  FOR UPDATE
  USING (
    public.is_admin()
    OR (author_id = auth.uid() AND public.can_edit_bingo_book())
  )
  WITH CHECK (
    public.is_admin()
    OR (author_id = auth.uid() AND public.can_edit_bingo_book())
  );

DROP POLICY IF EXISTS "codex_delete_owner_or_admin" ON public.codex_entries;
DROP POLICY IF EXISTS "codex_delete_bingo_holder_or_admin" ON public.codex_entries;
CREATE POLICY "codex_delete_bingo_holder_or_admin"
  ON public.codex_entries
  FOR DELETE
  USING (
    public.is_admin()
    OR (author_id = auth.uid() AND public.can_edit_bingo_book())
  );

-- 5. Tables Glossaire PNJ
CREATE TABLE IF NOT EXISTS public.npcs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Autre',
  role_title TEXT,
  affiliation TEXT,
  race TEXT,
  status TEXT NOT NULL DEFAULT 'Vivant' CHECK (status IN ('Vivant', 'Disparu', 'Décédé', 'Inconnu')),
  avatar_url TEXT,
  public_summary TEXT,
  player_notes TEXT,
  is_revealed BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_npcs_category ON public.npcs (category);
CREATE INDEX IF NOT EXISTS idx_npcs_is_revealed ON public.npcs (is_revealed);
CREATE INDEX IF NOT EXISTS idx_npcs_status ON public.npcs (status);

DROP TRIGGER IF EXISTS trg_npcs_updated_at ON public.npcs;
CREATE TRIGGER trg_npcs_updated_at
  BEFORE UPDATE ON public.npcs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.npcs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "npcs_select_revealed_or_admin" ON public.npcs;
CREATE POLICY "npcs_select_revealed_or_admin"
  ON public.npcs
  FOR SELECT
  USING (is_revealed = true OR public.is_admin());

DROP POLICY IF EXISTS "npcs_insert_authenticated" ON public.npcs;
CREATE POLICY "npcs_insert_authenticated"
  ON public.npcs
  FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (auth.role() = 'authenticated' AND is_revealed = true)
  );

DROP POLICY IF EXISTS "npcs_update_revealed_or_admin" ON public.npcs;
CREATE POLICY "npcs_update_revealed_or_admin"
  ON public.npcs
  FOR UPDATE
  USING (
    public.is_admin()
    OR (auth.role() = 'authenticated' AND is_revealed = true)
  )
  WITH CHECK (
    public.is_admin()
    OR (auth.role() = 'authenticated' AND is_revealed = true)
  );

DROP POLICY IF EXISTS "npcs_delete_admin" ON public.npcs;
CREATE POLICY "npcs_delete_admin"
  ON public.npcs
  FOR DELETE
  USING (public.is_admin());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pg_publication.pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'npcs'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.npcs;
    END IF;
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.npc_gm_notes (
  npc_id UUID PRIMARY KEY REFERENCES public.npcs(id) ON DELETE CASCADE,
  gm_summary TEXT,
  gm_backstory TEXT,
  gm_personality TEXT,
  gm_abilities TEXT,
  gm_stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  gm_deity TEXT,
  inspiration_ref TEXT,
  secret_notes TEXT,
  source_section TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_npc_gm_notes_updated_at ON public.npc_gm_notes;
CREATE TRIGGER trg_npc_gm_notes_updated_at
  BEFORE UPDATE ON public.npc_gm_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.npc_gm_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "npc_gm_notes_admin_only" ON public.npc_gm_notes;
CREATE POLICY "npc_gm_notes_admin_only"
  ON public.npc_gm_notes
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6. Table Relations unifiée
CREATE TABLE IF NOT EXISTS public.entity_relations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  relation_key TEXT UNIQUE,
  source_type TEXT NOT NULL CHECK (source_type IN ('student', 'npc', 'power')),
  source_id TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('student', 'npc', 'power')),
  target_id TEXT NOT NULL,
  relation_type TEXT NOT NULL DEFAULT 'Autre' CHECK (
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
      'Autre'
    )
  ),
  label TEXT,
  description TEXT,
  is_bidirectional BOOLEAN NOT NULL DEFAULT true,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'gm_only')),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_entity_relations_source ON public.entity_relations (source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_entity_relations_target ON public.entity_relations (target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_entity_relations_visibility ON public.entity_relations (visibility);

DROP TRIGGER IF EXISTS trg_entity_relations_updated_at ON public.entity_relations;
CREATE TRIGGER trg_entity_relations_updated_at
  BEFORE UPDATE ON public.entity_relations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.entity_relations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "entity_relations_select_public_or_admin" ON public.entity_relations;
CREATE POLICY "entity_relations_select_public_or_admin"
  ON public.entity_relations
  FOR SELECT
  USING (visibility = 'public' OR public.is_admin());

DROP POLICY IF EXISTS "entity_relations_insert_authenticated" ON public.entity_relations;
CREATE POLICY "entity_relations_insert_authenticated"
  ON public.entity_relations
  FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (
      auth.role() = 'authenticated'
      AND visibility = 'public'
      AND created_by = auth.uid()
    )
  );

DROP POLICY IF EXISTS "entity_relations_update_owner_or_admin" ON public.entity_relations;
CREATE POLICY "entity_relations_update_owner_or_admin"
  ON public.entity_relations
  FOR UPDATE
  USING (
    public.is_admin()
    OR (visibility = 'public' AND created_by = auth.uid())
  )
  WITH CHECK (
    public.is_admin()
    OR (visibility = 'public' AND created_by = auth.uid())
  );

DROP POLICY IF EXISTS "entity_relations_delete_owner_or_admin" ON public.entity_relations;
CREATE POLICY "entity_relations_delete_owner_or_admin"
  ON public.entity_relations
  FOR DELETE
  USING (
    public.is_admin()
    OR (visibility = 'public' AND created_by = auth.uid())
  );
