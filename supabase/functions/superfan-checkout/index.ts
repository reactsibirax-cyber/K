import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Cria a assinatura Superfã e devolve o Pix da primeira parcela.
// Segredos: PARADISE_API_KEY (obrigatório), PARADISE_API_BASE (opcional).
// A chave nunca vai para o app e o CPF não é guardado: só passa para a Paradise.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  let createdRowId: string | null = null;
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const apiKey = Deno.env.get('PARADISE_API_KEY');
  const base = (Deno.env.get('PARADISE_API_BASE') ?? 'https://oferta-processamento.org.ua').replace(/\/$/, '');
  if (!url || !serviceKey || !apiKey) return json({ error: 'Os pagamentos ainda não foram configurados no servidor.' }, 503);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const bearer = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!bearer) return json({ error: 'Entre na sua conta para assinar.' }, 401);
    const { data: userData, error: userError } = await admin.auth.getUser(bearer);
    if (userError || !userData.user) return json({ error: 'Sessão inválida. Entre novamente.' }, 401);
    const fanId = userData.user.id;

    const body = await request.json().catch(() => ({}));
    const creatorId = String(body?.creatorId ?? '');
    const name = String(body?.name ?? '').trim();
    const document = String(body?.document ?? '').replace(/\D/g, '');
    if (!/^[0-9a-fA-F-]{36}$/.test(creatorId)) return json({ error: 'Criador inválido.' }, 400);
    if (name.length < 3 || name.length > 80) return json({ error: 'Informe seu nome completo.' }, 400);
    if (!(document.length === 11 ? isValidCpf(document) : document.length === 14)) return json({ error: 'CPF ou CNPJ inválido.' }, 400);
    if (creatorId === fanId) return json({ error: 'Você não pode assinar a si mesmo.' }, 400);

    const { data: settings } = await admin.from('superfan_settings').select('enabled, price_cents').eq('creator_id', creatorId).maybeSingle();
    if (!settings?.enabled) return json({ error: 'Este perfil não aceita Superfãs no momento.' }, 409);

    const { data: blocked } = await admin.from('blocks').select('blocker_id')
      .or(`and(blocker_id.eq.${fanId},blocked_id.eq.${creatorId}),and(blocker_id.eq.${creatorId},blocked_id.eq.${fanId})`).limit(1);
    if (blocked && blocked.length > 0) return json({ error: 'Não é possível assinar este perfil.' }, 403);

    const { data: existing } = await admin.from('superfan_subscriptions')
      .select('id, status, pix_code, amount_cents, created_at')
      .eq('creator_id', creatorId).eq('fan_id', fanId).in('status', ['pending', 'active']).maybeSingle();
    if (existing?.status === 'active') return json({ error: 'Você já é Superfã deste perfil.' }, 409);
    if (existing?.status === 'pending') {
      const ageMs = Date.now() - new Date(existing.created_at).getTime();
      if (existing.pix_code && ageMs < 30 * 60 * 1000) {
        return json({ subscriptionId: existing.id, pixCode: existing.pix_code, amountCents: existing.amount_cents });
      }
      await admin.from('superfan_subscriptions').update({ status: 'expired' }).eq('id', existing.id);
    }

    const { data: creator } = await admin.from('profiles').select('username').eq('id', creatorId).maybeSingle();
    const { data: row, error: insertError } = await admin.from('superfan_subscriptions')
      .insert({ creator_id: creatorId, fan_id: fanId, amount_cents: settings.price_cents, status: 'pending' })
      .select('id').single();
    if (insertError || !row) return json({ error: 'Não foi possível iniciar a assinatura.' }, 500);
    createdRowId = row.id;

    const response = await fetch(`${base}/api/v1/pix_recurring.php`, {
      method: 'POST',
      headers: { 'X-API-Key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: settings.price_cents,
        periodicity: 'MENSAL',
        plan_name: `Superfã @${creator?.username ?? 'k'}`.slice(0, 60),
        reference_id: `SF_${row.id}`,
        customer: { name, document },
      }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success || !result?.subscription_id || !result?.qr_code) {
      console.error('Paradise recusou a assinatura', response.status, result?.message ?? '');
      await admin.from('superfan_subscriptions').delete().eq('id', row.id);
      createdRowId = null;
      return json({ error: 'O pagamento não pôde ser iniciado agora. Tente novamente em instantes.' }, 502);
    }

    await admin.from('superfan_subscriptions')
      .update({ paradise_subscription_id: String(result.subscription_id), pix_code: String(result.qr_code) })
      .eq('id', row.id);
    createdRowId = null;
    return json({ subscriptionId: row.id, pixCode: String(result.qr_code), amountCents: settings.price_cents });
  } catch (error) {
    console.error('superfan-checkout', error instanceof Error ? error.message : 'erro');
    if (createdRowId) await admin.from('superfan_subscriptions').delete().eq('id', createdRowId);
    return json({ error: 'Não foi possível iniciar a assinatura agora.' }, 500);
  }
});

function isValidCpf(cpf: string): boolean {
  if (/^(\d)\1{10}$/.test(cpf)) return false;
  const calc = (length: number) => {
    let sum = 0;
    for (let i = 0; i < length; i += 1) sum += Number(cpf[i]) * (length + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
