import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const cleanupToken = Deno.env.get('K_VERIFICATION_CLEANUP_TOKEN');
  if (!url || !serviceRoleKey || !cleanupToken) return json({ error: 'Limpeza indisponível.' }, 503);
  if (request.headers.get('Authorization') !== `Bearer ${cleanupToken}`) {
    return json({ error: 'Não autorizado.' }, 401);
  }

  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const now = Date.now();
  const pageSize = 500;
  let lastId: string | null = null;
  let pages = 0;
  let deleted = 0;
  let failed = 0;
  while (true) {
    let query = admin
      .from('verification_requests')
      .select('id, document_path, status, expires_at')
      .not('document_path', 'is', null)
      .order('id', { ascending: true })
      .limit(pageSize);
    if (lastId) query = query.gt('id', lastId);

    const { data: requests, error } = await query;
    if (error) return json({ error: 'Não foi possível carregar a fila de retenção.', deleted, failed, pages }, 500);
    if (!requests?.length) break;
    pages += 1;
    lastId = requests[requests.length - 1].id;

    for (const item of requests) {
      const expiration = Date.parse(item.expires_at);
      const expired = item.status === 'pending' && Number.isFinite(expiration) && expiration <= now;
      const reviewed = item.status === 'approved' || item.status === 'rejected';
      if (!expired && !reviewed) continue;

      const storage = admin.storage.from('verification-documents');
      const { error: removeError } = await storage.remove([item.document_path]);
      if (removeError) {
        // A retry is safe when the object was already removed by the admin UI.
        // Clear the database path only after Storage confirms it is absent.
        const separator = item.document_path.lastIndexOf('/');
        const folder = separator >= 0 ? item.document_path.slice(0, separator) : '';
        const filename = separator >= 0 ? item.document_path.slice(separator + 1) : item.document_path;
        const { data: matches, error: listError } = await storage.list(folder, { search: filename, limit: 10 });
        if (listError || matches?.some((entry) => entry.name === filename)) {
          failed += 1;
          continue;
        }
      }

      const update: { document_path: null; status?: 'expired' } = { document_path: null };
      if (expired) update.status = 'expired';
      const { error: updateError } = await admin
        .from('verification_requests')
        .update(update)
        .eq('id', item.id)
        .eq('document_path', item.document_path);
      if (updateError) {
        failed += 1;
        continue;
      }
      deleted += 1;
    }
  }

  return json({ deleted, failed, pages });
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
