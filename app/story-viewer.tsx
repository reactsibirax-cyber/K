import { LikeBurst } from '@/src/components/LikeBurst';
import { VerifiedBadge } from '@/src/components/VerifiedBadge';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { BookmarkPlus, ChevronLeft, ChevronRight, Eye, Heart, MessageCircle, Send, Star, Trash2, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { highlightService, type Highlight } from '@/src/services/highlightService';
import { socialService } from '@/src/services/socialService';
import { chatService } from '@/src/services/chatService';
import { useAuth } from '@/src/context/AuthContext';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';
import type { Profile, Story, StoryOverlay } from '@/src/types/database';
import { formatRelativeTime, getProfileInitials } from '@/src/utils/socialHelpers';
import { getStoryFilterTint, normalizeSpotifyLink } from '@/src/utils/storyOverlays';

const IMAGE_DURATION_MS = 5500;
const VIDEO_DURATION_MS = 12000;

interface UserStoryGroup {
  userId: string;
  author?: Profile;
  stories: Story[];
}

function StoryVideoPlayer({
  uri,
  isPaused,
}: {
  uri: string;
  isPaused: boolean;
}) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = false;
    instance.play();
  });

  useEffect(() => {
    if (isPaused) {
      player.pause();
    } else {
      player.play();
    }
  }, [isPaused, player]);

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
    />
  );
}

export default function StoryViewerScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const { userId, storyId } = useLocalSearchParams<{ userId?: string; storyId?: string }>();

  const [groups, setGroups] = useState<UserStoryGroup[]>([]);
  const [groupIndex, setGroupIndex] = useState(0);
  const [storyIndex, setStoryIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [storyLiked, setStoryLiked] = useState(false);
  const [likeBurst, setLikeBurst] = useState(0);
  const [storyLikesCount, setStoryLikesCount] = useState(0);
  const [storyViewsCount, setStoryViewsCount] = useState(0);
  const [storyViewers, setStoryViewers] = useState<Profile[]>([]);
  const [showStoryViewers, setShowStoryViewers] = useState(false);
  const [storyReply, setStoryReply] = useState('');
  const [sendingStoryReply, setSendingStoryReply] = useState(false);
  const [storyReplySent, setStoryReplySent] = useState(false);
  const [storyActionError, setStoryActionError] = useState<string | null>(null);
  const [stageWidth, setStageWidth] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [highlightOpen, setHighlightOpen] = useState(false);
  const [myHighlights, setMyHighlights] = useState<Highlight[]>([]);
  const [newHighlightTitle, setNewHighlightTitle] = useState('');
  const [savingHighlight, setSavingHighlight] = useState(false);
  const [highlightMessage, setHighlightMessage] = useState<string | null>(null);

  const [progressAnim] = useState(() => new Animated.Value(0));
  const progressValueRef = useRef(0);
  const viewedInSessionRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const listenerId = progressAnim.addListener(({ value }) => {
      progressValueRef.current = value;
    });
    return () => {
      progressAnim.removeListener(listenerId);
    };
  }, [progressAnim]);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const allStories = await socialService.getStories();
        if (!active) return;

        const map = new Map<string, UserStoryGroup>();
        for (const story of allStories) {
          const existing = map.get(story.user_id);
          if (existing) {
            existing.stories.push(story);
          } else {
            map.set(story.user_id, {
              userId: story.user_id,
              author: story.author,
              stories: [story],
            });
          }
        }

        // Ordena stories de cada usuário do mais antigo para o mais recente
        const grouped = Array.from(map.values()).map((g) => ({
          ...g,
          stories: [...g.stories].sort(
            (a, b) =>
              new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
          ),
        }));

        setGroups(grouped);

        if (userId) {
          const targetIdx = grouped.findIndex((g) => g.userId === userId);
          if (targetIdx >= 0) {
            setGroupIndex(targetIdx);
            const requestedStory = storyId
              ? grouped[targetIdx].stories.findIndex((story) => story.id === storyId)
              : -1;
            const firstUnviewed = grouped[targetIdx].stories.findIndex((s) => !s.viewed_by_me);
            setStoryIndex(requestedStory >= 0 ? requestedStory : firstUnviewed >= 0 ? firstUnviewed : 0);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [storyId, userId]);

  const currentGroup = groups[groupIndex];
  const currentStory = currentGroup?.stories[storyIndex];
  const currentMedia = currentStory?.media?.[0];
  const currentMediaUrl = currentMedia?.media_url ?? currentStory?.media_url ?? null;
  const currentMediaType = currentMedia?.media_type ?? currentStory?.media_type ?? null;
  const isOwnStory = Boolean(profile?.id && currentStory?.user_id === profile.id);

  useEffect(() => {
    if (!currentStory) return;
    let active = true;
    socialService.getStoryEngagement(currentStory.id).then((data) => {
      if (!active) return;
      setStoryLiked(data.liked);
      setStoryLikesCount(data.likesCount);
      setStoryViewsCount(data.viewsCount);
      setStoryReply('');
      setStoryReplySent(false);
      setStoryActionError(null);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [currentStory]);

  const toggleStoryLike = useCallback(async () => {
    if (!currentStory) return;
    try {
      const result = await socialService.toggleStoryLike(currentStory.id);
      setStoryLiked(result.liked);
      if (result.liked) setLikeBurst((count) => count + 1);
      setStoryLikesCount(result.likesCount);
      setStoryActionError(null);
    } catch (error) {
      setStoryActionError(error instanceof Error ? error.message : 'Não foi possível curtir o story.');
    }
  }, [currentStory]);

  const sendStoryReply = useCallback(async () => {
    if (!currentStory || !profile?.id || isOwnStory || !storyReply.trim() || sendingStoryReply) return;
    setSendingStoryReply(true);
    try {
      const conversation = await chatService.getOrCreateConversation(currentStory.user_id);
      const context = currentStory.caption?.trim()
        ? 'Respondendo ao seu Story: “' + currentStory.caption.trim().slice(0, 120) + '”\n'
        : 'Respondendo ao seu Story\n';
      await chatService.sendMessage({ conversationId: conversation.id, content: context + storyReply.trim() });
      setStoryReply('');
      setStoryReplySent(true);
      setStoryActionError(null);
    } catch (error) {
      setStoryActionError(error instanceof Error ? error.message : 'Não foi possível enviar a mensagem.');
    } finally {
      setSendingStoryReply(false);
    }
  }, [currentStory, isOwnStory, profile?.id, sendingStoryReply, storyReply]);

  const openStoryViewers = useCallback(async () => {
    if (!currentStory || !isOwnStory) return;
    try {
      const viewers = await socialService.getStoryViewers(currentStory.id);
      setStoryViewers(viewers);
      setStoryViewsCount(viewers.length);
      setShowStoryViewers(true);
    } catch (error) {
      setStoryActionError(error instanceof Error ? error.message : 'Não foi possível carregar as visualizações.');
    }
  }, [currentStory, isOwnStory]);

  const handleClose = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }, [router]);

  const goNext = useCallback(() => {
    if (!currentGroup) {
      handleClose();
      return;
    }
    if (storyIndex < currentGroup.stories.length - 1) {
      setStoryIndex((prev) => prev + 1);
      return;
    }
    if (groupIndex < groups.length - 1) {
      setGroupIndex((prev) => prev + 1);
      setStoryIndex(0);
      return;
    }
    handleClose();
  }, [currentGroup, groupIndex, groups.length, handleClose, storyIndex]);

  const goPrev = useCallback(() => {
    if (storyIndex > 0) {
      setStoryIndex((prev) => prev - 1);
      return;
    }
    if (groupIndex > 0) {
      const prevGroup = groups[groupIndex - 1];
      setGroupIndex((prev) => prev - 1);
      setStoryIndex(Math.max(0, prevGroup.stories.length - 1));
      return;
    }
    progressAnim.setValue(0);
  }, [groupIndex, groups, progressAnim, storyIndex]);

  // Marca story como visualizado
  useEffect(() => {
    if (!currentStory) return;
    if (viewedInSessionRef.current.has(currentStory.id)) return;
    viewedInSessionRef.current.add(currentStory.id);
    void socialService.markStoryViewed(currentStory.id).catch(() => {
      // Ignora falha silenciosa de telemetria
    });
  }, [currentStory]);

  // Reseta progresso ao trocar de story
  useEffect(() => {
    progressAnim.setValue(0);
    progressValueRef.current = 0;
  }, [currentStory?.id, progressAnim]);

  // Anima barra de progresso do story atual
  useEffect(() => {
    if (!currentStory || isPaused || confirmDelete || highlightOpen) return;

    const totalDuration =
      currentMediaType === 'video'
        ? VIDEO_DURATION_MS
        : IMAGE_DURATION_MS;
    const remainingRatio = Math.max(0, 1 - progressValueRef.current);
    const remainingMs = Math.max(200, Math.round(totalDuration * remainingRatio));

    const animation = Animated.timing(progressAnim, {
      toValue: 1,
      duration: remainingMs,
      useNativeDriver: false,
    });

    animation.start(({ finished }) => {
      if (finished) {
        goNext();
      }
    });

    return () => {
      animation.stop();
    };
  }, [confirmDelete, currentStory, currentMediaType, goNext, highlightOpen, isPaused, progressAnim]);

  const screenWidth = useMemo(() => Dimensions.get('window').width, []);

  const handleTap = useCallback(
    (locationX: number) => {
      // Usa a largura real do story (no computador ele é mais estreito que a janela).
      const width = stageWidth || screenWidth;
      if (locationX < width * 0.35) {
        goPrev();
      } else {
        goNext();
      }
    },
    [goNext, goPrev, screenWidth, stageWidth],
  );

  // Teclado no computador: setas navegam, Esc fecha.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      if (confirmDelete) return;
      if (event.key === 'ArrowLeft') goPrev();
      else if (event.key === 'ArrowRight') goNext();
      else if (event.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmDelete, goNext, goPrev, handleClose]);

  const openHighlightPicker = useCallback(async () => {
    setHighlightMessage(null);
    setNewHighlightTitle('');
    setHighlightOpen(true);
    if (profile?.id) {
      try { setMyHighlights(await highlightService.listForUser(profile.id)); } catch { setMyHighlights([]); }
    }
  }, [profile?.id]);

  const saveToHighlight = useCallback(async (highlightId?: string) => {
    if (!currentStory || savingHighlight) return;
    setSavingHighlight(true);
    setHighlightMessage(null);
    try {
      await highlightService.addStory({ story: currentStory, highlightId, newTitle: newHighlightTitle });
      setHighlightMessage('Adicionado aos destaques!');
      setTimeout(() => setHighlightOpen(false), 900);
    } catch (error) {
      setHighlightMessage(error instanceof Error ? error.message : 'Não foi possível destacar este story.');
    } finally {
      setSavingHighlight(false);
    }
  }, [currentStory, newHighlightTitle, savingHighlight]);

  const handleDeleteStory = useCallback(async () => {
    if (!currentStory || deleting) return;
    setDeleting(true);
    setStoryActionError(null);
    try {
      await socialService.deleteStory(currentStory);
      setConfirmDelete(false);
      const groupSize = groups[groupIndex]?.stories.length ?? 0;
      const nextGroups = groups
        .map((group, index) => index === groupIndex
          ? { ...group, stories: group.stories.filter((item) => item.id !== currentStory.id) }
          : group)
        .filter((group) => group.stories.length > 0);
      if (nextGroups.length === 0) {
        handleClose();
        return;
      }
      setGroups(nextGroups);
      if (groupSize > 1) {
        setStoryIndex(Math.min(storyIndex, groupSize - 2));
      } else {
        setGroupIndex(Math.min(groupIndex, nextGroups.length - 1));
        setStoryIndex(0);
      }
    } catch (error) {
      setConfirmDelete(false);
      setStoryActionError(error instanceof Error ? error.message : 'Não foi possível excluir o story.');
    } finally {
      setDeleting(false);
    }
  }, [currentStory, deleting, groupIndex, groups, handleClose, storyIndex]);

  const handleOverlayPress = useCallback((overlay: StoryOverlay) => {
    if (overlay.kind === 'mention' && overlay.target_user_id) {
      router.push({ pathname: '/user/[id]', params: { id: overlay.target_user_id } });
    } else if (overlay.kind === 'spotify_link' && overlay.href) {
      const safeLink = normalizeSpotifyLink(overlay.href);
      if (safeLink) void Linking.openURL(safeLink).catch(() => undefined);
    }
  }, [router]);

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!currentGroup || !currentStory) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <Text style={styles.emptyTitle}>Nenhum story ativo</Text>
        <Text style={styles.emptySubtitle}>
          Os stories expiram após 24 horas.
        </Text>
        <Pressable onPress={handleClose} style={styles.emptyButton}>
          <Text style={styles.emptyButtonText}>Voltar</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const isCloseFriends = currentStory.audience === 'close_friends';

  return (
    <View style={styles.root}>
      {/* Mídia em tela cheia */}
      <View style={styles.mediaLayer}>
        {currentMediaUrl ? currentMediaType === 'video' ? (
          <StoryVideoPlayer
            key={`${currentStory.id}:${currentMediaUrl}`}
            uri={currentMediaUrl}
            isPaused={isPaused}
          />
        ) : (
          <Image
            source={{ uri: currentMediaUrl }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={150}
          />
        ) : (
          <View style={styles.emptyMedia}>
            <Text style={styles.emptyMediaText}>Esta mídia do story não está disponível.</Text>
          </View>
        )}
        {getStoryFilterTint(currentStory.visual_filter) ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: getStoryFilterTint(currentStory.visual_filter) ?? 'transparent' }]} />
        ) : null}
      </View>

      {/* Camada de toque esquerda/direita e pausa */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onLayout={(event) => setStageWidth(event.nativeEvent.layout.width)}
        onPress={(e) => handleTap(e.nativeEvent.locationX)}
        onLongPress={() => setIsPaused(true)}
        onPressOut={() => setIsPaused(false)}
        delayLongPress={180}
      />

      <View pointerEvents="box-none" style={styles.storyOverlayLayer}>
        {currentStory.overlays?.map((overlay) => {
          const overlayPosition = [
            styles.storyOverlay,
            { left: `${Math.min(1, Math.max(0, overlay.x)) * 100}%`, top: `${Math.min(1, Math.max(0, overlay.y)) * 100}%` },
          ];
          const label = overlay.kind === 'spotify_link' ? '♫  Spotify' : overlay.text;
          if (overlay.kind === 'sticker') {
            return <View key={overlay.id} pointerEvents="none" style={overlayPosition}><Text style={styles.storyOverlayText}>{overlay.text}</Text></View>;
          }
          return (
            <Pressable key={overlay.id} style={overlayPosition} onPress={() => handleOverlayPress(overlay)} accessibilityRole="link" accessibilityLabel={label}>
              <Text style={styles.storyOverlayText}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Topo: Barras de progresso + Cabeçalho */}
      <SafeAreaView edges={['top']} style={styles.topOverlay} pointerEvents="box-none">
        {/* Barras de progresso */}
        <View style={styles.progressRow}>
          {currentGroup.stories.map((story, idx) => {
            const fillWidth =
              idx < storyIndex
                ? '100%'
                : idx > storyIndex
                  ? '0%'
                  : progressAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0%', '100%'],
                    });

            return (
              <View key={story.id} style={styles.progressTrack}>
                <Animated.View
                  style={[
                    styles.progressFill,
                    {
                      width: fillWidth,
                      backgroundColor:
                        story.audience === 'close_friends'
                          ? colors.closeFriends
                          : colors.white,
                    },
                  ]}
                />
              </View>
            );
          })}
        </View>

        {/* Cabeçalho do autor */}
        <View style={styles.headerRow}>
          <Pressable
            style={styles.authorInfo}
            onPress={() => {
              const authorId = currentGroup.author?.id ?? currentStory.user_id;
              if (!authorId) return;
              router.push((authorId === profile?.id ? '/(tabs)/profile' : `/user/${authorId}`) as never);
            }}
            accessibilityRole="link"
            accessibilityLabel={`Abrir o perfil de ${currentGroup.author?.username ?? 'usuário'}`}
          >
            <View style={styles.authorAvatarWrapper}>
              {currentGroup.author?.avatar_url ? (
                <Image
                  source={{ uri: currentGroup.author.avatar_url }}
                  style={styles.authorAvatar}
                  contentFit="cover"
                />
              ) : (
                <View style={styles.authorAvatarFallback}>
                  <Text style={styles.authorInitials}>
                    {getProfileInitials(currentGroup.author)}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.authorTextBlock}>
              <View style={styles.authorNameRow}>
                <Text style={styles.authorUsername} numberOfLines={1}>
                  {currentGroup.author?.username ?? 'usuário'}
                </Text>
                {currentGroup.author?.is_verified ? <VerifiedBadge size={14} /> : null}
                <Text style={styles.timestamp}>
                  {formatRelativeTime(currentStory.created_at)}
                </Text>
              </View>

              {isCloseFriends && (
                <View style={styles.closeFriendsPill}>
                  <Star size={11} color={colors.white} fill={colors.white} />
                  <Text style={styles.closeFriendsText}>Close Friends</Text>
                </View>
              )}
            </View>
          </Pressable>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {isOwnStory ? (
            <Pressable
              onPress={() => void openHighlightPicker()}
              style={styles.closeButton}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Adicionar aos destaques"
            >
              <BookmarkPlus size={20} color={colors.white} />
            </Pressable>
          ) : null}
          {isOwnStory ? (
            <Pressable
              onPress={() => setConfirmDelete(true)}
              style={styles.closeButton}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Excluir story"
            >
              <Trash2 size={20} color={colors.white} />
            </Pressable>
          ) : null}
          <Pressable
            onPress={handleClose}
            style={styles.closeButton}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Fechar visualizador de story"
          >
            <X size={24} color={colors.white} />
          </Pressable>
          </View>
        </View>
      </SafeAreaView>

      {/* Setas de voltar/avançar para quem usa mouse */}
      {Platform.OS === 'web' ? (
        <>
          {storyIndex > 0 || groupIndex > 0 ? (
            <Pressable onPress={goPrev} style={[styles.navArrow, styles.navArrowLeft]} accessibilityRole="button" accessibilityLabel="Story anterior">
              <ChevronLeft size={22} color={colors.white} />
            </Pressable>
          ) : null}
          <Pressable onPress={goNext} style={[styles.navArrow, styles.navArrowRight]} accessibilityRole="button" accessibilityLabel="Próximo story">
            <ChevronRight size={22} color={colors.white} />
          </Pressable>
        </>
      ) : null}

      {highlightOpen ? (
        <View style={styles.confirmBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Adicionar aos destaques</Text>
            <Text style={styles.confirmText}>O story fica guardado no seu perfil e não some em 24 horas.</Text>
            {myHighlights.map((item) => (
              <Pressable key={item.id} disabled={savingHighlight} onPress={() => void saveToHighlight(item.id)} style={styles.confirmCancel} accessibilityRole="button">
                <Text style={styles.confirmCancelText}>{item.title}</Text>
              </Pressable>
            ))}
            <TextInput
              value={newHighlightTitle}
              onChangeText={setNewHighlightTitle}
              placeholder="Novo destaque (nome)"
              placeholderTextColor={colors.textMuted}
              maxLength={30}
              style={styles.highlightInput}
            />
            <Pressable disabled={savingHighlight || !newHighlightTitle.trim()} onPress={() => void saveToHighlight()} style={[styles.confirmDanger, { backgroundColor: colors.accent }, (!newHighlightTitle.trim() || savingHighlight) && { opacity: 0.5 }]} accessibilityRole="button">
              <Text style={styles.confirmDangerText}>{savingHighlight ? 'Salvando…' : 'Criar e adicionar'}</Text>
            </Pressable>
            {highlightMessage ? <Text style={styles.confirmText}>{highlightMessage}</Text> : null}
            <Pressable onPress={() => setHighlightOpen(false)} style={styles.confirmCancel} accessibilityRole="button"><Text style={styles.confirmCancelText}>Fechar</Text></Pressable>
          </View>
        </View>
      ) : null}

      {confirmDelete ? (
        <View style={styles.confirmBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Excluir este story?</Text>
            <Text style={styles.confirmText}>Ele sai do ar agora para todo mundo e não dá para desfazer.</Text>
            <Pressable onPress={() => void handleDeleteStory()} disabled={deleting} style={styles.confirmDanger} accessibilityRole="button">
              <Text style={styles.confirmDangerText}>{deleting ? 'Excluindo…' : 'Excluir'}</Text>
            </Pressable>
            <Pressable onPress={() => setConfirmDelete(false)} disabled={deleting} style={styles.confirmCancel} accessibilityRole="button">
              <Text style={styles.confirmCancelText}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Rodapé: Legenda */}
      {Boolean(currentStory.caption) && (
        <SafeAreaView
          edges={['bottom']}
          style={styles.bottomOverlay}
          pointerEvents="none"
        >
          <View style={styles.captionBox}>
            <Text style={styles.captionText}>{currentStory.caption}</Text>
          </View>
        </SafeAreaView>
      )}
      <SafeAreaView edges={['bottom']} style={styles.engagementBar} pointerEvents="box-none">
        {isOwnStory ? (
          <Pressable style={styles.viewersButton} onPress={() => void openStoryViewers()}>
            <Eye size={19} color={colors.white} />
            <Text style={styles.engagementCount}>{storyViewsCount}</Text>
            <Text style={styles.viewersLabel}>visualizações</Text>
          </Pressable>
        ) : (
          <View style={styles.replyRow}>
            <Pressable onPress={() => void toggleStoryLike()} style={styles.likeButton} accessibilityRole="button" accessibilityLabel={storyLiked ? 'Remover curtida' : 'Curtir story'}>
              <Heart size={23} color={storyLiked ? colors.accentBright : colors.white} fill={storyLiked ? colors.accentBright : 'transparent'} />
              <LikeBurst burst={likeBurst} />
              {storyLikesCount > 0 ? <Text style={styles.engagementCount}>{storyLikesCount}</Text> : null}
            </Pressable>
            <TextInput
              value={storyReply}
              onChangeText={(value) => { setStoryReply(value); setStoryReplySent(false); }}
              onFocus={() => setIsPaused(true)}
              onBlur={() => setIsPaused(false)}
              placeholder="Responder ao story..."
              placeholderTextColor="rgba(255,255,255,0.7)"
              style={styles.replyInput}
              maxLength={1000}
              returnKeyType="send"
              onSubmitEditing={() => void sendStoryReply()}
              accessibilityLabel="Mensagem direta em resposta ao story"
            />
            <Pressable onPress={() => void sendStoryReply()} disabled={!storyReply.trim() || sendingStoryReply} style={styles.sendReplyButton} accessibilityRole="button" accessibilityLabel="Enviar resposta por mensagem direta">
              <Send size={19} color={storyReply.trim() ? colors.white : 'rgba(255,255,255,0.4)'} />
            </Pressable>
          </View>
        )}
        {storyReplySent ? <Text style={styles.replyStatus}>Resposta enviada para o Direct.</Text> : null}
        {storyActionError ? <Text style={styles.replyError}>{storyActionError}</Text> : null}
      </SafeAreaView>

      <Modal visible={showStoryViewers} transparent animationType="slide" onRequestClose={() => setShowStoryViewers(false)}>
        <View style={styles.viewerModalBackdrop}>
          <View style={styles.viewerSheet}>
            <View style={styles.viewerSheetHeader}>
              <Text style={styles.viewerSheetTitle}>Visualizações · {storyViewers.length}</Text>
              <Pressable onPress={() => setShowStoryViewers(false)} accessibilityLabel="Fechar lista de visualizações"><X size={22} color={colors.textPrimary} /></Pressable>
            </View>
            <ScrollView>
              {storyViewers.map((viewer) => (
                <Pressable key={viewer.id} onPress={() => { setShowStoryViewers(false); router.push({ pathname: '/user/[id]', params: { id: viewer.id } }); }} style={styles.viewerRow}>
                  <View style={styles.authorAvatarWrapper}>
                    {viewer.avatar_url ? <Image source={{ uri: viewer.avatar_url }} style={styles.authorAvatar} contentFit="cover" /> : <View style={styles.authorAvatarFallback}><Text style={styles.authorInitials}>{getProfileInitials(viewer)}</Text></View>}
                  </View>
                  <View style={styles.viewerIdentity}>
                    <Text style={styles.viewerName}>{viewer.display_name || viewer.username}</Text>
                    <Text style={styles.viewerUsername}>@{viewer.username}</Text>
                  </View>
                  <MessageCircle size={17} color={colors.textMuted} />
                </Pressable>
              ))}
              {storyViewers.length === 0 ? <Text style={styles.noViewers}>Ainda não há visualizações registradas.</Text> : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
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
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
    marginBottom: spacing.xs,
  },
  emptySubtitle: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    marginBottom: spacing.lg,
  },
  emptyButton: {
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.full,
  },
  emptyButtonText: {
    color: colors.white,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.semibold,
  },
  mediaLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.black,
  },
  storyOverlayLayer: StyleSheet.absoluteFill,
  storyOverlay: { position: 'absolute', alignItems: 'center' },
  storyOverlayText: { color: colors.white, backgroundColor: 'rgba(9, 9, 11, 0.72)', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold },
  emptyMedia: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  emptyMediaText: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.md,
    textAlign: 'center',
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    backgroundColor: 'rgba(9, 9, 11, 0.35)',
  },
  progressRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  progressTrack: {
    flex: 1,
    height: 3,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.full,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: spacing.sm,
  },
  authorInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: spacing.sm,
  },
  authorAvatarWrapper: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
    backgroundColor: colors.surfaceElevated,
  },
  authorAvatar: {
    width: '100%',
    height: '100%',
  },
  authorAvatarFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorInitials: {
    color: colors.white,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  authorTextBlock: {
    flex: 1,
    gap: 2,
  },
  authorNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  authorUsername: {
    color: colors.white,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.semibold,
  },
  timestamp: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: typography.fontSize.xs,
  },
  closeFriendsPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.closeFriends,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  closeFriendsText: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  navArrow: { position: 'absolute', top: '50%', width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', zIndex: 5 },
  navArrowLeft: { left: 10 },
  navArrowRight: { right: 10 },
  confirmBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', zIndex: 20, padding: spacing.lg },
  confirmCard: { width: '100%', maxWidth: 320, backgroundColor: colors.surfaceElevated, borderRadius: 18, padding: spacing.lg, gap: spacing.sm },
  highlightInput: { height: 44, borderRadius: radius.full, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, color: colors.textPrimary, backgroundColor: colors.surface },
  confirmTitle: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold, textAlign: 'center' },
  confirmText: { color: colors.textSecondary, fontSize: typography.fontSize.sm, textAlign: 'center', marginBottom: spacing.sm },
  confirmDanger: { height: 46, borderRadius: radius.full, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  confirmDangerText: { color: colors.white, fontWeight: typography.fontWeight.bold },
  confirmCancel: { height: 44, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  confirmCancelText: { color: colors.textPrimary, fontWeight: typography.fontWeight.semibold },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: 'rgba(9, 9, 11, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  captionBox: {
    backgroundColor: colors.surfaceOverlay,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  captionText: {
    color: colors.white,
    fontSize: typography.fontSize.md,
    lineHeight: typography.lineHeight.md,
    textAlign: 'center',
  },
  engagementBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  replyRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  likeButton: { minWidth: 44, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  engagementCount: { color: colors.white, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  replyInput: { flex: 1, minHeight: 44, maxHeight: 90, borderRadius: radius.full, borderWidth: 1, borderColor: 'rgba(255,255,255,0.7)', backgroundColor: 'rgba(9,9,11,0.35)', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, color: colors.white, fontSize: typography.fontSize.sm },
  sendReplyButton: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  viewersButton: { alignSelf: 'flex-start', minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.full, paddingHorizontal: spacing.lg, backgroundColor: 'rgba(9,9,11,0.68)' },
  viewersLabel: { color: colors.white, fontSize: typography.fontSize.sm },
  replyStatus: { color: colors.white, fontSize: typography.fontSize.xs, paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  replyError: { color: '#fecaca', fontSize: typography.fontSize.xs, paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  viewerModalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  viewerSheet: { maxHeight: '68%', minHeight: '35%', paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xl, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, backgroundColor: colors.surface },
  viewerSheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  viewerSheetTitle: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold },
  viewerRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  viewerIdentity: { flex: 1 },
  viewerName: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  viewerUsername: { color: colors.textMuted, fontSize: typography.fontSize.xs },
  noViewers: { paddingVertical: spacing.xl, color: colors.textSecondary, textAlign: 'center', fontSize: typography.fontSize.sm },
});
