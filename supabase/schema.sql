-- ============================================================================
-- Schéma Supabase pour l'application JDR (Style ORV) — v2
-- Compatible 100 % GitHub Pages (Frontend direct via @supabase/supabase-js)
-- Script idempotent : réexécutable sans erreur dans le SQL Editor de Supabase.
-- ============================================================================

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 2. Fonctions utilitaires & sécurité
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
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
      AND role = 'ADMIN'
  );
$$;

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

-- Empêche un joueur (non ADMIN) de s'auto-promouvoir ADMIN ou d'activer can_edit_bingo_book
-- Autorise les modifications du SQL Editor (auth.uid() IS NULL) et les appels internes de redeem_bingo_token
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

-- Protège students.deity_confirmed côté serveur (seul un ADMIN peut le passer à true)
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

-- Protège students.race_confirmed et npcs.race_confirmed côté serveur (ADMIN uniquement)
CREATE OR REPLACE FUNCTION public.protect_student_race_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.race_confirmed := false;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.race IS DISTINCT FROM OLD.race THEN
        NEW.race_confirmed := false;
      ELSIF NEW.race_confirmed IS DISTINCT FROM OLD.race_confirmed AND NEW.race_confirmed = true THEN
        NEW.race_confirmed := OLD.race_confirmed;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_npc_race_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.race_confirmed := false;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.race IS DISTINCT FROM OLD.race THEN
        NEW.race_confirmed := false;
      ELSIF NEW.race_confirmed IS DISTINCT FROM OLD.race_confirmed AND NEW.race_confirmed = true THEN
        NEW.race_confirmed := OLD.race_confirmed;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Protège is_revealed et revealed_to_user_ids côté serveur (ADMIN uniquement)
CREATE OR REPLACE FUNCTION public.protect_npc_visibility()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.revealed_to_user_ids := '{}';
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.is_revealed := OLD.is_revealed;
      NEW.revealed_to_user_ids := OLD.revealed_to_user_ids;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_organization_visibility()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.revealed_to_user_ids := '{}';
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.is_revealed := OLD.is_revealed;
      NEW.revealed_to_user_ids := OLD.revealed_to_user_ids;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 3. Table public.profiles (Rôles ADMIN / USER + permission Bingo Book)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('ADMIN', 'USER')),
  can_edit_bingo_book BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS can_edit_bingo_book BOOLEAN NOT NULL DEFAULT false;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_prevent_role_escalation ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_role_escalation();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username, role, can_edit_bingo_book)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
    'USER',
    false
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_public" ON public.profiles;
CREATE POLICY "profiles_select_public"
  ON public.profiles
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles
  FOR INSERT
  WITH CHECK (auth.uid() = id AND role = 'USER' AND can_edit_bingo_book = false);

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin"
  ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

-- ============================================================================
-- 4. Tables public.access_tokens & public.token_redemptions + RPC redeem_bingo_token
-- ============================================================================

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

-- ============================================================================
-- 5. Table public.students (Classement de l'Académie Shining Diamond)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  rank INTEGER CHECK (rank IS NULL OR rank >= 0),
  initial_score INTEGER,
  school_class TEXT,
  race TEXT,
  race_confirmed BOOLEAN NOT NULL DEFAULT false,
  deity TEXT,
  deity_tier TEXT CHECK (deity_tier IS NULL OR deity_tier IN ('Majeur', 'Mineur', 'Aucun')),
  deity_confirmed BOOLEAN NOT NULL DEFAULT false,
  role_title TEXT,
  summary TEXT,
  player_notes TEXT,
  backstory TEXT,
  personality TEXT,
  abilities TEXT,
  stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  tags TEXT[] NOT NULL DEFAULT '{}',
  avatar_url TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS deity_confirmed BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS race_confirmed BOOLEAN NOT NULL DEFAULT false;

DROP TRIGGER IF EXISTS trg_students_protect_race_confirmed ON public.students;
CREATE TRIGGER trg_students_protect_race_confirmed
  BEFORE INSERT OR UPDATE ON public.students
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_student_race_confirmed();

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.students'::regclass
      AND conname = 'students_rank_check'
  ) THEN
    ALTER TABLE public.students DROP CONSTRAINT students_rank_check;
  END IF;
  ALTER TABLE public.students
    ADD CONSTRAINT students_rank_check
    CHECK (rank IS NULL OR rank >= 0);
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pg_publication.pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'students'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.students;
    END IF;
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_students_rank ON public.students (rank ASC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_students_school_class ON public.students (school_class);
CREATE INDEX IF NOT EXISTS idx_students_race ON public.students (race);

DROP TRIGGER IF EXISTS trg_students_updated_at ON public.students;
CREATE TRIGGER trg_students_updated_at
  BEFORE UPDATE ON public.students
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_students_protect_deity_confirmed ON public.students;
CREATE TRIGGER trg_students_protect_deity_confirmed
  BEFORE UPDATE ON public.students
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_student_deity_confirmed();

ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "students_select_all" ON public.students;
CREATE POLICY "students_select_all"
  ON public.students
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "students_insert_authenticated" ON public.students;
CREATE POLICY "students_insert_authenticated"
  ON public.students
  FOR INSERT
  WITH CHECK (
    auth.role() = 'authenticated'
    AND (deity_confirmed = false OR public.is_admin())
  );

DROP POLICY IF EXISTS "students_update_authenticated" ON public.students;
CREATE POLICY "students_update_authenticated"
  ON public.students
  FOR UPDATE
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "students_delete_admin" ON public.students;
CREATE POLICY "students_delete_admin"
  ON public.students
  FOR DELETE
  USING (public.is_admin());

-- ============================================================================
-- 6. Table public.student_gm_notes (Notes secrètes MJ — Anti-spoiler RLS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.student_gm_notes (
  student_id UUID PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE,
  inspiration_ref TEXT,
  gm_deity TEXT,
  gm_deity_tier TEXT CHECK (gm_deity_tier IS NULL OR gm_deity_tier IN ('Majeur', 'Mineur', 'Aucun')),
  gm_race TEXT,
  gm_rank INTEGER CHECK (gm_rank IS NULL OR gm_rank >= 0),
  gm_stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  gm_backstory TEXT,
  gm_personality TEXT,
  gm_abilities TEXT,
  secret_notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.student_gm_notes
  ADD COLUMN IF NOT EXISTS gm_deity TEXT;
ALTER TABLE public.student_gm_notes
  ADD COLUMN IF NOT EXISTS gm_deity_tier TEXT;
ALTER TABLE public.student_gm_notes
  ADD COLUMN IF NOT EXISTS gm_rank INTEGER;
ALTER TABLE public.student_gm_notes
  ADD COLUMN IF NOT EXISTS gm_race TEXT;

DROP TRIGGER IF EXISTS trg_student_gm_notes_updated_at ON public.student_gm_notes;
CREATE TRIGGER trg_student_gm_notes_updated_at
  BEFORE UPDATE ON public.student_gm_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.student_gm_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "student_gm_notes_admin_only" ON public.student_gm_notes;
CREATE POLICY "student_gm_notes_admin_only"
  ON public.student_gm_notes
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 7. Table public.top10_powers (Stèle des 10 Grandes Puissances)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.top10_powers (
  rank INTEGER PRIMARY KEY CHECK (rank BETWEEN 1 AND 10),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  name TEXT NOT NULL,
  epithet TEXT,
  race TEXT,
  affiliation TEXT,
  public_lore TEXT,
  revealed_lore TEXT,
  logo_path TEXT NOT NULL,
  silhouette_path TEXT NOT NULL,
  illustration_path TEXT NOT NULL,
  custom_image_url TEXT,
  is_revealed BOOLEAN NOT NULL DEFAULT false,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_top10_powers_updated_at ON public.top10_powers;
CREATE TRIGGER trg_top10_powers_updated_at
  BEFORE UPDATE ON public.top10_powers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.top10_powers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "top10_powers_select_all" ON public.top10_powers;
CREATE POLICY "top10_powers_select_all"
  ON public.top10_powers
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "top10_powers_insert_admin" ON public.top10_powers;
CREATE POLICY "top10_powers_insert_admin"
  ON public.top10_powers
  FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "top10_powers_update_admin" ON public.top10_powers;
CREATE POLICY "top10_powers_update_admin"
  ON public.top10_powers
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "top10_powers_delete_admin" ON public.top10_powers;
CREATE POLICY "top10_powers_delete_admin"
  ON public.top10_powers
  FOR DELETE
  USING (public.is_admin());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pg_publication.pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'top10_powers'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.top10_powers;
    END IF;
  END IF;
END;
$$;

-- ============================================================================
-- 8. Table public.top10_gm_secrets (Secrets MJ du Top 10 — Anti-spoiler RLS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.top10_gm_secrets (
  power_rank INTEGER PRIMARY KEY REFERENCES public.top10_powers(rank) ON DELETE CASCADE,
  true_name TEXT,
  inspiration_ref TEXT,
  secret_notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_top10_gm_secrets_updated_at ON public.top10_gm_secrets;
CREATE TRIGGER trg_top10_gm_secrets_updated_at
  BEFORE UPDATE ON public.top10_gm_secrets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.top10_gm_secrets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "top10_gm_secrets_admin_only" ON public.top10_gm_secrets;
CREATE POLICY "top10_gm_secrets_admin_only"
  ON public.top10_gm_secrets
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 9. Tables public.bingo_books & public.codex_entries (Codex / Bingo Books personnels)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.bingo_books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  is_shared BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bingo_books_owner_id ON public.bingo_books (owner_id);
CREATE INDEX IF NOT EXISTS idx_bingo_books_is_shared ON public.bingo_books (is_shared);

DROP TRIGGER IF EXISTS trg_bingo_books_updated_at ON public.bingo_books;
CREATE TRIGGER trg_bingo_books_updated_at
  BEFORE UPDATE ON public.bingo_books
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.bingo_books ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bingo_books_select_own_shared_or_admin" ON public.bingo_books;
CREATE POLICY "bingo_books_select_own_shared_or_admin"
  ON public.bingo_books
  FOR SELECT
  USING (
    public.is_admin()
    OR owner_id = auth.uid()
    OR (is_shared = true AND auth.role() = 'authenticated')
  );

DROP POLICY IF EXISTS "bingo_books_insert_holder" ON public.bingo_books;
CREATE POLICY "bingo_books_insert_holder"
  ON public.bingo_books
  FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (owner_id = auth.uid() AND public.can_edit_bingo_book())
  );

DROP POLICY IF EXISTS "bingo_books_update_owner_or_admin" ON public.bingo_books;
CREATE POLICY "bingo_books_update_owner_or_admin"
  ON public.bingo_books
  FOR UPDATE
  USING (
    public.is_admin()
    OR (owner_id = auth.uid() AND public.can_edit_bingo_book())
  )
  WITH CHECK (
    public.is_admin()
    OR (owner_id = auth.uid() AND public.can_edit_bingo_book())
  );

DROP POLICY IF EXISTS "bingo_books_delete_owner_or_admin" ON public.bingo_books;
CREATE POLICY "bingo_books_delete_owner_or_admin"
  ON public.bingo_books
  FOR DELETE
  USING (
    public.is_admin()
    OR (owner_id = auth.uid() AND public.can_edit_bingo_book())
  );

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pg_publication.pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'bingo_books'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.bingo_books;
    END IF;
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.codex_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bingo_book_id UUID REFERENCES public.bingo_books(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'bingo_book' CHECK (category IN ('bingo_book', 'lore', 'faction', 'rumeur', 'lieu', 'autre')),
  content TEXT NOT NULL,
  threat_level TEXT CHECK (threat_level IS NULL OR threat_level IN ('Inconnu', 'Faible', 'Modéré', 'Élevé', 'Critique', 'Calamité')),
  tags TEXT[] NOT NULL DEFAULT '{}',
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('shared', 'private')),
  student_id UUID REFERENCES public.students(id) ON DELETE SET NULL,
  npc_id UUID REFERENCES public.npcs(id) ON DELETE SET NULL,
  power_rank INTEGER REFERENCES public.top10_powers(rank) ON DELETE SET NULL,
  image_url TEXT,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_codex_bingo_book_id ON public.codex_entries (bingo_book_id);
CREATE INDEX IF NOT EXISTS idx_codex_student_id ON public.codex_entries (student_id);
CREATE INDEX IF NOT EXISTS idx_codex_npc_id ON public.codex_entries (npc_id);
CREATE INDEX IF NOT EXISTS idx_codex_power_rank ON public.codex_entries (power_rank);
CREATE INDEX IF NOT EXISTS idx_codex_author_id ON public.codex_entries (author_id);
CREATE INDEX IF NOT EXISTS idx_codex_visibility ON public.codex_entries (visibility);
CREATE INDEX IF NOT EXISTS idx_codex_created_at ON public.codex_entries (created_at DESC);

DROP TRIGGER IF EXISTS trg_codex_entries_updated_at ON public.codex_entries;
CREATE TRIGGER trg_codex_entries_updated_at
  BEFORE UPDATE ON public.codex_entries
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.codex_entries ENABLE ROW LEVEL SECURITY;

-- Lecture : ADMIN, auteur, ou entrées shared dans un Bingo Book partagé (ou legacy sans carnet)
DROP POLICY IF EXISTS "codex_select_shared_or_owner_or_admin" ON public.codex_entries;
DROP POLICY IF EXISTS "codex_select_authenticated_or_owner_or_admin" ON public.codex_entries;
CREATE POLICY "codex_select_authenticated_or_owner_or_admin"
  ON public.codex_entries
  FOR SELECT
  USING (
    public.is_admin()
    OR author_id = auth.uid()
    OR (
      auth.role() = 'authenticated'
      AND visibility = 'shared'
      AND (
        bingo_book_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.bingo_books b
          WHERE b.id = bingo_book_id
            AND (b.is_shared = true OR b.owner_id = auth.uid())
        )
      )
    )
  );

DROP POLICY IF EXISTS "codex_insert_authenticated" ON public.codex_entries;
DROP POLICY IF EXISTS "codex_insert_bingo_holder" ON public.codex_entries;
CREATE POLICY "codex_insert_bingo_holder"
  ON public.codex_entries
  FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (
      public.can_edit_bingo_book()
      AND author_id = auth.uid()
      AND (
        bingo_book_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.bingo_books b
          WHERE b.id = bingo_book_id
            AND b.owner_id = auth.uid()
        )
      )
    )
  );

DROP POLICY IF EXISTS "codex_update_owner_or_admin" ON public.codex_entries;
DROP POLICY IF EXISTS "codex_update_bingo_holder_or_admin" ON public.codex_entries;
CREATE POLICY "codex_update_bingo_holder_or_admin"
  ON public.codex_entries
  FOR UPDATE
  USING (
    public.is_admin()
    OR (
      author_id = auth.uid()
      AND public.can_edit_bingo_book()
      AND (
        bingo_book_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.bingo_books b
          WHERE b.id = bingo_book_id
            AND b.owner_id = auth.uid()
        )
      )
    )
  )
  WITH CHECK (
    public.is_admin()
    OR (
      author_id = auth.uid()
      AND public.can_edit_bingo_book()
      AND (
        bingo_book_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.bingo_books b
          WHERE b.id = bingo_book_id
            AND b.owner_id = auth.uid()
        )
      )
    )
  );

DROP POLICY IF EXISTS "codex_delete_owner_or_admin" ON public.codex_entries;
DROP POLICY IF EXISTS "codex_delete_bingo_holder_or_admin" ON public.codex_entries;
CREATE POLICY "codex_delete_bingo_holder_or_admin"
  ON public.codex_entries
  FOR DELETE
  USING (
    public.is_admin()
    OR (
      author_id = auth.uid()
      AND public.can_edit_bingo_book()
      AND (
        bingo_book_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.bingo_books b
          WHERE b.id = bingo_book_id
            AND b.owner_id = auth.uid()
        )
      )
    )
  );

-- ============================================================================
-- 10. Tables public.npcs & public.npc_gm_notes (Glossaire PNJ)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.npcs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Autre',
  role_title TEXT,
  affiliation TEXT,
  race TEXT,
  race_confirmed BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'Vivant' CHECK (status IN ('Vivant', 'Disparu', 'Décédé', 'Inconnu')),
  avatar_url TEXT,
  public_summary TEXT,
  player_notes TEXT,
  is_revealed BOOLEAN NOT NULL DEFAULT false,
  revealed_to_user_ids UUID[] NOT NULL DEFAULT '{}',
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.npcs
  ADD COLUMN IF NOT EXISTS revealed_to_user_ids UUID[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_npcs_category ON public.npcs (category);
CREATE INDEX IF NOT EXISTS idx_npcs_is_revealed ON public.npcs (is_revealed);
CREATE INDEX IF NOT EXISTS idx_npcs_status ON public.npcs (status);
CREATE INDEX IF NOT EXISTS idx_npcs_revealed_to ON public.npcs USING GIN (revealed_to_user_ids);

DROP TRIGGER IF EXISTS trg_npcs_updated_at ON public.npcs;
CREATE TRIGGER trg_npcs_updated_at
  BEFORE UPDATE ON public.npcs
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_npcs_protect_visibility ON public.npcs;
CREATE TRIGGER trg_npcs_protect_visibility
  BEFORE INSERT OR UPDATE ON public.npcs
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_npc_visibility();

ALTER TABLE public.npcs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "npcs_select_revealed_or_admin" ON public.npcs;
CREATE POLICY "npcs_select_revealed_or_admin"
  ON public.npcs
  FOR SELECT
  USING (
    public.is_admin()
    OR is_revealed = true
    OR (auth.uid() IS NOT NULL AND auth.uid() = ANY(revealed_to_user_ids))
    OR created_by = auth.uid()
  );

DROP POLICY IF EXISTS "npcs_insert_authenticated" ON public.npcs;
CREATE POLICY "npcs_insert_authenticated"
  ON public.npcs
  FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (
      auth.role() = 'authenticated'
      AND is_revealed = true
      AND COALESCE(array_length(revealed_to_user_ids, 1), 0) = 0
    )
  );

DROP POLICY IF EXISTS "npcs_update_revealed_or_admin" ON public.npcs;
CREATE POLICY "npcs_update_revealed_or_admin"
  ON public.npcs
  FOR UPDATE
  USING (
    public.is_admin()
    OR (
      auth.role() = 'authenticated'
      AND (
        is_revealed = true
        OR (auth.uid() IS NOT NULL AND auth.uid() = ANY(revealed_to_user_ids))
        OR created_by = auth.uid()
      )
    )
  )
  WITH CHECK (
    public.is_admin()
    OR (
      auth.role() = 'authenticated'
      AND (
        is_revealed = true
        OR (auth.uid() IS NOT NULL AND auth.uid() = ANY(revealed_to_user_ids))
        OR created_by = auth.uid()
      )
    )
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
  gm_race TEXT,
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

ALTER TABLE public.npcs
  ADD COLUMN IF NOT EXISTS race_confirmed BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.npc_gm_notes
  ADD COLUMN IF NOT EXISTS gm_race TEXT;

DROP TRIGGER IF EXISTS trg_npcs_protect_race_confirmed ON public.npcs;
CREATE TRIGGER trg_npcs_protect_race_confirmed
  BEFORE INSERT OR UPDATE ON public.npcs
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_npc_race_confirmed();

ALTER TABLE public.npc_gm_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "npc_gm_notes_admin_only" ON public.npc_gm_notes;
CREATE POLICY "npc_gm_notes_admin_only"
  ON public.npc_gm_notes
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 11. Table public.entity_relations (Graphe unifié Élèves / PNJ / Top 10)
-- ============================================================================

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
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private', 'gm_only')),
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
  USING (
    public.is_admin()
    OR visibility = 'public'
    OR (visibility = 'private' AND created_by = auth.uid())
  );

DROP POLICY IF EXISTS "entity_relations_insert_authenticated" ON public.entity_relations;
CREATE POLICY "entity_relations_insert_authenticated"
  ON public.entity_relations
  FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (
      auth.role() = 'authenticated'
      AND visibility IN ('public', 'private')
      AND created_by = auth.uid()
    )
  );

DROP POLICY IF EXISTS "entity_relations_update_owner_or_admin" ON public.entity_relations;
CREATE POLICY "entity_relations_update_owner_or_admin"
  ON public.entity_relations
  FOR UPDATE
  USING (
    public.is_admin()
    OR (visibility IN ('public', 'private') AND created_by = auth.uid())
  )
  WITH CHECK (
    public.is_admin()
    OR (visibility IN ('public', 'private') AND created_by = auth.uid())
  );

DROP POLICY IF EXISTS "entity_relations_delete_owner_or_admin" ON public.entity_relations;
CREATE POLICY "entity_relations_delete_owner_or_admin"
  ON public.entity_relations
  FOR DELETE
  USING (
    public.is_admin()
    OR (visibility IN ('public', 'private') AND created_by = auth.uid())
  );

-- ============================================================================
-- 11b. Table public.entity_notes (Notes partagées par défaut + option Privée)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.entity_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('student', 'npc', 'power', 'organization')),
  entity_id TEXT NOT NULL,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  is_private BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_entity_notes_entity ON public.entity_notes (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_entity_notes_author_id ON public.entity_notes (author_id);

DROP TRIGGER IF EXISTS trg_entity_notes_updated_at ON public.entity_notes;
CREATE TRIGGER trg_entity_notes_updated_at
  BEFORE UPDATE ON public.entity_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.entity_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "entity_notes_select_shared_or_owner_or_admin" ON public.entity_notes;
CREATE POLICY "entity_notes_select_shared_or_owner_or_admin"
  ON public.entity_notes
  FOR SELECT
  USING (
    public.is_admin()
    OR (is_private = false AND auth.role() = 'authenticated')
    OR author_id = auth.uid()
  );

DROP POLICY IF EXISTS "entity_notes_insert_authenticated" ON public.entity_notes;
CREATE POLICY "entity_notes_insert_authenticated"
  ON public.entity_notes
  FOR INSERT
  WITH CHECK (
    auth.role() = 'authenticated'
    AND author_id = auth.uid()
  );

DROP POLICY IF EXISTS "entity_notes_update_owner_or_admin" ON public.entity_notes;
CREATE POLICY "entity_notes_update_owner_or_admin"
  ON public.entity_notes
  FOR UPDATE
  USING (public.is_admin() OR author_id = auth.uid())
  WITH CHECK (public.is_admin() OR author_id = auth.uid());

DROP POLICY IF EXISTS "entity_notes_delete_owner_or_admin" ON public.entity_notes;
CREATE POLICY "entity_notes_delete_owner_or_admin"
  ON public.entity_notes
  FOR DELETE
  USING (public.is_admin() OR author_id = auth.uid());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'entity_notes'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.entity_notes;
    END IF;
  END IF;
END;
$$;

-- ============================================================================
-- 12. Chantier 1 : Registre des portraits & RPC auto-résolution anti-spoiler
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
-- 13. Chantier 2 : Organisations, Membres & Extension entity_relations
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
  revealed_to_user_ids UUID[] NOT NULL DEFAULT '{}',
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS revealed_to_user_ids UUID[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_organizations_type ON public.organizations (org_type);
CREATE INDEX IF NOT EXISTS idx_organizations_is_revealed ON public.organizations (is_revealed);
CREATE INDEX IF NOT EXISTS idx_organizations_revealed_to ON public.organizations USING GIN (revealed_to_user_ids);

DROP TRIGGER IF EXISTS trg_organizations_updated_at ON public.organizations;
CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_organizations_protect_visibility ON public.organizations;
CREATE TRIGGER trg_organizations_protect_visibility
  BEFORE INSERT OR UPDATE ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_organization_visibility();

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "organizations_select_revealed_or_admin" ON public.organizations;
CREATE POLICY "organizations_select_revealed_or_admin"
  ON public.organizations
  FOR SELECT
  USING (
    public.is_admin()
    OR is_revealed = true
    OR (auth.uid() IS NOT NULL AND auth.uid() = ANY(revealed_to_user_ids))
    OR created_by = auth.uid()
  );

DROP POLICY IF EXISTS "organizations_insert_authenticated" ON public.organizations;
CREATE POLICY "organizations_insert_authenticated"
  ON public.organizations
  FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (
      auth.role() = 'authenticated'
      AND is_revealed = true
      AND COALESCE(array_length(revealed_to_user_ids, 1), 0) = 0
    )
  );

DROP POLICY IF EXISTS "organizations_update_revealed_or_admin" ON public.organizations;
CREATE POLICY "organizations_update_revealed_or_admin"
  ON public.organizations
  FOR UPDATE
  USING (
    public.is_admin()
    OR (
      auth.role() = 'authenticated'
      AND (
        is_revealed = true
        OR (auth.uid() IS NOT NULL AND auth.uid() = ANY(revealed_to_user_ids))
        OR created_by = auth.uid()
      )
    )
  )
  WITH CHECK (
    public.is_admin()
    OR (
      auth.role() = 'authenticated'
      AND (
        is_revealed = true
        OR (auth.uid() IS NOT NULL AND auth.uid() = ANY(revealed_to_user_ids))
        OR created_by = auth.uid()
      )
    )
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
  USING (
    public.is_admin()
    OR (
      visibility = 'public'
      AND EXISTS (
        SELECT 1
        FROM public.organizations o
        WHERE o.id = organization_members.organization_id
          AND (
            o.is_revealed = true
            OR (auth.uid() IS NOT NULL AND auth.uid() = ANY(o.revealed_to_user_ids))
            OR o.created_by = auth.uid()
          )
      )
    )
  );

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
        'Allié', 'Rival', 'Ennemi', 'Famille', 'Maître / Élève', 'Amour',
        'Mentor', 'Collègue', 'Suspect', 'Membre', 'Chef', 'Autre'
      )
    );
END;
$$;

-- ============================================================================
-- 14. Chantier 3 : Tournois (Multi-tournois + Interclasse interactif + Draft)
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
  is_visible_to_players BOOLEAN NOT NULL DEFAULT false,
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
DROP POLICY IF EXISTS "tournaments_select_visible_or_admin" ON public.tournaments;
CREATE POLICY "tournaments_select_visible_or_admin"
  ON public.tournaments
  FOR SELECT
  USING (
    public.is_admin()
    OR (is_visible_to_players = true AND status IN ('completed', 'ongoing'))
  );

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
  npc_id UUID REFERENCES public.npcs(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  school_class TEXT,
  rank INTEGER,
  avatar_url TEXT,
  eliminated_at_stage_order INTEGER,
  repeched_at_stage_order INTEGER,
  entered_at_stage_order INTEGER NOT NULL DEFAULT 0,
  is_lcq_wildcard BOOLEAN NOT NULL DEFAULT false,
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
DROP POLICY IF EXISTS "tournament_participants_select_visible_or_admin" ON public.tournament_participants;
CREATE POLICY "tournament_participants_select_visible_or_admin"
  ON public.tournament_participants
  FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.tournaments t
      WHERE t.id = tournament_id
        AND t.is_visible_to_players = true
        AND t.status IN ('completed', 'ongoing')
    )
  );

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
DROP POLICY IF EXISTS "tournament_draft_picks_select_visible_or_admin" ON public.tournament_draft_picks;
CREATE POLICY "tournament_draft_picks_select_visible_or_admin"
  ON public.tournament_draft_picks
  FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.tournaments t
      WHERE t.id = tournament_id
        AND t.is_visible_to_players = true
        AND t.status IN ('completed', 'ongoing')
    )
  );

DROP POLICY IF EXISTS "tournament_draft_picks_admin_write" ON public.tournament_draft_picks;
CREATE POLICY "tournament_draft_picks_admin_write"
  ON public.tournament_draft_picks
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.tournament_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 8),
  match_number INTEGER NOT NULL CHECK (match_number BETWEEN 1 AND 32),
  round_label TEXT,
  participant_a_id UUID REFERENCES public.tournament_participants(id) ON DELETE SET NULL,
  participant_b_id UUID REFERENCES public.tournament_participants(id) ON DELETE SET NULL,
  winner_id UUID REFERENCES public.tournament_participants(id) ON DELETE SET NULL,
  score_a INTEGER,
  score_b INTEGER,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'forfeit', 'double_forfeit')),
  forfeit_side TEXT CHECK (forfeit_side IS NULL OR forfeit_side IN ('a', 'b', 'both')),
  match_note TEXT,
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
DROP POLICY IF EXISTS "tournament_matches_select_visible_or_admin" ON public.tournament_matches;
CREATE POLICY "tournament_matches_select_visible_or_admin"
  ON public.tournament_matches
  FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.tournaments t
      WHERE t.id = tournament_id
        AND t.is_visible_to_players = true
        AND t.status IN ('completed', 'ongoing')
    )
  );

DROP POLICY IF EXISTS "tournament_matches_admin_write" ON public.tournament_matches;
CREATE POLICY "tournament_matches_admin_write"
  ON public.tournament_matches
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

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
      'tournament_matches',
      'tournament_smash_loadouts'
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
-- 15. Chantier 4 : Fiches de Personnage (Mode Vue Skill Sheet, privé par joueur)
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

-- ============================================================================
-- 16. Bucket Supabase Storage (jdr-media) pour les images uploadées
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'jdr-media',
  'jdr-media',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "jdr_media_public_read" ON storage.objects;
CREATE POLICY "jdr_media_public_read"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'jdr-media');

DROP POLICY IF EXISTS "jdr_media_authenticated_insert" ON storage.objects;
CREATE POLICY "jdr_media_authenticated_insert"
  ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id = 'jdr-media' AND auth.role() = 'authenticated');

DROP POLICY IF EXISTS "jdr_media_owner_or_admin_update" ON storage.objects;
CREATE POLICY "jdr_media_owner_or_admin_update"
  ON storage.objects
  FOR UPDATE
  USING (bucket_id = 'jdr-media' AND (auth.uid() = owner OR public.is_admin()))
  WITH CHECK (bucket_id = 'jdr-media' AND (auth.uid() = owner OR public.is_admin()));

DROP POLICY IF EXISTS "jdr_media_owner_or_admin_delete" ON storage.objects;
CREATE POLICY "jdr_media_owner_or_admin_delete"
  ON storage.objects
  FOR DELETE
  USING (bucket_id = 'jdr-media' AND (auth.uid() = owner OR public.is_admin()));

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

-- ============================================================================
-- 17. Module « Chroniques » (Livres POV, Chapitres .md & Lien secret)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.chronicle_books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  pov_character TEXT,
  author_name TEXT,
  synopsis TEXT,
  cover_url TEXT,
  accent_color TEXT NOT NULL DEFAULT '#38bdf8',
  visibility TEXT NOT NULL DEFAULT 'gm_only'
    CHECK (visibility IN ('gm_only', 'targeted', 'players', 'public')),
  revealed_to_user_ids UUID[] NOT NULL DEFAULT '{}',
  share_link_enabled BOOLEAN NOT NULL DEFAULT false,
  share_token TEXT UNIQUE NOT NULL DEFAULT substring(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 16),
  allow_epub_export BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chronicle_books_slug ON public.chronicle_books (slug);
CREATE INDEX IF NOT EXISTS idx_chronicle_books_visibility ON public.chronicle_books (visibility);
CREATE INDEX IF NOT EXISTS idx_chronicle_books_revealed_to ON public.chronicle_books USING GIN (revealed_to_user_ids);

DROP TRIGGER IF EXISTS trg_chronicle_books_updated_at ON public.chronicle_books;
CREATE TRIGGER trg_chronicle_books_updated_at
  BEFORE UPDATE ON public.chronicle_books
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.chronicle_chapters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id UUID NOT NULL REFERENCES public.chronicle_books(id) ON DELETE CASCADE,
  chapter_number INTEGER NOT NULL CHECK (chapter_number >= 1),
  title TEXT NOT NULL,
  content_md TEXT NOT NULL,
  word_count INTEGER NOT NULL DEFAULT 0,
  reading_time_min INTEGER NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (book_id, chapter_number)
);

CREATE INDEX IF NOT EXISTS idx_chronicle_chapters_book_order
  ON public.chronicle_chapters (book_id, chapter_number);

DROP TRIGGER IF EXISTS trg_chronicle_chapters_updated_at ON public.chronicle_chapters;
CREATE TRIGGER trg_chronicle_chapters_updated_at
  BEFORE UPDATE ON public.chronicle_chapters
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.chronicle_books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chronicle_chapters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "chronicle_books_select_visible" ON public.chronicle_books;
CREATE POLICY "chronicle_books_select_visible"
  ON public.chronicle_books
  FOR SELECT
  USING (
    public.is_admin()
    OR visibility = 'public'
    OR (auth.uid() IS NOT NULL AND visibility = 'players')
    OR (auth.uid() IS NOT NULL AND visibility = 'targeted' AND auth.uid() = ANY(revealed_to_user_ids))
  );

DROP POLICY IF EXISTS "chronicle_books_insert_admin" ON public.chronicle_books;
CREATE POLICY "chronicle_books_insert_admin"
  ON public.chronicle_books
  FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "chronicle_books_update_admin" ON public.chronicle_books;
CREATE POLICY "chronicle_books_update_admin"
  ON public.chronicle_books
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "chronicle_books_delete_admin" ON public.chronicle_books;
CREATE POLICY "chronicle_books_delete_admin"
  ON public.chronicle_books
  FOR DELETE
  USING (public.is_admin());

DROP POLICY IF EXISTS "chronicle_chapters_select_visible" ON public.chronicle_chapters;
CREATE POLICY "chronicle_chapters_select_visible"
  ON public.chronicle_chapters
  FOR SELECT
  USING (
    public.is_admin()
    OR (
      is_published = true
      AND EXISTS (
        SELECT 1
        FROM public.chronicle_books b
        WHERE b.id = chronicle_chapters.book_id
          AND (
            b.visibility = 'public'
            OR (auth.uid() IS NOT NULL AND b.visibility = 'players')
            OR (auth.uid() IS NOT NULL AND b.visibility = 'targeted' AND auth.uid() = ANY(b.revealed_to_user_ids))
          )
      )
    )
  );

DROP POLICY IF EXISTS "chronicle_chapters_insert_admin" ON public.chronicle_chapters;
CREATE POLICY "chronicle_chapters_insert_admin"
  ON public.chronicle_chapters
  FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "chronicle_chapters_update_admin" ON public.chronicle_chapters;
CREATE POLICY "chronicle_chapters_update_admin"
  ON public.chronicle_chapters
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "chronicle_chapters_delete_admin" ON public.chronicle_chapters;
CREATE POLICY "chronicle_chapters_delete_admin"
  ON public.chronicle_chapters
  FOR DELETE
  USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.get_chronicle_book_by_share_link(
  p_slug TEXT,
  p_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_book public.chronicle_books%ROWTYPE;
  v_chapters JSONB;
BEGIN
  SELECT * INTO v_book
  FROM public.chronicle_books
  WHERE slug = p_slug
    AND (
      visibility = 'public'
      OR (share_link_enabled = true AND p_token IS NOT NULL AND share_token = p_token)
    )
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(
    jsonb_agg(to_jsonb(c) ORDER BY c.chapter_number ASC),
    '[]'::jsonb
  )
  INTO v_chapters
  FROM public.chronicle_chapters c
  WHERE c.book_id = v_book.id
    AND c.is_published = true;

  RETURN jsonb_build_object(
    'book', (to_jsonb(v_book) - 'revealed_to_user_ids' - 'share_token'),
    'chapters', v_chapters
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_chronicle_book_by_share_link(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_chronicle_book_by_share_link(TEXT, TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.reorder_chronicle_chapters(
  p_book_id UUID,
  p_ordered_ids UUID[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
  v_pos INTEGER := 1;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Réservé au MJ (ADMIN).';
  END IF;

  UPDATE public.chronicle_chapters
  SET chapter_number = chapter_number + 100000
  WHERE book_id = p_book_id;

  FOREACH v_id IN ARRAY p_ordered_ids LOOP
    UPDATE public.chronicle_chapters
    SET chapter_number = v_pos
    WHERE id = v_id AND book_id = p_book_id;
    v_pos := v_pos + 1;
  END LOOP;

  FOR v_id IN
    SELECT id FROM public.chronicle_chapters
    WHERE book_id = p_book_id AND chapter_number >= 100000
    ORDER BY chapter_number ASC
  LOOP
    UPDATE public.chronicle_chapters
    SET chapter_number = v_pos
    WHERE id = v_id AND book_id = p_book_id;
    v_pos := v_pos + 1;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.reorder_chronicle_chapters(UUID, UUID[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reorder_chronicle_chapters(UUID, UUID[]) TO authenticated;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pg_publication.pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY ARRAY['chronicle_books', 'chronicle_chapters'] LOOP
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
-- 13. Pour passer votre compte MJ en ADMIN après votre première inscription :
-- ============================================================================
-- UPDATE public.profiles
-- SET role = 'ADMIN'
-- WHERE id = (SELECT id FROM auth.users WHERE email = 'votre-email@exemple.com');
