-- ============================================================================
-- MIGRATION v10 — Module « Chroniques » (Livres POV, Chapitres .md & Lien secret)
-- Script 100 % idempotent : aucune donnée existante modifiée.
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

-- ============================================================================
-- Politiques RLS strictes anti-spoiler
-- ============================================================================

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

-- ============================================================================
-- RPC : Lecture via lien de partage direct (hors connexion / lecteur externe)
-- Ne renvoie JAMAIS les livres privés sans token valide ni les brouillons.
-- ============================================================================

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

-- ============================================================================
-- RPC : Réordonnancement atomique des chapitres (ADMIN uniquement)
-- Évite toute collision avec la contrainte UNIQUE (book_id, chapter_number).
-- ============================================================================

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

  -- Re-numéroter proprement tout chapitre restant non inclus dans le tableau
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

-- ============================================================================
-- Supabase Realtime (idempotent)
-- ============================================================================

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
