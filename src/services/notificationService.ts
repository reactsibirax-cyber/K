import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { DEMO_CURRENT_USER_ID, demoProfiles, demoPosts } from '@/src/services/demoData';
import { assertNoError, requireAuthenticatedUser } from '@/src/services/serviceHelpers';
import type { Profile } from '@/src/types/database';

export type NotificationType = 'like' | 'comment' | 'follow' | 'message' | 'story_like' | 'new_post' | 'live';

export interface KNotification {
  id: string;
  type: NotificationType;
  actor: Profile | null;
  post: { id: string; caption: string | null } | null;
  direct_message: { conversation_id: string } | null;
  story_id?: string | null;
  live_stream_id?: string | null;
  created_at: string;
  read_at: string | null;
}

const demoReadIds = new Set<string>();

function getDemoNotifications(): KNotification[] {
  const actorIds = Object.keys(demoProfiles).filter((id) => id !== DEMO_CURRENT_USER_ID);
  const post = demoPosts[0];
  const events: { actorIndex: number; type: NotificationType; minutesAgo: number }[] = [
    { actorIndex: 0, type: 'like', minutesAgo: 8 },
    { actorIndex: 1, type: 'comment', minutesAgo: 34 },
    { actorIndex: 0, type: 'follow', minutesAgo: 95 },
    { actorIndex: 2, type: 'message', minutesAgo: 240 },
  ];

  return events.map((event, index) => {
    const id = `demo-notification-${index + 1}`;
    return {
      id,
      type: event.type,
      actor: demoProfiles[actorIds[event.actorIndex % actorIds.length]] ?? null,
      post: event.type === 'like' || event.type === 'comment' || event.type === 'new_post' ? { id: post.id, caption: post.caption } : null,
      direct_message: null,
      created_at: new Date(Date.now() - event.minutesAgo * 60_000).toISOString(),
      read_at: demoReadIds.has(id) ? new Date().toISOString() : null,
    };
  });
}

export const notificationService = {
  async getNotifications(): Promise<KNotification[]> {
    if (!isSupabaseConfigured) return getDemoNotifications();

    const user = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from('notifications')
      .select('*, actor:profiles!notifications_actor_id_fkey(*), post:posts!notifications_post_id_fkey(id, caption), direct_message:direct_messages!notifications_direct_message_id_fkey(conversation_id)')
      .eq('recipient_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);

    assertNoError(error, 'Não foi possível carregar suas notificações.');
    return (data ?? []) as unknown as KNotification[];
  },

  async markAsRead(notificationId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      demoReadIds.add(notificationId);
      return;
    }

    const user = await requireAuthenticatedUser();
    const { error } = await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', notificationId)
      .eq('recipient_id', user.id)
      .is('read_at', null);
    assertNoError(error, 'Não foi possível atualizar a notificação.');
  },

  async markAllAsRead(): Promise<void> {
    if (!isSupabaseConfigured) {
      getDemoNotifications().forEach((notification) => demoReadIds.add(notification.id));
      return;
    }

    const user = await requireAuthenticatedUser();
    const { error } = await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('recipient_id', user.id)
      .is('read_at', null);
    assertNoError(error, 'Não foi possível atualizar suas notificações.');
  },
};
