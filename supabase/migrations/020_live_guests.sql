-- Convidados da live: o anfitrião convida pessoas para entrar no palco (câmera e microfone).
CREATE TABLE IF NOT EXISTS public.live_guests (
  live_id uuid NOT NULL REFERENCES public.live_streams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invited_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (live_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_live_guests_user ON public.live_guests (user_id);

ALTER TABLE public.live_guests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.live_guests FROM anon, authenticated;
GRANT SELECT ON public.live_guests TO authenticated;

-- Quem vê a lista: o anfitrião da live e o próprio convidado.
DROP POLICY IF EXISTS "live_guests_select_host_or_guest" ON public.live_guests;
CREATE POLICY "live_guests_select_host_or_guest" ON public.live_guests
  FOR SELECT TO authenticated USING (
    user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.live_streams s
      WHERE s.id = live_guests.live_id AND s.host_id = (select auth.uid())
    )
  );

-- Convidar: só o anfitrião, só em live em andamento, no máximo 3 convidados.
CREATE OR REPLACE FUNCTION public.live_invite_guest(p_live_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  current_user_id uuid := (select auth.uid());
BEGIN
  IF current_user_id IS NULL THEN RAISE EXCEPTION 'Sessão necessária.'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.live_streams s
    WHERE s.id = p_live_id AND s.host_id = current_user_id AND s.status = 'live'
  ) THEN
    RAISE EXCEPTION 'Só o anfitrião pode convidar, e a live precisa estar no ar.';
  END IF;
  IF p_user_id = current_user_id THEN RAISE EXCEPTION 'Você já é o anfitrião.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'Perfil não encontrado.';
  END IF;
  IF (SELECT count(*) FROM public.live_guests WHERE live_id = p_live_id) >= 3
     AND NOT EXISTS (SELECT 1 FROM public.live_guests WHERE live_id = p_live_id AND user_id = p_user_id) THEN
    RAISE EXCEPTION 'Limite de 3 convidados no palco.';
  END IF;
  INSERT INTO public.live_guests (live_id, user_id, invited_by)
  VALUES (p_live_id, p_user_id, current_user_id)
  ON CONFLICT (live_id, user_id) DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.live_invite_guest(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.live_invite_guest(uuid, uuid) TO authenticated;

-- Remover: o anfitrião remove qualquer convidado; o convidado pode sair sozinho.
CREATE OR REPLACE FUNCTION public.live_remove_guest(p_live_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  current_user_id uuid := (select auth.uid());
BEGIN
  IF current_user_id IS NULL THEN RAISE EXCEPTION 'Sessão necessária.'; END IF;
  DELETE FROM public.live_guests g
  WHERE g.live_id = p_live_id AND g.user_id = p_user_id
    AND (
      p_user_id = current_user_id
      OR EXISTS (SELECT 1 FROM public.live_streams s WHERE s.id = p_live_id AND s.host_id = current_user_id)
    );
END;
$$;
REVOKE ALL ON FUNCTION public.live_remove_guest(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.live_remove_guest(uuid, uuid) TO authenticated;
