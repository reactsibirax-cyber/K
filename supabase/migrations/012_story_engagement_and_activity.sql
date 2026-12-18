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
