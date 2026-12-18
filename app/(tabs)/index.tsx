import { useRouter } from 'expo-router';
import { Bell, Camera, MessageCircle, Sparkles } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CommentsModal } from '@/src/components/CommentsModal';
import { PostCard } from '@/src/components/PostCard';
import { StoriesBar } from '@/src/components/StoriesBar';
import { feedService } from '@/src/services/feedService';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';
import type { Post } from '@/src/types/database';

const PAGE_SIZE = 10;

export default function FeedScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= 900;

  const [posts, setPosts] = useState<Post[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [commentsPostId, setCommentsPostId] = useState<string | null>(null);

  const loadPage = useCallback(async (targetPage: number, replace: boolean) => {
    try {
      setError(null);
      const fetched = await feedService.getFeedPosts({
        page: targetPage,
        limit: PAGE_SIZE,
      });

      setHasMore(fetched.length === PAGE_SIZE);
      setPage(targetPage);
      setPosts((prev) => {
        if (replace) return fetched;
        const existingIds = new Set(prev.map((p) => p.id));
        return [...prev, ...fetched.filter((p) => !existingIds.has(p.id))];
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar o feed.');
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    // The feed request updates state asynchronously when data arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadPage(0, true).finally(() => {
      if (mounted) setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [loadPage]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadPage(0, true);
    setRefreshing(false);
  }, [loadPage]);

  const handleEndReached = useCallback(async () => {
    if (loading || refreshing || loadingMore || !hasMore) return;
    setLoadingMore(true);
    await loadPage(page + 1, false);
    setLoadingMore(false);
  }, [hasMore, loadPage, loading, loadingMore, page, refreshing]);

  const handleToggleLike = useCallback(async (postId: string) => {
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const nextLiked = !post.liked_by_me;
        return {
          ...post,
          liked_by_me: nextLiked,
          likes_count: Math.max(0, post.likes_count + (nextLiked ? 1 : -1)),
        };
      }),
    );

    try {
      const { liked } = await feedService.toggleLike(postId);
      setPosts((prev) =>
        prev.map((post) => {
          if (post.id !== postId) return post;
          if (post.liked_by_me === liked) return post;
          return {
            ...post,
            liked_by_me: liked,
            likes_count: Math.max(0, post.likes_count + (liked ? 1 : -1)),
          };
        }),
      );
    } catch {
      // Reverte em caso de falha
      setPosts((prev) =>
        prev.map((post) => {
          if (post.id !== postId) return post;
          const reverted = !post.liked_by_me;
          return {
            ...post,
            liked_by_me: reverted,
            likes_count: Math.max(0, post.likes_count + (reverted ? 1 : -1)),
          };
        }),
      );
    }
  }, []);

  const handlePostUpdated = useCallback((postId: string, caption: string | null, location: string | null) => {
    setPosts((prev) => prev.map((post) => post.id === postId ? { ...post, caption, location } : post));
  }, []);

  const handlePostDeleted = useCallback((postId: string) => {
    setPosts((prev) => prev.filter((post) => post.id !== postId));
  }, []);
  const handleCommentAdded = useCallback((postId: string) => {
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? { ...post, comments_count: post.comments_count + 1 }
          : post,
      ),
    );
  }, []);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={[styles.centeredShell, isWideWeb && styles.centeredShellWide]}>
        {/* Header fixo da marca K */}
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.brandMark}>K</Text>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => router.push('/(tabs)/directs')}
              hitSlop={8}
              style={styles.headerIconBtn}
              accessibilityLabel="Abrir mensagens"
            >
              <MessageCircle size={20} color={colors.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/notifications' as never)}
              hitSlop={8}
              style={styles.headerIconBtn}
              accessibilityLabel="Abrir atividade"
            >
              <Bell size={20} color={colors.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/close-friends')}
              hitSlop={8}
              style={styles.headerIconBtn}
            >
              <Sparkles size={20} color={colors.closeFriends} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/create-story')}
              hitSlop={8}
              style={styles.headerIconBtn}
              accessibilityLabel="Criar story com a câmera"
            >
              <Camera size={21} color={colors.textPrimary} />
            </Pressable>
          </View>
        </View>

        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={styles.stateText}>Carregando feed...</Text>
          </View>
        ) : (
          <FlatList
            data={posts}
            keyExtractor={(item) => item.id}
            ListHeaderComponent={<StoriesBar />}
            renderItem={({ item }) => (
              <PostCard
                post={item}
                onToggleLike={handleToggleLike}
                onOpenComments={(id) => setCommentsPostId(id)}
                onPostUpdated={handlePostUpdated}
                onPostDeleted={handlePostDeleted}
              />
            )}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={colors.accent}
                colors={[colors.accent]}
              />
            }
            onEndReached={handleEndReached}
            onEndReachedThreshold={0.4}
            ListFooterComponent={
              loadingMore ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator size="small" color={colors.accent} />
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              <View style={styles.centerState}>
                <Text style={styles.emptyTitle}>
                  {error ? 'Ops! Algo deu errado' : 'Seu feed está vazio'}
                </Text>
                <Text style={styles.stateText}>
                  {error ?? 'Siga criadores ou publique sua primeira foto ou vídeo.'}
                </Text>
                <Pressable
                  onPress={handleRefresh}
                  style={({ pressed }) => [styles.retryBtn, pressed && { opacity: 0.85 }]}
                >
                  <Text style={styles.retryBtnText}>Atualizar</Text>
                </Pressable>
              </View>
            }
          />
        )}
      </View>

      <CommentsModal
        visible={commentsPostId !== null}
        postId={commentsPostId}
        onClose={() => setCommentsPostId(null)}
        onCommentAdded={handleCommentAdded}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centeredShell: {
    flex: 1,
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.background,
  },
  centeredShellWide: { maxWidth: 740, borderLeftWidth: 1, borderRightWidth: 1 },
  header: {
    height: layout.headerHeight,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    backgroundColor: colors.surface,
  },
  brandMark: { color: '#E4E4E7', fontSize: 38, lineHeight: 46, fontWeight: '900', letterSpacing: -3 },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  headerIconBtn: {
    padding: spacing.xs,
  },
  centerState: {
    flex: 1,
    padding: spacing.xxxl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
  },
  stateText: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
  },
  retryBtnText: {
    color: colors.white,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  footerLoader: {
    paddingVertical: spacing.lg,
    alignItems: 'center',
  },
});

