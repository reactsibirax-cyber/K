-- K expansion repair bundle. Apply once in Supabase SQL Editor after confirming 001/base schema exists.
-- Includes migrations 002-008 in order. Transaction rolls back the whole bundle if any statement fails.
-- IMPORTANT: migration 004 resets Radar opt-ins to safe defaults. Do not rerun after success.
BEGIN;

-- ===== 002_notifications.sql =====

-- K activity inbox. Apply after 001_initial_k.sql.
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('like', 'comment', 'follow', 'message')),
  post_id uuid REFERENCES public.posts(id) ON DELETE SET NULL,
  direct_message_id uuid REFERENCES public.direct_messages(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CHECK (recipient_id <> actor_id)
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
  ON public.notifications (recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread
  ON public.notifications (recipient_id, created_at DESC) WHERE read_at IS NULL;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "notifications_select_recipient" ON public.notifications;
CREATE POLICY "notifications_select_recipient"
  ON public.notifications FOR SELECT TO authenticated
  USING (recipient_id = (select auth.uid()));
DROP POLICY IF EXISTS "notifications_update_recipient" ON public.notifications;
CREATE POLICY "notifications_update_recipient"
  ON public.notifications FOR UPDATE TO authenticated
  USING (recipient_id = (select auth.uid()))
  WITH CHECK (recipient_id = (select auth.uid()));

REVOKE ALL ON public.notifications FROM anon, authenticated;
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;

CREATE OR REPLACE FUNCTION public.notify_new_follow()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.follower_id <> NEW.following_id THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type)
    VALUES (NEW.following_id, NEW.follower_id, 'follow');
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_notify_new_follow ON public.follows;
CREATE TRIGGER trg_notify_new_follow AFTER INSERT ON public.follows
FOR EACH ROW EXECUTE FUNCTION public.notify_new_follow();

CREATE OR REPLACE FUNCTION public.notify_new_like()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE post_owner uuid;
BEGIN
  SELECT user_id INTO post_owner FROM public.posts WHERE id = NEW.post_id;
  IF post_owner IS NOT NULL AND post_owner <> NEW.user_id THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, post_id)
    VALUES (post_owner, NEW.user_id, 'like', NEW.post_id);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_notify_new_like ON public.likes;
CREATE TRIGGER trg_notify_new_like AFTER INSERT ON public.likes
FOR EACH ROW EXECUTE FUNCTION public.notify_new_like();

CREATE OR REPLACE FUNCTION public.notify_new_comment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE post_owner uuid;
BEGIN
  SELECT user_id INTO post_owner FROM public.posts WHERE id = NEW.post_id;
  IF post_owner IS NOT NULL AND post_owner <> NEW.user_id THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, post_id)
    VALUES (post_owner, NEW.user_id, 'comment', NEW.post_id);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_notify_new_comment ON public.comments;
CREATE TRIGGER trg_notify_new_comment AFTER INSERT ON public.comments
FOR EACH ROW EXECUTE FUNCTION public.notify_new_comment();

CREATE OR REPLACE FUNCTION public.notify_new_direct_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE recipient uuid;
BEGIN
  SELECT CASE
    WHEN participant_one_id = NEW.sender_id THEN participant_two_id
    ELSE participant_one_id
  END INTO recipient
  FROM public.conversations WHERE id = NEW.conversation_id;

  IF recipient IS NOT NULL AND recipient <> NEW.sender_id THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, direct_message_id)
    VALUES (recipient, NEW.sender_id, 'message', NEW.id);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_notify_new_direct_message ON public.direct_messages;
CREATE TRIGGER trg_notify_new_direct_message AFTER INSERT ON public.direct_messages
FOR EACH ROW EXECUTE FUNCTION public.notify_new_direct_message();


-- ===== 003_k_expansion.sql =====

-- ============================================================================
-- K Social Network - Expansion Migration (K Social, K Radar, K Communities,
-- K Plus, K Wallet, Admin, post formats avançados e stories multi-mídia)
-- Aditiva: NÃO altera comportamento das tabelas existentes.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- posts.post_type + posts.community_id (K Social e K Communities)
-- ----------------------------------------------------------------------------
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS post_type text NOT NULL DEFAULT 'media'
  CHECK (post_type IN ('media', 'text', 'thread', 'quote', 'poll', 'discussion'));

-- profiles.is_admin (administração)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;

-- ----------------------------------------------------------------------------
-- Tabelas de formatos avançados de publicação (K Social)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.post_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  root_post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  child_post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.post_citations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  quoted_post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reposts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  original_post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (original_post_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  question text NOT NULL CHECK (char_length(trim(question)) > 0),
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.poll_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  option_index integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (poll_id, user_id)
);

-- ----------------------------------------------------------------------------
-- Comunidades (K Communities)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.communities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text,
  is_private boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Add the FK after its referenced table has been created.
ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS community_id uuid REFERENCES public.communities(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.community_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'moderator')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (community_id, user_id)
);

-- ----------------------------------------------------------------------------
-- Radar (K Radar)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.radar_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  location_opt_out boolean NOT NULL DEFAULT false,
  nearby_opt_in boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id)
);

CREATE TABLE IF NOT EXISTS public.user_interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  interest text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, interest)
);

-- ----------------------------------------------------------------------------
-- K Plus (assinaturas e efeitos/banner premium)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.plans (
  id text PRIMARY KEY,
  name text NOT NULL,
  price numeric NOT NULL,
  currency text NOT NULL DEFAULT 'BRL',
  cycle text NOT NULL CHECK (cycle IN ('monthly', 'annual')) NOT NULL DEFAULT 'monthly',
  is_kplus boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan text NOT NULL REFERENCES public.plans(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'canceled', 'past_due')),
  current_period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.k_plus_effects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  effect text NOT NULL,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profile_banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_url text NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video')),
  loop boolean NOT NULL DEFAULT true,
  muted boolean NOT NULL DEFAULT true,
  style jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- Denúncias (admin/moderação)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('post', 'comment', 'profile', 'community', 'poll', 'live')),
  target_id uuid,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- Stories multi-mídia (grade, foto + vídeo, músicas, figurinhas, etc.)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.story_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  media_url text NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video')),
  order_index integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- A coluna media_url da tabela stories passa a ser opcional (uma story pode ter 0..n mídias)
ALTER TABLE public.stories ALTER COLUMN media_url DROP NOT NULL;

-- Índices
CREATE INDEX IF NOT EXISTS idx_posts_post_type ON public.posts (post_type);
CREATE INDEX IF NOT EXISTS idx_posts_community_id ON public.posts (community_id) WHERE community_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_post_threads_root ON public.post_threads (root_post_id);
CREATE INDEX IF NOT EXISTS idx_post_citations_source ON public.post_citations (source_post_id);
CREATE INDEX IF NOT EXISTS idx_reposts_original ON public.reposts (original_post_id);
CREATE INDEX IF NOT EXISTS idx_polls_post ON public.polls (post_id);
CREATE INDEX IF NOT EXISTS idx_poll_votes_poll ON public.poll_votes (poll_id);
CREATE INDEX IF NOT EXISTS idx_community_members_community ON public.community_members (community_id);
CREATE INDEX IF NOT EXISTS idx_radar_prefs_user ON public.radar_preferences (user_id);
CREATE INDEX IF NOT EXISTS idx_user_interests_user ON public.user_interests (user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON public.subscriptions (user_id);
CREATE INDEX IF NOT EXISTS idx_kplus_effects_user ON public.k_plus_effects (user_id);
CREATE INDEX IF NOT EXISTS idx_profile_banners_user ON public.profile_banners (user_id);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON public.reports (reporter_id);

-- ============================================================================
-- RLS (básico, seguindo o padrão do projeto)
-- ============================================================================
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
ALTER TABLE public.post_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_citations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reposts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.radar_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_interests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.k_plus_effects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.story_media ENABLE ROW LEVEL SECURITY;

-- Perfis: ver todos os perfis (o feed já filtra) para permitir Radar/Communities
DROP POLICY IF EXISTS "profiles_select_all_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_all_authenticated"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

-- posts: permitir selecionar posts de tipos text/thread/quote/discussion mesmo sem media
DROP POLICY IF EXISTS "posts_select_all_types" ON public.posts;
CREATE POLICY "posts_select_all_types"
  ON public.posts FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR (is_archived = false AND post_type IN ('text','thread','quote','poll','discussion'))
  );

-- post_threads, post_citations, reposts, polls, poll_votes, communities,
-- community_members, reports, radar_preferences, user_interests,
-- subscriptions, k_plus_effects, profile_banners, story_media: SELECT público para autenticados
DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.post_threads;
CREATE POLICY "new_tables_select_authenticated"
  ON public.post_threads FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.post_citations;
CREATE POLICY "new_tables_select_authenticated"
  ON public.post_citations FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.reposts;
CREATE POLICY "new_tables_select_authenticated"
  ON public.reposts FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.polls;
CREATE POLICY "new_tables_select_authenticated"
  ON public.polls FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.poll_votes;
CREATE POLICY "new_tables_select_authenticated"
  ON public.poll_votes FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.communities;
CREATE POLICY "new_tables_select_authenticated"
  ON public.communities FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.community_members;
CREATE POLICY "new_tables_select_authenticated"
  ON public.community_members FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.reports;
CREATE POLICY "new_tables_select_authenticated"
  ON public.reports FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.radar_preferences;
CREATE POLICY "new_tables_select_authenticated"
  ON public.radar_preferences FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.user_interests;
CREATE POLICY "new_tables_select_authenticated"
  ON public.user_interests FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.subscriptions;
CREATE POLICY "new_tables_select_authenticated"
  ON public.subscriptions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.k_plus_effects;
CREATE POLICY "new_tables_select_authenticated"
  ON public.k_plus_effects FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.profile_banners;
CREATE POLICY "new_tables_select_authenticated"
  ON public.profile_banners FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.story_media;
CREATE POLICY "new_tables_select_authenticated"
  ON public.story_media FOR SELECT TO authenticated USING (true);

-- Inserção própria nas tabelas novas (padrão simples; detalhes de RLS
-- específicas podem ser refinados depois)
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.post_threads;
CREATE POLICY "new_tables_insert_own"
  ON public.post_threads FOR INSERT TO authenticated WITH CHECK (EXISTS (
    SELECT 1 FROM public.posts p WHERE p.id = child_post_id AND p.user_id = (select auth.uid())
  ));

DROP POLICY IF EXISTS "new_tables_insert_own" ON public.post_citations;
CREATE POLICY "new_tables_insert_own"
  ON public.post_citations FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "new_tables_insert_own" ON public.reposts;
CREATE POLICY "new_tables_insert_own"
  ON public.reposts FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "new_tables_insert_own" ON public.polls;
CREATE POLICY "new_tables_insert_own"
  ON public.polls FOR INSERT TO authenticated WITH CHECK (EXISTS (
    SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.user_id = (select auth.uid())
  ));

DROP POLICY IF EXISTS "new_tables_insert_own" ON public.poll_votes;
CREATE POLICY "new_tables_insert_own"
  ON public.poll_votes FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "new_tables_insert_own" ON public.communities;
CREATE POLICY "new_tables_insert_own"
  ON public.communities FOR INSERT TO authenticated WITH CHECK (owner_id = (select auth.uid()));

DROP POLICY IF EXISTS "new_tables_insert_own" ON public.community_members;
CREATE POLICY "new_tables_insert_own"
  ON public.community_members FOR INSERT TO authenticated WITH CHECK (
    (community_id IN (SELECT id FROM public.communities c WHERE c.owner_id = (select auth.uid())))
    OR (user_id = (select auth.uid()))
  );

DROP POLICY IF EXISTS "new_tables_insert_own" ON public.radar_preferences;
CREATE POLICY "new_tables_insert_own"
  ON public.radar_preferences FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "new_tables_insert_own" ON public.user_interests;
CREATE POLICY "new_tables_insert_own"
  ON public.user_interests FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "new_tables_insert_own" ON public.subscriptions;
CREATE POLICY "new_tables_insert_own"
  ON public.subscriptions FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "new_tables_insert_own" ON public.k_plus_effects;
CREATE POLICY "new_tables_insert_own"
  ON public.k_plus_effects FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "new_tables_insert_own" ON public.profile_banners;
CREATE POLICY "new_tables_insert_own"
  ON public.profile_banners FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "new_tables_insert_own" ON public.story_media;
CREATE POLICY "new_tables_insert_own"
  ON public.story_media FOR INSERT TO authenticated WITH CHECK (EXISTS (
    SELECT 1 FROM public.stories s WHERE s.id = story_id
      AND s.user_id = (select auth.uid())
  ));


-- ===== 004_security_hardening.sql =====

-- Candidate policy hardening only. Apply to a disposable copy first.
-- No payment provider, subscription flow, or financial tables are added here.

-- Repair a previously applied 003, or complete a partial rollout, without assuming
-- that an already-recorded 003 will run again. Fresh installs also need the 003 fix.
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS community_id uuid;
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS verified_at timestamptz;
-- Existing subscription rows are not proof of payment. Only trusted backend logic
-- may later set verified_at; older rows remain unverified because the new column
-- is NULL when first added. Do not clear it on a subsequent migration replay.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.posts'::regclass AND conname = 'posts_community_id_fkey'
  ) THEN
    ALTER TABLE public.posts ADD CONSTRAINT posts_community_id_fkey
      FOREIGN KEY (community_id) REFERENCES public.communities(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Privilege predicates run with a fixed path and bypass RLS only to make the
-- authorization check; they return booleans and expose no table rows.
CREATE OR REPLACE FUNCTION public.is_k_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.is_admin = true);
$$;

CREATE OR REPLACE FUNCTION public.can_access_community(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
  SELECT EXISTS (SELECT 1 FROM public.communities c WHERE c.id = p_id AND (
    NOT c.is_private OR c.owner_id = (SELECT auth.uid()) OR public.is_k_admin()
    OR EXISTS (SELECT 1 FROM public.community_members m
      WHERE m.community_id = c.id AND m.user_id = (SELECT auth.uid()))));
$$;

CREATE OR REPLACE FUNCTION public.can_manage_community(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
  SELECT EXISTS (SELECT 1 FROM public.communities c WHERE c.id = p_id AND (
    c.owner_id = (SELECT auth.uid()) OR public.is_k_admin()
    OR EXISTS (SELECT 1 FROM public.community_members m
      WHERE m.community_id = c.id AND m.user_id = (SELECT auth.uid()) AND m.role = 'moderator')));
$$;

CREATE OR REPLACE FUNCTION public.can_post_to_community(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
  SELECT EXISTS (SELECT 1 FROM public.communities c WHERE c.id = p_id AND (
    c.owner_id = (SELECT auth.uid()) OR public.is_k_admin()
    OR EXISTS (SELECT 1 FROM public.community_members m
      WHERE m.community_id = c.id AND m.user_id = (SELECT auth.uid()))));
$$;

CREATE OR REPLACE FUNCTION public.can_join_public_community(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
  SELECT EXISTS (SELECT 1 FROM public.communities c WHERE c.id = p_id AND NOT c.is_private);
$$;

CREATE OR REPLACE FUNCTION public.can_assign_community_moderator(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
  SELECT EXISTS (SELECT 1 FROM public.communities c WHERE c.id = p_id AND
    (c.owner_id = (SELECT auth.uid()) OR public.is_k_admin()));
$$;

CREATE OR REPLACE FUNCTION public.has_active_k_plus()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
  SELECT EXISTS (SELECT 1 FROM public.subscriptions s
    JOIN public.plans p ON p.id = s.plan
    WHERE s.user_id = (SELECT auth.uid()) AND s.status = 'active'
      AND s.verified_at IS NOT NULL
      AND p.is_kplus = true
      AND (s.current_period_end IS NULL OR s.current_period_end > now()));
$$;

REVOKE ALL ON FUNCTION public.is_k_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_access_community(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_manage_community(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_post_to_community(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_join_public_community(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_assign_community_moderator(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_active_k_plus() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_k_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_community(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_manage_community(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_post_to_community(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_join_public_community(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_assign_community_moderator(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_active_k_plus() TO authenticated;

-- Prevent client self-promotion and protect server-maintained profile attributes.
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()) AND is_admin = false AND is_verified = false
    AND followers_count = 0 AND following_count = 0 AND posts_count = 0);
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));
REVOKE UPDATE ON public.profiles FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (is_admin, is_verified, followers_count, following_count, posts_count, created_at, updated_at)
  ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT UPDATE (username, display_name, avatar_url, bio, website)
  ON public.profiles TO authenticated;
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_all_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_visible_authenticated"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR NOT EXISTS (
    SELECT 1 FROM public.blocks b
    WHERE (b.blocker_id = (SELECT auth.uid()) AND b.blocked_id = profiles.id)
       OR (b.blocker_id = profiles.id AND b.blocked_id = (SELECT auth.uid()))));

-- Replace the two permissive post SELECT policies with one policy that applies
-- archive, block, existing Close Friends, and private-community rules to all formats.
DROP POLICY IF EXISTS "posts_select_visible" ON public.posts;
DROP POLICY IF EXISTS "posts_select_all_types" ON public.posts;
CREATE POLICY "posts_select_visible_all_formats"
  ON public.posts FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (
    NOT is_archived
    AND NOT EXISTS (SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = (SELECT auth.uid()) AND b.blocked_id = posts.user_id)
         OR (b.blocker_id = posts.user_id AND b.blocked_id = (SELECT auth.uid())))
    AND (NOT is_close_friends OR EXISTS (SELECT 1 FROM public.close_friends f
      WHERE f.user_id = posts.user_id AND f.friend_id = (SELECT auth.uid())))
    AND (community_id IS NULL OR public.can_access_community(community_id))));
DROP POLICY IF EXISTS "posts_insert_own" ON public.posts;
CREATE POLICY "posts_insert_own" ON public.posts FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid())
    AND (community_id IS NULL OR public.can_post_to_community(community_id)));
DROP POLICY IF EXISTS "posts_update_own" ON public.posts;
CREATE POLICY "posts_update_own" ON public.posts FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid())
    AND (community_id IS NULL OR public.can_post_to_community(community_id)));
DROP POLICY IF EXISTS "posts_delete_own" ON public.posts;
CREATE POLICY "posts_delete_own" ON public.posts FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "posts_delete_community_moderator" ON public.posts;
CREATE POLICY "posts_delete_community_moderator" ON public.posts FOR DELETE TO authenticated
  USING (community_id IS NOT NULL AND public.can_manage_community(community_id));

-- Close Friends is Stories-only for new posts. Keep existing flagged posts private
-- and editable; do not allow a normal post to be converted into a restricted post.
CREATE OR REPLACE FUNCTION public.enforce_story_only_close_friends_posts()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.is_close_friends = true THEN
      RAISE EXCEPTION 'Close Friends audience is available for Stories only.'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NEW.is_close_friends = true AND OLD.is_close_friends = false THEN
    RAISE EXCEPTION 'Close Friends audience is available for Stories only.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_story_only_close_friends_posts ON public.posts;
CREATE TRIGGER trg_story_only_close_friends_posts
  BEFORE INSERT OR UPDATE OF is_close_friends ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.enforce_story_only_close_friends_posts();

-- Community visibility and membership: self-join only for public communities;
-- private membership and moderator roles require an owner/moderator/admin.
DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.communities;
CREATE POLICY "communities_select_accessible" ON public.communities FOR SELECT TO authenticated
  USING (public.can_access_community(id));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.communities;
CREATE POLICY "communities_insert_own" ON public.communities FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "communities_update_managers" ON public.communities;
DROP POLICY IF EXISTS "communities_update_owner_or_admin" ON public.communities;
CREATE POLICY "communities_update_owner_or_admin" ON public.communities FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()) OR public.is_k_admin())
  WITH CHECK (owner_id = (SELECT auth.uid()) OR public.is_k_admin());
DROP POLICY IF EXISTS "communities_delete_owner_or_admin" ON public.communities;
CREATE POLICY "communities_delete_owner_or_admin" ON public.communities FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()) OR public.is_k_admin());

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.community_members;
CREATE POLICY "community_members_select_accessible" ON public.community_members FOR SELECT TO authenticated
  USING (public.can_access_community(community_id));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.community_members;
CREATE POLICY "community_members_insert_authorized" ON public.community_members FOR INSERT TO authenticated
  WITH CHECK ((user_id = (SELECT auth.uid()) AND role = 'member'
      AND public.can_join_public_community(community_id))
    OR (public.can_manage_community(community_id) AND role = 'member')
    OR (public.can_assign_community_moderator(community_id) AND role = 'moderator'));
DROP POLICY IF EXISTS "community_members_delete_authorized" ON public.community_members;
CREATE POLICY "community_members_delete_authorized" ON public.community_members FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.can_manage_community(community_id));
-- Intentionally no client UPDATE policy for role changes.

-- Consent and interests are private. No coordinates are introduced. New proximity
-- preferences start opted out; mutual-consent discovery must be a server-side query.
ALTER TABLE public.radar_preferences ALTER COLUMN location_opt_out SET DEFAULT true;
ALTER TABLE public.radar_preferences ALTER COLUMN nearby_opt_in SET DEFAULT false;
-- Existing preference rows predate an auditable mutual-consent flow, so reset them
-- to a safe state. Users may opt in again explicitly after the new flow is available.
UPDATE public.radar_preferences SET location_opt_out = true, nearby_opt_in = false;
DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.radar_preferences;
CREATE POLICY "radar_preferences_select_own" ON public.radar_preferences FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.radar_preferences;
CREATE POLICY "radar_preferences_insert_own" ON public.radar_preferences FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND (NOT nearby_opt_in OR NOT location_opt_out));
DROP POLICY IF EXISTS "radar_preferences_update_own" ON public.radar_preferences;
CREATE POLICY "radar_preferences_update_own" ON public.radar_preferences FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()) AND (NOT nearby_opt_in OR NOT location_opt_out));
DROP POLICY IF EXISTS "radar_preferences_delete_own" ON public.radar_preferences;
CREATE POLICY "radar_preferences_delete_own" ON public.radar_preferences FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.user_interests;
CREATE POLICY "user_interests_select_own" ON public.user_interests FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.user_interests;
CREATE POLICY "user_interests_insert_own" ON public.user_interests FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "user_interests_update_own" ON public.user_interests;
CREATE POLICY "user_interests_update_own" ON public.user_interests FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "user_interests_delete_own" ON public.user_interests;
CREATE POLICY "user_interests_delete_own" ON public.user_interests FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- Submission is allowed; submitted reports are visible to admins only and immutable
-- to clients, so a reporter cannot see another report or modify the audit record.
DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.reports;
CREATE POLICY "reports_select_admin_only" ON public.reports FOR SELECT TO authenticated
  USING (public.is_k_admin());
DROP POLICY IF EXISTS "reports_insert_own" ON public.reports;
CREATE POLICY "reports_insert_own" ON public.reports FOR INSERT TO authenticated
  WITH CHECK (reporter_id = (SELECT auth.uid()));
-- No client UPDATE/DELETE policy.

-- Close Friends is Stories-only. Adding someone requires a follow in both directions;
-- the database remains authoritative even if a client bypasses the profile UI.
DROP POLICY IF EXISTS "close_friends_insert_own" ON public.close_friends;
CREATE POLICY "close_friends_insert_mutual_follow" ON public.close_friends FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.follows f
      WHERE f.follower_id = (SELECT auth.uid()) AND f.following_id = close_friends.friend_id)
    AND EXISTS (SELECT 1 FROM public.follows f
      WHERE f.follower_id = close_friends.friend_id AND f.following_id = (SELECT auth.uid()))
    AND NOT EXISTS (SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = (SELECT auth.uid()) AND b.blocked_id = close_friends.friend_id)
         OR (b.blocker_id = close_friends.friend_id AND b.blocked_id = (SELECT auth.uid()))));

-- Catalog can be read by signed-in users, but plans and subscription state cannot be
-- changed with a client token. A server endpoint will own lifecycle changes later.
DROP POLICY IF EXISTS "plans_select_authenticated" ON public.plans;
CREATE POLICY "plans_select_authenticated" ON public.plans FOR SELECT TO authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON public.plans FROM PUBLIC, anon, authenticated;
REVOKE INSERT (id, name, price, currency, cycle, is_kplus),
  UPDATE (id, name, price, currency, cycle, is_kplus)
  ON public.plans FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.subscriptions;
CREATE POLICY "subscriptions_select_own" ON public.subscriptions FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.subscriptions;
DROP POLICY IF EXISTS "subscriptions_insert_own" ON public.subscriptions;
DROP POLICY IF EXISTS "subscriptions_update_own" ON public.subscriptions;
DROP POLICY IF EXISTS "subscriptions_delete_own" ON public.subscriptions;
REVOKE INSERT, UPDATE, DELETE ON public.subscriptions FROM PUBLIC, anon, authenticated;
REVOKE INSERT (id, user_id, plan, status, current_period_end, verified_at, created_at, updated_at),
  UPDATE (id, user_id, plan, status, current_period_end, verified_at, created_at, updated_at)
  ON public.subscriptions FROM PUBLIC, anon, authenticated;

-- Premium effects/banners are visible for profile rendering, but only the owner with
-- a DB-verified active K Plus entitlement can create or edit them. Owners can always
-- clear their own decorations after expiration.
DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.k_plus_effects;
CREATE POLICY "k_plus_effects_select_authenticated" ON public.k_plus_effects FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.k_plus_effects;
CREATE POLICY "k_plus_effects_insert_active" ON public.k_plus_effects FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.has_active_k_plus());
DROP POLICY IF EXISTS "k_plus_effects_update_active" ON public.k_plus_effects;
CREATE POLICY "k_plus_effects_update_active" ON public.k_plus_effects FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.has_active_k_plus())
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.has_active_k_plus());
DROP POLICY IF EXISTS "k_plus_effects_delete_own" ON public.k_plus_effects;
CREATE POLICY "k_plus_effects_delete_own" ON public.k_plus_effects FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.profile_banners;
CREATE POLICY "profile_banners_select_authenticated" ON public.profile_banners FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.profile_banners;
CREATE POLICY "profile_banners_insert_active" ON public.profile_banners FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.has_active_k_plus());
DROP POLICY IF EXISTS "profile_banners_update_active" ON public.profile_banners;
CREATE POLICY "profile_banners_update_active" ON public.profile_banners FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.has_active_k_plus())
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.has_active_k_plus());
DROP POLICY IF EXISTS "profile_banners_delete_own" ON public.profile_banners;
CREATE POLICY "profile_banners_delete_own" ON public.profile_banners FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- SECURITY INVOKER: RLS remains the final authority for these insert-only actions.
CREATE OR REPLACE FUNCTION public.add_mutual_close_friend(target_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog, public AS $$
DECLARE v_user_id uuid := (SELECT auth.uid());
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000'; END IF;
  IF target_user_id IS NULL OR target_user_id = v_user_id THEN RAISE EXCEPTION 'Invalid close-friend target.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.follows f
      WHERE f.follower_id = v_user_id AND f.following_id = target_user_id)
     OR NOT EXISTS (SELECT 1 FROM public.follows f
      WHERE f.follower_id = target_user_id AND f.following_id = v_user_id) THEN
    RAISE EXCEPTION 'Mutual follow is required.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = v_user_id AND b.blocked_id = target_user_id)
         OR (b.blocker_id = target_user_id AND b.blocked_id = v_user_id)) THEN
    RAISE EXCEPTION 'Blocked accounts cannot be added to Close Friends.';
  END IF;
  INSERT INTO public.close_friends (user_id, friend_id)
    VALUES (v_user_id, target_user_id) ON CONFLICT (user_id, friend_id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_profile_report(target_user_id uuid, reason text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog, public AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_reason text := NULLIF(trim(reason), '');
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000'; END IF;
  IF target_user_id IS NULL OR target_user_id = v_user_id THEN RAISE EXCEPTION 'Invalid report target.'; END IF;
  IF v_reason IS NOT NULL AND char_length(v_reason) > 500 THEN RAISE EXCEPTION 'Reason must be at most 500 characters.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = target_user_id) THEN
    RAISE EXCEPTION 'Target profile not found or unavailable.';
  END IF;
  INSERT INTO public.reports (reporter_id, target_type, target_id, reason)
    VALUES (v_user_id, 'profile', target_user_id, v_reason);
END;
$$;

REVOKE ALL ON FUNCTION public.add_mutual_close_friend(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_profile_report(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_mutual_close_friend(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_profile_report(uuid, text) TO authenticated;

-- Public social records must not reveal references to private/inaccessible posts.
DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.post_threads;
CREATE POLICY "post_threads_select_visible" ON public.post_threads FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = root_post_id)
     AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = child_post_id));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.post_threads;
CREATE POLICY "post_threads_insert_own" ON public.post_threads FOR INSERT TO authenticated
  WITH CHECK (position >= 0
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = root_post_id AND p.user_id = (SELECT auth.uid()))
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = child_post_id AND p.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.post_citations;
CREATE POLICY "post_citations_select_visible" ON public.post_citations FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = source_post_id)
     AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = quoted_post_id));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.post_citations;
CREATE POLICY "post_citations_insert_visible_quote" ON public.post_citations FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = source_post_id AND p.user_id = (SELECT auth.uid()))
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = quoted_post_id));

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.reposts;
CREATE POLICY "reposts_select_visible" ON public.reposts FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = original_post_id));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.reposts;
CREATE POLICY "reposts_insert_visible" ON public.reposts FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = original_post_id));
DROP POLICY IF EXISTS "reposts_delete_own" ON public.reposts;
CREATE POLICY "reposts_delete_own" ON public.reposts FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.polls;
CREATE POLICY "polls_select_visible" ON public.polls FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.polls;
CREATE POLICY "polls_insert_own_post" ON public.polls FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.user_id = (SELECT auth.uid())));
DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.poll_votes;
CREATE POLICY "poll_votes_select_visible" ON public.poll_votes FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.polls p WHERE p.id = poll_id));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.poll_votes;
CREATE POLICY "poll_votes_insert_visible" ON public.poll_votes FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND option_index >= 0
    AND EXISTS (SELECT 1 FROM public.polls p WHERE p.id = poll_id));
DROP POLICY IF EXISTS "poll_votes_delete_own" ON public.poll_votes;
CREATE POLICY "poll_votes_delete_own" ON public.poll_votes FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- Story metadata visibility does not automatically protect child rows. Inherit the
-- parent Story's expiry, audience, block, and Close Friends checks for every media URL.
DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.story_media;
CREATE POLICY "story_media_select_visible_story" ON public.story_media FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stories s WHERE s.id = story_media.story_id));


-- ===== 005_radar_communities.sql =====

-- Candidate migration 005. Prerequisite: the reviewed 004 security migration.
-- Adds community discovery/moderation and interest-only Radar. No coordinates,
-- precise location, geocoding, or third-party location integration is introduced.

ALTER TABLE public.communities
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'geral',
  ADD COLUMN IF NOT EXISTS rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS avatar_path text,
  ADD COLUMN IF NOT EXISTS banner_path text,
  ADD COLUMN IF NOT EXISTS discoverable boolean NOT NULL DEFAULT false;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.communities'::regclass
      AND conname = 'communities_category_valid') THEN
    ALTER TABLE public.communities ADD CONSTRAINT communities_category_valid
      CHECK (char_length(trim(category)) BETWEEN 1 AND 50) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.communities'::regclass
      AND conname = 'communities_rules_array') THEN
    ALTER TABLE public.communities ADD CONSTRAINT communities_rules_array
      CHECK (jsonb_typeof(rules) = 'array') NOT VALID;
  END IF;
END $$;

ALTER TABLE public.radar_preferences
  ADD COLUMN IF NOT EXISTS discoverable boolean NOT NULL DEFAULT false;
ALTER TABLE public.radar_preferences ALTER COLUMN nearby_opt_in SET DEFAULT false;
ALTER TABLE public.radar_preferences ALTER COLUMN location_opt_out SET DEFAULT true;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.user_interests'::regclass
      AND conname = 'user_interests_interest_valid') THEN
    ALTER TABLE public.user_interests ADD CONSTRAINT user_interests_interest_valid
      CHECK (char_length(trim(interest)) BETWEEN 1 AND 40) NOT VALID;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.community_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  handled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  handled_at timestamptz,
  UNIQUE (community_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.community_bans (
  community_id uuid NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  banned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, user_id),
  CHECK (reason IS NULL OR char_length(reason) <= 500)
);

CREATE TABLE IF NOT EXISTS public.community_moderation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id uuid NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN (
    'join_approved', 'join_rejected', 'member_banned', 'member_unbanned', 'moderator_set'
  )),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.community_pins (
  community_id uuid NOT NULL REFERENCES public.communities(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  pinned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, post_id)
);

CREATE INDEX IF NOT EXISTS idx_join_requests_pending
  ON public.community_join_requests (community_id, requested_at DESC) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_community_bans_user ON public.community_bans (user_id, community_id);
CREATE INDEX IF NOT EXISTS idx_moderation_events_community
  ON public.community_moderation_events (community_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_pins_order
  ON public.community_pins (community_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_communities_catalog
  ON public.communities (is_private, discoverable, category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_interests_normalized
  ON public.user_interests (user_id, lower(btrim(interest)));

ALTER TABLE public.community_join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_bans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_moderation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_pins ENABLE ROW LEVEL SECURITY;

-- Internal ban predicate: no direct EXECUTE grant; public policy helpers invoke it.
CREATE OR REPLACE FUNCTION public.is_community_banned(p_community_id uuid, p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
  SELECT EXISTS (SELECT 1 FROM public.community_bans b
    WHERE b.community_id = p_community_id AND b.user_id = p_user_id);
$$;
REVOKE ALL ON FUNCTION public.is_community_banned(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- Override the 004 helpers so a ban applies to reading, posting, managing, and joining.
CREATE OR REPLACE FUNCTION public.can_access_community(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
  SELECT
    EXISTS (
      SELECT 1 FROM public.communities c
      WHERE c.id = p_id
        AND (c.owner_id = auth.uid() OR public.is_k_admin())
    )
    OR EXISTS (
      SELECT 1 FROM public.communities c
      WHERE c.id = p_id
        AND NOT public.is_community_banned(c.id, auth.uid())
        AND (
          NOT c.is_private
          OR EXISTS (
            SELECT 1 FROM public.community_members m
            WHERE m.community_id = c.id AND m.user_id = auth.uid()
          )
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_community(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
  SELECT
    EXISTS (
      SELECT 1 FROM public.communities c
      WHERE c.id = p_id
        AND (c.owner_id = auth.uid() OR public.is_k_admin())
    )
    OR EXISTS (
      SELECT 1 FROM public.communities c
      JOIN public.community_members m ON m.community_id = c.id
      WHERE c.id = p_id
        AND NOT public.is_community_banned(c.id, auth.uid())
        AND m.user_id = auth.uid()
        AND m.role = 'moderator'
    );
$$;

CREATE OR REPLACE FUNCTION public.can_post_to_community(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
  SELECT
    EXISTS (
      SELECT 1 FROM public.communities c
      WHERE c.id = p_id
        AND (c.owner_id = auth.uid() OR public.is_k_admin())
    )
    OR EXISTS (
      SELECT 1 FROM public.communities c
      JOIN public.community_members m ON m.community_id = c.id
      WHERE c.id = p_id
        AND NOT public.is_community_banned(c.id, auth.uid())
        AND m.user_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.can_join_public_community(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.communities c
    WHERE c.id = p_id
      AND NOT c.is_private
      AND NOT public.is_community_banned(c.id, auth.uid())
  );
$$;

-- Close the manager-insert bypass from 004: no role may re-add a banned account.
DROP POLICY IF EXISTS "community_members_insert_authorized" ON public.community_members;
CREATE POLICY "community_members_insert_authorized" ON public.community_members FOR INSERT TO authenticated
  WITH CHECK (
    NOT EXISTS (SELECT 1 FROM public.community_bans b
      WHERE b.community_id = community_members.community_id AND b.user_id = community_members.user_id)
    AND ((user_id = (SELECT auth.uid()) AND role = 'member'
        AND public.can_join_public_community(community_id))
      OR (public.can_manage_community(community_id) AND role = 'member')
      OR (public.can_assign_community_moderator(community_id) AND role = 'moderator'))
  );

REVOKE ALL ON FUNCTION public.can_access_community(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_manage_community(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_post_to_community(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_join_public_community(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_community(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_manage_community(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_post_to_community(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_join_public_community(uuid) TO authenticated;

-- The catalogue RPC exposes only minimal metadata for private discoverable groups;
-- private descriptions, rules, member identities, and media paths are withheld.
CREATE OR REPLACE FUNCTION public.list_communities(p_query text DEFAULT NULL, p_limit integer DEFAULT 30)
RETURNS TABLE (
  community_id uuid, name text, description text, category text,
  is_private boolean, member_count bigint, joined_by_me boolean, request_pending boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_query text := NULLIF(trim(p_query), '');
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 30), 1), 50);
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000'; END IF;
  RETURN QUERY
  SELECT c.id, c.name,
    CASE WHEN c.is_private THEN NULL::text ELSE c.description END,
    c.category, c.is_private,
    (1 + (SELECT count(*) FROM public.community_members m WHERE m.community_id = c.id))::bigint,
    (c.owner_id = v_user_id OR EXISTS (SELECT 1 FROM public.community_members m
      WHERE m.community_id = c.id AND m.user_id = v_user_id)),
    EXISTS (SELECT 1 FROM public.community_join_requests r
      WHERE r.community_id = c.id AND r.user_id = v_user_id AND r.status = 'pending')
  FROM public.communities c
  WHERE NOT public.is_community_banned(c.id, v_user_id)
    AND (NOT c.is_private OR c.discoverable OR c.owner_id = v_user_id
      OR EXISTS (SELECT 1 FROM public.community_members m WHERE m.community_id = c.id AND m.user_id = v_user_id))
    AND (v_query IS NULL OR position(lower(v_query) in lower(c.name)) > 0
      OR position(lower(v_query) in lower(c.category)) > 0
      OR (NOT c.is_private AND position(lower(v_query) in lower(COALESCE(c.description, ''))) > 0))
  ORDER BY c.is_private ASC, c.name ASC
  LIMIT v_limit;
END;
$$;

-- Recommendations compare normalized interests inside a SECURITY DEFINER function.
-- The result has public profile fields only: it never returns the private interests.
CREATE OR REPLACE FUNCTION public.get_radar_recommendations(p_limit integer DEFAULT 20)
RETURNS TABLE (
  profile_id uuid, username text, display_name text, avatar_url text,
  bio text, followers_count integer, posts_count integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 25);
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000'; END IF;
  RETURN QUERY
  WITH mine AS (
    SELECT DISTINCT lower(btrim(i.interest)) AS normalized
    FROM public.user_interests i WHERE i.user_id = v_user_id
  ), matches AS (
    SELECT i.user_id, count(DISTINCT lower(btrim(i.interest)))::bigint AS score
    FROM public.user_interests i
    JOIN mine ON mine.normalized = lower(btrim(i.interest))
    JOIN public.radar_preferences rp ON rp.user_id = i.user_id AND rp.discoverable = true
    WHERE i.user_id <> v_user_id
      AND NOT EXISTS (SELECT 1 FROM public.blocks b
        WHERE (b.blocker_id = v_user_id AND b.blocked_id = i.user_id)
           OR (b.blocker_id = i.user_id AND b.blocked_id = v_user_id))
    GROUP BY i.user_id
  )
  SELECT p.id, p.username, p.display_name, p.avatar_url, p.bio, p.followers_count, p.posts_count
  FROM matches m JOIN public.profiles p ON p.id = m.user_id
  ORDER BY m.score DESC, p.followers_count ASC, p.id
  LIMIT v_limit;
END;
$$;

-- Invoker RPCs update only the caller's preference/interests through existing RLS.
CREATE OR REPLACE FUNCTION public.set_radar_discovery_opt_in(p_enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog, public AS $$
DECLARE v_user_id uuid := (SELECT auth.uid());
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000'; END IF;
  INSERT INTO public.radar_preferences (user_id, discoverable)
    VALUES (v_user_id, COALESCE(p_enabled, false))
  ON CONFLICT (user_id) DO UPDATE SET discoverable = COALESCE(p_enabled, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_my_interests(p_interests text[])
RETURNS void LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog, public AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_interest text;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000'; END IF;
  IF COALESCE(cardinality(p_interests), 0) > 30 THEN RAISE EXCEPTION 'At most 30 interests are allowed.'; END IF;
  FOREACH v_interest IN ARRAY COALESCE(p_interests, ARRAY[]::text[]) LOOP
    IF char_length(trim(v_interest)) < 1 OR char_length(trim(v_interest)) > 40 THEN
      RAISE EXCEPTION 'Each interest must contain 1 to 40 characters.';
    END IF;
  END LOOP;
  DELETE FROM public.user_interests WHERE user_id = v_user_id;
  INSERT INTO public.user_interests (user_id, interest)
    SELECT v_user_id, normalized.value
    FROM (SELECT DISTINCT ON (lower(btrim(item))) btrim(item) AS value
      FROM unnest(COALESCE(p_interests, ARRAY[]::text[])) AS input(item)
      ORDER BY lower(btrim(item)), btrim(item)) AS normalized;
END;
$$;

CREATE OR REPLACE FUNCTION public.request_community_join(p_community_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_request_id uuid;
  v_private boolean;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000'; END IF;
  SELECT c.is_private INTO v_private FROM public.communities c WHERE c.id = p_community_id;
  IF NOT FOUND OR NOT v_private THEN RAISE EXCEPTION 'Join requests are only for private communities.'; END IF;
  IF public.is_community_banned(p_community_id, v_user_id) THEN RAISE EXCEPTION 'Not eligible to request membership.'; END IF;
  IF EXISTS (SELECT 1 FROM public.community_members m WHERE m.community_id = p_community_id AND m.user_id = v_user_id) THEN
    RAISE EXCEPTION 'Already a member.';
  END IF;
  SELECT r.id INTO v_request_id FROM public.community_join_requests r
    WHERE r.community_id = p_community_id AND r.user_id = v_user_id AND r.status = 'pending';
  IF FOUND THEN RETURN v_request_id; END IF;
  INSERT INTO public.community_join_requests (community_id, user_id, status, requested_at, handled_by, handled_at)
  VALUES (p_community_id, v_user_id, 'pending', now(), NULL, NULL)
  ON CONFLICT (community_id, user_id) DO UPDATE
    SET status = 'pending', requested_at = now(), handled_by = NULL, handled_at = NULL
    RETURNING id INTO v_request_id;
  RETURN v_request_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_community_join_request(p_request_id uuid, p_approve boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_request public.community_join_requests%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000'; END IF;
  SELECT * INTO v_request FROM public.community_join_requests r
    WHERE r.id = p_request_id FOR UPDATE;
  IF NOT FOUND OR NOT public.can_manage_community(v_request.community_id) THEN RAISE EXCEPTION 'Not authorized.'; END IF;
  IF v_request.status <> 'pending' THEN RAISE EXCEPTION 'Request already reviewed.'; END IF;
  IF p_approve THEN
    IF public.is_community_banned(v_request.community_id, v_request.user_id) THEN RAISE EXCEPTION 'Member is banned.'; END IF;
    INSERT INTO public.community_members (community_id, user_id, role)
      VALUES (v_request.community_id, v_request.user_id, 'member')
      ON CONFLICT (community_id, user_id) DO NOTHING;
  END IF;
  UPDATE public.community_join_requests SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    handled_by = v_user_id, handled_at = now() WHERE id = v_request.id;
  INSERT INTO public.community_moderation_events (community_id, actor_id, target_user_id, action)
    VALUES (v_request.community_id, v_user_id, v_request.user_id,
      CASE WHEN p_approve THEN 'join_approved' ELSE 'join_rejected' END);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_community_member_moderator(
  p_community_id uuid, p_user_id uuid, p_make_moderator boolean
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
DECLARE v_actor uuid := (SELECT auth.uid());
BEGIN
  IF v_actor IS NULL OR NOT public.can_assign_community_moderator(p_community_id) THEN RAISE EXCEPTION 'Not authorized.'; END IF;
  IF public.is_community_banned(p_community_id, p_user_id) THEN RAISE EXCEPTION 'Cannot promote a banned account.'; END IF;
  IF EXISTS (SELECT 1 FROM public.communities c WHERE c.id = p_community_id AND c.owner_id = p_user_id) THEN
    RAISE EXCEPTION 'Community owner role cannot be changed here.';
  END IF;
  IF p_make_moderator THEN
    INSERT INTO public.community_members (community_id, user_id, role)
      VALUES (p_community_id, p_user_id, 'moderator')
      ON CONFLICT (community_id, user_id) DO UPDATE SET role = 'moderator';
  ELSE
    UPDATE public.community_members SET role = 'member'
      WHERE community_id = p_community_id AND user_id = p_user_id;
  END IF;
  INSERT INTO public.community_moderation_events (community_id, actor_id, target_user_id, action, details)
    VALUES (p_community_id, v_actor, p_user_id, 'moderator_set', jsonb_build_object('enabled', p_make_moderator));
END;
$$;

CREATE OR REPLACE FUNCTION public.set_community_member_ban(
  p_community_id uuid, p_user_id uuid, p_banned boolean, p_reason text DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public SET row_security = off AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_target_is_moderator boolean;
BEGIN
  IF v_actor IS NULL OR NOT public.can_manage_community(p_community_id) THEN RAISE EXCEPTION 'Not authorized.'; END IF;
  IF p_user_id = v_actor OR EXISTS (SELECT 1 FROM public.communities c
      WHERE c.id = p_community_id AND c.owner_id = p_user_id) THEN RAISE EXCEPTION 'Cannot ban self or owner.'; END IF;
  SELECT EXISTS (SELECT 1 FROM public.community_members m WHERE m.community_id = p_community_id
    AND m.user_id = p_user_id AND m.role = 'moderator') INTO v_target_is_moderator;
  IF v_target_is_moderator AND NOT public.can_assign_community_moderator(p_community_id) THEN
    RAISE EXCEPTION 'Only owner or admin may moderate another moderator.';
  END IF;
  IF p_banned THEN
    INSERT INTO public.community_bans (community_id, user_id, banned_by, reason)
      VALUES (p_community_id, p_user_id, v_actor, left(p_reason, 500))
      ON CONFLICT (community_id, user_id) DO UPDATE SET banned_by = EXCLUDED.banned_by, reason = EXCLUDED.reason;
    DELETE FROM public.community_members WHERE community_id = p_community_id AND user_id = p_user_id;
    INSERT INTO public.community_moderation_events (community_id, actor_id, target_user_id, action, details)
      VALUES (p_community_id, v_actor, p_user_id, 'member_banned', jsonb_build_object('reason', left(p_reason, 500)));
  ELSE
    DELETE FROM public.community_bans WHERE community_id = p_community_id AND user_id = p_user_id;
    INSERT INTO public.community_moderation_events (community_id, actor_id, target_user_id, action)
      VALUES (p_community_id, v_actor, p_user_id, 'member_unbanned');
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.list_communities(text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_radar_recommendations(integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_radar_discovery_opt_in(boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_my_interests(text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.request_community_join(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.review_community_join_request(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_community_member_moderator(uuid, uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_community_member_ban(uuid, uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_communities(text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_radar_recommendations(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_radar_discovery_opt_in(boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_my_interests(text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_community_join(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_community_join_request(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_community_member_moderator(uuid, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_community_member_ban(uuid, uuid, boolean, text) TO authenticated;

-- Private request queues and audit are readable only by requester/managers.
DROP POLICY IF EXISTS "community_join_requests_select_private" ON public.community_join_requests;
CREATE POLICY "community_join_requests_select_private" ON public.community_join_requests FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.can_manage_community(community_id));
DROP POLICY IF EXISTS "community_bans_select_private" ON public.community_bans;
CREATE POLICY "community_bans_select_private" ON public.community_bans FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.can_manage_community(community_id));
DROP POLICY IF EXISTS "community_moderation_events_select_managers" ON public.community_moderation_events;
CREATE POLICY "community_moderation_events_select_managers" ON public.community_moderation_events FOR SELECT TO authenticated
  USING (public.can_manage_community(community_id));
DROP POLICY IF EXISTS "community_pins_select_accessible" ON public.community_pins;
CREATE POLICY "community_pins_select_accessible" ON public.community_pins FOR SELECT TO authenticated
  USING (public.can_access_community(community_id));
DROP POLICY IF EXISTS "community_pins_insert_managers" ON public.community_pins;
CREATE POLICY "community_pins_insert_managers" ON public.community_pins FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_community(community_id) AND pinned_by = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.community_id = community_pins.community_id
      AND p.is_archived = false));
DROP POLICY IF EXISTS "community_pins_delete_managers" ON public.community_pins;
CREATE POLICY "community_pins_delete_managers" ON public.community_pins FOR DELETE TO authenticated
  USING (public.can_manage_community(community_id));

REVOKE INSERT, UPDATE, DELETE ON public.community_join_requests, public.community_bans,
  public.community_moderation_events FROM PUBLIC, anon, authenticated;
-- Pins are the only moderation-related table with direct write policies above.


-- Explicit grants complement row policies on Supabase projects with restricted defaults.
GRANT SELECT ON public.community_join_requests, public.community_bans,
  public.community_moderation_events, public.community_pins TO authenticated;
GRANT INSERT, DELETE ON public.community_pins TO authenticated;


-- ===== 006_private_close_friend_story_media.sql =====

-- Keep public Stories and public feed media in their existing public buckets.
-- Close Friends media is uploaded separately and stays private.
ALTER TABLE public.stories
  ADD COLUMN IF NOT EXISTS media_path text;

INSERT INTO storage.buckets (id, name, public)
VALUES ('stories-private', 'stories-private', false)
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS "stories_private_select_close_friends" ON storage.objects;
CREATE POLICY "stories_private_select_close_friends"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'stories-private'
    AND EXISTS (
      SELECT 1
      FROM public.stories s
      WHERE s.media_path = storage.objects.name
        AND s.user_id::text = (storage.foldername(storage.objects.name))[1]
        AND s.audience = 'close_friends'
        AND (
          s.user_id = (select auth.uid())
          OR (
            s.expires_at > now()
            AND EXISTS (
              SELECT 1
              FROM public.close_friends cf
              WHERE cf.user_id = s.user_id
                AND cf.friend_id = (select auth.uid())
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS "stories_private_insert_own" ON storage.objects;
CREATE POLICY "stories_private_insert_own"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'stories-private'
    AND (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "stories_private_delete_own" ON storage.objects;
CREATE POLICY "stories_private_delete_own"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'stories-private'
    AND (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text
  );


-- ===== 007_story_overlays_and_filters.sql =====

ALTER TABLE public.stories
  ADD COLUMN IF NOT EXISTS overlays jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS visual_filter text NOT NULL DEFAULT 'none';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stories_overlays_array_limit'
      AND conrelid = 'public.stories'::regclass
  ) THEN
    ALTER TABLE public.stories
      ADD CONSTRAINT stories_overlays_array_limit
      CHECK (
        CASE
          WHEN jsonb_typeof(overlays) = 'array'
            THEN jsonb_array_length(overlays) <= 20 AND octet_length(overlays::text) <= 8192
          ELSE false
        END
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stories_visual_filter_allowed'
      AND conrelid = 'public.stories'::regclass
  ) THEN
    ALTER TABLE public.stories
      ADD CONSTRAINT stories_visual_filter_allowed
      CHECK (visual_filter IN ('none', 'warm', 'cool', 'violet'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stories_close_friends_requires_private_path'
      AND conrelid = 'public.stories'::regclass
  ) THEN
    ALTER TABLE public.stories
      ADD CONSTRAINT stories_close_friends_requires_private_path
      CHECK (
        audience <> 'close_friends'
        OR (media_path IS NOT NULL AND btrim(media_path) <> '')
      ) NOT VALID;
  END IF;
END
$$;


-- ===== 008_social_poll_vote_range.sql =====

-- K Social formats: keep poll payloads bounded and reject votes outside the
-- selected poll's JSON option array. Existing poll rows are not rewritten.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.polls'::regclass
      AND conname = 'polls_options_array_bounds'
  ) THEN
    ALTER TABLE public.polls
      ADD CONSTRAINT polls_options_array_bounds
      CHECK (
        CASE
          WHEN jsonb_typeof(options) = 'array'
          THEN jsonb_array_length(options) BETWEEN 2 AND 4
          ELSE false
        END
      ) NOT VALID;
  END IF;
END $$;

DROP POLICY IF EXISTS "poll_votes_insert_visible" ON public.poll_votes;
CREATE POLICY "poll_votes_insert_visible" ON public.poll_votes FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.polls p
      WHERE p.id = poll_id
        AND CASE
          WHEN jsonb_typeof(p.options) = 'array'
          THEN option_index >= 0 AND option_index < jsonb_array_length(p.options)
          ELSE false
        END
    )
  );

COMMIT;
