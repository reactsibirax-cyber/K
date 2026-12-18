-- Private per-user bookmarks for feed and short videos.
CREATE TABLE IF NOT EXISTS public.post_bookmarks (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);

CREATE INDEX IF NOT EXISTS post_bookmarks_user_created_idx
  ON public.post_bookmarks (user_id, created_at DESC);

ALTER TABLE public.post_bookmarks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "post_bookmarks_select_own" ON public.post_bookmarks;
CREATE POLICY "post_bookmarks_select_own"
  ON public.post_bookmarks FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "post_bookmarks_insert_own" ON public.post_bookmarks;
CREATE POLICY "post_bookmarks_insert_own"
  ON public.post_bookmarks FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "post_bookmarks_delete_own" ON public.post_bookmarks;
CREATE POLICY "post_bookmarks_delete_own"
  ON public.post_bookmarks FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

REVOKE ALL ON public.post_bookmarks FROM anon, public;
GRANT SELECT, INSERT, DELETE ON public.post_bookmarks TO authenticated;
