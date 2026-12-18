import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { requireAuthenticatedUser, assertNoError } from '@/src/services/serviceHelpers';

/** Real-account post actions. Demo mode deliberately refuses to claim persistence. */
export const postManagementService = {
  async updateOwnPost(postId: string, changes: { caption: string | null; location: string | null }) {
    if (!isSupabaseConfigured) {
      throw new Error('Edição de publicações requer uma conta conectada ao servidor.');
    }
    const user = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from('posts')
      .update({ caption: changes.caption, location: changes.location })
      .eq('id', postId)
      .eq('user_id', user.id)
      .select('id, caption, location, updated_at')
      .single();
    assertNoError(error, 'Não foi possível editar a publicação.');
    return data;
  },

  async deleteOwnPost(postId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Exclusão de publicações requer uma conta conectada ao servidor.');
    }
    const user = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from('posts')
      .delete()
      .eq('id', postId)
      .eq('user_id', user.id)
      .select('id')
      .single();
    assertNoError(error, 'Não foi possível excluir a publicação.');
    if (!data) throw new Error('Publicação não encontrada ou sem autorização.');
  },
};
