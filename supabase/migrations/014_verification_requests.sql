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
