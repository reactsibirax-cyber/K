-- K Clips: visualizações e algoritmo "Para você".
-- Quanto mais curtidas, comentários, salvamentos e visualizações completas um
-- vídeo recebe, mais pessoas ele alcança. Vídeos novos ganham uma audiência de teste.

CREATE TABLE IF NOT EXISTS public.clip_views (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  watch_seconds numeric NOT NULL DEFAULT 0 CHECK (watch_seconds >= 0),
  completed boolean NOT NULL DEFAULT false,
  view_count integer NOT NULL DEFAULT 1,
  first_viewed_at timestamptz NOT NULL DEFAULT now(),
  last_viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_clip_views_post ON public.clip_views (post_id);
CREATE INDEX IF NOT EXISTS idx_likes_user_post ON public.likes (user_id, post_id);
CREATE INDEX IF NOT EXISTS idx_comments_post ON public.comments (post_id);

ALTER TABLE public.clip_views ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.clip_views FROM anon, authenticated;

-- Registra que a pessoa assistiu (e por quanto tempo). Só por esta função.
CREATE OR REPLACE FUNCTION public.record_clip_view(
  p_post_id uuid,
  p_watch_seconds numeric,
  p_completed boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  uid uuid := (select auth.uid());
  secs numeric := least(greatest(coalesce(p_watch_seconds, 0), 0), 600);
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária.'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.posts p
    WHERE p.id = p_post_id AND p.post_type = 'short_video' AND p.is_archived = false
  ) THEN
    RETURN;
  END IF;
  INSERT INTO public.clip_views (post_id, user_id, watch_seconds, completed)
  VALUES (p_post_id, uid, secs, coalesce(p_completed, false))
  ON CONFLICT (post_id, user_id) DO UPDATE
  SET watch_seconds = greatest(public.clip_views.watch_seconds, EXCLUDED.watch_seconds),
      completed = public.clip_views.completed OR EXCLUDED.completed,
      view_count = public.clip_views.view_count + 1,
      last_viewed_at = now();
END;
$$;
REVOKE ALL ON FUNCTION public.record_clip_view(uuid, numeric, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_clip_view(uuid, numeric, boolean) TO authenticated;

-- Feed "Para você": devolve os ids dos vídeos já ordenados pela pontuação.
--   engajamento = curtidas*1 + comentários*3 + salvos*4 + vistos até o fim*2 + visualizações*0,2
--   popularidade = engajamento / (idade em horas + 2) ^ 1,35      (perde força com o tempo)
--   qualidade    = 1 + engajamento por visualização (no máximo +1,5)
--   exploração   = vídeos novos com pouca audiência ganham até 2,5x para serem testados
--   afinidade    = 1,6x se você segue o criador; +25% por hashtag parecida com o que você curtiu/salvou
--   já visto     = 0,25x (0,05x se viu até o fim); bloqueios são excluídos
--   variação     = ±15% estável por sessão (p_seed), para não repetir sempre a mesma ordem
CREATE OR REPLACE FUNCTION public.get_clips_for_you(
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0,
  p_seed integer DEFAULT 0
)
RETURNS TABLE (clip_id uuid, clip_score double precision)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH me AS (SELECT (select auth.uid()) AS id),
  my_tags AS (
    SELECT ph.hashtag_id
    FROM public.post_hashtags ph, me
    WHERE ph.post_id IN (
      SELECT l.post_id FROM public.likes l WHERE l.user_id = me.id
      UNION
      SELECT b.post_id FROM public.post_bookmarks b WHERE b.user_id = me.id
    )
    GROUP BY ph.hashtag_id
    ORDER BY count(*) DESC
    LIMIT 20
  ),
  view_stats AS (
    SELECT cv.post_id,
           count(*)::numeric AS views,
           count(*) FILTER (WHERE cv.completed)::numeric AS completes
    FROM public.clip_views cv
    GROUP BY cv.post_id
  ),
  save_stats AS (
    SELECT pb.post_id, count(*)::numeric AS saves
    FROM public.post_bookmarks pb
    GROUP BY pb.post_id
  ),
  cand AS (
    SELECT
      p.id,
      p.user_id,
      p.likes_count::numeric AS likes,
      p.comments_count::numeric AS comments,
      coalesce(s.saves, 0) AS saves,
      coalesce(v.views, 0) AS views,
      coalesce(v.completes, 0) AS completes,
      extract(epoch FROM (now() - p.created_at)) / 3600.0 AS age_h
    FROM public.posts p
    LEFT JOIN save_stats s ON s.post_id = p.id
    LEFT JOIN view_stats v ON v.post_id = p.id
    WHERE p.post_type = 'short_video'
      AND p.is_archived = false
      AND p.created_at > now() - interval '60 days'
      AND NOT EXISTS (
        SELECT 1 FROM public.blocks b, me
        WHERE (b.blocker_id = me.id AND b.blocked_id = p.user_id)
           OR (b.blocker_id = p.user_id AND b.blocked_id = me.id)
      )
  )
  SELECT
    c.id AS clip_id,
    (
      ((c.likes + c.comments * 3 + c.saves * 4 + c.completes * 2 + c.views * 0.2) + 1)
        / power(c.age_h + 2, 1.35)
      * (1 + least((c.likes + c.comments * 3 + c.saves * 4 + c.completes * 2) / greatest(c.views, 20), 1.5))
      * CASE
          WHEN c.views < 100 AND c.age_h < 96 THEN 2.5
          WHEN c.views < 300 AND c.age_h < 168 THEN 1.5
          ELSE 1.0
        END
      * CASE WHEN EXISTS (
          SELECT 1 FROM public.follows f, me WHERE f.follower_id = me.id AND f.following_id = c.user_id
        ) THEN 1.6 ELSE 1.0 END
      * (1 + 0.25 * least((
          SELECT count(*) FROM public.post_hashtags ph
          WHERE ph.post_id = c.id AND ph.hashtag_id IN (SELECT hashtag_id FROM my_tags)
        ), 3))
      * coalesce((
          SELECT CASE WHEN mv.completed THEN 0.05 ELSE 0.25 END
          FROM public.clip_views mv, me WHERE mv.post_id = c.id AND mv.user_id = me.id
        ), 1.0)
      * (0.85 + 0.3 * ((abs(hashtext(c.id::text || p_seed::text)) % 1000) / 1000.0))
    )::double precision AS clip_score
  FROM cand c
  WHERE (select auth.uid()) IS NOT NULL
  ORDER BY clip_score DESC, c.id
  LIMIT least(greatest(p_limit, 1), 50)
  OFFSET greatest(p_offset, 0);
$$;
REVOKE ALL ON FUNCTION public.get_clips_for_you(integer, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_clips_for_you(integer, integer, integer) TO authenticated;
