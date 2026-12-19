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
DROP POLICY IF EXISTS "profiles_select_visible_authenticated" ON public.profiles;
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
DROP POLICY IF EXISTS "posts_select_visible_all_formats" ON public.posts;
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
DROP POLICY IF EXISTS "communities_select_accessible" ON public.communities;
CREATE POLICY "communities_select_accessible" ON public.communities FOR SELECT TO authenticated
  USING (public.can_access_community(id));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.communities;
DROP POLICY IF EXISTS "communities_insert_own" ON public.communities;
CREATE POLICY "communities_insert_own" ON public.communities FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "communities_update_managers" ON public.communities;
DROP POLICY IF EXISTS "communities_update_owner_or_admin" ON public.communities;
CREATE POLICY "communities_update_owner_or_admin" ON public.communities FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()) OR public.is_k_admin())
  WITH CHECK (owner_id = (SELECT auth.uid()) OR public.is_k_admin());
DROP POLICY IF EXISTS "communities_delete_owner_or_admin" ON public.communities;
DROP POLICY IF EXISTS "communities_delete_owner_or_admin" ON public.community_members;
CREATE POLICY "communities_delete_owner_or_admin" ON public.communities FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()) OR public.is_k_admin());

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.community_members;
DROP POLICY IF EXISTS "community_members_select_accessible" ON public.community_members;
CREATE POLICY "community_members_select_accessible" ON public.community_members FOR SELECT TO authenticated
  USING (public.can_access_community(community_id));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.community_members;
DROP POLICY IF EXISTS "community_members_insert_authorized" ON public.community_members;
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
DROP POLICY IF EXISTS "radar_preferences_select_own" ON public.radar_preferences;
CREATE POLICY "radar_preferences_select_own" ON public.radar_preferences FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.radar_preferences;
DROP POLICY IF EXISTS "radar_preferences_insert_own" ON public.radar_preferences;
CREATE POLICY "radar_preferences_insert_own" ON public.radar_preferences FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND (NOT nearby_opt_in OR NOT location_opt_out));
DROP POLICY IF EXISTS "radar_preferences_update_own" ON public.radar_preferences;
CREATE POLICY "radar_preferences_update_own" ON public.radar_preferences FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()) AND (NOT nearby_opt_in OR NOT location_opt_out));
DROP POLICY IF EXISTS "radar_preferences_delete_own" ON public.radar_preferences;
DROP POLICY IF EXISTS "radar_preferences_delete_own" ON public.user_interests;
CREATE POLICY "radar_preferences_delete_own" ON public.radar_preferences FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.user_interests;
DROP POLICY IF EXISTS "user_interests_select_own" ON public.user_interests;
CREATE POLICY "user_interests_select_own" ON public.user_interests FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.user_interests;
DROP POLICY IF EXISTS "user_interests_insert_own" ON public.user_interests;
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
DROP POLICY IF EXISTS "reports_select_admin_only" ON public.reports;
CREATE POLICY "reports_select_admin_only" ON public.reports FOR SELECT TO authenticated
  USING (public.is_k_admin());
DROP POLICY IF EXISTS "reports_insert_own" ON public.reports;
CREATE POLICY "reports_insert_own" ON public.reports FOR INSERT TO authenticated
  WITH CHECK (reporter_id = (SELECT auth.uid()));
-- No client UPDATE/DELETE policy.

-- Close Friends is Stories-only. Adding someone requires a follow in both directions;
-- the database remains authoritative even if a client bypasses the profile UI.
DROP POLICY IF EXISTS "close_friends_insert_own" ON public.close_friends;
DROP POLICY IF EXISTS "close_friends_insert_mutual_follow" ON public.close_friends;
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
DROP POLICY IF EXISTS "subscriptions_select_own" ON public.subscriptions;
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
DROP POLICY IF EXISTS "k_plus_effects_select_authenticated" ON public.k_plus_effects;
CREATE POLICY "k_plus_effects_select_authenticated" ON public.k_plus_effects FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.k_plus_effects;
DROP POLICY IF EXISTS "k_plus_effects_insert_active" ON public.k_plus_effects;
CREATE POLICY "k_plus_effects_insert_active" ON public.k_plus_effects FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.has_active_k_plus());
DROP POLICY IF EXISTS "k_plus_effects_update_active" ON public.k_plus_effects;
CREATE POLICY "k_plus_effects_update_active" ON public.k_plus_effects FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.has_active_k_plus())
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.has_active_k_plus());
DROP POLICY IF EXISTS "k_plus_effects_delete_own" ON public.k_plus_effects;
DROP POLICY IF EXISTS "k_plus_effects_delete_own" ON public.profile_banners;
CREATE POLICY "k_plus_effects_delete_own" ON public.k_plus_effects FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.profile_banners;
DROP POLICY IF EXISTS "profile_banners_select_authenticated" ON public.profile_banners;
CREATE POLICY "profile_banners_select_authenticated" ON public.profile_banners FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.profile_banners;
DROP POLICY IF EXISTS "profile_banners_insert_active" ON public.profile_banners;
CREATE POLICY "profile_banners_insert_active" ON public.profile_banners FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.has_active_k_plus());
DROP POLICY IF EXISTS "profile_banners_update_active" ON public.profile_banners;
CREATE POLICY "profile_banners_update_active" ON public.profile_banners FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.has_active_k_plus())
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.has_active_k_plus());
DROP POLICY IF EXISTS "profile_banners_delete_own" ON public.profile_banners;
DROP POLICY IF EXISTS "profile_banners_delete_own" ON public.add_mutual_close_friend;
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
DROP POLICY IF EXISTS "post_threads_select_visible" ON public.post_threads;
CREATE POLICY "post_threads_select_visible" ON public.post_threads FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = root_post_id)
     AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = child_post_id));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.post_threads;
DROP POLICY IF EXISTS "post_threads_insert_own" ON public.post_threads;
CREATE POLICY "post_threads_insert_own" ON public.post_threads FOR INSERT TO authenticated
  WITH CHECK (position >= 0
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = root_post_id AND p.user_id = (SELECT auth.uid()))
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = child_post_id AND p.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.post_citations;
DROP POLICY IF EXISTS "post_citations_select_visible" ON public.post_citations;
CREATE POLICY "post_citations_select_visible" ON public.post_citations FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = source_post_id)
     AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = quoted_post_id));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.post_citations;
DROP POLICY IF EXISTS "post_citations_insert_visible_quote" ON public.post_citations;
CREATE POLICY "post_citations_insert_visible_quote" ON public.post_citations FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = source_post_id AND p.user_id = (SELECT auth.uid()))
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = quoted_post_id));

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.reposts;
DROP POLICY IF EXISTS "reposts_select_visible" ON public.reposts;
CREATE POLICY "reposts_select_visible" ON public.reposts FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = original_post_id));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.reposts;
DROP POLICY IF EXISTS "reposts_insert_visible" ON public.reposts;
CREATE POLICY "reposts_insert_visible" ON public.reposts FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = original_post_id));
DROP POLICY IF EXISTS "reposts_delete_own" ON public.reposts;
DROP POLICY IF EXISTS "reposts_delete_own" ON public.polls;
CREATE POLICY "reposts_delete_own" ON public.reposts FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.polls;
DROP POLICY IF EXISTS "polls_select_visible" ON public.polls;
CREATE POLICY "polls_select_visible" ON public.polls FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.polls;
DROP POLICY IF EXISTS "polls_insert_own_post" ON public.poll_votes;
DROP POLICY IF EXISTS "polls_insert_own_post" ON public.polls;
CREATE POLICY "polls_insert_own_post" ON public.polls FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.user_id = (SELECT auth.uid())));
DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.poll_votes;
DROP POLICY IF EXISTS "poll_votes_select_visible" ON public.poll_votes;
CREATE POLICY "poll_votes_select_visible" ON public.poll_votes FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.polls p WHERE p.id = poll_id));
DROP POLICY IF EXISTS "new_tables_insert_own" ON public.poll_votes;
DROP POLICY IF EXISTS "poll_votes_insert_visible" ON public.poll_votes;
CREATE POLICY "poll_votes_insert_visible" ON public.poll_votes FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND option_index >= 0
    AND EXISTS (SELECT 1 FROM public.polls p WHERE p.id = poll_id));
DROP POLICY IF EXISTS "poll_votes_delete_own" ON public.poll_votes;
CREATE POLICY "poll_votes_delete_own" ON public.poll_votes FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- Story metadata visibility does not automatically protect child rows. Inherit the
-- parent Story's expiry, audience, block, and Close Friends checks for every media URL.
DROP POLICY IF EXISTS "new_tables_select_authenticated" ON public.story_media;
DROP POLICY IF EXISTS "story_media_select_visible_story" ON public.story_media;
CREATE POLICY "story_media_select_visible_story" ON public.story_media FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stories s WHERE s.id = story_media.story_id));
