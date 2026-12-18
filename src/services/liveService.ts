import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import {
  DEMO_CURRENT_USER_ID,
  demoLiveComments,
  demoLives,
  demoProfiles,
} from '@/src/services/demoData';
import {
  assertNoError,
  emitDemoListener,
  fetchProfileById,
  requireAuthenticatedUser,
  subscribeDemoListener,
} from '@/src/services/serviceHelpers';
import type { LiveComment, LiveStream } from '@/src/types/database';

const demoLiveCommentListeners = new Map<string, Set<(comment: LiveComment) => void>>();

export const liveService = {
  async getActiveLives(): Promise<LiveStream[]> {
    if (!isSupabaseConfigured) {
      return demoLives.filter((live) => live.status === 'live');
    }

    const { data, error } = await supabase
      .from('live_streams')
      .select('*, host:profiles!live_streams_host_id_fkey(*)')
      .eq('status', 'live')
      .order('started_at', { ascending: false });

    assertNoError(error, 'Não foi possível carregar as lives ativas.');
    return (data ?? []) as LiveStream[];
  },

  async startLive(title: string): Promise<LiveStream> {
    const cleanTitle = title.trim() || 'Live na K';

    if (!isSupabaseConfigured) {
      const live: LiveStream = {
        id: `demo-live-${Date.now()}`,
        host_id: DEMO_CURRENT_USER_ID,
        title: cleanTitle,
        status: 'live',
        viewer_count: 1,
        started_at: new Date().toISOString(),
        ended_at: null,
        host: demoProfiles[DEMO_CURRENT_USER_ID],
      };
      demoLives.unshift(live);
      return live;
    }

    const user = await requireAuthenticatedUser();

    const { data, error } = await supabase
      .from('live_streams')
      .insert({
        host_id: user.id,
        title: cleanTitle,
        status: 'live',
      })
      .select('*, host:profiles!live_streams_host_id_fkey(*)')
      .single();

    assertNoError(error, 'Não foi possível iniciar a live.');
    return data as LiveStream;
  },

  async endLive(liveId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      const live = demoLives.find((l) => l.id === liveId);
      if (live) {
        live.status = 'ended';
        live.ended_at = new Date().toISOString();
      }
      return;
    }

    const user = await requireAuthenticatedUser();

    const { error } = await supabase
      .from('live_streams')
      .update({
        status: 'ended',
        ended_at: new Date().toISOString(),
      })
      .eq('id', liveId)
      .eq('host_id', user.id);

    assertNoError(error, 'Não foi possível encerrar a live.');
  },

  async getLiveComments(liveId: string): Promise<LiveComment[]> {
    if (!isSupabaseConfigured) {
      return demoLiveComments.filter((c) => c.live_id === liveId);
    }

    const { data, error } = await supabase
      .from('live_comments')
      .select('*, author:profiles!live_comments_user_id_fkey(*)')
      .eq('live_id', liveId)
      .order('created_at', { ascending: true });

    assertNoError(error, 'Não foi possível carregar os comentários da live.');
    return (data ?? []) as LiveComment[];
  },

  async sendLiveComment(liveId: string, content: string): Promise<LiveComment> {
    const trimmed = content.trim();
    if (!trimmed) {
      throw new Error('O comentário não pode estar vazio.');
    }

    if (!isSupabaseConfigured) {
      const comment: LiveComment = {
        id: `demo-live-comment-${Date.now()}`,
        live_id: liveId,
        user_id: DEMO_CURRENT_USER_ID,
        content: trimmed,
        created_at: new Date().toISOString(),
        author: demoProfiles[DEMO_CURRENT_USER_ID],
      };
      demoLiveComments.push(comment);
      emitDemoListener(demoLiveCommentListeners, liveId, comment);
      return comment;
    }

    const user = await requireAuthenticatedUser();

    const { data, error } = await supabase
      .from('live_comments')
      .insert({
        live_id: liveId,
        user_id: user.id,
        content: trimmed,
      })
      .select('*, author:profiles!live_comments_user_id_fkey(*)')
      .single();

    assertNoError(error, 'Não foi possível enviar o comentário na live.');
    return data as LiveComment;
  },

  subscribeToLiveComments(
    liveId: string,
    onComment: (comment: LiveComment) => void,
  ): () => void {
    if (!isSupabaseConfigured) {
      return subscribeDemoListener(demoLiveCommentListeners, liveId, onComment);
    }

    const channel = supabase
      .channel(`live_comments:${liveId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'live_comments',
          filter: `live_id=eq.${liveId}`,
        },
        async (payload) => {
          const inserted = payload.new as LiveComment;
          const author = await fetchProfileById(inserted.user_id);
          onComment({
            ...inserted,
            author,
          });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  },
};
