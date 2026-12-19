import { useRouter } from 'expo-router';
import { Bell, Plus, Radio, Search, Send } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CommentsModal } from '@/src/components/CommentsModal';
import { DesktopRightRail } from '@/src/components/DesktopRightRail';
import { KLogo } from '@/src/components/KLogo';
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
  const showRail = isWideWeb && width >= 1180;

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

  const handleToggleBookmark = useCallback(async (postId: string) => {
    const current = posts.find((post) => post.id === postId);
    if (!current) return;
    const previous = Boolean(current.bookmarked_by_me);
    setPosts((items) => items.map((post) => post.id === postId
      ? { ...post, bookmarked_by_me: !previous }
      : post));
    try {
      const { bookmarked } = await feedService.toggleBookmark(postId);
      setPosts((items) => items.map((post) => post.id === postId
        ? { ...post, bookmarked_by_me: bookmarked }
        : post));
      setError(null);
    } catch (err) {
      setPosts((items) => items.map((post) => post.id === postId
        ? { ...post, bookmarked_by_me: previous }
        : post));
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a publicação.');
    }
  }, [posts]);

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
      <View style={isWideWeb ? styles.desktopRow : styles.mobileFill}>
        <View style={[styles.centeredShell, isWideWeb && styles.centeredShellWide]}>
        {/* Cabeçalho da marca K: no computador o menu lateral já cumpre esse papel */}
        {isWideWeb ? null : <View style={styles.header}>
          <View style={styles.headerLeft}>
            <KLogo size={34} />
            <Pressable onPress={() => router.push('/notifications' as never)} hitSlop={8} style={styles.headerIconBtn} accessibilityLabel="Abrir atividade">
              <Bell size={22} color={colors.textPrimary} strokeWidth={1.8} />
            </Pressable>
            <Pressable onPress={() => router.push('/(tabs)/directs')} hitSlop={8} style={styles.headerIconBtn} accessibilityLabel="Abrir mensagens diretas">
              <Send size={22} color={colors.textPrimary} strokeWidth={1.8} />
            </Pressable>
          </View>
          <View style={styles.headerActions}>
            <Pressable onPress={() => router.push('/(tabs)/lives')} hitSlop={8} style={styles.headerIconBtn} accessibilityLabel="Abrir lives">
              <Radio size={22} color={colors.textPrimary} strokeWidth={1.8} />
            </Pressable>
            <Pressable onPress={() => router.push('/(tabs)/create')} hitSlop={8} style={styles.headerIconBtn} accessibilityLabel="Criar publicação">
              <Plus size={24} color={colors.textPrimary} strokeWidth={1.8} />
            </Pressable>
            <Pressable onPress={() => router.push('/(tabs)/explore')} hitSlop={8} style={styles.headerIconBtn} accessibilityLabel="Buscar">
              <Search size={22} color={colors.textPrimary} strokeWidth={1.8} />
            </Pressable>
          </View>
        </View>}

        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={styles.stateText}>Carregando feed...</Text>
          </View>
        ) : (
          <FlatList
            data={posts}
            showsVerticalScrollIndicator={false}
            keyExtractor={(item) => item.id}
            ListHeaderComponent={<View>{error ? <Text style={styles.inlineError}>{error}</Text> : null}<StoriesBar /></View>}
            renderItem={({ item }) => (
              <PostCard
                post={item}
                onToggleLike={handleToggleLike}
                onToggleBookmark={handleToggleBookmark}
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
        {showRail ? <DesktopRightRail /> : null}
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
    borderLeftWidth: 0,
    borderRightWidth: 0,
    backgroundColor: colors.background,
  },
  centeredShellWide: { maxWidth: 470, alignSelf: 'auto', borderLeftWidth: 0, borderRightWidth: 0 },
  desktopRow: { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 64, paddingHorizontal: spacing.lg },
  mobileFill: { flex: 1 },
  header: {
    height: layout.headerHeight,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    backgroundColor: colors.background,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerIconBtn: {
    width: 38,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineError: { color: colors.danger, fontSize: typography.fontSize.xs, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, backgroundColor: colors.dangerSoft },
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

