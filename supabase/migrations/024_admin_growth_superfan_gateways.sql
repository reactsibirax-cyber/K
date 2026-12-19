-- Admin growth: masters, vendas, lives ao vivo, gateway Paradise Pay (PIX),
-- super fans e stickers de criador.

-- Tables ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_gateways (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'paradise_pay',
  method text NOT NULL DEFAULT 'pix' CHECK (method IN ('pix', 'card', 'crypto')),
  is_enabled boolean NOT NULL DEFAULT true,
  site_name text NOT NULL DEFAULT 'K',
  support_email text,
  checkout_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.creator_stickers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  icon_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.super_fans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  fan_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT super_fans_pair_unique UNIQUE (creator_id, fan_id)
);

CREATE TABLE IF NOT EXISTS public.super_fan_content (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  fan_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_url text NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_super_fans_creator ON public.super_fans (creator_id);
CREATE INDEX IF NOT EXISTS idx_super_fan_content_creator ON public.super_fan_content (creator_id, fan_id);

-- RLS --------------------------------------------------------------------
ALTER TABLE public.payment_gateways ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_gateways FROM anon, authenticated;
GRANT SELECT ON public.payment_gateways TO authenticated;
DROP POLICY IF EXISTS "payment_gateways_select_admin" ON public.payment_gateways;
CREATE POLICY "payment_gateways_select_admin" ON public.payment_gateways
  FOR SELECT TO authenticated USING (public.is_k_admin());

ALTER TABLE public.creator_stickers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.creator_stickers FROM anon, authenticated;
GRANT SELECT ON public.creator_stickers TO authenticated;
DROP POLICY IF EXISTS "creator_stickers_select_all" ON public.creator_stickers;
CREATE POLICY "creator_stickers_select_all" ON public.creator_stickers
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "creator_stickers_insert_own_creator" ON public.creator_stickers;
CREATE POLICY "creator_stickers_insert_own_creator" ON public.creator_stickers
  FOR INSERT TO authenticated WITH CHECK (creator_id = (select auth.uid()));

ALTER TABLE public.super_fans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.super_fans FROM anon, authenticated;
GRANT SELECT ON public.super_fans TO authenticated;
DROP POLICY IF EXISTS "super_fans_select_related" ON public.super_fans;
CREATE POLICY "super_fans_select_related" ON public.super_fans
  FOR SELECT TO authenticated USING (
    fan_id = (select auth.uid())
    OR creator_id = (select auth.uid())
    OR public.is_k_admin()
  );
DROP POLICY IF EXISTS "super_fans_insert_subscriber" ON public.super_fans;
CREATE POLICY "super_fans_insert_subscriber" ON public.super_fans
  FOR INSERT TO authenticated WITH CHECK (fan_id = (select auth.uid()));

ALTER TABLE public.super_fan_content ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.super_fan_content FROM anon, authenticated;
GRANT SELECT ON public.super_fan_content TO authenticated;
DROP POLICY IF EXISTS "super_fan_content_select_fan_or_creator" ON public.super_fan_content;
CREATE POLICY "super_fan_content_select_fan_or_creator" ON public.super_fan_content
  FOR SELECT TO authenticated USING (
    fan_id = (select auth.uid())
    OR creator_id = (select auth.uid())
    OR public.is_k_admin()
  );
DROP POLICY IF EXISTS "super_fan_content_insert_creator_or_admin" ON public.super_fan_content;
CREATE POLICY "super_fan_content_insert_creator_or_admin" ON public.super_fan_content
  FOR INSERT TO authenticated WITH CHECK (
    creator_id = (select auth.uid())
    OR public.is_k_admin()
  );

-- Functions ----------------------------------------------------------------
-- Admins (masters)
CREATE OR REPLACE FUNCTION public.admin_list_admins()
RETURNS TABLE (id uuid, username text, display_name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id, username, display_name FROM public.profiles WHERE is_admin ORDER BY display_name;
$$;
REVOKE ALL ON FUNCTION public.admin_list_admins() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_admins() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_master(p_user_id uuid, p_value boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (select auth.uid()) AND p.is_admin) THEN
    RAISE EXCEPTION 'Ação restrita à administração.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'Perfil não encontrado.';
  END IF;
  UPDATE public.profiles SET is_admin = p_value WHERE id = p_user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_master(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_master(uuid, boolean) TO authenticated;

-- Sales report (active subscriptions and revenue)
CREATE OR REPLACE FUNCTION public.admin_sales_report()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'total_subscriptions', (SELECT count(*) FROM public.subscriptions),
    'active_subscriptions', (SELECT count(*) FROM public.subscriptions WHERE status = 'active'),
    'active_by_plan', COALESCE(
      (SELECT jsonb_object_agg(plan, cnt) FROM (SELECT plan, count(*) AS cnt FROM public.subscriptions WHERE status = 'active' GROUP BY plan) t),
      '{}'::jsonb
    ),
    'total_revenue', (SELECT COALESCE(sum(p.price), 0) FROM public.subscriptions s JOIN public.plans p ON p.id = s.plan WHERE s.status = 'active')
  );
$$;
REVOKE ALL ON FUNCTION public.admin_sales_report() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_sales_report() TO authenticated;

-- Live summary (real count of live streams and participants)
CREATE OR REPLACE FUNCTION public.admin_live_summary()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'live_count', (SELECT count(*) FROM public.live_streams WHERE status = 'live'),
    'participant_count', (
      SELECT count(DISTINCT u) FROM (
        SELECT s.host_id AS u FROM public.live_streams s WHERE s.status = 'live'
        UNION
        SELECT g.user_id AS u FROM public.live_guests g
        JOIN public.live_streams s ON s.id = g.live_id
        WHERE s.status = 'live'
      ) t
    )
  );
$$;
REVOKE ALL ON FUNCTION public.admin_live_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_live_summary() TO authenticated;

-- Payment gateway (Paradise Pay, PIX) configuration
CREATE OR REPLACE FUNCTION public.admin_get_payment_gateway()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT to_jsonb(pg) FROM public.payment_gateways pg ORDER BY created_at LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.admin_get_payment_gateway() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_payment_gateway() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_payment_gateway(
  p_id uuid,
  p_site_name text,
  p_support_email text,
  p_checkout_url text,
  p_is_enabled boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (select auth.uid()) AND p.is_admin) THEN
    RAISE EXCEPTION 'Ação restrita à administração.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.payment_gateways g WHERE g.id = p_id) THEN
    RAISE EXCEPTION 'Gateway não encontrado.';
  END IF;
  UPDATE public.payment_gateways
  SET site_name = coalesce(p_site_name, site_name),
      support_email = p_support_email,
      checkout_url = p_checkout_url,
      is_enabled = p_is_enabled,
      updated_at = now()
  WHERE id = p_id;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_update_payment_gateway(uuid, text, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_payment_gateway(uuid, text, text, text, boolean) TO authenticated;
