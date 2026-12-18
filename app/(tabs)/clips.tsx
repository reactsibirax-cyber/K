import { useRouter } from 'expo-router';
import { Clapperboard, Heart, MessageCircle, Plus, Search } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/src/components/Avatar';
import { CommentsModal } from '@/src/components/CommentsModal';
import { feedService } from '@/src/services/feedService';
import { extractHashtags, shortsService, type TrendingHashtag } from '@/src/services/shortsService';
import type { Post } from '@/src/types/database';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';

function ClipPlayer({ uri, active }: { uri: string; active: boolean }) {
  const player = useVideoPlayer(uri, (instance) => { instance.loop = true; instance.muted = true; });
  useEffect(() => { if (active) player.play(); else player.pause(); }, [active, player]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />;
}

export default function ClipsScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const listRef = useRef<FlatList<Post>>(null);
  const [videos, setVideos] = useState<Post[]>([]);
  const [trending, setTrending] = useState<TrendingHashtag[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeTag, setActiveTag] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [commentsPostId, setCommentsPostId] = useState<string | null>(null);

  const load = useCallback(async (tag: string) => {
    setLoading(true);
    try { setVideos(await shortsService.getVideos(tag)); }
    catch { setVideos([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load(activeTag));
    shortsService.getTrendingHashtags().then(setTrending).catch(() => setTrending([]));
  }, [activeTag, load]);

  const selectTag = (tag: string) => {
    setActiveTag(tag);
    setQuery(tag ? '#' + tag : '');
    setActiveIndex(0);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const searchTag = () => selectTag(query.trim().replace(/^#/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());

  const like = async (postId: string) => {
    setVideos((current) => current.map((post) => post.id === postId ? { ...post, liked_by_me: !post.liked_by_me, likes_count: Math.max(0, post.likes_count + (post.liked_by_me ? -1 : 1)) } : post));
    try {
      const result = await feedService.toggleLike(postId);
      setVideos((current) => current.map((post) => {
        if (post.id !== postId || post.liked_by_me === result.liked) return post;
        return { ...post, liked_by_me: result.liked, likes_count: Math.max(0, post.likes_count + (result.liked ? 1 : -1)) };
      }));
    } catch { void load(activeTag); }
  };

  const rowHeight = Math.max(400, height - layout.tabBarHeight - 78);
  const renderItem = ({ item, index }: { item: Post; index: number }) => {
    const media = item.media?.[0];
    const tags = extractHashtags(item.caption ?? '');
    return (
      <View style={[styles.clipPage, { height: rowHeight, width }]}>
        <View style={[styles.videoStage, { height: rowHeight, width: Math.min(width, 600) }]}>
          {media ? <ClipPlayer uri={media.media_url} active={index === activeIndex} /> : <View style={styles.noVideo}><Clapperboard size={30} color={colors.textMuted}/></View>}
          <View pointerEvents="box-none" style={styles.clipOverlay}>
            <View style={styles.creatorLine}>
              <Avatar uri={item.author?.avatar_url} name={item.author?.display_name ?? item.author?.username} size={38}/>
              <Pressable style={styles.creatorText} onPress={() => router.push({ pathname: '/user/[id]', params: { id: item.user_id } })}>
                <Text style={styles.creatorName}>@{item.author?.username ?? 'usuário'}</Text>
                <Text style={styles.creatorSub}>K Clips</Text>
              </Pressable>
            </View>
            {item.caption ? <Text style={styles.caption} numberOfLines={4}>{item.caption}</Text> : null}
            {tags.length ? <View style={styles.tagsRow}>{tags.map((tag) => <Pressable key={tag} onPress={() => selectTag(tag)}><Text style={styles.tag}>#{tag}</Text></Pressable>)}</View> : null}
            <View style={styles.actionRail}>
              <Pressable style={styles.action} onPress={() => void like(item.id)} accessibilityLabel="Curtir vídeo"><Heart size={25} color={item.liked_by_me ? '#ff4d7d' : colors.white} fill={item.liked_by_me ? '#ff4d7d' : 'transparent'}/><Text style={styles.actionCount}>{item.likes_count}</Text></Pressable>
              <Pressable style={styles.action} onPress={() => setCommentsPostId(item.id)} accessibilityLabel="Comentar vídeo"><MessageCircle size={24} color={colors.white}/><Text style={styles.actionCount}>{item.comments_count}</Text></Pressable>
            </View>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.titleLine}><Clapperboard size={22} color={colors.accent}/><Text style={styles.title}>K Clips</Text></View>
        <Pressable onPress={() => router.push('/(tabs)/clips-create' as never)} style={styles.createButton} accessibilityLabel="Criar K Clip"><Plus size={21} color={colors.white}/></Pressable>
      </View>
      <View style={styles.searchRow}><Search size={17} color={colors.textMuted}/><TextInput value={query} onChangeText={setQuery} onSubmitEditing={searchTag} placeholder="Buscar #assuntos" placeholderTextColor={colors.textMuted} style={styles.searchInput} autoCapitalize="none"/><Pressable onPress={searchTag}><Text style={styles.searchAction}>Buscar</Text></Pressable></View>
      <View style={styles.trending}>
        <FlatList horizontal data={[{ name: '', videosCount: 0 }, ...trending]} keyExtractor={(item) => item.name || 'all'} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.trendingContent} renderItem={({ item }) => (
          <Pressable onPress={() => selectTag(item.name)} style={[styles.tagChip, activeTag === item.name && styles.tagChipActive]}><Text style={[styles.tagChipText, activeTag === item.name && styles.tagChipTextActive]}>{item.name ? '#' + item.name : 'Todos'}</Text></Pressable>
        )}/>
      </View>

      {loading ? <View style={styles.center}><ActivityIndicator size="large" color={colors.accent}/><Text style={styles.emptyCopy}>Carregando vídeos...</Text></View> : videos.length ? (
        <FlatList ref={listRef} data={videos} keyExtractor={(item) => item.id} renderItem={renderItem} pagingEnabled showsVerticalScrollIndicator={false} snapToInterval={rowHeight} decelerationRate="fast" onMomentumScrollEnd={(event) => setActiveIndex(Math.round(event.nativeEvent.contentOffset.y / rowHeight))} getItemLayout={(_, index) => ({ length: rowHeight, offset: rowHeight * index, index })}/>
      ) : (
        <View style={styles.center}><Clapperboard size={34} color={colors.accent}/><Text style={styles.emptyTitle}>{activeTag ? 'Ainda não há vídeos com #' + activeTag : 'Seu próximo vídeo pode aparecer aqui'}</Text><Text style={styles.emptyCopy}>Publique um vídeo curto e use hashtags para ajudar outras pessoas a encontrar você.</Text><Pressable onPress={() => router.push('/(tabs)/clips-create' as never)} style={styles.emptyButton}><Plus size={17} color={colors.white}/><Text style={styles.emptyButtonText}>Criar K Clip</Text></Pressable></View>
      )}
      <CommentsModal visible={commentsPostId !== null} postId={commentsPostId} onClose={() => setCommentsPostId(null)} onCommentAdded={(postId) => setVideos((current) => current.map((post) => post.id === postId ? { ...post, comments_count: post.comments_count + 1 } : post))}/>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { height: 48, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  createButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: colors.accent },
  searchRow: { height: 42, marginHorizontal: spacing.lg, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, color: colors.textPrimary, fontSize: typography.fontSize.sm },
  searchAction: { color: colors.accent, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold },
  trending: { height: 46 },
  trendingContent: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  tagChip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full, backgroundColor: colors.surface },
  tagChipActive: { backgroundColor: colors.accentSoft, borderColor: colors.accent, borderWidth: 1 },
  tagChipText: { color: colors.textSecondary, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold },
  tagChipTextActive: { color: colors.textPrimary },
  clipPage: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.black },
  videoStage: { position: 'relative', maxWidth: 600, backgroundColor: colors.black, overflow: 'hidden' },
  noVideo: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  clipOverlay: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', padding: spacing.lg, paddingBottom: spacing.xl, backgroundColor: 'rgba(0,0,0,0.12)' },
  creatorLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginRight: 64, marginBottom: spacing.sm },
  creatorText: { flex: 1 },
  creatorName: { color: colors.white, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold },
  creatorSub: { color: 'rgba(255,255,255,0.75)', fontSize: typography.fontSize.xs },
  caption: { color: colors.white, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.sm, marginRight: 65 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs, marginRight: 65 },
  tag: { color: '#d8b4fe', fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.bold },
  actionRail: { position: 'absolute', right: spacing.md, bottom: 94, gap: spacing.lg, alignItems: 'center' },
  action: { minWidth: 42, alignItems: 'center', gap: 4 },
  actionCount: { color: colors.white, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  emptyTitle: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold, textAlign: 'center' },
  emptyCopy: { color: colors.textSecondary, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.md, textAlign: 'center' },
  emptyButton: { minHeight: 42, marginTop: spacing.sm, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.full, backgroundColor: colors.accent },
  emptyButtonText: { color: colors.white, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
});
