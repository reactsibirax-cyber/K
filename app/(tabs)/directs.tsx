import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  MessageCircle,
  SquarePen,
  Search,
  UserPlus,
  X,
} from 'lucide-react-native';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { authService } from '@/src/services/authService';
import { chatService } from '@/src/services/chatService';
import { DEMO_CURRENT_USER_ID } from '@/src/services/demoData';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';
import type { Conversation, Profile } from '@/src/types/database';
import {
  checkBlockStatus,
  formatRelativeTime,
  getProfileInitials,
  searchAvailableProfiles,
} from '@/src/utils/socialHelpers';

export default function DirectsScreen() {
  const router = useRouter();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Modal para iniciar nova conversa
  const [newChatVisible, setNewChatVisible] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userResults, setUserResults] = useState<Profile[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [startingChatId, setStartingChatId] = useState<string | null>(null);
  const userSearchRequestRef = useRef(0);

  const loadConversations = useCallback(async () => {
    try {
      setErrorMessage(null);
      const profile = await authService.getCurrentProfile();
      const currentUserId = profile?.id ?? DEMO_CURRENT_USER_ID;

      const list = await chatService.getConversations();

      // Filtra conversas com usuários bloqueados
      const visibilityChecks = await Promise.all(
        list.map(async (conv) => {
          const otherId =
            conv.other_participant?.id ??
            (conv.participant_one_id === currentUserId
              ? conv.participant_two_id
              : conv.participant_one_id);
          const status = await checkBlockStatus(currentUserId, otherId);
          return !status.blockedByMe && !status.blockedByOther;
        }),
      );

      setConversations(list.filter((_, index) => visibilityChecks[index]));
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar suas conversas.';
      setErrorMessage(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadConversations();
    }, [loadConversations]),
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    void loadConversations();
  }, [loadConversations]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      const other = conv.other_participant;
      return (
        other?.username.toLowerCase().includes(q) ||
        other?.display_name.toLowerCase().includes(q) ||
        conv.last_message_text?.toLowerCase().includes(q)
      );
    });
  }, [conversations, searchQuery]);

  const loadUserCandidates = useCallback(async (query: string) => {
    const requestId = ++userSearchRequestRef.current;
    setSearchingUsers(true);
    try {
      const profile = await authService.getCurrentProfile();
      const currentUserId = profile?.id ?? DEMO_CURRENT_USER_ID;
      const results = await searchAvailableProfiles(query, currentUserId);
      if (requestId === userSearchRequestRef.current) setUserResults(results);
    } catch {
      if (requestId === userSearchRequestRef.current) setUserResults([]);
    } finally {
      if (requestId === userSearchRequestRef.current) setSearchingUsers(false);
    }
  }, []);

  const openNewChatModal = useCallback(() => {
    setNewChatVisible(true);
    setUserSearchQuery('');
    void loadUserCandidates('');
  }, [loadUserCandidates]);

  const handleStartConversation = useCallback(
    async (otherUserId: string) => {
      setStartingChatId(otherUserId);
      try {
        const conv = await chatService.getOrCreateConversation(otherUserId);
        setNewChatVisible(false);
        router.push({
          pathname: '/chat/[id]',
          params: { id: conv.id },
        });
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Não foi possível iniciar a conversa.';
        setErrorMessage(message);
      } finally {
        setStartingChatId(null);
      }
    },
    [router],
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>Mensagens</Text>
        </View>
        <Pressable
          onPress={openNewChatModal}
          style={({ pressed }) => [
            styles.newChatButton,
            pressed && styles.pressedAction,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Iniciar nova conversa"
        >
          <SquarePen size={20} color={colors.textPrimary} strokeWidth={1.8} />
        </Pressable>
      </View>

      <View style={styles.container}>
        {/* Barra de busca */}
        <View style={styles.searchBar}>
          <Search size={18} color={colors.textSecondary} strokeWidth={1.8} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Pesquisar conversas..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
            autoCapitalize="none"
            accessibilityLabel="Pesquisar conversas"
          />
          {Boolean(searchQuery) && (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <X size={16} color={colors.textMuted} />
            </Pressable>
          )}
        </View>

        {Boolean(errorMessage) && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : (
          <FlatList
            data={filteredConversations}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={colors.accent}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <View style={styles.emptyIconCircle}>
                  <MessageCircle size={28} color={colors.accent} />
                </View>
                <Text style={styles.emptyTitle}>Nenhuma conversa ainda</Text>
                <Text style={styles.emptySubtitle}>
                  Comece uma conversa com alguém da comunidade K.
                </Text>
                <Pressable onPress={openNewChatModal} style={({ pressed }) => [styles.emptyAction, pressed && styles.pressedAction]} accessibilityRole="button">
                  <UserPlus size={17} color={colors.white} />
                  <Text style={styles.emptyActionText}>Nova conversa</Text>
                </Pressable>
              </View>
            }
            renderItem={({ item }) => {
              const other = item.other_participant;
              const hasUnread = (item.unread_count ?? 0) > 0;

              return (
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/chat/[id]',
                      params: { id: item.id },
                    })
                  }
                  style={({ pressed }) => [
                    styles.convRow,
                    pressed && styles.pressedRow,
                  ]}
                >
                  <View style={styles.avatarWrapper}>
                    {other?.avatar_url ? (
                      <Image
                        source={{ uri: other.avatar_url }}
                        style={styles.avatarImage}
                        contentFit="cover"
                      />
                    ) : (
                      <View style={styles.avatarFallback}>
                        <Text style={styles.avatarInitials}>
                          {getProfileInitials(other)}
                        </Text>
                      </View>
                    )}
                    {hasUnread && <View style={styles.unreadDot} />}
                  </View>

                  <View style={styles.convBody}>
                    <View style={styles.convTopRow}>
                      <Text style={styles.convName} numberOfLines={1}>
                        {other?.display_name ?? other?.username ?? 'Usuário'}
                      </Text>
                      <Text style={[styles.convTime, hasUnread && styles.convTimeUnread]}>
                        {formatRelativeTime(item.last_message_at)}
                      </Text>
                    </View>

                    <View style={styles.convBottomRow}>
                      <Text
                        style={[
                          styles.convPreview,
                          hasUnread && styles.convPreviewUnread,
                        ]}
                        numberOfLines={1}
                      >
                        {item.last_message_text ?? 'Iniciar conversa...'}
                      </Text>
                      {hasUnread && (
                        <View style={styles.unreadBadge}>
                          <Text style={styles.unreadBadgeText}>
                            {item.unread_count}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                </Pressable>
              );
            }}
          />
        )}
      </View>

      {/* Modal: Nova conversa */}
      <Modal
        visible={newChatVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setNewChatVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Nova conversa</Text>
              <Pressable
                onPress={() => setNewChatVisible(false)}
                style={styles.modalClose}
                hitSlop={8}
              >
                <X size={20} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.searchBar}>
              <Search size={18} color={colors.textMuted} />
              <TextInput
                value={userSearchQuery}
                onChangeText={(text) => {
                  setUserSearchQuery(text);
                  void loadUserCandidates(text);
                }}
                placeholder="Buscar por nome ou @username..."
                placeholderTextColor={colors.textMuted}
                style={styles.searchInput}
                autoCapitalize="none"
              />
            </View>

            {searchingUsers ? (
              <View style={styles.modalLoading}>
                <ActivityIndicator size="small" color={colors.accent} />
              </View>
            ) : (
              <FlatList
                data={userResults}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.modalList}
                ListEmptyComponent={
                  <Text style={styles.modalEmpty}>
                    Nenhum usuário disponível encontrado.
                  </Text>
                }
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => handleStartConversation(item.id)}
                    disabled={startingChatId === item.id}
                    style={({ pressed }) => [
                      styles.userCandidateRow,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.candidateAvatar}>
                      {item.avatar_url ? (
                        <Image
                          source={{ uri: item.avatar_url }}
                          style={styles.avatarImage}
                          contentFit="cover"
                        />
                      ) : (
                        <View style={styles.avatarFallback}>
                          <Text style={styles.avatarInitials}>
                            {getProfileInitials(item)}
                          </Text>
                        </View>
                      )}
                    </View>
                    <View style={styles.candidateInfo}>
                      <Text style={styles.convName}>{item.display_name}</Text>
                      <Text style={styles.candidateUsername}>
                        @{item.username}
                      </Text>
                    </View>
                    {startingChatId === item.id && (
                      <ActivityIndicator size="small" color={colors.accent} />
                    )}
                  </Pressable>
                )}
              />
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    minHeight: layout.headerHeight + 2,
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    backgroundColor: colors.background,
  },
  headerCopy: {
    flex: 1,
  },
  headerTitle: {
    color: colors.textPrimary,
    fontSize: 23,
    fontWeight: typography.fontWeight.extrabold,
    letterSpacing: -0.45,
  },
  newChatButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#17171D',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  container: {
    flex: 1,
    maxWidth: layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 0,
    paddingTop: spacing.md,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#17171C',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 15,
    paddingHorizontal: spacing.lg,
    height: 46,
    marginBottom: spacing.md,
    marginHorizontal: spacing.lg,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: typography.fontSize.sm,
    paddingVertical: spacing.sm,
  },
  errorBanner: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorText: {
    color: colors.danger,
    fontSize: typography.fontSize.sm,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingBottom: spacing.xxl,
  },
  convRow: {
    minHeight: 78,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.11)',
  },
  pressed: {
    opacity: 0.8,
  },
  pressedRow: { opacity: 0.72, backgroundColor: 'rgba(255,255,255,0.035)' },
  pressedAction: { opacity: 0.78, transform: [{ scale: 0.97 }] },
  avatarWrapper: {
    width: 54,
    height: 54,
    borderRadius: radius.full,
    position: 'relative',
    backgroundColor: '#1C1B22',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: radius.full,
  },
  avatarFallback: {
    flex: 1,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  avatarInitials: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.bold,
  },
  unreadDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  convBody: {
    flex: 1,
    gap: 5,
  },
  convTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  convName: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.semibold,
  },
  convTime: {
    color: colors.textMuted,
    fontSize: typography.fontSize.xs,
  },
  convTimeUnread: { color: '#C084FC' },
  convBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  convPreview: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
  },
  convPreviewUnread: {
    color: colors.textPrimary,
    fontWeight: typography.fontWeight.semibold,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeText: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  emptyBox: {
    paddingHorizontal: spacing.xl,
    paddingVertical: 74,
    alignItems: 'center',
    gap: spacing.md,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: 'rgba(139,34,232,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(192,132,252,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.bold,
  },
  emptySubtitle: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    textAlign: 'center',
    lineHeight: typography.lineHeight.md,
    maxWidth: 280,
  },
  emptyAction: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.lg,
    borderRadius: 14,
    backgroundColor: '#7E22CE',
  },
  emptyActionText: {
    color: colors.white,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    maxHeight: '78%',
    minHeight: 360,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  modalTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
  },
  modalClose: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalLoading: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  modalList: {
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  modalEmpty: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  userCandidateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceElevated,
  },
  candidateAvatar: {
    width: 42,
    height: 42,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  candidateInfo: {
    flex: 1,
  },
  candidateUsername: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.xs,
  },
});
