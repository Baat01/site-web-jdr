-- ============================================================================
-- Migration v7 : Visibilité ciblée par joueur (revealed_to_user_ids) sur
--                public.npcs et public.organizations + nom canonique Cassie Selmore.
-- Idempotente : réexécutable sans risque sur v6.
-- ============================================================================

-- 1. Colonnes revealed_to_user_ids (UUID[] des joueurs autorisés même si is_revealed = false)
ALTER TABLE public.npcs
  ADD COLUMN IF NOT EXISTS revealed_to_user_ids UUID[] NOT NULL DEFAULT '{}';

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS revealed_to_user_ids UUID[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_npcs_revealed_to
  ON public.npcs USING GIN (revealed_to_user_ids);

CREATE INDEX IF NOT EXISTS idx_organizations_revealed_to
  ON public.organizations USING GIN (revealed_to_user_ids);

-- 2. Triggers anti-élévation : un joueur non-ADMIN ne peut jamais modifier
--    is_revealed ni revealed_to_user_ids sur un PNJ ou une organisation existante.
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

DROP TRIGGER IF EXISTS trg_npcs_protect_visibility ON public.npcs;
CREATE TRIGGER trg_npcs_protect_visibility
  BEFORE INSERT OR UPDATE ON public.npcs
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_npc_visibility();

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

DROP TRIGGER IF EXISTS trg_organizations_protect_visibility ON public.organizations;
CREATE TRIGGER trg_organizations_protect_visibility
  BEFORE INSERT OR UPDATE ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_organization_visibility();

-- 3. Mise à jour des politiques RLS sur public.npcs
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

-- 4. Mise à jour des politiques RLS sur public.organizations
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

-- 5. Politique SELECT de public.organization_members alignée avec la visibilité
--    de l'organisation parente (évite toute fuite de membres d'organisations cachées).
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

-- 6. S'assurer que npcs et organizations sont dans supabase_realtime
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'npcs'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.npcs;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'organizations'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.organizations;
    END IF;
  END IF;
END;
$$;

-- 7. Nom canonique public "Cassie Selmore" (sans "Cassiopée" côté public)
DO $$
DECLARE
  v_old_id UUID;
  v_new_id UUID;
BEGIN
  SELECT id INTO v_old_id FROM public.npcs WHERE slug = 'cassiopee-cassie-selmore' LIMIT 1;
  SELECT id INTO v_new_id FROM public.npcs WHERE slug = 'cassie-selmore' LIMIT 1;

  IF v_old_id IS NOT NULL AND v_new_id IS NULL THEN
    UPDATE public.npcs
    SET name = 'Cassie Selmore',
        slug = 'cassie-selmore'
    WHERE id = v_old_id;
  ELSIF v_old_id IS NOT NULL AND v_new_id IS NOT NULL THEN
    -- Préserver les relations et notes si les deux fiches coexistent
    UPDATE public.entity_relations SET source_id = v_new_id::text WHERE source_type = 'npc' AND source_id = v_old_id::text;
    UPDATE public.entity_relations SET target_id = v_new_id::text WHERE target_type = 'npc' AND target_id = v_old_id::text;
    UPDATE public.entity_notes SET entity_id = v_new_id::text WHERE entity_type = 'npc' AND entity_id = v_old_id::text;
    UPDATE public.organization_members SET entity_id = v_new_id::text WHERE entity_type = 'npc' AND entity_id = v_old_id::text;
    DELETE FROM public.npcs WHERE id = v_old_id;
  END IF;

  UPDATE public.npcs
  SET name = 'Cassie Selmore'
  WHERE slug = 'cassie-selmore' AND name <> 'Cassie Selmore';
END;
$$;
