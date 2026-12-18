import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { Eye, Radio, Video, X } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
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

import { liveService } from '@/src/services/liveService';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';
import type { LiveStream } from '@/src/types/database';
import { formatRelativeTime, getProfileInitials } from '@/src/utils/socialHelpers';

export default function LivesScreen() {
  const router = useRouter();

  const [lives, setLives] = useState<LiveStream[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Modal de Iniciar Live
  const [startModalVisible, setStartModalVisible] = useState(false);
  const [liveTitle, setLiveTitle] = useState('');
  const [starting, setStarting] = useState(false);

  const loadLives = useCallback(async () => {
    try {
      setErrorMessage(null);
      const activeLives = await liveService.getActiveLives();
      setLives(activeLives);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar as lives ativas.';
      setErrorMessage(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadLives();
    }, [loadLives]),
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    void loadLives();
  }, [loadLives]);

  const handleStartLive = useCallback(async () => {
    setStarting(true);
    setErrorMessage(null);

    try {
      const created = await liveService.startLive(
        liveTitle.trim() || 'Live na K',
      );
      setStartModalVisible(false);
      setLiveTitle('');
      router.push({
        pathname: '/live/[id]',
        params: { id: created.id },
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível iniciar a transmissão.';
      setErrorMessage(message);
    } finally {
      setStarting(false);
    }
  }, [liveTitle, router]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <Radio size={22} color={colors.live} />
          <Text style={styles.headerTitle}>Lives</Text>
        </View>

        <Pressable
          onPress={() => setStartModalVisible(true)}
          style={({ pressed }) => [
            styles.startLiveBtn,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Iniciar Live"
        >
          <Video size={16} color={colors.white} />
          <Text style={styles.startLiveBtnText}>Iniciar Live</Text>
        </Pressable>
      </View>

      <View style={styles.container}>
        {Boolean(errorMessage) && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.live} />
          </View>
        ) : (
          <FlatList
            data={lives}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={colors.live}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <View style={styles.emptyIconCircle}>
                  <Radio size={28} color={colors.live} />
                </View>
                <Text style={styles.emptyTitle}>Nenhuma live acontecendo</Text>
                <Text style={styles.emptySubtitle}>
                  Seja o primeiro a abrir uma transmissão ao vivo agora!
                </Text>
                <Pressable
                  onPress={() => setStartModalVisible(true)}
                  style={styles.emptyActionBtn}
                >
                  <Text style={styles.emptyActionText}>Iniciar Live</Text>
                </Pressable>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/live/[id]',
                    params: { id: item.id },
                  })
                }
                style={({ pressed }) => [
                  styles.liveCard,
                  pressed && styles.pressed,
                ]}
              >
                {/* Preview estilizado da Live */}
                <View style={styles.livePreview}>
                  <View style={styles.livePreviewTop}>
                    <View style={styles.liveBadge}>
                      <View style={styles.liveDot} />
                      <Text style={styles.liveBadgeText}>AO VIVO</Text>
                    </View>

                    <View style={styles.viewerBadge}>
                      <Eye size={13} color={colors.white} />
                      <Text style={styles.viewerCount}>{item.viewer_count}</Text>
                    </View>
                  </View>

                  <View style={styles.livePreviewCenter}>
                    <View style={styles.hostAvatarLarge}>
                      {item.host?.avatar_url ? (
                        <Image
                          source={{ uri: item.host.avatar_url }}
                          style={styles.avatarImage}
                          contentFit="cover"
                        />
                      ) : (
                        <View style={styles.avatarFallback}>
                          <Text style={styles.avatarInitials}>
                            {getProfileInitials(item.host)}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>

                {/* Detalhes */}
                <View style={styles.liveInfo}>
                  <Text style={styles.liveTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <View style={styles.hostMetaRow}>
                    <Text style={styles.hostName} numberOfLines={1}>
                      {item.host?.display_name ?? item.host?.username ?? 'Host'}
                    </Text>
                    <Text style={styles.startedAt}>
                      • iniciou {formatRelativeTime(item.started_at)}
                    </Text>
                  </View>
                </View>
              </Pressable>
            )}
          />
        )}
      </View>

      {/* Modal para Iniciar Live */}
      <Modal
        visible={startModalVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setStartModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <View style={styles.liveBadge}>
                  <View style={styles.liveDot} />
                  <Text style={styles.liveBadgeText}>AO VIVO</Text>
                </View>
                <Text style={styles.modalTitle}>Iniciar transmissão</Text>
              </View>

              <Pressable
                onPress={() => setStartModalVisible(false)}
                style={styles.modalClose}
                hitSlop={8}
              >
                <X size={18} color={colors.textPrimary} />
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>Título da Live</Text>
            <TextInput
              value={liveTitle}
              onChangeText={setLiveTitle}
              placeholder="Ex: Bastidores do ensaio, Q&A..."
              placeholderTextColor={colors.textMuted}
              style={styles.titleInput}
              maxLength={90}
              autoFocus
            />

            <Text style={styles.webrtcHint}>
              Sua câmera e chat ao vivo serão iniciados imediatamente (pronto
              para stream WebRTC/LiveKit).
            </Text>

            <Pressable
              onPress={handleStartLive}
              disabled={starting}
              style={({ pressed }) => [
                styles.confirmLiveBtn,
                starting && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              {starting ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <>
                  <Radio size={18} color={colors.white} />
                  <Text style={styles.confirmLiveText}>Entrar ao vivo</Text>
                </>
              )}
            </Pressable>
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
    height: layout.headerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.xl,
    fontWeight: typography.fontWeight.extrabold,
  },
  startLiveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.live,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
  },
  startLiveBtnText: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  pressed: {
    opacity: 0.82,
  },
  disabled: {
    opacity: 0.5,
  },
  container: {
    flex: 1,
    maxWidth: layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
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
    gap: spacing.lg,
  },
  liveCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  livePreview: {
    height: 190,
    backgroundColor: colors.surfaceElevated,
    padding: spacing.md,
    justifyContent: 'space-between',
  },
  livePreviewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.live,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: radius.full,
    backgroundColor: colors.white,
  },
  liveBadgeText: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.extrabold,
    letterSpacing: 0.4,
  },
  viewerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surfaceOverlay,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  viewerCount: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  livePreviewCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hostAvatarLarge: {
    width: 78,
    height: 78,
    borderRadius: radius.full,
    borderWidth: 3,
    borderColor: colors.live,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  avatarInitials: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
  },
  liveInfo: {
    padding: spacing.md,
    gap: 4,
  },
  liveTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.bold,
  },
  hostMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  hostName: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
  },
  startedAt: {
    color: colors.textMuted,
    fontSize: typography.fontSize.xs,
  },
  emptyBox: {
    paddingVertical: spacing.xxxl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: radius.full,
    backgroundColor: colors.dangerSoft,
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
    maxWidth: 280,
  },
  emptyActionBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.live,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.full,
  },
  emptyActionText: {
    color: colors.white,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
    gap: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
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
  inputLabel: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  titleInput: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    height: 46,
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
  },
  webrtcHint: {
    color: colors.textMuted,
    fontSize: typography.fontSize.xs,
    lineHeight: typography.lineHeight.xs,
  },
  confirmLiveBtn: {
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.live,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  confirmLiveText: {
    color: colors.white,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.bold,
  },
});
