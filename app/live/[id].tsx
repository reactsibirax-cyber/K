import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Camera,
  CameraOff,
  Eye,
  Mic,
  MicOff,
  Radio,
  Search,
  Send,
  SwitchCamera,
  UserPlus,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LiveVideoStage } from '@/src/components/LiveVideoStage';
import type { LiveStageStatus } from '@/src/components/LiveVideoStage.types';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { authService } from '@/src/services/authService';
import { DEMO_CURRENT_USER_ID, demoLives } from '@/src/services/demoData';
import { liveRoomService, type LiveGuest } from '@/src/services/liveRoomService';
import { liveService } from '@/src/services/liveService';
import { socialService } from '@/src/services/socialService';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';
import type { LiveComment, LiveStream, Profile } from '@/src/types/database';
import { getProfileInitials } from '@/src/utils/socialHelpers';

export default function LiveRoomScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const liveId = typeof id === 'string' ? id : '';

  const [currentUserId, setCurrentUserId] = useState<string>(DEMO_CURRENT_USER_ID);
  const [live, setLive] = useState<LiveStream | null>(null);
  const [comments, setComments] = useState<LiveComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [ending, setEnding] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Vídeo ao vivo (LiveKit): status da sala, permissão de transmitir e convites.
  const [stageStatus, setStageStatus] = useState<LiveStageStatus>('connecting');
  const [stageDetail, setStageDetail] = useState<string | null>(null);
  const [canPublish, setCanPublish] = useState(false);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [refreshKey, setRefreshKey] = useState(0);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [guests, setGuests] = useState<LiveGuest[]>([]);
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteResults, setInviteResults] = useState<Profile[]>([]);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const handleStageStatus = useCallback((status: LiveStageStatus, detail?: string, publish?: boolean) => {
    setStageStatus(status);
    setStageDetail(detail ?? null);
    if (typeof publish === 'boolean') setCanPublish(publish);
  }, []);

  const listRef = useRef<FlatList<LiveComment>>(null);

  const scrollToEnd = useCallback(() => {
    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 50);
  }, []);

  useEffect(() => {
    if (!liveId) {
      setLoading(false);
      return;
    }

    let active = true;
    let unsubscribe: (() => void) | null = null;

    async function load() {
      try {
        const [profile, activeLives, initialComments] = await Promise.all([
          authService.getCurrentProfile(),
          liveService.getActiveLives(),
          liveService.getLiveComments(liveId),
        ]);

        if (!active) return;

        setCurrentUserId(profile?.id ?? DEMO_CURRENT_USER_ID);

        let foundLive = activeLives.find((item) => item.id === liveId) ?? null;

        if (!foundLive) {
          if (!isSupabaseConfigured) {
            foundLive = demoLives.find((item) => item.id === liveId) ?? null;
          } else {
            const { data } = await supabase
              .from('live_streams')
              .select('*, host:profiles!live_streams_host_id_fkey(*)')
              .eq('id', liveId)
              .maybeSingle();
            foundLive = (data as LiveStream | null) ?? null;
          }
        }

        setLive(foundLive);
        setComments(initialComments);
        scrollToEnd();

        unsubscribe = liveService.subscribeToLiveComments(
          liveId,
          (incoming) => {
            setComments((prev) => {
              if (prev.some((c) => c.id === incoming.id)) return prev;
              return [...prev, incoming];
            });
            scrollToEnd();
          },
        );
      } catch (error) {
        if (!active) return;
        const message =
          error instanceof Error
            ? error.message
            : 'Não foi possível carregar a transmissão.';
        setErrorMessage(message);
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [liveId, scrollToEnd]);

  const iAmHost = Boolean(live) && live?.host_id === currentUserId;

  // Quem só assiste e ganha um convite passa a transmitir: reconecta com o novo acesso.
  useEffect(() => {
    if (!live || live.status === 'ended' || iAmHost || canPublish || stageStatus !== 'live') return;
    const timer = setInterval(() => {
      void liveRoomService.isGuest(liveId, currentUserId).then((invited) => {
        if (invited) setRefreshKey((value) => value + 1);
      }).catch(() => undefined);
    }, 8000);
    return () => clearInterval(timer);
  }, [canPublish, currentUserId, iAmHost, live, liveId, stageStatus]);

  const loadGuests = useCallback(async () => {
    try { setGuests(await liveRoomService.listGuests(liveId)); } catch { /* lista é opcional */ }
  }, [liveId]);

  useEffect(() => {
    if (inviteOpen) void loadGuests();
  }, [inviteOpen, loadGuests]);

  useEffect(() => {
    if (!inviteOpen) return;
    const term = inviteQuery.trim().replace(/^@/, '');
    if (term.length < 2) { setInviteResults([]); return; }
    let active = true;
    const timer = setTimeout(() => {
      void socialService.searchProfiles(term).then((found) => {
        if (active) setInviteResults(found.filter((person) => person.id !== currentUserId).slice(0, 8));
      }).catch(() => { if (active) setInviteResults([]); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [currentUserId, inviteOpen, inviteQuery]);

  const handleInvite = useCallback(async (person: Profile) => {
    setInviteBusyId(person.id);
    setInviteError(null);
    try {
      await liveRoomService.inviteGuest(liveId, person.id);
      await loadGuests();
    } catch (error) {
      setInviteError(error instanceof Error ? error.message : 'Não foi possível convidar.');
    } finally {
      setInviteBusyId(null);
    }
  }, [liveId, loadGuests]);

  const handleRemoveGuest = useCallback(async (userId: string) => {
    setInviteBusyId(userId);
    setInviteError(null);
    try {
      await liveRoomService.removeGuest(liveId, userId);
      await loadGuests();
    } catch (error) {
      setInviteError(error instanceof Error ? error.message : 'Não foi possível remover.');
    } finally {
      setInviteBusyId(null);
    }
  }, [liveId, loadGuests]);

  const handleClose = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/lives');
    }
  }, [router]);

  const handleEndLive = useCallback(async () => {
    if (!liveId || ending) return;
    setEnding(true);
    setErrorMessage(null);

    try {
      await liveService.endLive(liveId);
      setLive((prev) =>
        prev
          ? { ...prev, status: 'ended', ended_at: new Date().toISOString() }
          : prev,
      );
      handleClose();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível encerrar a live.';
      setErrorMessage(message);
    } finally {
      setEnding(false);
    }
  }, [ending, handleClose, liveId]);

  const handleSendComment = useCallback(async () => {
    const trimmed = commentText.trim();
    if (!trimmed || !liveId || sending || live?.status === 'ended') return;

    setSending(true);
    setErrorMessage(null);
    setCommentText('');

    try {
      const sent = await liveService.sendLiveComment(liveId, trimmed);
      setComments((prev) =>
        prev.some((c) => c.id === sent.id) ? prev : [...prev, sent],
      );
      scrollToEnd();
    } catch (error) {
      setCommentText(trimmed);
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível enviar o comentário.';
      setErrorMessage(message);
    } finally {
      setSending(false);
    }
  }, [commentText, live?.status, liveId, scrollToEnd, sending]);

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={colors.live} />
      </View>
    );
  }

  if (!live) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <Text style={styles.notFoundTitle}>Live não encontrada</Text>
        <Text style={styles.notFoundSubtitle}>
          Esta transmissão pode ter sido removida ou encerrada.
        </Text>
        <Pressable onPress={handleClose} style={styles.backPill}>
          <Text style={styles.backPillText}>Voltar às Lives</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const isHost = currentUserId === live.host_id;
  const isEnded = live.status === 'ended';

  return (
    <View style={styles.root}>
      {/* Área de vídeo / câmera (pronta para WebRTC / LiveKit) */}
      <View style={styles.videoStage}>
        <View style={styles.stageGlowTop} />
        <View style={styles.stageGlowBottom} />

        {!isEnded ? (
          <LiveVideoStage
            liveId={liveId}
            refreshKey={refreshKey}
            micEnabled={micEnabled}
            cameraEnabled={cameraEnabled}
            facing={facing}
            onStatus={handleStageStatus}
          />
        ) : null}

        {stageStatus === 'live' && !isEnded ? null : <View style={styles.stageCenter}>
          <View style={styles.hostAvatarRing}>
            {live.host?.avatar_url ? (
              <Image
                source={{ uri: live.host.avatar_url }}
                style={styles.hostAvatarImg}
                contentFit="cover"
              />
            ) : (
              <View style={styles.hostAvatarFallback}>
                <Text style={styles.hostInitials}>
                  {getProfileInitials(live.host)}
                </Text>
              </View>
            )}
          </View>

          <Text style={styles.stageTitle}>{live.title}</Text>
          <View style={styles.webrtcStatusPill}>
            <Radio
              size={13}
              color={isEnded ? colors.textMuted : colors.live}
            />
            <Text style={styles.webrtcStatusText}>
              {isEnded
                ? 'Transmissão encerrada'
                : isHost
                  ? stageStatus === 'connecting'
                    ? 'Conectando a câmera…'
                    : cameraEnabled
                      ? 'Câmera ativa'
                      : 'Câmera pausada'
                  : 'Assistindo transmissão ao vivo'}
            </Text>
          </View>
          {stageDetail && !isEnded ? <Text style={styles.stageNotice}>{stageDetail}</Text> : null}
        </View>}
      </View>

      {/* Overlay superior */}
      <SafeAreaView edges={['top']} style={styles.topOverlay}>
        <View style={styles.topBar}>
          <View style={styles.hostChip}>
            <View style={styles.smallAvatar}>
              {live.host?.avatar_url ? (
                <Image
                  source={{ uri: live.host.avatar_url }}
                  style={styles.hostAvatarImg}
                  contentFit="cover"
                />
              ) : (
                <View style={styles.hostAvatarFallback}>
                  <Text style={styles.smallInitials}>
                    {getProfileInitials(live.host)}
                  </Text>
                </View>
              )}
            </View>
            <View style={styles.hostChipText}>
              <Text style={styles.hostUsername} numberOfLines={1}>
                @{live.host?.username ?? 'host'}
              </Text>
            </View>
          </View>

          <View style={styles.topRightGroup}>
            <View
              style={[
                styles.liveBadge,
                isEnded && styles.liveBadgeEnded,
              ]}
            >
              <View style={styles.liveDot} />
              <Text style={styles.liveBadgeText}>
                {isEnded ? 'ENCERRADA' : 'AO VIVO'}
              </Text>
            </View>

            <View style={styles.viewerBadge}>
              <Eye size={13} color={colors.white} />
              <Text style={styles.viewerCount}>{live.viewer_count}</Text>
            </View>

            {isHost && !isEnded ? (
              <Pressable
                onPress={handleEndLive}
                disabled={ending}
                style={({ pressed }) => [
                  styles.endLiveBtn,
                  pressed && styles.pressed,
                ]}
              >
                {ending ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <Text style={styles.endLiveText}>Encerrar</Text>
                )}
              </Pressable>
            ) : (
              <Pressable
                onPress={handleClose}
                style={styles.closeBtn}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Sair da live"
              >
                <X size={20} color={colors.white} />
              </Pressable>
            )}
          </View>
        </View>

        {/* Controles rápidos de mídia para o host */}
        {(isHost || canPublish) && !isEnded && (
          <View style={styles.hostControlsRow}>
            <Pressable
              onPress={() => setMicEnabled((v) => !v)}
              style={[
                styles.mediaControlBtn,
                !micEnabled && styles.mediaControlBtnOff,
              ]}
            >
              {micEnabled ? (
                <Mic size={16} color={colors.white} />
              ) : (
                <MicOff size={16} color={colors.danger} />
              )}
            </Pressable>

            <Pressable
              onPress={() => setCameraEnabled((v) => !v)}
              style={[
                styles.mediaControlBtn,
                !cameraEnabled && styles.mediaControlBtnOff,
              ]}
            >
              {cameraEnabled ? (
                <Camera size={16} color={colors.white} />
              ) : (
                <CameraOff size={16} color={colors.danger} />
              )}
            </Pressable>

            <Pressable
              onPress={() => setFacing((value) => (value === 'front' ? 'back' : 'front'))}
              style={styles.mediaControlBtn}
              accessibilityRole="button"
              accessibilityLabel="Virar câmera"
            >
              <SwitchCamera size={16} color={colors.white} />
            </Pressable>

            {isHost ? (
              <Pressable
                onPress={() => setInviteOpen(true)}
                style={styles.mediaControlBtn}
                accessibilityRole="button"
                accessibilityLabel="Convidar pessoas para a live"
              >
                <UserPlus size={16} color={colors.white} />
              </Pressable>
            ) : null}
          </View>
        )}
      </SafeAreaView>

      {/* Overlay inferior: Chat em tempo real */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.bottomOverlay}
      >
        <SafeAreaView edges={['bottom']} style={styles.bottomSafe}>
          {Boolean(errorMessage) && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          )}

          <FlatList
            ref={listRef}
            data={comments}
            keyExtractor={(item) => item.id}
            style={styles.commentsList}
            contentContainerStyle={styles.commentsContent}
            onContentSizeChange={scrollToEnd}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <View style={styles.commentBubble}>
                <Text style={styles.commentAuthor}>
                  @{item.author?.username ?? 'usuário'}
                </Text>
                <Text style={styles.commentContent}>{item.content}</Text>
              </View>
            )}
          />

          {!isEnded && (
            <View style={styles.commentInputBar}>
              <TextInput
                value={commentText}
                onChangeText={setCommentText}
                placeholder="Comentar na live..."
                placeholderTextColor="rgba(255, 255, 255, 0.55)"
                style={styles.commentInput}
                maxLength={240}
                onSubmitEditing={handleSendComment}
              />
              <Pressable
                onPress={handleSendComment}
                disabled={sending || !commentText.trim()}
                style={({ pressed }) => [
                  styles.sendBtn,
                  (!commentText.trim() || sending) && styles.sendBtnDisabled,
                  pressed && styles.pressed,
                ]}
              >
                {sending ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <Send size={16} color={colors.white} />
                )}
              </Pressable>
            </View>
          )}
        </SafeAreaView>
      </KeyboardAvoidingView>

      <Modal visible={inviteOpen} transparent animationType="slide" onRequestClose={() => setInviteOpen(false)}>
        <View style={styles.inviteBackdrop}>
          <View style={styles.inviteSheet}>
            <View style={styles.inviteHeader}>
              <Text style={styles.inviteTitle}>Convidar para a live</Text>
              <Pressable onPress={() => setInviteOpen(false)} hitSlop={10} accessibilityLabel="Fechar"><X size={20} color={colors.textPrimary} /></Pressable>
            </View>
            <Text style={styles.inviteHint}>Quem você convidar entra no palco com câmera e microfone ao abrir esta live. Até 3 convidados.</Text>
            <View style={styles.inviteSearch}>
              <Search size={16} color={colors.textMuted} />
              <TextInput
                value={inviteQuery}
                onChangeText={setInviteQuery}
                placeholder="Buscar por @usuário"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                style={styles.inviteInput}
              />
            </View>
            {inviteError ? <Text style={styles.inviteError}>{inviteError}</Text> : null}
            {guests.length > 0 ? <Text style={styles.inviteSection}>No palco</Text> : null}
            {guests.map((item) => (
              <View key={item.user_id} style={styles.inviteRow}>
                <Text style={styles.inviteName} numberOfLines={1}>@{item.guest?.username ?? 'usuario'}</Text>
                <Pressable disabled={inviteBusyId === item.user_id} onPress={() => void handleRemoveGuest(item.user_id)} style={styles.inviteRemove}><Text style={styles.inviteRemoveText}>Remover</Text></Pressable>
              </View>
            ))}
            {inviteResults.length > 0 ? <Text style={styles.inviteSection}>Resultados</Text> : null}
            {inviteResults.map((person) => {
              const already = guests.some((item) => item.user_id === person.id);
              return (
                <View key={person.id} style={styles.inviteRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inviteName} numberOfLines={1}>{person.display_name}</Text>
                    <Text style={styles.inviteUser} numberOfLines={1}>@{person.username}</Text>
                  </View>
                  <Pressable disabled={already || inviteBusyId === person.id} onPress={() => void handleInvite(person)} style={[styles.inviteAdd, already && styles.inviteAddDone]}>
                    <Text style={styles.inviteAddText}>{already ? 'Convidado' : 'Convidar'}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  stageNotice: { color: colors.textSecondary, fontSize: typography.fontSize.sm, textAlign: 'center', marginTop: spacing.md, paddingHorizontal: spacing.xl },
  inviteBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  inviteSheet: { backgroundColor: colors.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: spacing.lg, gap: spacing.sm, maxHeight: '75%', borderTopWidth: 1, borderColor: colors.border },
  inviteHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  inviteTitle: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  inviteHint: { color: colors.textSecondary, fontSize: typography.fontSize.sm },
  inviteSearch: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surfaceElevated, borderRadius: radius.full, paddingHorizontal: spacing.md, height: 44 },
  inviteInput: { flex: 1, color: colors.textPrimary, fontSize: typography.fontSize.md },
  inviteError: { color: colors.danger, fontSize: typography.fontSize.sm },
  inviteSection: { color: colors.textMuted, fontSize: typography.fontSize.xs, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: spacing.sm },
  inviteRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  inviteName: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.semibold, flexShrink: 1 },
  inviteUser: { color: colors.textMuted, fontSize: typography.fontSize.sm },
  inviteAdd: { backgroundColor: colors.accent, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.full },
  inviteAddDone: { backgroundColor: colors.surfaceElevated },
  inviteAddText: { color: colors.white, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold },
  inviteRemove: { marginLeft: 'auto', paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full, borderWidth: 1, borderColor: colors.danger },
  inviteRemoveText: { color: colors.danger, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  root: {
    flex: 1,
    backgroundColor: colors.black,
  },
  centerContainer: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  notFoundTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    marginBottom: spacing.xs,
  },
  notFoundSubtitle: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  backPill: {
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.full,
  },
  backPillText: {
    color: colors.white,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  videoStage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  stageGlowTop: {
    position: 'absolute',
    top: -120,
    width: 340,
    height: 340,
    borderRadius: radius.full,
    backgroundColor: 'rgba(139, 92, 246, 0.18)',
  },
  stageGlowBottom: {
    position: 'absolute',
    bottom: -100,
    width: 320,
    height: 320,
    borderRadius: radius.full,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
  },
  stageCenter: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  hostAvatarRing: {
    width: 108,
    height: 108,
    borderRadius: radius.full,
    borderWidth: 3,
    borderColor: colors.live,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  hostAvatarImg: {
    width: '100%',
    height: '100%',
  },
  hostAvatarFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  hostInitials: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.xxl,
    fontWeight: typography.fontWeight.bold,
  },
  smallInitials: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  stageTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.xl,
    fontWeight: typography.fontWeight.bold,
    textAlign: 'center',
  },
  webrtcStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surfaceOverlay,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.full,
  },
  webrtcStatusText: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.xs,
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  hostChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surfaceOverlay,
    paddingRight: spacing.md,
    paddingLeft: 4,
    paddingVertical: 4,
    borderRadius: radius.full,
    maxWidth: '45%',
  },
  smallAvatar: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  hostChipText: {
    flexShrink: 1,
  },
  hostUsername: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semibold,
  },
  topRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.live,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.sm,
  },
  liveBadgeEnded: {
    backgroundColor: colors.surfaceElevated,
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
  },
  viewerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceOverlay,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  viewerCount: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  endLiveBtn: {
    backgroundColor: colors.danger,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  endLiveText: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceOverlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hostControlsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  mediaControlBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceOverlay,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaControlBtnOff: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  bottomOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    maxWidth: layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  bottomSafe: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  errorBanner: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  errorText: {
    color: colors.danger,
    fontSize: typography.fontSize.xs,
  },
  commentsList: {
    maxHeight: 220,
  },
  commentsContent: {
    gap: spacing.xs,
  },
  commentBubble: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    backgroundColor: colors.surfaceOverlay,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  commentAuthor: {
    color: colors.accentPink,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  commentContent: {
    color: colors.white,
    fontSize: typography.fontSize.sm,
  },
  commentInputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceOverlay,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
    height: 46,
  },
  commentInput: {
    flex: 1,
    color: colors.white,
    fontSize: typography.fontSize.sm,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.8,
  },
});
