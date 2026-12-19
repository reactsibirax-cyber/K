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
DROP POLICY IF EXISTS "community_join_requests_select_private" ON public.community_bans;
CREATE POLICY "community_join_requests_select_private" ON public.community_join_requests FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.can_manage_community(community_id));
DROP POLICY IF EXISTS "community_bans_select_private" ON public.community_bans;
DROP POLICY IF EXISTS "community_bans_select_private" ON public.community_moderation_events;
CREATE POLICY "community_bans_select_private" ON public.community_bans FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.can_manage_community(community_id));
DROP POLICY IF EXISTS "community_moderation_events_select_managers" ON public.community_moderation_events;
DROP POLICY IF EXISTS "community_moderation_events_select_managers" ON public.community_pins;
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
DROP POLICY IF EXISTS "community_pins_delete_managers" ON public.community_join_requests;
CREATE POLICY "community_pins_delete_managers" ON public.community_pins FOR DELETE TO authenticated
  USING (public.can_manage_community(community_id));

REVOKE INSERT, UPDATE, DELETE ON public.community_join_requests, public.community_bans,
  public.community_moderation_events FROM PUBLIC, anon, authenticated;
-- Pins are the only moderation-related table with direct write policies above.


-- Explicit grants complement row policies on Supabase projects with restricted defaults.
GRANT SELECT ON public.community_join_requests, public.community_bans,
  public.community_moderation_events, public.community_pins TO authenticated;
GRANT INSERT, DELETE ON public.community_pins TO authenticated;
