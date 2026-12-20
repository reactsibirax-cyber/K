import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Recebe os avisos de pagamento da Paradise (postback).
// Segurança em duas camadas:
//   1) o endereço do webhook leva ?token=... (segredo PARADISE_WEBHOOK_TOKEN);
//   2) NADA do corpo é confiado: o status e o valor são conferidos na API da Paradise
//      (GET /api/v1/query?action=get_transaction) antes de liberar o Superfã.
// Segredos: PARADISE_API_KEY, PARADISE_WEBHOOK_TOKEN, PARADISE_API_BASE (opcional).

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response('Método não permitido', { status: 405 });

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const apiKey = Deno.env.get('PARADISE_API_KEY');
  const expectedToken = Deno.env.get('PARADISE_WEBHOOK_TOKEN');
  const base = (Deno.env.get('PARADISE_API_BASE') ?? 'https://oferta-processamento.org.ua').replace(/\/$/, '');
  if (!url || !serviceKey || !apiKey || !expectedToken) return new Response('Não configurado', { status: 503 });

  const token = new URL(request.url).searchParams.get('token') ?? '';
  if (!(await safeEqual(token, expectedToken))) return new Response('Não autorizado', { status: 401 });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const payload = await request.json();
    const transactionId = String(payload?.transaction_id ?? '');
    const recurringId = String(payload?.recurring_id ?? '');
    if (!transactionId || !recurringId) return new Response('ok'); // não é assinatura: ignorar

    const { data: sub } = await admin.from('superfan_subscriptions')
      .select('id, status, amount_cents, current_period_end').eq('paradise_subscription_id', recurringId).maybeSingle();
    if (!sub) return new Response('ok');

    // Confirma na Paradise. Se não der para confirmar, não libera nada (e a Paradise pode reenviar).
    const verifyResponse = await fetch(`${base}/api/v1/query?action=get_transaction&id=${encodeURIComponent(transactionId)}`, {
      headers: { 'X-API-Key': apiKey },
    });
    if (!verifyResponse.ok) {
      console.error('Não foi possível confirmar a transação', verifyResponse.status);
      return new Response('não confirmado', { status: 202 });
    }
    const verified = await verifyResponse.json().catch(() => null);
    const status = String(verified?.status ?? '');
    const amount = Number(verified?.amount ?? 0);

    if (status === 'approved') {
      if (amount !== sub.amount_cents) {
        console.error('Valor divergente na assinatura', sub.id);
        return new Response('valor divergente', { status: 202 });
      }
      const { error: paymentError } = await admin.from('superfan_payments')
        .insert({ subscription_id: sub.id, transaction_id: transactionId, amount_cents: amount, status: 'approved' });
      if (paymentError) return new Response('ok'); // já processado (transaction_id único)

      const start = sub.current_period_end && new Date(sub.current_period_end) > new Date() ? new Date(sub.current_period_end) : new Date();
      const end = new Date(start);
      end.setMonth(end.getMonth() + 1);
      await admin.from('superfan_subscriptions')
        .update({ status: 'active', current_period_end: end.toISOString(), cancelled_at: null })
        .eq('id', sub.id);
    } else if (status === 'refunded' || status === 'chargeback') {
      await admin.from('superfan_payments').update({ status }).eq('transaction_id', transactionId);
      await admin.from('superfan_subscriptions')
        .update({ status: 'cancelled', current_period_end: new Date().toISOString(), cancelled_at: new Date().toISOString() })
        .eq('id', sub.id);
    }
    return new Response('ok');
  } catch (error) {
    console.error('paradise-webhook', error instanceof Error ? error.message : 'erro');
    return new Response('erro', { status: 500 });
  }
});

async function safeEqual(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [hashA, hashB] = await Promise.all([crypto.subtle.digest('SHA-256', encoder.encode(a)), crypto.subtle.digest('SHA-256', encoder.encode(b))]);
  const x = new Uint8Array(hashA);
  const y = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x[i] ^ y[i];
  return diff === 0;
}
