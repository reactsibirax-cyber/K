import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Gera o acesso (token) de uma pessoa à sala de vídeo da live no LiveKit.
// Segredos necessários (supabase secrets set ...): LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET.
// Anfitrião e convidados podem transmitir; todo o resto só assiste.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const livekitUrl = Deno.env.get('LIVEKIT_URL');
    const apiKey = Deno.env.get('LIVEKIT_API_KEY');
    const apiSecret = Deno.env.get('LIVEKIT_API_SECRET');
    if (!supabaseUrl || !serviceRoleKey || !livekitUrl || !apiKey || !apiSecret) {
      return json({ error: 'A transmissão ao vivo ainda não foi configurada no servidor.' }, 503);
    }

    const bearer = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!bearer) return json({ error: 'Entre na sua conta para participar da live.' }, 401);

    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: userData, error: userError } = await admin.auth.getUser(bearer);
    if (userError || !userData.user) return json({ error: 'Sessão inválida. Entre novamente.' }, 401);
    const userId = userData.user.id;

    const { liveId } = await request.json();
    if (typeof liveId !== 'string' || !/^[0-9a-fA-F-]{36}$/.test(liveId)) return json({ error: 'Live inválida.' }, 400);

    const { data: live } = await admin.from('live_streams').select('id, host_id, status').eq('id', liveId).maybeSingle();
    if (!live) return json({ error: 'Live não encontrada.' }, 404);
    if (live.status !== 'live') return json({ error: 'Esta transmissão já foi encerrada.' }, 410);

    const isHost = live.host_id === userId;
    let isGuest = false;
    if (!isHost) {
      const { data: guest } = await admin.from('live_guests').select('user_id').eq('live_id', liveId).eq('user_id', userId).maybeSingle();
      isGuest = Boolean(guest);
    }
    const canPublish = isHost || isGuest;

    const { data: profile } = await admin.from('profiles').select('display_name, username').eq('id', userId).maybeSingle();
    const name = profile?.display_name || profile?.username || 'Participante';

    const now = Math.floor(Date.now() / 1000);
    const token = await signJwt({
      iss: apiKey,
      sub: userId,
      name,
      nbf: now,
      exp: now + 60 * 60 * 4,
      video: {
        room: `live-${liveId}`,
        roomJoin: true,
        canPublish,
        canSubscribe: true,
        canPublishData: true,
      },
    }, apiSecret);

    return json({ token, url: livekitUrl, canPublish, isHost, isGuest, hostId: live.host_id });
  } catch {
    return json({ error: 'Não foi possível entrar na live agora.' }, 500);
  }
});

function base64Url(input: ArrayBuffer | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function signJwt(payload: Record<string, unknown>, secret: string): Promise<string> {
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64Url(JSON.stringify(payload));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${body}`));
  return `${header}.${body}.${base64Url(signature)}`;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
