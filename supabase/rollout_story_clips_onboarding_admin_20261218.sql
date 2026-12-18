-- Extend the allowed non-destructive Story color overlays.
ALTER TABLE public.stories
  DROP CONSTRAINT IF EXISTS stories_visual_filter_allowed;

ALTER TABLE public.stories
  ADD CONSTRAINT stories_visual_filter_allowed
  CHECK (visual_filter IN ('none', 'warm', 'cool', 'violet', 'rose', 'sunset', 'mint', 'night'));
-- Story reactions and in-app alerts. Apply after the existing K migrations.
CREATE TABLE IF NOT EXISTS public.story_likes (
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, user_id)
);

ALTER TABLE public.story_likes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "story_likes_select_visible" ON public.story_likes;
CREATE POLICY "story_likes_select_visible" ON public.story_likes
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.stories s
    WHERE s.id = story_likes.story_id AND s.expires_at > now()
      AND NOT EXISTS (
        SELECT 1 FROM public.blocks b
        WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id = s.user_id)
           OR (b.blocker_id = s.user_id AND b.blocked_id = (select auth.uid()))
      )
      AND (s.user_id = (select auth.uid())
        OR s.audience = 'public'
        OR (s.audience = 'close_friends' AND EXISTS (
          SELECT 1 FROM public.close_friends cf
          WHERE cf.user_id = s.user_id AND cf.friend_id = (select auth.uid())
        )))
  ));
DROP POLICY IF EXISTS "story_likes_insert_own_visible" ON public.story_likes;
CREATE POLICY "story_likes_insert_own_visible" ON public.story_likes
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) AND EXISTS (
    SELECT 1 FROM public.stories s
    WHERE s.id = story_likes.story_id AND s.user_id <> (select auth.uid())
      AND s.expires_at > now()
      AND NOT EXISTS (
        SELECT 1 FROM public.blocks b
        WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id = s.user_id)
           OR (b.blocker_id = s.user_id AND b.blocked_id = (select auth.uid()))
      )
      AND (s.audience = 'public' OR (s.audience = 'close_friends' AND EXISTS (
        SELECT 1 FROM public.close_friends cf
        WHERE cf.user_id = s.user_id AND cf.friend_id = (select auth.uid())
      )))
  ));
DROP POLICY IF EXISTS "story_likes_delete_own" ON public.story_likes;
CREATE POLICY "story_likes_delete_own" ON public.story_likes
  FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
GRANT SELECT, INSERT, DELETE ON public.story_likes TO authenticated;

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS story_id uuid REFERENCES public.stories(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS live_stream_id uuid REFERENCES public.live_streams(id) ON DELETE CASCADE;
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('like', 'comment', 'follow', 'message', 'story_like', 'new_post', 'live'));
CREATE INDEX IF NOT EXISTS idx_story_likes_story ON public.story_likes (story_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.notify_story_like()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE story_owner uuid;
BEGIN
  SELECT user_id INTO story_owner FROM public.stories WHERE id = NEW.story_id;
  IF story_owner IS NOT NULL AND story_owner <> NEW.user_id THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, story_id)
    VALUES (story_owner, NEW.user_id, 'story_like', NEW.story_id);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_notify_story_like ON public.story_likes;
CREATE TRIGGER trg_notify_story_like AFTER INSERT ON public.story_likes
  FOR EACH ROW EXECUTE FUNCTION public.notify_story_like();

CREATE OR REPLACE FUNCTION public.notify_followers_new_post()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO public.notifications (recipient_id, actor_id, type, post_id)
  SELECT f.follower_id, NEW.user_id, 'new_post', NEW.id
  FROM public.follows f
  WHERE f.following_id = NEW.user_id AND f.follower_id <> NEW.user_id
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = f.follower_id AND b.blocked_id = NEW.user_id)
         OR (b.blocker_id = NEW.user_id AND b.blocked_id = f.follower_id)
    );
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_notify_followers_new_post ON public.posts;
CREATE TRIGGER trg_notify_followers_new_post AFTER INSERT ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.notify_followers_new_post();

CREATE OR REPLACE FUNCTION public.notify_followers_live()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status = 'live' THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, live_stream_id)
    SELECT f.follower_id, NEW.host_id, 'live', NEW.id
    FROM public.follows f
    WHERE f.following_id = NEW.host_id AND f.follower_id <> NEW.host_id
      AND NOT EXISTS (
        SELECT 1 FROM public.blocks b
        WHERE (b.blocker_id = f.follower_id AND b.blocked_id = NEW.host_id)
           OR (b.blocker_id = NEW.host_id AND b.blocked_id = f.follower_id)
      );
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_notify_followers_live ON public.live_streams;
CREATE TRIGGER trg_notify_followers_live AFTER INSERT ON public.live_streams
  FOR EACH ROW EXECUTE FUNCTION public.notify_followers_live();
-- Keep existing accounts active while requiring profile setup for new accounts.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS profile_completed boolean NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_unique
  ON public.profiles (lower(username));

CREATE TABLE IF NOT EXISTS public.user_private_details (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  birth_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.user_private_details ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "private_details_select_own" ON public.user_private_details;
CREATE POLICY "private_details_select_own" ON public.user_private_details
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
REVOKE ALL ON public.user_private_details FROM anon, authenticated;
GRANT SELECT ON public.user_private_details TO authenticated;

CREATE OR REPLACE FUNCTION public.is_username_available(candidate_username text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT (select auth.uid()) IS NOT NULL
    AND candidate_username ~ '^[a-z0-9_.]{2,30}$'
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE lower(p.username) = lower(candidate_username)
        AND p.id <> (select auth.uid())
    );
$$;
GRANT EXECUTE ON FUNCTION public.is_username_available(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.complete_profile_setup(
  requested_username text,
  requested_display_name text,
  requested_bio text,
  requested_avatar_url text,
  requested_birth_date date
)
RETURNS public.profiles
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  current_user_id uuid := (select auth.uid());
  updated_profile public.profiles;
BEGIN
  IF current_user_id IS NULL THEN RAISE EXCEPTION 'Sessão necessária.'; END IF;
  IF requested_username !~ '^[a-z0-9_.]{2,30}$' THEN
    RAISE EXCEPTION 'O @ precisa ter de 2 a 30 caracteres: letras, números, ponto ou sublinhado.';
  END IF;
  IF length(trim(requested_display_name)) < 2 OR length(trim(requested_display_name)) > 60 THEN
    RAISE EXCEPTION 'Informe um nome entre 2 e 60 caracteres.';
  END IF;
  IF length(trim(requested_bio)) < 1 OR length(trim(requested_bio)) > 160 THEN
    RAISE EXCEPTION 'Informe uma bio com até 160 caracteres.';
  END IF;
  IF requested_avatar_url IS NULL OR trim(requested_avatar_url) = '' THEN
    RAISE EXCEPTION 'Escolha uma foto de perfil.';
  END IF;
  IF requested_birth_date IS NULL OR requested_birth_date > current_date THEN
    RAISE EXCEPTION 'Informe uma data de nascimento válida.';
  END IF;

  UPDATE public.profiles
  SET username = requested_username,
      display_name = trim(requested_display_name),
      bio = trim(requested_bio),
      avatar_url = requested_avatar_url,
      profile_completed = true,
      updated_at = now()
  WHERE id = current_user_id
  RETURNING * INTO updated_profile;
  IF updated_profile.id IS NULL THEN RAISE EXCEPTION 'Perfil da conta não encontrado.'; END IF;

  INSERT INTO public.user_private_details (user_id, birth_date)
  VALUES (current_user_id, requested_birth_date)
  ON CONFLICT (user_id) DO UPDATE
    SET birth_date = excluded.birth_date, updated_at = now();
  RETURN updated_profile;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Esse nome de usuário já está em uso.';
END;
$$;
GRANT EXECUTE ON FUNCTION public.complete_profile_setup(text, text, text, text, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_new_profile_incomplete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  NEW.profile_completed := false;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_mark_new_profile_incomplete ON public.profiles;
CREATE TRIGGER trg_mark_new_profile_incomplete
  BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.mark_new_profile_incomplete();
CREATE TABLE IF NOT EXISTS public.verification_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message text NOT NULL CHECK (char_length(trim(message)) BETWEEN 20 AND 1000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  review_note text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS verification_requests_one_pending_per_user
  ON public.verification_requests (user_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS verification_requests_pending
  ON public.verification_requests (requested_at DESC) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.admin_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('ban', 'unban', 'verification_approved', 'verification_rejected')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_actions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin_actions_select_admin" ON public.admin_actions;
CREATE POLICY "admin_actions_select_admin" ON public.admin_actions
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (select auth.uid()) AND p.is_admin)
  );
REVOKE ALL ON public.admin_actions FROM anon, authenticated;
GRANT SELECT ON public.admin_actions TO authenticated;
ALTER TABLE public.verification_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "verification_requests_select_own_or_admin" ON public.verification_requests;
CREATE POLICY "verification_requests_select_own_or_admin" ON public.verification_requests
  FOR SELECT TO authenticated USING (
    user_id = (select auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (select auth.uid()) AND p.is_admin)
  );
REVOKE ALL ON public.verification_requests FROM anon, authenticated;
GRANT SELECT ON public.verification_requests TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_verification_request(request_message text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE request_id uuid;
BEGIN
  IF (select auth.uid()) IS NULL THEN RAISE EXCEPTION 'Sessão necessária.'; END IF;
  IF char_length(trim(request_message)) NOT BETWEEN 20 AND 1000 THEN
    RAISE EXCEPTION 'Explique seu pedido em pelo menos 20 caracteres.';
  END IF;
  INSERT INTO public.verification_requests (user_id, message)
  VALUES ((select auth.uid()), trim(request_message))
  RETURNING id INTO request_id;
  RETURN request_id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Você já tem uma solicitação de verificação em análise.';
END;
$$;
GRANT EXECUTE ON FUNCTION public.submit_verification_request(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_review_verification(
  p_request_id uuid,
  p_approve boolean,
  p_note text DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE target_user_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (select auth.uid()) AND p.is_admin) THEN
    RAISE EXCEPTION 'Ação restrita à administração.';
  END IF;
  UPDATE public.verification_requests
  SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
      review_note = NULLIF(trim(p_note), ''),
      reviewed_by = (select auth.uid()),
      reviewed_at = now()
  WHERE id = p_request_id AND status = 'pending'
  RETURNING user_id INTO target_user_id;
  IF target_user_id IS NULL THEN RAISE EXCEPTION 'Solicitação não encontrada ou já analisada.'; END IF;
  IF p_approve THEN
    UPDATE public.profiles SET is_verified = true WHERE id = target_user_id;
  END IF;
  INSERT INTO public.admin_actions (actor_id, target_user_id, action, reason)
  VALUES ((select auth.uid()), target_user_id,
    CASE WHEN p_approve THEN 'verification_approved' ELSE 'verification_rejected' END,
    NULLIF(trim(p_note), ''));
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_review_verification(uuid, boolean, text) TO authenticated;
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
CREATE POLICY "hashtags_select_authenticated" ON public.hashtags
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "post_hashtags_select_authenticated" ON public.post_hashtags;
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
