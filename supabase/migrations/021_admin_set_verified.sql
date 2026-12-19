-- Selo roxo de verificado dado ou removido diretamente pela administração.
ALTER TABLE public.admin_actions
  DROP CONSTRAINT IF EXISTS admin_actions_action_check;
ALTER TABLE public.admin_actions
  ADD CONSTRAINT admin_actions_action_check CHECK (
    action IN (
      'ban', 'unban', 'verification_approved', 'verification_rejected',
      'report_actioned', 'report_dismissed', 'verification_granted', 'verification_revoked'
    )
  );

CREATE OR REPLACE FUNCTION public.admin_set_verified(p_user_id uuid, p_verified boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (select auth.uid()) AND p.is_admin) THEN
    RAISE EXCEPTION 'Ação restrita à administração.';
  END IF;
  UPDATE public.profiles SET is_verified = p_verified WHERE id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Perfil não encontrado.'; END IF;
  INSERT INTO public.admin_actions (actor_id, target_user_id, action, reason)
  VALUES ((select auth.uid()), p_user_id,
    CASE WHEN p_verified THEN 'verification_granted' ELSE 'verification_revoked' END,
    'Ação direta do painel administrativo.');
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_verified(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_verified(uuid, boolean) TO authenticated;
