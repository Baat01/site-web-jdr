-- ============================================================================
-- Migration v4 : Visibilité Tournois, Arbres Natifs & Bingo Books Personnels
-- Idempotente : peut être exécutée plusieurs fois sans risque sur v3.
-- ============================================================================

-- 1. Visibilité des tournois (MJ vs Joueurs)
ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS is_visible_to_players BOOLEAN NOT NULL DEFAULT false;

-- Valeurs initiales cohérentes : visible pour completed / ongoing, masqué pour upcoming
UPDATE public.tournaments
SET is_visible_to_players = true
WHERE status IN ('completed', 'ongoing')
  AND is_visible_to_players = false;

DROP POLICY IF EXISTS "tournaments_select_all" ON public.tournaments;
DROP POLICY IF EXISTS "tournaments_select_visible_or_admin" ON public.tournaments;
CREATE POLICY "tournaments_select_visible_or_admin"
  ON public.tournaments
  FOR SELECT
  USING (
    public.is_admin()
    OR (is_visible_to_players = true AND status IN ('completed', 'ongoing'))
  );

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

-- 2. Colonnes supplémentaires pour les arbres natifs & liaison PNJ
ALTER TABLE public.tournament_participants
  ADD COLUMN IF NOT EXISTS npc_id UUID REFERENCES public.npcs(id) ON DELETE SET NULL;

ALTER TABLE public.tournament_matches
  ADD COLUMN IF NOT EXISTS round_label TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS forfeit_side TEXT,
  ADD COLUMN IF NOT EXISTS match_note TEXT;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tournament_matches_round_number_check') THEN
    ALTER TABLE public.tournament_matches DROP CONSTRAINT tournament_matches_round_number_check;
  END IF;
  ALTER TABLE public.tournament_matches
    ADD CONSTRAINT tournament_matches_round_number_check
    CHECK (round_number BETWEEN 1 AND 8);

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tournament_matches_match_number_check') THEN
    ALTER TABLE public.tournament_matches DROP CONSTRAINT tournament_matches_match_number_check;
  END IF;
  ALTER TABLE public.tournament_matches
    ADD CONSTRAINT tournament_matches_match_number_check
    CHECK (match_number BETWEEN 1 AND 32);

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tournament_matches_status_check') THEN
    ALTER TABLE public.tournament_matches DROP CONSTRAINT tournament_matches_status_check;
  END IF;
  ALTER TABLE public.tournament_matches
    ADD CONSTRAINT tournament_matches_status_check
    CHECK (status IN ('pending', 'completed', 'forfeit', 'double_forfeit'));

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tournament_matches_forfeit_side_check') THEN
    ALTER TABLE public.tournament_matches DROP CONSTRAINT tournament_matches_forfeit_side_check;
  END IF;
  ALTER TABLE public.tournament_matches
    ADD CONSTRAINT tournament_matches_forfeit_side_check
    CHECK (forfeit_side IS NULL OR forfeit_side IN ('a', 'b', 'both'));
END;
$$;

-- 3. Bingo Books personnels (public.bingo_books) + liaison codex_entries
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

ALTER TABLE public.codex_entries
  ADD COLUMN IF NOT EXISTS bingo_book_id UUID REFERENCES public.bingo_books(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS npc_id UUID REFERENCES public.npcs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_codex_bingo_book_id ON public.codex_entries (bingo_book_id);
CREATE INDEX IF NOT EXISTS idx_codex_npc_id ON public.codex_entries (npc_id);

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
