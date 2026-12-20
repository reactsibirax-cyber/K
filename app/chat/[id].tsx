import { EmojiStickerPanel } from '@/src/components/EmojiStickerPanel';
import { GradientFill } from '@/src/components/GradientFill';
import { StickerView } from '@/src/components/stickers';
import { VerifiedBadge } from '@/src/components/VerifiedBadge';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import {
  ChevronLeft,
  Image as ImageIcon,
  Send,
  ShieldAlert,
  ShieldOff,
  Smile,
  Timer,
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

import { authService } from '@/src/services/authService';
import { chatService } from '@/src/services/chatService';
import { DEMO_CURRENT_USER_ID } from '@/src/services/demoData';
import { feedService } from '@/src/services/feedService';
import { socialService } from '@/src/services/socialService';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';
import type { DirectMessage, MediaType, Profile } from '@/src/types/database';
import {
  checkBlockStatus,
  formatMessageTime,
  getProfileInitials,
} from '@/src/utils/socialHelpers';

function ChatVideoBubble({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = false;
  });

  return (
    <VideoView
      player={player}
      style={styles.mediaBubble}
      contentFit="cover"
      nativeControls
    />
  );
}

export default function ChatScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversationId = typeof id === 'string' ? id : '';

  const [currentUserId, setCurrentUserId] = useState<string>(DEMO_CURRENT_USER_ID);
  const [otherParticipant, setOtherParticipant] = useState<Profile | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [blockedByOther, setBlockedByOther] = useState(false);
  const [blockActionPending, setBlockActionPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [disappearSeconds, setDisappearSeconds] = useState<number | null>(null);
  const [timerSheetOpen, setTimerSheetOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const listRef = useRef<FlatList<DirectMessage>>(null);

  const scrollToEnd = useCallback(() => {
    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 60);
  }, []);

  useEffect(() => {
    if (!conversationId) {
      setLoading(false);
      return;
    }

    let active = true;
    let unsubscribe: (() => void) | null = null;

    async function init() {
      try {
        const [profile, conversations, initialMessages] = await Promise.all([
          authService.getCurrentProfile(),
          chatService.getConversations(),
          chatService.getMessages(conversationId),
        ]);

        if (!active) return;

        const uid = profile?.id ?? DEMO_CURRENT_USER_ID;
        setCurrentUserId(uid);

        const conv = conversations.find((c) => c.id === conversationId);
        const other = conv?.other_participant ?? null;
        setOtherParticipant(other);

        if (other?.id) {
          const blockState = await checkBlockStatus(uid, other.id);
          if (active) {
            setBlockedByMe(blockState.blockedByMe);
            setBlockedByOther(blockState.blockedByOther);
          }
        }

        setMessages(initialMessages);
        void chatService.getDisappearing(conversationId).then((value) => { if (active) setDisappearSeconds(value); }).catch(() => undefined);
        scrollToEnd();

        unsubscribe = chatService.subscribeToMessages(
          conversationId,
          (incoming) => {
            setMessages((prev) => {
              if (prev.some((m) => m.id === incoming.id)) return prev;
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
            : 'Não foi possível carregar o chat.';
        setErrorMessage(message);
      } finally {
        if (active) setLoading(false);
      }
    }

    void init();

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [conversationId, scrollToEnd]);

  // Mensagens temporárias somem da tela assim que vencem.
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  const visibleMessages = messages.filter((message) => !message.expires_at || new Date(message.expires_at).getTime() > nowMs);

  const isBlocked = blockedByMe || blockedByOther;

  const handleSendSticker = useCallback(async (stickerId: string) => {
    if (!conversationId || isBlocked || sending) return;
    setSending(true);
    setErrorMessage(null);
    setPanelOpen(false);
    try {
      const sent = await chatService.sendMessage({ conversationId, sticker: stickerId });
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      scrollToEnd();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Não foi possível enviar a figurinha. Aplique a migração 024.');
    } finally {
      setSending(false);
    }
  }, [conversationId, isBlocked, scrollToEnd, sending]);

  const handleSetDisappearing = useCallback(async (seconds: number | null) => {
    setTimerSheetOpen(false);
    try {
      await chatService.setDisappearing(conversationId, seconds);
      setDisappearSeconds(seconds);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Não foi possível alterar as mensagens temporárias.');
    }
  }, [conversationId]);

  const handleSendText = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed || !conversationId || isBlocked || sending) return;

    setSending(true);
    setErrorMessage(null);
    setText('');

    try {
      const sent = await chatService.sendMessage({
        conversationId,
        content: trimmed,
      });
      setMessages((prev) =>
        prev.some((m) => m.id === sent.id) ? prev : [...prev, sent],
      );
      scrollToEnd();
    } catch (error) {
      setText(trimmed);
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível enviar a mensagem.';
      setErrorMessage(message);
    } finally {
      setSending(false);
    }
  }, [conversationId, isBlocked, scrollToEnd, sending, text]);

  const handlePickAndSendMedia = useCallback(async () => {
    if (!conversationId || isBlocked || sending) return;
    setErrorMessage(null);

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setErrorMessage('Permissão de acesso à galeria é necessária.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      quality: 0.85,
      videoMaxDuration: 30,
    });

    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    const mediaType: MediaType = asset.type === 'video' ? 'video' : 'image';

    setSending(true);
    try {
      const uploadedUrl = await feedService.uploadMedia({
        uri: asset.uri,
        bucket: 'media',
        mediaType,
      });

      const sent = await chatService.sendMessage({
        conversationId,
        mediaUrl: uploadedUrl,
        mediaType,
      });

      setMessages((prev) =>
        prev.some((m) => m.id === sent.id) ? prev : [...prev, sent],
      );
      scrollToEnd();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível enviar a mídia.';
      setErrorMessage(message);
    } finally {
      setSending(false);
    }
  }, [conversationId, isBlocked, scrollToEnd, sending]);

  const handleToggleBlock = useCallback(async () => {
    if (!otherParticipant?.id || blockActionPending) return;
    setBlockActionPending(true);
    setErrorMessage(null);

    try {
      if (blockedByMe) {
        await socialService.unblock(otherParticipant.id);
        setBlockedByMe(false);
      } else {
        await socialService.block(otherParticipant.id);
        setBlockedByMe(true);
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível atualizar o bloqueio.';
      setErrorMessage(message);
    } finally {
      setBlockActionPending(false);
    }
  }, [blockActionPending, blockedByMe, otherParticipant?.id]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/directs');
    }
  }, [router]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={styles.header}>
          <Pressable
            onPress={handleBack}
            style={styles.headerIconBtn}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Voltar para Directs"
          >
            <ChevronLeft size={22} color={colors.textPrimary} />
          </Pressable>

          <View style={styles.headerUser}>
            <View style={styles.headerAvatar}>
              {otherParticipant?.avatar_url ? (
                <Image
                  source={{ uri: otherParticipant.avatar_url }}
                  style={styles.avatarImg}
                  contentFit="cover"
                />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarInitials}>
                    {getProfileInitials(otherParticipant)}
                  </Text>
                </View>
              )}
            </View>
            <View style={styles.headerUserText}>
              <Text style={styles.headerName} numberOfLines={1}>
                {otherParticipant?.display_name ?? 'Conversa'}
              </Text>
              {Boolean(otherParticipant?.username) && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={styles.headerUsername} numberOfLines={1}>
                    @{otherParticipant?.username}
                  </Text>
                  {otherParticipant?.is_verified ? <VerifiedBadge size={13} /> : null}
                </View>
              )}
            </View>
          </View>

          <Pressable
            onPress={() => setTimerSheetOpen(true)}
            style={[styles.headerIconBtn, disappearSeconds ? styles.timerActiveBtn : null]}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Mensagens temporárias"
          >
            <Timer size={18} color={disappearSeconds ? colors.accentBright : colors.textSecondary} />
          </Pressable>

          {otherParticipant ? (
            <Pressable
              onPress={handleToggleBlock}
              disabled={blockActionPending}
              style={[
                styles.headerIconBtn,
                blockedByMe && styles.blockedHeaderBtn,
              ]}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={
                blockedByMe ? 'Desbloquear usuário' : 'Bloquear usuário'
              }
            >
              {blockedByMe ? (
                <ShieldOff size={18} color={colors.danger} />
              ) : (
                <ShieldAlert size={18} color={colors.textSecondary} />
              )}
            </Pressable>
          ) : (
            <View style={styles.headerSpacer} />
          )}
        </View>

        {disappearSeconds ? (
          <View style={styles.disappearBanner}>
            <Timer size={13} color={colors.accentBright} />
            <Text style={styles.disappearText}>Mensagens temporárias ligadas: somem em {disappearSeconds === 3600 ? '1 hora' : disappearSeconds === 86400 ? '24 horas' : '7 dias'}.</Text>
          </View>
        ) : null}

        {/* Mensagens */}
        <View style={styles.chatBody}>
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
              ref={listRef}
              data={visibleMessages}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.messagesList}
              onContentSizeChange={scrollToEnd}
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTitle}>Comece a conversa</Text>
                  <Text style={styles.emptySubtitle}>
                    Envie uma mensagem ou mídia em tempo real.
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const isMine = item.sender_id === currentUserId;
                if (item.sticker) {
                  return (
                    <View style={[styles.bubbleWrapper, isMine ? styles.bubbleRight : styles.bubbleLeft]}>
                      <View style={styles.stickerWrap}>
                        <StickerView id={item.sticker} size={128} />
                        <Text style={styles.stickerTime}>{formatMessageTime(item.created_at)}{item.expires_at ? ' · temporária' : ''}</Text>
                      </View>
                    </View>
                  );
                }
                return (
                  <View
                    style={[
                      styles.bubbleWrapper,
                      isMine ? styles.bubbleRight : styles.bubbleLeft,
                    ]}
                  >
                    <View
                      style={[
                        styles.bubble,
                        isMine ? styles.bubbleMine : styles.bubbleTheirs,
                      ]}
                    >
                      {isMine ? <GradientFill colors={colors.bubbleOut} /> : null}
                      {Boolean(item.media_url) &&
                        (item.media_type === 'video' ? (
                          <ChatVideoBubble uri={item.media_url!} />
                        ) : (
                          <Image
                            source={{ uri: item.media_url! }}
                            style={styles.mediaBubble}
                            contentFit="cover"
                          />
                        ))}

                      {Boolean(item.content) && (
                        <Text
                          style={[
                            styles.messageText,
                            isMine && styles.messageTextMine,
                          ]}
                        >
                          {item.content}
                        </Text>
                      )}

                      <Text
                        style={[
                          styles.timeText,
                          isMine && styles.timeTextMine,
                        ]}
                      >
                        {formatMessageTime(item.created_at)}
                      </Text>
                    </View>
                  </View>
                );
              }}
            />
          )}
        </View>

        {/* Banner de bloqueio ou barra de envio */}
        {isBlocked ? (
          <View style={styles.blockedFooter}>
            <ShieldAlert size={18} color={colors.danger} />
            <Text style={styles.blockedText}>
              {blockedByMe
                ? 'Você bloqueou este usuário. Desbloqueie para enviar mensagens.'
                : 'Não é possível enviar mensagens para este usuário.'}
            </Text>
            {blockedByMe && (
              <Pressable
                onPress={handleToggleBlock}
                disabled={blockActionPending}
                style={styles.unblockPill}
              >
                <Text style={styles.unblockPillText}>Desbloquear</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={styles.inputBar}>
            <Pressable
              onPress={handlePickAndSendMedia}
              disabled={sending}
              style={({ pressed }) => [
                styles.mediaButton,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Enviar foto ou vídeo"
            >
              <ImageIcon size={20} color={colors.accent} />
            </Pressable>

            <Pressable
              onPress={() => setPanelOpen((value) => !value)}
              style={({ pressed }) => [styles.mediaButton, panelOpen && styles.mediaButtonOn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Emojis e figurinhas"
            >
              <Smile size={20} color={colors.accent} />
            </Pressable>

            <TextInput
              value={text}
              onChangeText={setText}
              onFocus={() => setPanelOpen(false)}
              placeholder="Mensagem..."
              placeholderTextColor={colors.textMuted}
              style={styles.textInput}
              multiline
              maxLength={1000}
              onSubmitEditing={handleSendText}
            />

            <Pressable
              onPress={handleSendText}
              disabled={sending || !text.trim()}
              style={({ pressed }) => [
                styles.sendButton,
                (!text.trim() || sending) && styles.sendButtonDisabled,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Enviar mensagem"
            >
              {sending ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Send size={17} color={colors.white} />
              )}
            </Pressable>
          </View>
        )}

        {panelOpen && !isBlocked ? (
          <EmojiStickerPanel
            onPickEmoji={(emoji) => setText((current) => current + emoji)}
            onPickSticker={(stickerId) => void handleSendSticker(stickerId)}
          />
        ) : null}
      </KeyboardAvoidingView>

      <Modal visible={timerSheetOpen} transparent animationType="fade" onRequestClose={() => setTimerSheetOpen(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setTimerSheetOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <Text style={styles.sheetTitle}>Mensagens temporárias</Text>
            <Text style={styles.sheetHint}>As próximas mensagens desta conversa somem sozinhas depois do prazo escolhido. Vale para as duas pessoas.</Text>
            {([['Desativadas', null], ['1 hora', 3600], ['24 horas', 86400], ['7 dias', 604800]] as [string, number | null][]).map(([label, value]) => (
              <Pressable key={label} onPress={() => void handleSetDisappearing(value)} style={[styles.sheetOption, disappearSeconds === value && styles.sheetOptionActive]} accessibilityRole="button">
                <Text style={[styles.sheetOptionText, disappearSeconds === value && styles.sheetOptionTextActive]}>{label}</Text>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  timerActiveBtn: { backgroundColor: colors.accentSoft },
  mediaButtonOn: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  disappearBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6, backgroundColor: colors.accentSoft },
  disappearText: { color: colors.accentBright, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold },
  stickerWrap: { alignItems: 'center', gap: 4, marginVertical: 4 },
  stickerTime: { color: colors.textMuted, fontSize: 11 },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  sheet: { width: '100%', maxWidth: 360, backgroundColor: colors.surfaceElevated, borderRadius: 20, padding: spacing.lg, gap: spacing.sm },
  sheetTitle: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  sheetHint: { color: colors.textSecondary, fontSize: typography.fontSize.sm, marginBottom: spacing.xs },
  sheetOption: { height: 46, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  sheetOptionActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  sheetOptionText: { color: colors.textPrimary, fontWeight: typography.fontWeight.semibold },
  sheetOptionTextActive: { color: colors.white },
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  header: {
    height: layout.headerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    gap: spacing.sm,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockedHeaderBtn: {
    backgroundColor: colors.dangerSoft,
  },
  headerSpacer: {
    width: 36,
  },
  headerUser: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerAvatar: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  avatarInitials: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  headerUserText: {
    flex: 1,
  },
  headerName: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.bold,
  },
  headerUsername: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.xs,
  },
  chatBody: {
    flex: 1,
    maxWidth: layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  errorBanner: {
    margin: spacing.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.md,
    padding: spacing.md,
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
  messagesList: {
    padding: spacing.md,
    gap: spacing.sm,
    flexGrow: 1,
  },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxxl,
    gap: spacing.xs,
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.semibold,
  },
  emptySubtitle: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
  },
  bubbleWrapper: {
    flexDirection: 'row',
    width: '100%',
  },
  bubbleRight: {
    justifyContent: 'flex-end',
  },
  bubbleLeft: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '78%',
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  bubbleMine: {
    overflow: 'hidden',
    backgroundColor: colors.accent,
    borderBottomRightRadius: radius.xs,
  },
  bubbleTheirs: {
    backgroundColor: colors.bubbleIn,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: radius.xs,
  },
  mediaBubble: {
    width: 210,
    height: 210,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  messageText: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    lineHeight: typography.lineHeight.md,
  },
  messageTextMine: {
    color: colors.white,
  },
  timeText: {
    fontSize: typography.fontSize.xs,
    color: colors.textMuted,
    alignSelf: 'flex-end',
  },
  timeTextMine: {
    color: 'rgba(255, 255, 255, 0.75)',
  },
  blockedFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.dangerSoft,
    borderTopWidth: 1,
    borderTopColor: colors.danger,
    maxWidth: layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  blockedText: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: typography.fontSize.xs,
    lineHeight: typography.lineHeight.xs,
  },
  unblockPill: {
    backgroundColor: colors.danger,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.full,
  },
  unblockPillText: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.background,
    maxWidth: layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  mediaButton: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 110,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.8,
  },
});
