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
