ALTER TABLE public.posts DROP CONSTRAINT IF EXISTS posts_post_type_check;
ALTER TABLE public.posts ADD CONSTRAINT posts_post_type_check
  CHECK (post_type IN ('media', 'text', 'thread', 'quote', 'poll', 'discussion', 'short_video'));
CREATE INDEX IF NOT EXISTS idx_posts_short_videos
  ON public.posts (created_at DESC) WHERE post_type = 'short_video' AND is_archived = false;

CREATE TABLE IF NOT EXISTS public.hashtags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (name ~ '^[a-z0-9_]{1,50}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.post_hashtags (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  hashtag_id uuid NOT NULL REFERENCES public.hashtags(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, hashtag_id)
);
CREATE INDEX IF NOT EXISTS idx_post_hashtags_tag ON public.post_hashtags (hashtag_id, created_at DESC);
ALTER TABLE public.hashtags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_hashtags ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "hashtags_select_authenticated" ON public.hashtags;
DROP POLICY IF EXISTS "hashtags_select_authenticated" ON public.post_hashtags;
CREATE POLICY "hashtags_select_authenticated" ON public.hashtags
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "post_hashtags_select_authenticated" ON public.post_hashtags;
DROP POLICY IF EXISTS "post_hashtags_select_authenticated" ON public.hashtags;
CREATE POLICY "post_hashtags_select_authenticated" ON public.post_hashtags
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM public.posts p WHERE p.id = post_hashtags.post_id AND p.is_archived = false
  ));
REVOKE ALL ON public.hashtags, public.post_hashtags FROM anon, authenticated;
GRANT SELECT ON public.hashtags, public.post_hashtags TO authenticated;

CREATE OR REPLACE FUNCTION public.set_short_video_hashtags(short_post_id uuid, hashtag_names text[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE clean_name text;
BEGIN
  IF (select auth.uid()) IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.posts p
    WHERE p.id = short_post_id AND p.user_id = (select auth.uid()) AND p.post_type = 'short_video'
  ) THEN RAISE EXCEPTION 'Vídeo curto não encontrado ou sem permissão.'; END IF;

  DELETE FROM public.post_hashtags WHERE post_id = short_post_id;
  FOREACH clean_name IN ARRAY COALESCE(hashtag_names, ARRAY[]::text[]) LOOP
    clean_name := lower(regexp_replace(trim(both '#' from trim(clean_name)), '[^a-z0-9_]', '', 'g'));
    IF clean_name <> '' AND length(clean_name) <= 50 THEN
      INSERT INTO public.hashtags (name) VALUES (clean_name) ON CONFLICT (name) DO NOTHING;
      INSERT INTO public.post_hashtags (post_id, hashtag_id)
      SELECT short_post_id, h.id FROM public.hashtags h WHERE h.name = clean_name
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;
END;
$$;
GRANT EXECUTE ON FUNCTION public.set_short_video_hashtags(uuid, text[]) TO authenticated;
