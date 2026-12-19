import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { assertNoError } from '@/src/services/serviceHelpers';
import type { Profile } from '@/src/types/database';

export interface LiveAccess {
  token: string;
  url: string;
  canPublish: boolean;
  isHost: boolean;
  isGuest: boolean;
  hostId: string;
}

export interface LiveGuest {
  user_id: string;
  guest: Profile | null;
}

export const liveRoomService = {
  /** Pede ao servidor o acesso à sala de vídeo. Falha com mensagem clara se o LiveKit não estiver configurado. */
  async getAccess(liveId: string): Promise<LiveAccess> {
    if (!isSupabaseConfigured) throw new Error('A live em vídeo precisa do Supabase conectado.');
    const { data, error } = await supabase.functions.invoke('livekit-token', { body: { liveId } });
    if (error) {
      let message = 'Não foi possível entrar na sala de vídeo.';
      const context = (error as { context?: Response }).context;
      if (context && typeof context.json === 'function') {
        try {
          const body = await context.json();
          if (body?.error) message = String(body.error);
        } catch {
          // mantém a mensagem padrão
        }
      }
      throw new Error(message);
    }
    return data as LiveAccess;
  },

  async listGuests(liveId: string): Promise<LiveGuest[]> {
    if (!isSupabaseConfigured) return [];
    const { data, error } = await supabase
      .from('live_guests')
      .select('user_id, guest:profiles!live_guests_user_id_fkey(*)')
      .eq('live_id', liveId)
      .order('created_at', { ascending: true });
    assertNoError(error, 'Não foi possível carregar os convidados.');
    return (data ?? []) as unknown as LiveGuest[];
  },

  async isGuest(liveId: string, userId: string): Promise<boolean> {
    if (!isSupabaseConfigured) return false;
    const { data } = await supabase.from('live_guests').select('user_id').eq('live_id', liveId).eq('user_id', userId).maybeSingle();
    return Boolean(data);
  },

  async inviteGuest(liveId: string, userId: string): Promise<void> {
    const { error } = await supabase.rpc('live_invite_guest', { p_live_id: liveId, p_user_id: userId });
    assertNoError(error, 'Não foi possível convidar esta pessoa.');
  },

  async removeGuest(liveId: string, userId: string): Promise<void> {
    const { error } = await supabase.rpc('live_remove_guest', { p_live_id: liveId, p_user_id: userId });
    assertNoError(error, 'Não foi possível remover o convidado.');
  },
};
