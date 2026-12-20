import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import {
  DEMO_CURRENT_USER_ID,
  demoConversations,
  demoMessages,
  demoProfiles,
} from '@/src/services/demoData';
import {
  assertNoError,
  emitDemoListener,
  fetchProfileById,
  requireAuthenticatedUser,
  subscribeDemoListener,
} from '@/src/services/serviceHelpers';
import type {
  Conversation,
  DirectMessage,
  MediaType,
} from '@/src/types/database';

export interface SendMessageParams {
  conversationId: string;
  content?: string | null;
  mediaUrl?: string | null;
  mediaType?: MediaType | null;
  sticker?: string | null;
}

const demoMessageListeners = new Map<string, Set<(msg: DirectMessage) => void>>();

function normalizeConversation(conv: Conversation, currentUserId: string): Conversation {
  const other =
    conv.participant_one_id === currentUserId
      ? conv.participant_two
      : conv.participant_one;
  return {
    ...conv,
    other_participant: other ?? conv.other_participant,
  };
}

export const chatService = {
  async getConversations(): Promise<Conversation[]> {
    if (!isSupabaseConfigured) {
      return demoConversations.map((c) => normalizeConversation(c, DEMO_CURRENT_USER_ID));
    }

    const user = await requireAuthenticatedUser();

    const { data, error } = await supabase
      .from('conversations')
      .select(
        `
        *,
        participant_one:profiles!conversations_participant_one_id_fkey(*),
        participant_two:profiles!conversations_participant_two_id_fkey(*)
      `,
      )
      .or(`participant_one_id.eq.${user.id},participant_two_id.eq.${user.id}`)
      .order('last_message_at', { ascending: false, nullsFirst: false });

    assertNoError(error, 'Não foi possível carregar as conversas.');
    return ((data ?? []) as Conversation[]).map((c) => normalizeConversation(c, user.id));
  },

  async getOrCreateConversation(otherUserId: string): Promise<Conversation> {
    if (!isSupabaseConfigured) {
      if (otherUserId === DEMO_CURRENT_USER_ID) {
        throw new Error('Não é possível iniciar conversa consigo mesmo.');
      }
      const existing = demoConversations.find(
        (c) =>
          (c.participant_one_id === DEMO_CURRENT_USER_ID && c.participant_two_id === otherUserId) ||
          (c.participant_two_id === DEMO_CURRENT_USER_ID && c.participant_one_id === otherUserId),
      );
      if (existing) return normalizeConversation(existing, DEMO_CURRENT_USER_ID);

      const nowIso = new Date().toISOString();
      const created: Conversation = {
        id: `demo-conv-${Date.now()}`,
        participant_one_id: DEMO_CURRENT_USER_ID,
        participant_two_id: otherUserId,
        last_message_text: null,
        last_message_at: null,
        created_at: nowIso,
        updated_at: nowIso,
        participant_one: demoProfiles[DEMO_CURRENT_USER_ID],
        participant_two: demoProfiles[otherUserId],
        other_participant: demoProfiles[otherUserId],
        unread_count: 0,
      };
      demoConversations.unshift(created);
      return created;
    }

    const user = await requireAuthenticatedUser();
    if (otherUserId === user.id) {
      throw new Error('Não é possível iniciar conversa consigo mesmo.');
    }

    const [p1, p2] = user.id < otherUserId ? [user.id, otherUserId] : [otherUserId, user.id];

    const { data: existing, error: findError } = await supabase
      .from('conversations')
      .select(
        `
        *,
        participant_one:profiles!conversations_participant_one_id_fkey(*),
        participant_two:profiles!conversations_participant_two_id_fkey(*)
      `,
      )
      .or(
        `and(participant_one_id.eq.${p1},participant_two_id.eq.${p2}),and(participant_one_id.eq.${p2},participant_two_id.eq.${p1})`,
      )
      .maybeSingle();

    assertNoError(findError, 'Não foi possível buscar a conversa.');
    if (existing) return normalizeConversation(existing as Conversation, user.id);

    const { data: created, error: createError } = await supabase
      .from('conversations')
      .insert({
        participant_one_id: p1,
        participant_two_id: p2,
      })
      .select(
        `
        *,
        participant_one:profiles!conversations_participant_one_id_fkey(*),
        participant_two:profiles!conversations_participant_two_id_fkey(*)
      `,
      )
      .single();

    assertNoError(createError, 'Não foi possível criar a conversa.');
    return normalizeConversation(created as Conversation, user.id);
  },

  /** Prazo atual das mensagens temporárias da conversa (null = desligado). */
  async getDisappearing(conversationId: string): Promise<number | null> {
    if (!isSupabaseConfigured) return null;
    const { data } = await supabase.from('conversations').select('disappear_after_seconds').eq('id', conversationId).maybeSingle();
    return (data?.disappear_after_seconds as number | null | undefined) ?? null;
  },

  async setDisappearing(conversationId: string, seconds: number | null): Promise<void> {
    if (!isSupabaseConfigured) return;
    const { error } = await supabase.rpc('set_conversation_disappearing', { p_conversation_id: conversationId, p_seconds: seconds ?? 0 });
    assertNoError(error, 'Não foi possível alterar as mensagens temporárias. Aplique a migração 024.');
  },

  async getMessages(conversationId: string): Promise<DirectMessage[]> {
    if (!isSupabaseConfigured) {
      return demoMessages.filter((m) => m.conversation_id === conversationId);
    }

    const { data, error } = await supabase
      .from('direct_messages')
      .select('*, sender:profiles!direct_messages_sender_id_fkey(*)')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    assertNoError(error, 'Não foi possível carregar as mensagens.');
    return (data ?? []) as DirectMessage[];
  },

  async sendMessage({
    conversationId,
    content = null,
    mediaUrl = null,
    mediaType = null,
    sticker = null,
  }: SendMessageParams): Promise<DirectMessage> {
    const trimmedContent = content?.trim() || null;
    if (!trimmedContent && !mediaUrl && !sticker) {
      throw new Error('A mensagem não pode estar vazia.');
    }

    if (!isSupabaseConfigured) {
      const nowIso = new Date().toISOString();
      const message: DirectMessage = {
        id: `demo-msg-${Date.now()}`,
        conversation_id: conversationId,
        sender_id: DEMO_CURRENT_USER_ID,
        content: trimmedContent,
        media_url: mediaUrl,
        media_type: mediaType,
        sticker,
        read_at: null,
        created_at: nowIso,
        sender: demoProfiles[DEMO_CURRENT_USER_ID],
      };
      demoMessages.push(message);

      const conv = demoConversations.find((c) => c.id === conversationId);
      if (conv) {
        conv.last_message_text = message.content ?? '[Mídia]';
        conv.last_message_at = nowIso;
        conv.updated_at = nowIso;
      }

      emitDemoListener(demoMessageListeners, conversationId, message);
      return message;
    }

    const user = await requireAuthenticatedUser();

    const { data, error } = await supabase
      .from('direct_messages')
      .insert({
        conversation_id: conversationId,
        sender_id: user.id,
        content: trimmedContent,
        media_url: mediaUrl,
        media_type: mediaType,
        sticker,
      })
      .select('*, sender:profiles!direct_messages_sender_id_fkey(*)')
      .single();

    assertNoError(error, 'Não foi possível enviar a mensagem.');
    return data as DirectMessage;
  },

  subscribeToMessages(
    conversationId: string,
    onMessage: (message: DirectMessage) => void,
  ): () => void {
    if (!isSupabaseConfigured) {
      return subscribeDemoListener(demoMessageListeners, conversationId, onMessage);
    }

    const channel = supabase
      .channel(`direct_messages:${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'direct_messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        async (payload) => {
          const inserted = payload.new as DirectMessage;
          const sender = await fetchProfileById(inserted.sender_id);
          onMessage({
            ...inserted,
            sender,
          });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  },
};
