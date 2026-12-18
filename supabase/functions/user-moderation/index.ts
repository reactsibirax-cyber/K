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
    const url = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const authorization = request.headers.get('Authorization');
    if (!url || !anonKey || !serviceKey || !authorization) {
      return json({ error: 'Serviço administrativo indisponível.' }, 503);
    }

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return json({ error: 'Sessão inválida.' }, 401);

    const adminClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: actor, error: actorError } = await adminClient
      .from('profiles').select('is_admin').eq('id', authData.user.id).single();
    if (actorError || actor?.is_admin !== true) return json({ error: 'Ação restrita à administração.' }, 403);

    const body = await request.json();
    if (body.action === 'status') {
      const userIds = Array.isArray(body.userIds)
        ? [...new Set(body.userIds.filter((id: unknown) => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 50) as string[]
        : [];
      if (!userIds.length) return json({ statuses: [] });
      const statuses = await Promise.all(userIds.map(async (userId) => {
        const { data, error } = await adminClient.auth.admin.getUserById(userId);
        if (error || !data.user) throw new Error('Não foi possível consultar o estado de acesso.');
        const bannedUntil = data.user.banned_until ? Date.parse(data.user.banned_until) : 0;
        return { userId, banned: Number.isFinite(bannedUntil) && bannedUntil > Date.now() };
      }));
      return json({ statuses });
    }
    const targetUserId = typeof body.userId === 'string' ? body.userId : '';
    const banned = body.banned;
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
    if (!targetUserId || typeof banned !== 'boolean' || targetUserId === authData.user.id) {
      return json({ error: 'Ação de moderação inválida.' }, 400);
    }
    const { data: target, error: targetError } = await adminClient
      .from('profiles').select('is_admin').eq('id', targetUserId).single();
    if (targetError || !target) return json({ error: 'Conta não encontrada.' }, 404);
    if (target.is_admin) return json({ error: 'Não é permitido moderar outra conta administradora por este painel.' }, 403);

    const { error: banError } = await adminClient.auth.admin.updateUserById(targetUserId, {
      ban_duration: banned ? '876000h' : 'none',
    });
    if (banError) return json({ error: 'Não foi possível atualizar o acesso desta conta.' }, 500);

    const { error: auditError } = await adminClient.from('admin_actions').insert({
      actor_id: authData.user.id,
      target_user_id: targetUserId,
      action: banned ? 'ban' : 'unban',
      reason: reason || null,
    });
    if (auditError) return json({ error: 'A conta foi atualizada, mas não foi possível registrar a auditoria.' }, 500);
    return json({ success: true });
  } catch {
    return json({ error: 'Não foi possível concluir a ação administrativa.' }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
