import { useRouter } from 'expo-router';
import { ArrowLeft, Bell, CheckCheck, Heart, MessageCircle, Radio, Sparkles, UserRoundPlus } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/src/components/Avatar';
import { useAuth } from '@/src/context/AuthContext';
import { notificationService, type KNotification, type NotificationType } from '@/src/services/notificationService';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';

const copy: Record<NotificationType, string> = {
  like: 'curtiu sua publicação.',
  comment: 'comentou na sua publicação.',
  follow: 'começou a seguir você.',
  message: 'enviou uma mensagem para você.',
  story_like: 'curtiu seu story.',
  new_post: 'publicou algo novo.',
  live: 'entrou ao vivo.',
};

function relativeTime(value: string): string {
  const minutes = Math.max(1, Math.floor((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.floor(hours / 24)} d`;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const [items, setItems] = useState<KNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unreadCount = items.filter((item) => !item.read_at).length;

  const load = useCallback(async () => {
    try {
      setError(null);
      setItems(await notificationService.getNotifications());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar suas notificações.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    // The fetch updates state only after its async request completes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [load, profile?.id]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const markAllRead = async () => {
    await notificationService.markAllAsRead();
    setItems((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? new Date().toISOString() })));
  };

  const openItem = async (item: KNotification) => {
    if (!item.read_at) {
      await notificationService.markAsRead(item.id);
      setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, read_at: new Date().toISOString() } : entry));
    }
    if (item.type === 'message' && item.direct_message?.conversation_id) {
      router.push({ pathname: '/chat/[id]', params: { id: item.direct_message.conversation_id } });
      return;
    }
    if (item.type === 'live' && item.live_stream_id) {
      router.push({ pathname: '/live/[id]', params: { id: item.live_stream_id } });
      return;
    }
    if (item.type === 'story_like' && item.story_id && profile?.id) {
      router.push({ pathname: '/story-viewer', params: { userId: profile.id, storyId: item.story_id } });
      return;
    }
    if (item.actor?.id) router.push({ pathname: '/user/[id]', params: { id: item.actor.id } });
  };

  const renderTypeIcon = (type: NotificationType) => {
    if (type === 'like') return <Heart size={14} color={colors.white} fill={colors.like} />;
    if (type === 'comment') return <MessageCircle size={14} color={colors.white} />;
    if (type === 'follow') return <UserRoundPlus size={14} color={colors.white} />;
    if (type === 'live') return <Radio size={14} color={colors.white} />;
    if (type === 'new_post') return <Sparkles size={14} color={colors.white} />;
    if (type === 'story_like') return <Heart size={14} color={colors.white} fill={colors.like} />;
    return <MessageCircle size={14} color={colors.white} />;
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.shell}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Voltar">
            <ArrowLeft size={22} color={colors.textPrimary} />
          </Pressable>
          <Text style={styles.title}>Atividade</Text>
          {unreadCount > 0 ? (
            <Pressable onPress={markAllRead} style={styles.readAll} accessibilityLabel="Marcar todas como lidas">
              <CheckCheck size={19} color={colors.accent} />
            </Pressable>
          ) : <View style={styles.headerSpacer} />}
        </View>

        {loading ? (
          <View style={styles.state}><ActivityIndicator size="large" color={colors.accent} /></View>
        ) : (
          <ScrollView
            contentContainerStyle={items.length ? styles.list : styles.emptyList}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
          >
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {!error && items.length === 0 ? (
              <View style={styles.emptyState}>
                <View style={styles.emptyIcon}><Bell size={26} color={colors.accent} /></View>
                <Text style={styles.emptyTitle}>Tudo em dia</Text>
                <Text style={styles.emptyText}>Quando alguém interagir com você, a atividade aparece aqui.</Text>
              </View>
            ) : null}
            {items.map((item) => (
              <Pressable key={item.id} onPress={() => openItem(item)} style={({ pressed }) => [styles.row, !item.read_at && styles.unreadRow, pressed && styles.pressed]}>
                <View style={styles.avatarWrap}>
                  <Avatar uri={item.actor?.avatar_url} name={item.actor?.display_name ?? item.actor?.username} size={44} />
                  <View style={styles.typeBadge}>{renderTypeIcon(item.type)}</View>
                </View>
                <View style={styles.copyWrap}>
                  <Text style={styles.copy}>
                    <Text style={styles.actorName}>{item.actor?.username ?? 'Alguém'}</Text> {copy[item.type]}
                  </Text>
                  <Text style={styles.time}>{relativeTime(item.created_at)}</Text>
                  {item.post?.caption ? <Text style={styles.caption} numberOfLines={1}>{item.post.caption}</Text> : null}
                </View>
                {!item.read_at ? <View style={styles.unreadDot} /> : null}
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  shell: { flex: 1, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', backgroundColor: colors.background, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.borderSubtle },
  header: { height: layout.headerHeight, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, backgroundColor: colors.surface },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  readAll: { width: 32, alignItems: 'flex-end' },
  headerSpacer: { width: 32 },
  list: { paddingBottom: spacing.xxl },
  emptyList: { flexGrow: 1, padding: spacing.lg },
  state: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.xxl, gap: spacing.sm },
  emptyIcon: { width: 60, height: 60, borderRadius: radius.full, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  emptyTitle: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  emptyText: { color: colors.textSecondary, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.md, textAlign: 'center' },
  row: { minHeight: 78, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  unreadRow: { backgroundColor: 'rgba(139, 92, 246, 0.07)' },
  pressed: { opacity: 0.8 },
  avatarWrap: { position: 'relative' },
  typeBadge: { position: 'absolute', right: -3, bottom: -3, width: 22, height: 22, borderRadius: radius.full, backgroundColor: colors.accent, borderWidth: 2, borderColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  copyWrap: { flex: 1, gap: 3 },
  copy: { color: colors.textSecondary, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.sm },
  actorName: { color: colors.textPrimary, fontWeight: typography.fontWeight.bold },
  time: { color: colors.textMuted, fontSize: typography.fontSize.xs },
  caption: { color: colors.textMuted, fontSize: typography.fontSize.xs },
  unreadDot: { width: 8, height: 8, borderRadius: radius.full, backgroundColor: colors.accent },
  error: { color: colors.danger, padding: spacing.lg, textAlign: 'center' },
});
