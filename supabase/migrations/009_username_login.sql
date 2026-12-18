-- Lookup used only by the username-login Edge Function. Email addresses are
-- never returned to browser clients or granted to anon/authenticated roles.
CREATE OR REPLACE FUNCTION public.k_auth_email_for_username(p_username text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
  SELECT u.email
  FROM public.profiles AS p
  JOIN auth.users AS u ON u.id = p.id
  WHERE lower(p.username) = lower(trim(both '@' from trim(p_username)))
    AND u.email IS NOT NULL
    AND u.email_confirmed_at IS NOT NULL
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.k_auth_email_for_username(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.k_auth_email_for_username(text) TO service_role;
