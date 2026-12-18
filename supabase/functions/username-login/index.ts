import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  try {
    const { username, password } = await request.json();
    if (typeof username !== 'string' || typeof password !== 'string' || !password || username.length > 30) {
      return json({ error: 'Não foi possível entrar. Confira os dados e tente novamente.' }, 401);
    }

    const url = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !anonKey || !serviceRoleKey) return json({ error: 'Serviço de autenticação indisponível.' }, 503);

    const adminClient = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: email, error: lookupError } = await adminClient.rpc('k_auth_email_for_username', { p_username: username });
    if (lookupError || !email) return invalidCredentials();

    const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await authClient.auth.signInWithPassword({ email, password });
    if (error || !data.session) return invalidCredentials();
    return json({ session: data.session });
  } catch {
    return json({ error: 'Não foi possível entrar. Confira os dados e tente novamente.' }, 401);
  }
});

function invalidCredentials() {
  return json({ error: 'Não foi possível entrar. Confira os dados e tente novamente.' }, 401);
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
