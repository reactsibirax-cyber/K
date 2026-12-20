-- Superfã: assinatura mensal de um fã a um criador, paga por Pix Recorrente (Paradise).
-- Os pagamentos e a ativação são feitos só pelas Edge Functions (service role).

CREATE TABLE IF NOT EXISTS public.superfan_settings (
  creator_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  price_cents integer NOT NULL DEFAULT 990 CHECK (price_cents BETWEEN 500 AND 100000),
  perks text CHECK (perks IS NULL OR char_length(perks) <= 280),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.superfan_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  fan_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'cancelled', 'expired')),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  paradise_subscription_id text UNIQUE,
  pix_code text,
  current_period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,
  CONSTRAINT superfan_no_self CHECK (creator_id <> fan_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_superfan_open_subscription
  ON public.superfan_subscriptions (creator_id, fan_id) WHERE status IN ('pending', 'active');
CREATE INDEX IF NOT EXISTS idx_superfan_creator ON public.superfan_subscriptions (creator_id, status);
CREATE INDEX IF NOT EXISTS idx_superfan_fan ON public.superfan_subscriptions (fan_id, status);

CREATE TABLE IF NOT EXISTS public.superfan_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES public.superfan_subscriptions(id) ON DELETE CASCADE,
  transaction_id text NOT NULL UNIQUE,
  amount_cents integer NOT NULL,
  status text NOT NULL,
  paid_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_superfan_payments_sub ON public.superfan_payments (subscription_id);

ALTER TABLE public.superfan_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.superfan_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.superfan_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.superfan_settings, public.superfan_subscriptions, public.superfan_payments FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.superfan_settings TO authenticated;
GRANT SELECT ON public.superfan_subscriptions, public.superfan_payments TO authenticated;

-- Configuração do Superfã: pública para ler; só o próprio criador altera.
DROP POLICY IF EXISTS "superfan_settings_select" ON public.superfan_settings;
CREATE POLICY "superfan_settings_select" ON public.superfan_settings FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "superfan_settings_insert_own" ON public.superfan_settings;
CREATE POLICY "superfan_settings_insert_own" ON public.superfan_settings FOR INSERT TO authenticated
  WITH CHECK (creator_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "superfan_settings_update_own" ON public.superfan_settings;
CREATE POLICY "superfan_settings_update_own" ON public.superfan_settings FOR UPDATE TO authenticated
  USING (creator_id = (SELECT auth.uid())) WITH CHECK (creator_id = (SELECT auth.uid()));

-- Assinaturas: o fã vê as suas, o criador vê as de quem assina ele.
DROP POLICY IF EXISTS "superfan_subscriptions_select" ON public.superfan_subscriptions;
CREATE POLICY "superfan_subscriptions_select" ON public.superfan_subscriptions FOR SELECT TO authenticated
  USING (fan_id = (SELECT auth.uid()) OR creator_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "superfan_payments_select" ON public.superfan_payments;
CREATE POLICY "superfan_payments_select" ON public.superfan_payments FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.superfan_subscriptions s
    WHERE s.id = superfan_payments.subscription_id
      AND (s.fan_id = (SELECT auth.uid()) OR s.creator_id = (SELECT auth.uid()))
  ));

-- Quais destes fãs são Superfãs ativos do criador (para mostrar o selo nos comentários).
-- Cancelada continua valendo até o fim do período já pago.
CREATE OR REPLACE FUNCTION public.superfan_active_fans(p_creator uuid, p_fans uuid[])
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT s.fan_id
  FROM public.superfan_subscriptions s
  WHERE s.creator_id = p_creator
    AND s.fan_id = ANY (p_fans)
    AND s.status IN ('active', 'cancelled')
    AND s.current_period_end > now()
    AND (SELECT auth.uid()) IS NOT NULL
  GROUP BY s.fan_id;
$$;
REVOKE ALL ON FUNCTION public.superfan_active_fans(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.superfan_active_fans(uuid, uuid[]) TO authenticated;

-- A pessoa logada é Superfã deste criador agora?
CREATE OR REPLACE FUNCTION public.is_superfan_of(p_creator uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.superfan_subscriptions s
    WHERE s.creator_id = p_creator
      AND s.fan_id = (SELECT auth.uid())
      AND s.status IN ('active', 'cancelled')
      AND s.current_period_end > now()
  );
$$;
REVOKE ALL ON FUNCTION public.is_superfan_of(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_superfan_of(uuid) TO authenticated;
