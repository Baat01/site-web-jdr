-- ============================================================================
-- Migration v5 : Rang #0 (Isana), gm_rank côté MJ & Realtime sur public.students
-- Idempotente : peut être exécutée plusieurs fois sans risque sur v4.
-- ============================================================================

-- 1. Autoriser le rang 0 sur public.students (pour le rang secret #0 d'Isana)
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.students'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%rank%'
      AND conname NOT ILIKE '%deity%'
  LOOP
    EXECUTE format('ALTER TABLE public.students DROP CONSTRAINT %I', c.conname);
  END LOOP;

  ALTER TABLE public.students
    ADD CONSTRAINT students_rank_check
    CHECK (rank IS NULL OR rank >= 0);
END;
$$;

-- 2. Ajouter gm_rank côté MJ dans public.student_gm_notes
ALTER TABLE public.student_gm_notes
  ADD COLUMN IF NOT EXISTS gm_rank INTEGER;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.student_gm_notes'::regclass
      AND conname = 'student_gm_notes_gm_rank_check'
  ) THEN
    ALTER TABLE public.student_gm_notes DROP CONSTRAINT student_gm_notes_gm_rank_check;
  END IF;

  ALTER TABLE public.student_gm_notes
    ADD CONSTRAINT student_gm_notes_gm_rank_check
    CHECK (gm_rank IS NULL OR gm_rank >= 0);
END;
$$;

-- 3. Activer Supabase Realtime sur public.students (révélation en direct du rang #0)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'students'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.students;
    END IF;
  END IF;
END;
$$;

-- 4. Table public.entity_notes (Notes partagées par défaut avec option Privée)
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

-- 5. Étendre public.entity_relations pour supporter la visibilité 'private'
DO $$
DECLARE
  c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.entity_relations'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%visibility%'
  LOOP
    EXECUTE format('ALTER TABLE public.entity_relations DROP CONSTRAINT %I', c.conname);
  END LOOP;

  ALTER TABLE public.entity_relations
    ADD CONSTRAINT entity_relations_visibility_check
    CHECK (visibility IN ('public', 'private', 'gm_only'));
END;
$$;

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
