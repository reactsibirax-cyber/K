-- Incremental report triage and structured reasons.
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS reason_category text,
  ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS review_note text,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

ALTER TABLE public.reports
  DROP CONSTRAINT IF EXISTS reports_reason_category_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_reason_category_check CHECK (
    reason_category IS NULL OR reason_category IN (
      'adult_content', 'pornography', 'minor_safety', 'bullying_harassment',
      'hate_speech_racism', 'violence_threats', 'scam_spam',
      'impersonation', 'self_harm_risk', 'other'
    )
  );
ALTER TABLE public.reports
  DROP CONSTRAINT IF EXISTS reports_review_status_check;
ALTER TABLE public.reports
  ADD CONSTRAINT reports_review_status_check CHECK (
    review_status IN ('pending', 'actioned', 'dismissed')
  );

CREATE INDEX IF NOT EXISTS idx_reports_profile_pending_target
  ON public.reports (target_id, created_at DESC)
  WHERE target_type = 'profile' AND review_status = 'pending';

ALTER TABLE public.admin_actions
  DROP CONSTRAINT IF EXISTS admin_actions_action_check;
ALTER TABLE public.admin_actions
  ADD CONSTRAINT admin_actions_action_check CHECK (
    action IN (
      'ban', 'unban', 'verification_approved', 'verification_rejected',
      'report_actioned', 'report_dismissed'
    )
  );

DROP FUNCTION IF EXISTS public.submit_profile_report(uuid, text);
CREATE OR REPLACE FUNCTION public.submit_profile_report(
  target_user_id uuid,
  reason_category text,
  reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_reason text := NULLIF(trim(reason), '');
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Entre na sua conta para enviar uma denúncia.' USING ERRCODE = '28000';
  END IF;
  IF target_user_id IS NULL OR target_user_id = v_user_id THEN
    RAISE EXCEPTION 'Não é possível denunciar este perfil.';
  END IF;
  IF reason_category IS NULL OR reason_category NOT IN (
    'adult_content', 'pornography', 'minor_safety', 'bullying_harassment',
    'hate_speech_racism', 'violence_threats', 'scam_spam',
    'impersonation', 'self_harm_risk', 'other'
  ) THEN
    RAISE EXCEPTION 'Escolha uma categoria válida para a denúncia.';
  END IF;
  IF v_reason IS NOT NULL AND char_length(v_reason) > 500 THEN
    RAISE EXCEPTION 'A explicação pode ter até 500 caracteres.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = target_user_id) THEN
    RAISE EXCEPTION 'Perfil não encontrado ou indisponível.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.reports r
    WHERE r.reporter_id = v_user_id
      AND r.target_type = 'profile'
      AND r.target_id = target_user_id
      AND r.review_status = 'pending'
  ) THEN
    RAISE EXCEPTION 'Sua denúncia deste perfil já está em análise.';
  END IF;

  INSERT INTO public.reports (
    reporter_id, target_type, target_id, reason_category, reason
  ) VALUES (
    v_user_id, 'profile', target_user_id, reason_category, v_reason
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_profile_report(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_profile_report(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_profile_reports()
RETURNS TABLE (
  report_id uuid,
  target_id uuid,
  target_username text,
  target_display_name text,
  reason_category text,
  reason text,
  created_at timestamptz,
  reporter_id uuid,
  reporter_username text,
  reporter_display_name text,
  pending_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_k_admin() THEN
    RAISE EXCEPTION 'Ação restrita à administração.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    report_rows.id,
    report_rows.target_id,
    report_rows.target_username,
    report_rows.target_display_name,
    report_rows.reason_category,
    report_rows.reason,
    report_rows.created_at,
    report_rows.reporter_id,
    report_rows.username,
    report_rows.display_name,
    report_rows.pending_count
  FROM (
    SELECT
      r.id,
      r.target_id,
      target.username AS target_username,
      target.display_name AS target_display_name,
      r.reason_category,
      r.reason,
      r.created_at,
      r.reporter_id,
      reporter.username,
      reporter.display_name,
      count(*) OVER (PARTITION BY r.target_id) AS pending_count
    FROM public.reports AS r
    JOIN public.profiles AS reporter ON reporter.id = r.reporter_id
    JOIN public.profiles AS target ON target.id = r.target_id
    WHERE r.target_type = 'profile'
      AND r.review_status = 'pending'
  ) AS report_rows
  ORDER BY report_rows.pending_count DESC, report_rows.created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_profile_reports() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_profile_reports() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_review_profile_report(
  p_report_id uuid,
  p_status text,
  p_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_target_id uuid;
BEGIN
  IF NOT public.is_k_admin() THEN
    RAISE EXCEPTION 'Ação restrita à administração.' USING ERRCODE = '42501';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('actioned', 'dismissed') THEN
    RAISE EXCEPTION 'Status de análise inválido.';
  END IF;

  UPDATE public.reports AS r
  SET review_status = p_status,
      review_note = NULLIF(left(trim(p_note), 500), ''),
      reviewed_by = (SELECT auth.uid()),
      reviewed_at = now()
  WHERE r.id = p_report_id
    AND r.target_type = 'profile'
    AND r.review_status = 'pending'
  RETURNING r.target_id INTO v_target_id;

  IF v_target_id IS NULL THEN
    RAISE EXCEPTION 'Denúncia não encontrada ou já analisada.';
  END IF;

  INSERT INTO public.admin_actions (actor_id, target_user_id, action, reason)
  VALUES (
    (SELECT auth.uid()),
    v_target_id,
    CASE WHEN p_status = 'actioned' THEN 'report_actioned' ELSE 'report_dismissed' END,
    NULLIF(left(trim(p_note), 500), '')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_profile_report(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_profile_report(uuid, text, text) TO authenticated;
