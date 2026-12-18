-- Keep existing accounts active while requiring profile setup for new accounts.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS profile_completed boolean NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_unique
  ON public.profiles (lower(username));

CREATE TABLE IF NOT EXISTS public.user_private_details (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  birth_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.user_private_details ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "private_details_select_own" ON public.user_private_details;
CREATE POLICY "private_details_select_own" ON public.user_private_details
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
REVOKE ALL ON public.user_private_details FROM anon, authenticated;
GRANT SELECT ON public.user_private_details TO authenticated;

CREATE OR REPLACE FUNCTION public.is_username_available(candidate_username text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT (select auth.uid()) IS NOT NULL
    AND candidate_username ~ '^[a-z0-9_.]{2,30}$'
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE lower(p.username) = lower(candidate_username)
        AND p.id <> (select auth.uid())
    );
$$;
GRANT EXECUTE ON FUNCTION public.is_username_available(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.complete_profile_setup(
  requested_username text,
  requested_display_name text,
  requested_bio text,
  requested_avatar_url text,
  requested_birth_date date
)
RETURNS public.profiles
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  current_user_id uuid := (select auth.uid());
  updated_profile public.profiles;
BEGIN
  IF current_user_id IS NULL THEN RAISE EXCEPTION 'Sessão necessária.'; END IF;
  IF requested_username !~ '^[a-z0-9_.]{2,30}$' THEN
    RAISE EXCEPTION 'O @ precisa ter de 2 a 30 caracteres: letras, números, ponto ou sublinhado.';
  END IF;
  IF length(trim(requested_display_name)) < 2 OR length(trim(requested_display_name)) > 60 THEN
    RAISE EXCEPTION 'Informe um nome entre 2 e 60 caracteres.';
  END IF;
  IF length(trim(requested_bio)) < 1 OR length(trim(requested_bio)) > 160 THEN
    RAISE EXCEPTION 'Informe uma bio com até 160 caracteres.';
  END IF;
  IF requested_avatar_url IS NULL OR trim(requested_avatar_url) = '' THEN
    RAISE EXCEPTION 'Escolha uma foto de perfil.';
  END IF;
  IF requested_birth_date IS NULL OR requested_birth_date > current_date THEN
    RAISE EXCEPTION 'Informe uma data de nascimento válida.';
  END IF;

  UPDATE public.profiles
  SET username = requested_username,
      display_name = trim(requested_display_name),
      bio = trim(requested_bio),
      avatar_url = requested_avatar_url,
      profile_completed = true,
      updated_at = now()
  WHERE id = current_user_id
  RETURNING * INTO updated_profile;
  IF updated_profile.id IS NULL THEN RAISE EXCEPTION 'Perfil da conta não encontrado.'; END IF;

  INSERT INTO public.user_private_details (user_id, birth_date)
  VALUES (current_user_id, requested_birth_date)
  ON CONFLICT (user_id) DO UPDATE
    SET birth_date = excluded.birth_date, updated_at = now();
  RETURN updated_profile;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Esse nome de usuário já está em uso.';
END;
$$;
GRANT EXECUTE ON FUNCTION public.complete_profile_setup(text, text, text, text, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_new_profile_incomplete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  NEW.profile_completed := false;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_mark_new_profile_incomplete ON public.profiles;
CREATE TRIGGER trg_mark_new_profile_incomplete
  BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.mark_new_profile_incomplete();
