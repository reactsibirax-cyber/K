import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Cancela a renovação do Superfã. O acesso continua até o fim do período já pago.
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
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const apiKey = Deno.env.get('PARADISE_API_KEY');
    const base = (Deno.env.get('PARADISE_API_BASE') ?? 'https://oferta-processamento.org.ua').replace(/\/$/, '');
    if (!url || !serviceKey || !apiKey) return json({ error: 'Os pagamentos ainda não foram configurados no servidor.' }, 503);
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    const bearer = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!bearer) return json({ error: 'Entre na sua conta.' }, 401);
    const { data: userData } = await admin.auth.getUser(bearer);
    if (!userData.user) return json({ error: 'Sessão inválida.' }, 401);

    const { subscriptionId } = await request.json().catch(() => ({}));
    if (typeof subscriptionId !== 'string' || !/^[0-9a-fA-F-]{36}$/.test(subscriptionId)) return json({ error: 'Assinatura inválida.' }, 400);

    const { data: sub } = await admin.from('superfan_subscriptions')
      .select('id, fan_id, status, paradise_subscription_id').eq('id', subscriptionId).maybeSingle();
    if (!sub || sub.fan_id !== userData.user.id) return json({ error: 'Assinatura não encontrada.' }, 404);
    if (sub.status === 'cancelled' || sub.status === 'expired') return json({ ok: true });

    if (sub.paradise_subscription_id) {
      const response = await fetch(`${base}/api/v1/pix_recurring.php`, {
        method: 'PATCH',
        headers: { 'X-API-Key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel', subscription_id: sub.paradise_subscription_id }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.success === false) {
        console.error('Paradise não cancelou', response.status, result?.message ?? '');
        return json({ error: 'Não foi possível cancelar agora. Tente novamente.' }, 502);
      }
    }
    await admin.from('superfan_subscriptions')
      .update({ status: sub.status === 'pending' ? 'expired' : 'cancelled', cancelled_at: new Date().toISOString() })
      .eq('id', sub.id);
    return json({ ok: true });
  } catch (error) {
    console.error('superfan-cancel', error instanceof Error ? error.message : 'erro');
    return json({ error: 'Não foi possível cancelar agora.' }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
