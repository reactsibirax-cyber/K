import { MentionText } from '@/src/components/MentionText';
import { SuperfanBadge } from '@/src/components/SuperfanBadge';
import { superfanService } from '@/src/services/superfanService';
import { supabase } from '@/src/lib/supabase';
import { VerifiedBadge } from '@/src/components/VerifiedBadge';
import { Send, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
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
import { Avatar } from '@/src/components/Avatar';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { feedService } from '@/src/services/feedService';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';
import type { Comment } from '@/src/types/database';

interface CommentsModalProps {
  visible: boolean;
  postId: string | null;
  onClose: () => void;
  onCommentAdded?: (postId: string) => void;
}

function formatTimeAgo(dateIso: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(dateIso).getTime());
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

/**
 * Modal de comentários com listagem, envio e atualização em tempo real.
 */
export function CommentsModal({
  visible,
  postId,
  onClose,
  onCommentAdded,
}: CommentsModalProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [superfanIds, setSuperfanIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadComments = useCallback(async (targetPostId: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await feedService.getComments(targetPostId);
      setComments(data);
      // Marca quem é Superfã do dono do post.
      try {
        const { data: post } = await supabase.from('posts').select('user_id').eq('id', targetPostId).maybeSingle();
        const creatorId = post?.user_id as string | undefined;
        const fanIds = Array.from(new Set(data.map((comment) => comment.user_id).filter((id): id is string => Boolean(id))));
        setSuperfanIds(creatorId ? await superfanService.activeFanIds(creatorId, fanIds) : new Set());
      } catch {
        setSuperfanIds(new Set());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar comentários.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!visible || !postId) {
      setComments([]);
      setText('');
      setError(null);
      return;
    }

    loadComments(postId);

    if (!isSupabaseConfigured) return;

    const channel = supabase
      .channel(`post-comments-${postId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'comments',
          filter: `post_id=eq.${postId}`,
        },
        () => {
          loadComments(postId);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [visible, postId, loadComments]);

  const handleSubmit = async () => {
    if (!postId || submitting) return;
    const trimmed = text.trim();
    if (!trimmed) return;

    setSubmitting(true);
    setError(null);
    try {
      const created = await feedService.addComment({ postId, content: trimmed });
      setComments((prev) => {
        if (prev.some((c) => c.id === created.id)) return prev;
        return [...prev, created];
      });
      setText('');
      onCommentAdded?.(postId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o comentário.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetContainer}
        >
          <View style={styles.sheet}>
            <View style={styles.handleBar} />

            <View style={styles.header}>
              <Text style={styles.title}>Comentários</Text>
              <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            {loading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : (
              <FlatList
                data={comments}
                keyExtractor={(item) => item.id}
                contentContainerStyle={
                  comments.length === 0 ? styles.emptyContainer : styles.listContent
                }
                ListEmptyComponent={
                  <Text style={styles.emptyText}>
                    Nenhum comentário ainda. Seja o primeiro a comentar!
                  </Text>
                }
                renderItem={({ item }) => (
                  <View style={styles.commentRow}>
                    <Avatar
                      uri={item.author?.avatar_url}
                      name={item.author?.display_name ?? item.author?.username}
                      size={layout.avatarSize.sm}
                    />
                    <View style={styles.commentBody}>
                      <View style={styles.commentMeta}>
                        <Text style={styles.authorName}>
                          @{item.author?.username ?? 'usuario'}
                        </Text>
                        {item.author?.is_verified ? <VerifiedBadge size={13} /> : null}
                        {superfanIds.has(item.user_id) ? <SuperfanBadge /> : null}
                        <Text style={styles.timeText}>{formatTimeAgo(item.created_at)}</Text>
                      </View>
                      <Text style={styles.commentText}><MentionText text={item.content} /></Text>
                    </View>
                  </View>
                )}
              />
            )}

            <View style={styles.inputRow}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder="Adicione um comentário..."
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                multiline
                maxLength={500}
                returnKeyType="send"
                onSubmitEditing={handleSubmit}
              />
              <Pressable
                onPress={handleSubmit}
                disabled={submitting || !text.trim()}
                style={({ pressed }) => [
                  styles.sendBtn,
                  (!text.trim() || submitting) && styles.sendBtnDisabled,
                  pressed && styles.sendBtnPressed,
                ]}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <Send size={18} color={colors.white} />
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheetContainer: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    maxHeight: '82%',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 360,
    maxHeight: '100%',
    paddingBottom: Platform.OS === 'ios' ? spacing.lg : spacing.sm,
  },
  handleBar: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.border,
    marginTop: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  title: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  centerBox: {
    paddingVertical: spacing.xxxl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  emptyContainer: {
    padding: spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: typography.fontSize.sm,
    textAlign: 'center',
  },
  errorText: {
    color: colors.danger,
    fontSize: typography.fontSize.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  commentRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  commentBody: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  commentMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xxs,
  },
  authorName: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  timeText: {
    color: colors.textMuted,
    fontSize: typography.fontSize.xs,
  },
  commentText: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.sm,
    lineHeight: typography.lineHeight.sm,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
  sendBtnPressed: {
    opacity: 0.85,
  },
});
