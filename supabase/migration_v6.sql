-- ============================================================================
-- Migration v6 : Races anti-spoiler, Illisio sans Leukos, Baku/Lilin en Zingai,
--                et légendes publiques officielles de la Stèle Top 10.
-- Idempotente : réexécutable sans risque sur v5.
-- ============================================================================

-- 1. Colonnes race_confirmed (public) et gm_race (tables MJ uniquement)
ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS race_confirmed BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.npcs
  ADD COLUMN IF NOT EXISTS race_confirmed BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.student_gm_notes
  ADD COLUMN IF NOT EXISTS gm_race TEXT;

ALTER TABLE public.npc_gm_notes
  ADD COLUMN IF NOT EXISTS gm_race TEXT;

-- 2. Triggers serveur anti-élévation : seul un ADMIN peut confirmer une race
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

DROP TRIGGER IF EXISTS trg_students_protect_race_confirmed ON public.students;
CREATE TRIGGER trg_students_protect_race_confirmed
  BEFORE INSERT OR UPDATE ON public.students
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_student_race_confirmed();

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

DROP TRIGGER IF EXISTS trg_npcs_protect_race_confirmed ON public.npcs;
CREATE TRIGGER trg_npcs_protect_race_confirmed
  BEFORE INSERT OR UPDATE ON public.npcs
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_npc_race_confirmed();

-- 3. Activer Supabase Realtime sur public.npcs (révélation en direct des races PNJ)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'npcs'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.npcs;
    END IF;
  END IF;
END;
$$;

-- 4. Nom public d'Illisio SANS "Leukos"
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.students WHERE slug = 'illisio') THEN
    UPDATE public.students
    SET slug = 'illisio',
        name = 'Illisio'
    WHERE slug IN ('illisio-leukos', 'rael-leukos');
  ELSE
    UPDATE public.students
    SET name = 'Illisio'
    WHERE slug = 'illisio' AND name <> 'Illisio';
  END IF;

  UPDATE public.tournament_participants
  SET display_name = 'Illisio'
  WHERE display_name IN ('Illisio Leukos', 'Rael Leukos');
END;
$$;

-- 5. Retirer Baku et Lilin (Linlin) de public.students -> public.npcs (Zingai)
--    en re-pointant toutes leurs relations, notes, membres et entrées codex.
DO $$
DECLARE
  rec RECORD;
  v_npc_id UUID;
  v_target_slug TEXT;
  v_target_name TEXT;
BEGIN
  FOR rec IN
    SELECT * FROM public.students
    WHERE slug IN ('baku', 'lilin', 'linlin')
       OR lower(name) IN ('baku', 'lilin', 'linlin')
  LOOP
    IF lower(rec.name) = 'baku' OR rec.slug = 'baku' THEN
      v_target_slug := 'baku';
      v_target_name := 'Baku';
    ELSE
      v_target_slug := 'lilin';
      v_target_name := 'Lilin';
    END IF;

    SELECT id INTO v_npc_id
    FROM public.npcs
    WHERE slug = v_target_slug OR lower(name) = lower(v_target_name)
    LIMIT 1;

    IF v_npc_id IS NULL THEN
      INSERT INTO public.npcs (
        slug, name, category, role_title, affiliation, race, race_confirmed,
        status, avatar_url, public_summary, player_notes, is_revealed, created_by
      )
      VALUES (
        v_target_slug,
        v_target_name,
        'Zingai',
        'Zingai',
        NULL,
        NULL,
        false,
        'Vivant',
        rec.avatar_url,
        NULL,
        rec.player_notes,
        false,
        NULL
      )
      RETURNING id INTO v_npc_id;
    END IF;

    -- Assurer gm_race = 'Zingai' côté MJ
    INSERT INTO public.npc_gm_notes (npc_id, gm_race, gm_summary, source_section)
    VALUES (v_npc_id, 'Zingai', 'Zingai (transféré depuis la liste des élèves — v6)', 'Migration v6')
    ON CONFLICT (npc_id) DO UPDATE
    SET gm_race = COALESCE(public.npc_gm_notes.gm_race, 'Zingai');

    -- Re-pointer entity_relations
    UPDATE public.entity_relations
    SET source_type = 'npc', source_id = v_npc_id::text
    WHERE source_type = 'student' AND source_id = rec.id::text;

    UPDATE public.entity_relations
    SET target_type = 'npc', target_id = v_npc_id::text
    WHERE target_type = 'student' AND target_id = rec.id::text;

    -- Re-pointer organization_members
    UPDATE public.organization_members
    SET entity_type = 'npc', entity_id = v_npc_id::text
    WHERE entity_type = 'student' AND entity_id = rec.id::text;

    -- Re-pointer entity_notes
    UPDATE public.entity_notes
    SET entity_type = 'npc', entity_id = v_npc_id::text
    WHERE entity_type = 'student' AND entity_id = rec.id::text;

    -- Re-pointer codex_entries
    UPDATE public.codex_entries
    SET student_id = NULL, npc_id = v_npc_id
    WHERE student_id = rec.id;

    -- Supprimer l'ancienne entrée élève
    DELETE FROM public.students WHERE id = rec.id;
  END LOOP;
END;
$$;

-- 6. Stèle Top 10 : archiver les anciens exploits dans top10_gm_secrets et
--    remplacer public_lore par les 10 légendes officielles (sans spoiler).
DO $$
DECLARE
  p RECORD;
  v_archive TEXT;
BEGIN
  FOR p IN SELECT rank, public_lore, revealed_lore FROM public.top10_powers LOOP
    v_archive := NULL;
    IF p.public_lore IS NOT NULL AND p.public_lore <> '' THEN
      v_archive := '[Archive v6 — ancien public_lore] ' || p.public_lore;
    END IF;
    IF p.revealed_lore IS NOT NULL AND p.revealed_lore <> '' THEN
      v_archive := COALESCE(v_archive || E'\n\n', '') || '[Archive v6 — ancien revealed_lore] ' || p.revealed_lore;
    END IF;

    IF v_archive IS NOT NULL THEN
      INSERT INTO public.top10_gm_secrets (power_rank, secret_notes)
      VALUES (p.rank, v_archive)
      ON CONFLICT (power_rank) DO UPDATE
      SET secret_notes = CASE
        WHEN COALESCE(public.top10_gm_secrets.secret_notes, '') LIKE '%[Archive v6%'
          THEN public.top10_gm_secrets.secret_notes
        WHEN COALESCE(public.top10_gm_secrets.secret_notes, '') = ''
          THEN v_archive
        ELSE public.top10_gm_secrets.secret_notes || E'\n\n' || v_archive
      END;
    END IF;
  END LOOP;
END;
$$;

UPDATE public.top10_powers SET revealed_lore = NULL, public_lore = v.lore
FROM (VALUES
  (1, 'Sa voix serait celle d''un dieu. Certains prêtent serment rien qu''en croisant son regard.'),
  (2, 'On dit qu''il fait taire les prières, et que les apôtres fuient à son approche.'),
  (3, 'Sans magie ni bénédiction, il a battu les plus grands. Une légende forgée à mains nues.'),
  (4, 'Il traverse les saisons sans les troubler. Là où il marche, même les bêtes retiennent leur souffle.'),
  (5, 'Certains dragons murmurent encore son nom avec révérence. D''autres prétendent qu''il fut là avant tout.'),
  (6, 'Il est dit que là où il passe, il ne reste que ruines et néant. Même les plus braves évitent de croiser son chemin.'),
  (7, 'Ses pas résonnent comme des tambours de guerre. Il ne combat que pour graver l''avenir dans le feu.'),
  (8, 'On lui attribue les plus grands secrets de l''Art. On raconte qu''elle a l''œil sur tout, mais rares sont ceux qui l''ont un jour aperçue.'),
  (9, 'Peu parlent de lui, et c''est peut-être ce silence qui empêche une guerre d''éclater.'),
  (10, 'Là où il paraît, l''ordre renaît. Pour des millions de fidèles, son regard suffit à apaiser les conflits.')
) AS v(rank, lore)
WHERE public.top10_powers.rank = v.rank;
