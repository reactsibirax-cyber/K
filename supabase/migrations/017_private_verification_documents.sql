-- Manual K verification documents: private bucket, owner/admin access and short retention.
-- Deploy the verification-document-cleanup Edge Function and schedule it every 5 minutes;
-- see docs/verification-document-retention.md before enabling this migration in production.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'verification-documents',
  'verification-documents',
  false,
  8388608,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 8388608,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

ALTER TABLE public.verification_requests
  ADD COLUMN IF NOT EXISTS document_path text,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz NOT NULL DEFAULT (now() + interval '29 days');

ALTER TABLE public.verification_requests
  DROP CONSTRAINT IF EXISTS verification_requests_status_check;
ALTER TABLE public.verification_requests
  ADD CONSTRAINT verification_requests_status_check
  CHECK (status IN ('pending', 'approved', 'rejected', 'expired'));

DROP POLICY IF EXISTS "verification_document_upload_own" ON storage.objects;
CREATE POLICY "verification_document_upload_own"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'verification-documents'
    AND name = ((select auth.uid())::text || '/identity-document')
  );

DROP POLICY IF EXISTS "verification_document_select_owner_or_admin" ON storage.objects;
CREATE POLICY "verification_document_select_owner_or_admin"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'verification-documents'
    AND (
      split_part(name, '/', 1) = (select auth.uid())::text
      OR public.is_k_admin()
    )
  );

DROP POLICY IF EXISTS "verification_document_delete_owner_or_admin" ON storage.objects;
CREATE POLICY "verification_document_delete_owner_or_admin"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'verification-documents'
    AND (
      public.is_k_admin()
      OR (
        split_part(name, '/', 1) = (select auth.uid())::text
        AND NOT EXISTS (
          SELECT 1 FROM public.verification_requests r
          WHERE r.document_path = storage.objects.name
            AND r.status = 'pending'
        )
      )
    )
  );

DROP FUNCTION IF EXISTS public.submit_verification_request(text);
CREATE OR REPLACE FUNCTION public.submit_verification_request(
  request_message text,
  p_document_path text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  request_id uuid;
  current_user_id uuid := (select auth.uid());
  expected_path text;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Sessão necessária.';
  END IF;
  IF char_length(trim(request_message)) NOT BETWEEN 20 AND 1000 THEN
    RAISE EXCEPTION 'Explique seu pedido em pelo menos 20 caracteres.';
  END IF;

  expected_path := current_user_id::text || '/identity-document';
  IF p_document_path IS NULL OR p_document_path <> expected_path THEN
    RAISE EXCEPTION 'Envie uma imagem do documento escolhido.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM storage.objects o
    WHERE o.bucket_id = 'verification-documents'
      AND o.name = expected_path
  ) THEN
    RAISE EXCEPTION 'A imagem do documento não foi enviada.';
  END IF;

  INSERT INTO public.verification_requests (user_id, message, document_path, expires_at)
  VALUES (current_user_id, trim(request_message), expected_path, now() + interval '29 days')
  RETURNING id INTO request_id;
  RETURN request_id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Você já tem uma solicitação de verificação em análise.';
END;
$$;
REVOKE ALL ON FUNCTION public.submit_verification_request(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_verification_request(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_clear_verification_document(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_k_admin() THEN
    RAISE EXCEPTION 'Ação restrita à administração.';
  END IF;
  UPDATE public.verification_requests
  SET document_path = NULL
  WHERE id = p_request_id AND status <> 'pending';
END;
$$;
REVOKE ALL ON FUNCTION public.admin_clear_verification_document(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_clear_verification_document(uuid) TO authenticated;

-- Pending files are only readable by their owner and a server-authorized K admin.
-- Direct public URLs remain unavailable because the bucket is private.
