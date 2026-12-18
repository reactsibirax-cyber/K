-- ============================================================================
-- K Social Network - Initial PostgreSQL / Supabase Migration
-- Idempotent migration: tables, indexes, triggers, RLS, Storage, Realtime
-- ============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- Profiles (1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  display_name text NOT NULL,
  avatar_url text,
  bio text,
  website text,
  is_verified boolean NOT NULL DEFAULT false,
  followers_count integer NOT NULL DEFAULT 0 CHECK (followers_count >= 0),
  following_count integer NOT NULL DEFAULT 0 CHECK (following_count >= 0),
  posts_count integer NOT NULL DEFAULT 0 CHECK (posts_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_username_length CHECK (char_length(username) >= 2 AND char_length(username) <= 30)
);

-- Posts
CREATE TABLE IF NOT EXISTS public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  caption text,
  location text,
  likes_count integer NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
  comments_count integer NOT NULL DEFAULT 0 CHECK (comments_count >= 0),
  is_archived boolean NOT NULL DEFAULT false,
  is_close_friends boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Post Media (supports single photo, video, or ordered carousel)
CREATE TABLE IF NOT EXISTS public.post_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  media_url text NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video')),
  thumbnail_url text,
  width integer,
  height integer,
  duration_seconds numeric,
  order_index integer NOT NULL DEFAULT 0 CHECK (order_index >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Likes
CREATE TABLE IF NOT EXISTS public.likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT likes_post_user_unique UNIQUE (post_id, user_id)
);

-- Comments
CREATE TABLE IF NOT EXISTS public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.comments(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(trim(content)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Follows
CREATE TABLE IF NOT EXISTS public.follows (
  follower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id),
  CONSTRAINT follows_no_self CHECK (follower_id <> following_id)
);

-- Blocks
CREATE TABLE IF NOT EXISTS public.blocks (
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT blocks_no_self CHECK (blocker_id <> blocked_id)
);

-- Close Friends
CREATE TABLE IF NOT EXISTS public.close_friends (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  friend_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, friend_id),
  CONSTRAINT close_friends_no_self CHECK (user_id <> friend_id)
);

-- Stories (24h ephemeral media)
CREATE TABLE IF NOT EXISTS public.stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_url text NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video')),
  caption text,
  audience text NOT NULL DEFAULT 'public' CHECK (audience IN ('public', 'close_friends')),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Story Views
CREATE TABLE IF NOT EXISTS public.story_views (
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, viewer_id)
);

-- Conversations (1:1 Direct Messaging)
CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_one_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  participant_two_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_message_text text,
  last_message_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT conversations_no_self CHECK (participant_one_id <> participant_two_id)
);

-- Conversation Participants (supports read tracking & membership queries)
CREATE TABLE IF NOT EXISTS public.conversation_participants (
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_read_at timestamptz,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);

-- Direct Messages
CREATE TABLE IF NOT EXISTS public.direct_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text,
  media_url text,
  media_type text CHECK (media_type IN ('image', 'video')),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT direct_messages_has_payload CHECK (content IS NOT NULL OR media_url IS NOT NULL)
);

-- Live Streams
CREATE TABLE IF NOT EXISTS public.live_streams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) > 0),
  status text NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'ended')),
  viewer_count integer NOT NULL DEFAULT 0 CHECK (viewer_count >= 0),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);

-- Live Comments
CREATE TABLE IF NOT EXISTS public.live_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  live_id uuid NOT NULL REFERENCES public.live_streams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(trim(content)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_username ON public.profiles (username);

CREATE INDEX IF NOT EXISTS idx_posts_created_at_desc ON public.posts (created_at DESC) WHERE is_archived = false;
CREATE INDEX IF NOT EXISTS idx_posts_user_id_created_at ON public.posts (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_post_media_post_order ON public.post_media (post_id, order_index ASC);

CREATE INDEX IF NOT EXISTS idx_likes_post_id ON public.likes (post_id);
CREATE INDEX IF NOT EXISTS idx_likes_user_id ON public.likes (user_id);

CREATE INDEX IF NOT EXISTS idx_comments_post_created ON public.comments (post_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_comments_parent_id ON public.comments (parent_id) WHERE parent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_follows_follower_id ON public.follows (follower_id);
CREATE INDEX IF NOT EXISTS idx_follows_following_id ON public.follows (following_id);

CREATE INDEX IF NOT EXISTS idx_blocks_blocker_id ON public.blocks (blocker_id);
CREATE INDEX IF NOT EXISTS idx_blocks_blocked_id ON public.blocks (blocked_id);

CREATE INDEX IF NOT EXISTS idx_close_friends_user_id ON public.close_friends (user_id);
CREATE INDEX IF NOT EXISTS idx_close_friends_friend_id ON public.close_friends (friend_id);

CREATE INDEX IF NOT EXISTS idx_stories_active_expires ON public.stories (expires_at DESC, user_id);
CREATE INDEX IF NOT EXISTS idx_stories_user_created ON public.stories (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_story_views_viewer_id ON public.story_views (viewer_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_pair_unique
  ON public.conversations (LEAST(participant_one_id, participant_two_id), GREATEST(participant_one_id, participant_two_id));
CREATE INDEX IF NOT EXISTS idx_conversations_last_message_at ON public.conversations (last_message_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_conversation_participants_user_id ON public.conversation_participants (user_id);

CREATE INDEX IF NOT EXISTS idx_direct_messages_conv_created ON public.direct_messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_direct_messages_sender_id ON public.direct_messages (sender_id);

CREATE INDEX IF NOT EXISTS idx_live_streams_status_started ON public.live_streams (status, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_live_comments_live_created ON public.live_comments (live_id, created_at ASC);

-- ============================================================================
-- 3. FUNCTIONS & TRIGGERS
-- ============================================================================

-- Generic updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_posts_updated_at ON public.posts;
CREATE TRIGGER trg_posts_updated_at
  BEFORE UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_comments_updated_at ON public.comments;
CREATE TRIGGER trg_comments_updated_at
  BEFORE UPDATE ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_conversations_updated_at ON public.conversations;
CREATE TRIGGER trg_conversations_updated_at
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile when a new user registers in auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  base_username text;
  final_username text;
  display_name_val text;
BEGIN
  base_username := lower(regexp_replace(
    COALESCE(
      NULLIF(NEW.raw_user_meta_data ->> 'username', ''),
      NULLIF(NEW.raw_user_meta_data ->> 'preferred_username', ''),
      NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
      NULLIF(NEW.raw_user_meta_data ->> 'name', ''),
      CASE
        WHEN NEW.phone IS NOT NULL AND char_length(regexp_replace(NEW.phone, '[^0-9]', '', 'g')) >= 4
        THEN 'k_' || right(regexp_replace(NEW.phone, '[^0-9]', '', 'g'), 6)
        ELSE NULL
      END,
      'k_user'
    ),
    '[^a-z0-9_]',
    '',
    'g'
  ));

  IF char_length(base_username) < 2 THEN
    base_username := 'k_user';
  END IF;

  final_username := left(base_username, 22) || '_' || substr(replace(NEW.id::text, '-', ''), 1, 6);
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE username = base_username) THEN
    final_username := left(base_username, 30);
  END IF;

  display_name_val := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    final_username
  );

  INSERT INTO public.profiles (id, username, display_name, avatar_url)
  VALUES (
    NEW.id,
    final_username,
    display_name_val,
    COALESCE(
      NULLIF(NEW.raw_user_meta_data ->> 'avatar_url', ''),
      NULLIF(NEW.raw_user_meta_data ->> 'picture', '')
    )
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Post counters: likes_count
CREATE OR REPLACE FUNCTION public.handle_like_count_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.posts SET likes_count = likes_count + 1 WHERE id = NEW.post_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.posts SET likes_count = GREATEST(0, likes_count - 1) WHERE id = OLD.post_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_likes_count ON public.likes;
CREATE TRIGGER trg_likes_count
  AFTER INSERT OR DELETE ON public.likes
  FOR EACH ROW EXECUTE FUNCTION public.handle_like_count_change();

-- Post counters: comments_count
CREATE OR REPLACE FUNCTION public.handle_comment_count_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.posts SET comments_count = comments_count + 1 WHERE id = NEW.post_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.posts SET comments_count = GREATEST(0, comments_count - 1) WHERE id = OLD.post_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_comments_count ON public.comments;
CREATE TRIGGER trg_comments_count
  AFTER INSERT OR DELETE ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.handle_comment_count_change();

-- Profile counters: posts_count
CREATE OR REPLACE FUNCTION public.handle_post_count_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.profiles SET posts_count = posts_count + 1 WHERE id = NEW.user_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.profiles SET posts_count = GREATEST(0, posts_count - 1) WHERE id = OLD.user_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_posts_count ON public.posts;
CREATE TRIGGER trg_posts_count
  AFTER INSERT OR DELETE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.handle_post_count_change();

-- Profile counters: followers_count & following_count
CREATE OR REPLACE FUNCTION public.handle_follow_count_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.profiles SET following_count = following_count + 1 WHERE id = NEW.follower_id;
    UPDATE public.profiles SET followers_count = followers_count + 1 WHERE id = NEW.following_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.profiles SET following_count = GREATEST(0, following_count - 1) WHERE id = OLD.follower_id;
    UPDATE public.profiles SET followers_count = GREATEST(0, followers_count - 1) WHERE id = OLD.following_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_follows_count ON public.follows;
CREATE TRIGGER trg_follows_count
  AFTER INSERT OR DELETE ON public.follows
  FOR EACH ROW EXECUTE FUNCTION public.handle_follow_count_change();

-- Cleanup follows & close_friends when a user blocks another user
CREATE OR REPLACE FUNCTION public.handle_block_cleanup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.follows
  WHERE (follower_id = NEW.blocker_id AND following_id = NEW.blocked_id)
     OR (follower_id = NEW.blocked_id AND following_id = NEW.blocker_id);

  DELETE FROM public.close_friends
  WHERE (user_id = NEW.blocker_id AND friend_id = NEW.blocked_id)
     OR (user_id = NEW.blocked_id AND friend_id = NEW.blocker_id);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_blocks_cleanup ON public.blocks;
CREATE TRIGGER trg_blocks_cleanup
  AFTER INSERT ON public.blocks
  FOR EACH ROW EXECUTE FUNCTION public.handle_block_cleanup();

-- Sync conversation_participants when a conversation is created
CREATE OR REPLACE FUNCTION public.handle_conversation_participants()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.conversation_participants (conversation_id, user_id)
  VALUES (NEW.id, NEW.participant_one_id), (NEW.id, NEW.participant_two_id)
  ON CONFLICT (conversation_id, user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_conversations_participants ON public.conversations;
CREATE TRIGGER trg_conversations_participants
  AFTER INSERT ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.handle_conversation_participants();

-- Update conversation last_message_text & last_message_at when a DM is inserted
CREATE OR REPLACE FUNCTION public.handle_new_direct_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.conversations
  SET
    last_message_text = COALESCE(NEW.content, CASE WHEN NEW.media_type = 'video' THEN '[Video]' ELSE '[Photo]' END),
    last_message_at = NEW.created_at,
    updated_at = now()
  WHERE id = NEW.conversation_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_direct_messages_update_conv ON public.direct_messages;
CREATE TRIGGER trg_direct_messages_update_conv
  AFTER INSERT ON public.direct_messages
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_direct_message();

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.close_friends ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.story_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_streams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_comments ENABLE ROW LEVEL SECURITY;

-- PROFILES
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = (select auth.uid())
    OR NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id = profiles.id)
         OR (b.blocker_id = profiles.id AND b.blocked_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (id = (select auth.uid()));

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = (select auth.uid()))
  WITH CHECK (id = (select auth.uid()));

-- POSTS (respects blocks, archive, and close_friends)
DROP POLICY IF EXISTS "posts_select_visible" ON public.posts;
CREATE POLICY "posts_select_visible"
  ON public.posts FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR (
      is_archived = false
      AND NOT EXISTS (
        SELECT 1 FROM public.blocks b
        WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id = posts.user_id)
           OR (b.blocker_id = posts.user_id AND b.blocked_id = (select auth.uid()))
      )
      AND (
        is_close_friends = false
        OR EXISTS (
          SELECT 1 FROM public.close_friends cf
          WHERE cf.user_id = posts.user_id
            AND cf.friend_id = (select auth.uid())
        )
      )
    )
  );

DROP POLICY IF EXISTS "posts_insert_own" ON public.posts;
CREATE POLICY "posts_insert_own"
  ON public.posts FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "posts_update_own" ON public.posts;
CREATE POLICY "posts_update_own"
  ON public.posts FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "posts_delete_own" ON public.posts;
CREATE POLICY "posts_delete_own"
  ON public.posts FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- POST MEDIA (inherits visibility from parent post)
DROP POLICY IF EXISTS "post_media_select_visible" ON public.post_media;
CREATE POLICY "post_media_select_visible"
  ON public.post_media FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_media.post_id
    )
  );

DROP POLICY IF EXISTS "post_media_insert_own" ON public.post_media;
CREATE POLICY "post_media_insert_own"
  ON public.post_media FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_media.post_id
        AND p.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "post_media_update_own" ON public.post_media;
CREATE POLICY "post_media_update_own"
  ON public.post_media FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_media.post_id
        AND p.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_media.post_id
        AND p.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "post_media_delete_own" ON public.post_media;
CREATE POLICY "post_media_delete_own"
  ON public.post_media FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_media.post_id
        AND p.user_id = (select auth.uid())
    )
  );

-- LIKES
DROP POLICY IF EXISTS "likes_select_visible" ON public.likes;
CREATE POLICY "likes_select_visible"
  ON public.likes FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = likes.post_id
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id = likes.user_id)
         OR (b.blocker_id = likes.user_id AND b.blocked_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "likes_insert_own" ON public.likes;
CREATE POLICY "likes_insert_own"
  ON public.likes FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = likes.post_id
    )
  );

DROP POLICY IF EXISTS "likes_delete_own" ON public.likes;
CREATE POLICY "likes_delete_own"
  ON public.likes FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- COMMENTS
DROP POLICY IF EXISTS "comments_select_visible" ON public.comments;
CREATE POLICY "comments_select_visible"
  ON public.comments FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = comments.post_id
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id = comments.user_id)
         OR (b.blocker_id = comments.user_id AND b.blocked_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "comments_insert_own" ON public.comments;
CREATE POLICY "comments_insert_own"
  ON public.comments FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = comments.post_id
    )
  );

DROP POLICY IF EXISTS "comments_update_own" ON public.comments;
CREATE POLICY "comments_update_own"
  ON public.comments FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "comments_delete_own" ON public.comments;
CREATE POLICY "comments_delete_own"
  ON public.comments FOR DELETE
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = comments.post_id
        AND p.user_id = (select auth.uid())
    )
  );

-- FOLLOWS
DROP POLICY IF EXISTS "follows_select_visible" ON public.follows;
CREATE POLICY "follows_select_visible"
  ON public.follows FOR SELECT
  TO authenticated
  USING (
    NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = (select auth.uid()) AND (b.blocked_id = follows.follower_id OR b.blocked_id = follows.following_id))
         OR (b.blocked_id = (select auth.uid()) AND (b.blocker_id = follows.follower_id OR b.blocker_id = follows.following_id))
    )
  );

DROP POLICY IF EXISTS "follows_insert_own" ON public.follows;
CREATE POLICY "follows_insert_own"
  ON public.follows FOR INSERT
  TO authenticated
  WITH CHECK (
    follower_id = (select auth.uid())
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id = follows.following_id)
         OR (b.blocker_id = follows.following_id AND b.blocked_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "follows_delete_own" ON public.follows;
CREATE POLICY "follows_delete_own"
  ON public.follows FOR DELETE
  TO authenticated
  USING (follower_id = (select auth.uid()));

-- BLOCKS
DROP POLICY IF EXISTS "blocks_select_own" ON public.blocks;
CREATE POLICY "blocks_select_own"
  ON public.blocks FOR SELECT
  TO authenticated
  USING (
    blocker_id = (select auth.uid())
    OR blocked_id = (select auth.uid())
  );

DROP POLICY IF EXISTS "blocks_insert_own" ON public.blocks;
CREATE POLICY "blocks_insert_own"
  ON public.blocks FOR INSERT
  TO authenticated
  WITH CHECK (blocker_id = (select auth.uid()));

DROP POLICY IF EXISTS "blocks_delete_own" ON public.blocks;
CREATE POLICY "blocks_delete_own"
  ON public.blocks FOR DELETE
  TO authenticated
  USING (blocker_id = (select auth.uid()));

-- CLOSE FRIENDS
DROP POLICY IF EXISTS "close_friends_select_involved" ON public.close_friends;
CREATE POLICY "close_friends_select_involved"
  ON public.close_friends FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR friend_id = (select auth.uid())
  );

DROP POLICY IF EXISTS "close_friends_insert_own" ON public.close_friends;
CREATE POLICY "close_friends_insert_own"
  ON public.close_friends FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id = close_friends.friend_id)
         OR (b.blocker_id = close_friends.friend_id AND b.blocked_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "close_friends_delete_own" ON public.close_friends;
CREATE POLICY "close_friends_delete_own"
  ON public.close_friends FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- STORIES (respects 24h expiry, blocks, and close_friends)
DROP POLICY IF EXISTS "stories_select_visible" ON public.stories;
CREATE POLICY "stories_select_visible"
  ON public.stories FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR (
      expires_at > now()
      AND NOT EXISTS (
        SELECT 1 FROM public.blocks b
        WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id = stories.user_id)
           OR (b.blocker_id = stories.user_id AND b.blocked_id = (select auth.uid()))
      )
      AND (
        audience = 'public'
        OR (
          audience = 'close_friends'
          AND EXISTS (
            SELECT 1 FROM public.close_friends cf
            WHERE cf.user_id = stories.user_id
              AND cf.friend_id = (select auth.uid())
          )
        )
      )
    )
  );

DROP POLICY IF EXISTS "stories_insert_own" ON public.stories;
CREATE POLICY "stories_insert_own"
  ON public.stories FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "stories_delete_own" ON public.stories;
CREATE POLICY "stories_delete_own"
  ON public.stories FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- STORY VIEWS
DROP POLICY IF EXISTS "story_views_select_relevant" ON public.story_views;
CREATE POLICY "story_views_select_relevant"
  ON public.story_views FOR SELECT
  TO authenticated
  USING (
    viewer_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.stories s
      WHERE s.id = story_views.story_id
        AND s.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "story_views_insert_own" ON public.story_views;
CREATE POLICY "story_views_insert_own"
  ON public.story_views FOR INSERT
  TO authenticated
  WITH CHECK (
    viewer_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.stories s
      WHERE s.id = story_views.story_id
    )
  );

-- CONVERSATIONS (blocks prevent creating or viewing)
DROP POLICY IF EXISTS "conversations_select_participant" ON public.conversations;
CREATE POLICY "conversations_select_participant"
  ON public.conversations FOR SELECT
  TO authenticated
  USING (
    (participant_one_id = (select auth.uid()) OR participant_two_id = (select auth.uid()))
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = participant_one_id AND b.blocked_id = participant_two_id)
         OR (b.blocker_id = participant_two_id AND b.blocked_id = participant_one_id)
    )
  );

DROP POLICY IF EXISTS "conversations_insert_participant" ON public.conversations;
CREATE POLICY "conversations_insert_participant"
  ON public.conversations FOR INSERT
  TO authenticated
  WITH CHECK (
    (participant_one_id = (select auth.uid()) OR participant_two_id = (select auth.uid()))
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = participant_one_id AND b.blocked_id = participant_two_id)
         OR (b.blocker_id = participant_two_id AND b.blocked_id = participant_one_id)
    )
  );

DROP POLICY IF EXISTS "conversations_update_participant" ON public.conversations;
CREATE POLICY "conversations_update_participant"
  ON public.conversations FOR UPDATE
  TO authenticated
  USING (
    participant_one_id = (select auth.uid())
    OR participant_two_id = (select auth.uid())
  )
  WITH CHECK (
    participant_one_id = (select auth.uid())
    OR participant_two_id = (select auth.uid())
  );

-- CONVERSATION PARTICIPANTS
DROP POLICY IF EXISTS "conv_participants_select_own" ON public.conversation_participants;
CREATE POLICY "conv_participants_select_own"
  ON public.conversation_participants FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_participants.conversation_id
        AND (c.participant_one_id = (select auth.uid()) OR c.participant_two_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "conv_participants_insert_own" ON public.conversation_participants;
CREATE POLICY "conv_participants_insert_own"
  ON public.conversation_participants FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_participants.conversation_id
        AND (c.participant_one_id = (select auth.uid()) OR c.participant_two_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "conv_participants_update_own" ON public.conversation_participants;
CREATE POLICY "conv_participants_update_own"
  ON public.conversation_participants FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- DIRECT MESSAGES
DROP POLICY IF EXISTS "direct_messages_select_participant" ON public.direct_messages;
CREATE POLICY "direct_messages_select_participant"
  ON public.direct_messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = direct_messages.conversation_id
        AND (c.participant_one_id = (select auth.uid()) OR c.participant_two_id = (select auth.uid()))
        AND NOT EXISTS (
          SELECT 1 FROM public.blocks b
          WHERE (b.blocker_id = c.participant_one_id AND b.blocked_id = c.participant_two_id)
             OR (b.blocker_id = c.participant_two_id AND b.blocked_id = c.participant_one_id)
        )
    )
  );

DROP POLICY IF EXISTS "direct_messages_insert_participant" ON public.direct_messages;
CREATE POLICY "direct_messages_insert_participant"
  ON public.direct_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = direct_messages.conversation_id
        AND (c.participant_one_id = (select auth.uid()) OR c.participant_two_id = (select auth.uid()))
        AND NOT EXISTS (
          SELECT 1 FROM public.blocks b
          WHERE (b.blocker_id = c.participant_one_id AND b.blocked_id = c.participant_two_id)
             OR (b.blocker_id = c.participant_two_id AND b.blocked_id = c.participant_one_id)
        )
    )
  );

DROP POLICY IF EXISTS "direct_messages_update_read" ON public.direct_messages;
CREATE POLICY "direct_messages_update_read"
  ON public.direct_messages FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = direct_messages.conversation_id
        AND (c.participant_one_id = (select auth.uid()) OR c.participant_two_id = (select auth.uid()))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = direct_messages.conversation_id
        AND (c.participant_one_id = (select auth.uid()) OR c.participant_two_id = (select auth.uid()))
    )
  );

-- LIVE STREAMS
DROP POLICY IF EXISTS "live_streams_select_visible" ON public.live_streams;
CREATE POLICY "live_streams_select_visible"
  ON public.live_streams FOR SELECT
  TO authenticated
  USING (
    host_id = (select auth.uid())
    OR NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id = live_streams.host_id)
         OR (b.blocker_id = live_streams.host_id AND b.blocked_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "live_streams_insert_own" ON public.live_streams;
CREATE POLICY "live_streams_insert_own"
  ON public.live_streams FOR INSERT
  TO authenticated
  WITH CHECK (host_id = (select auth.uid()));

DROP POLICY IF EXISTS "live_streams_update_own" ON public.live_streams;
CREATE POLICY "live_streams_update_own"
  ON public.live_streams FOR UPDATE
  TO authenticated
  USING (host_id = (select auth.uid()))
  WITH CHECK (host_id = (select auth.uid()));

-- LIVE COMMENTS
DROP POLICY IF EXISTS "live_comments_select_visible" ON public.live_comments;
CREATE POLICY "live_comments_select_visible"
  ON public.live_comments FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.live_streams ls
      WHERE ls.id = live_comments.live_id
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id = live_comments.user_id)
         OR (b.blocker_id = live_comments.user_id AND b.blocked_id = (select auth.uid()))
    )
  );

DROP POLICY IF EXISTS "live_comments_insert_own" ON public.live_comments;
CREATE POLICY "live_comments_insert_own"
  ON public.live_comments FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.live_streams ls
      WHERE ls.id = live_comments.live_id
        AND ls.status = 'live'
    )
  );

-- ============================================================================
-- 5. STORAGE BUCKETS & POLICIES (avatars, media, stories)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('avatars', 'avatars', true),
  ('media', 'media', true),
  ('stories', 'stories', true)
ON CONFLICT (id) DO NOTHING;

-- Avatars bucket policies (SELECT + INSERT + UPDATE + DELETE for upsert support)
DROP POLICY IF EXISTS "avatars_select_public" ON storage.objects;
CREATE POLICY "avatars_select_public"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_insert_own" ON storage.objects;
CREATE POLICY "avatars_insert_own"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "avatars_update_own" ON storage.objects;
CREATE POLICY "avatars_update_own"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "avatars_delete_own" ON storage.objects;
CREATE POLICY "avatars_delete_own"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Media bucket policies (posts & direct messages media)
DROP POLICY IF EXISTS "media_select_authenticated" ON storage.objects;
CREATE POLICY "media_select_authenticated"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'media');

DROP POLICY IF EXISTS "media_insert_own" ON storage.objects;
CREATE POLICY "media_insert_own"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "media_update_own" ON storage.objects;
CREATE POLICY "media_update_own"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "media_delete_own" ON storage.objects;
CREATE POLICY "media_delete_own"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Stories bucket policies
DROP POLICY IF EXISTS "stories_select_authenticated" ON storage.objects;
CREATE POLICY "stories_select_authenticated"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'stories');

DROP POLICY IF EXISTS "stories_insert_own" ON storage.objects;
CREATE POLICY "stories_insert_own"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'stories'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "stories_update_own" ON storage.objects;
CREATE POLICY "stories_update_own"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'stories'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'stories'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "stories_delete_own" ON storage.objects;
CREATE POLICY "stories_delete_own"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'stories'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ============================================================================
-- 6. REALTIME PUBLICATION
-- ============================================================================

DO $$
DECLARE
  tbl text;
  tables_to_publish text[] := ARRAY[
    'direct_messages',
    'live_comments',
    'live_streams',
    'likes',
    'comments'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables_to_publish
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END
$$;
