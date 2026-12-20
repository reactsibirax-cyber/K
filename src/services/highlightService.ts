import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { feedService } from '@/src/services/feedService';
import { assertNoError, requireAuthenticatedUser } from '@/src/services/serviceHelpers';
import type { Story } from '@/src/types/database';

export interface HighlightItem {
  id: string;
  highlight_id: string;
  user_id: string;
  media_url: string;
  media_type: 'image' | 'video';
  caption: string | null;
  created_at: string;
}

export interface Highlight {
  id: string;
  user_id: string;
  title: string;
  cover_url: string | null;
  created_at: string;
  items?: Pick<HighlightItem, 'id' | 'media_url' | 'media_type' | 'created_at'>[];
}

export const highlightService = {
  /** Destaques de um perfil, do mais antigo ao mais novo, como no Instagram. */
  async listForUser(userId: string): Promise<Highlight[]> {
    if (!isSupabaseConfigured) return [];
    const { data, error } = await supabase
      .from('highlights')
      .select('*, items:highlight_items(id, media_url, media_type, created_at)')
      .eq('user_id', userId)
      .order('created_at', { ascending: true });
    assertNoError(error, 'Não foi possível carregar os destaques. Aplique a migração 026 no Supabase.');
    return (data ?? []) as Highlight[];
  },

  async getItems(highlightId: string): Promise<{ highlight: Highlight | null; items: HighlightItem[] }> {
    if (!isSupabaseConfigured) return { highlight: null, items: [] };
    const [{ data: highlight }, { data: items, error }] = await Promise.all([
      supabase.from('highlights').select('*').eq('id', highlightId).maybeSingle(),
      supabase.from('highlight_items').select('*').eq('highlight_id', highlightId).order('created_at', { ascending: true }),
    ]);
    assertNoError(error, 'Não foi possível carregar este destaque.');
    return { highlight: (highlight as Highlight | null) ?? null, items: (items ?? []) as HighlightItem[] };
  },

  /** Copia a mídia do story para um lugar permanente e a coloca no destaque (criando o destaque se preciso). */
  async addStory({ story, highlightId, newTitle }: { story: Story; highlightId?: string; newTitle?: string }): Promise<string> {
    const user = await requireAuthenticatedUser();
    if (!story.media_url) throw new Error('Este story não tem mídia para destacar.');
    const mediaType: 'image' | 'video' = story.media_type === 'video' ? 'video' : 'image';
    const permanentUrl = await feedService.uploadMedia({ uri: story.media_url, bucket: 'media', mediaType });

    let targetId = highlightId;
    if (!targetId) {
      const title = (newTitle ?? '').trim().slice(0, 30);
      if (!title) throw new Error('Dê um nome ao destaque.');
      const { data, error } = await supabase
        .from('highlights')
        .insert({ user_id: user.id, title, cover_url: mediaType === 'image' ? permanentUrl : null })
        .select('id')
        .single();
      assertNoError(error, 'Não foi possível criar o destaque.');
      targetId = (data as { id: string }).id;
    } else if (mediaType === 'image') {
      // Se o destaque ainda não tem capa, a primeira foto vira a capa.
      await supabase.from('highlights').update({ cover_url: permanentUrl }).eq('id', targetId).is('cover_url', null);
    }

    const { error: itemError } = await supabase.from('highlight_items').insert({
      highlight_id: targetId,
      user_id: user.id,
      media_url: permanentUrl,
      media_type: mediaType,
      caption: story.caption ?? null,
    });
    assertNoError(itemError, 'Não foi possível adicionar ao destaque (limite de 100 itens por destaque).');
    return targetId;
  },

  async removeItem(itemId: string): Promise<void> {
    const { error } = await supabase.from('highlight_items').delete().eq('id', itemId);
    assertNoError(error, 'Não foi possível remover este item.');
  },

  async deleteHighlight(highlightId: string): Promise<void> {
    const { error } = await supabase.from('highlights').delete().eq('id', highlightId);
    assertNoError(error, 'Não foi possível excluir o destaque.');
  },
};
