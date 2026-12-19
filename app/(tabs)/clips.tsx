import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import {
  ArrowUpRight,
  Bookmark,
  Camera,
  Clapperboard,
  Heart,
  MessageCircle,
  Play,
  Search,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/src/components/Avatar';
import { CommentsModal } from '@/src/components/CommentsModal';
import { feedService } from '@/src/services/feedService';
import { socialService } from '@/src/services/socialService';
import { extractHashtags, shortsService, type TrendingHashtag } from '@/src/services/shortsService';
import type { Post } from '@/src/types/database';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';

function formatCount(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}M`;
  if (value >= 10_000) return `${Math.round(value / 1_000)}K`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(value);
}

function ClipPlayer({ uri, active, muted }: { uri: string; active: boolean; muted: boolean }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = true;
    instance.muted = true;
  });
  // Pausa feita pela pessoa; vale só para o vídeo que está na tela.
  const [userPaused, setUserPaused] = useState(false);
  useEffect(() => { if (!active) setUserPaused(false); }, [active]);
  useEffect(() => {
    // expo-video exposes `muted` as an imperative player property.
    // eslint-disable-next-line react-hooks/immutability
    player.muted = muted;
    if (active && !userPaused) player.play();
    else player.pause();
  }, [active, muted, player, userPaused]);
  return (
    <Pressable style={StyleSheet.absoluteFill} onPress={() => setUserPaused((value) => !value)} accessibilityRole="button" accessibilityLabel={userPaused ? 'Continuar vídeo' : 'Pausar vídeo'}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
      {userPaused && active ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}>
            <Play size={32} color={colors.white} fill={colors.white} />
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function ClipsScreen() {
  const router = useRouter();
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  const { width, height } = useWindowDimensions();
  const [viewportHeight, setViewportHeight] = useState(0);
  const listRef = useRef<FlatList<Post>>(null);
  const [videos, setVideos] = useState<Post[]>([]);
  const [trending, setTrending] = useState<TrendingHashtag[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeTag, setActiveTag] = useState('');
  const [feedMode, setFeedMode] = useState<'for_you' | 'following'>('for_you');
  const seedRef = useRef(Math.floor(Math.random() * 100000));
  const loadingMoreRef = useRef(false);
  const reachedEndRef = useRef(false);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [commentsPostId, setCommentsPostId] = useState<string | null>(null);
  const [muted, setMuted] = useState(true);
  const [followedIds, setFollowedIds] = useState<Set<string>>(new Set());
  const [followingBusy, setFollowingBusy] = useState(false);
  const [dismissPublishNotice, setDismissPublishNotice] = useState(false);
  const publishNotice = notice === 'hashtags-pending' && !dismissPublishNotice
    ? 'Seu vídeo foi publicado. A indexação das hashtags não terminou; não envie o mesmo vídeo novamente.'
    : '';

  const load = useCallback(async (tag: string, mode: 'for_you' | 'following') => {
    setLoading(true);
    reachedEndRef.current = false;
    try {
      if (tag) setVideos(await shortsService.getVideos(tag));
      else if (mode === 'following') setVideos(await shortsService.getFollowing());
      else {
        seedRef.current = Math.floor(Math.random() * 100000);
        setVideos(await shortsService.getForYou({ offset: 0, seed: seedRef.current }));
      }
      setActiveIndex(0);
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
    } catch {
      setVideos([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Rolando para o fim do "Para você", busca mais vídeos pelo algoritmo.
  const loadMore = useCallback(async () => {
    if (activeTag || feedMode !== 'for_you' || loadingMoreRef.current || reachedEndRef.current || videos.length === 0) return;
    loadingMoreRef.current = true;
    try {
      const more = await shortsService.getForYou({ offset: videos.length, seed: seedRef.current });
      if (more.length === 0) reachedEndRef.current = true;
      else setVideos((current) => {
        const known = new Set(current.map((post) => post.id));
        return [...current, ...more.filter((post) => !known.has(post.id))];
      });
    } catch {
      // A lista atual continua disponível.
    } finally {
      loadingMoreRef.current = false;
    }
  }, [activeTag, feedMode, videos.length]);

  useEffect(() => {
    void Promise.resolve().then(() => load(activeTag, feedMode));
    shortsService.getTrendingHashtags().then(setTrending).catch(() => setTrending([]));
  }, [activeTag, feedMode, load]);

  const selectTag = (tag: string) => {
    const cleanTag = tag.trim().replace(/^#/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    setActiveTag(cleanTag);
    setQuery(cleanTag ? `#${cleanTag}` : '');
    setActiveIndex(0);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const searchTag = () => {
    selectTag(query);
    setSearchOpen(false);
  };

  const like = async (postId: string) => {
    const current = videos.find((post) => post.id === postId);
    if (!current) return;
    setVideos((items) => items.map((post) => post.id === postId
      ? { ...post, liked_by_me: !post.liked_by_me, likes_count: Math.max(0, post.likes_count + (post.liked_by_me ? -1 : 1)) }
      : post));
    try {
      const result = await feedService.toggleLike(postId);
      setVideos((items) => items.map((post) => {
        if (post.id !== postId || post.liked_by_me === result.liked) return post;
        return { ...post, liked_by_me: result.liked, likes_count: Math.max(0, post.likes_count + (result.liked ? 1 : -1)) };
      }));
    } catch {
      void load(activeTag, feedMode);
    }
  };

  const toggleBookmark = async (postId: string) => {
    const current = videos.find((post) => post.id === postId);
    if (!current) return;
    const previous = Boolean(current.bookmarked_by_me);
    setVideos((items) => items.map((post) => post.id === postId ? { ...post, bookmarked_by_me: !previous } : post));
    try {
      const { bookmarked } = await feedService.toggleBookmark(postId);
      setVideos((items) => items.map((post) => post.id === postId ? { ...post, bookmarked_by_me: bookmarked } : post));
    } catch {
      setVideos((items) => items.map((post) => post.id === postId ? { ...post, bookmarked_by_me: previous } : post));
    }
  };

  const shareClip = async (post: Post) => {
    const author = post.author?.username ? `@${post.author.username}` : 'um criador do K';
    try {
      await Share.share({ message: `${author} publicou um vídeo curto no K${post.caption ? `: ${post.caption}` : ''}` });
    } catch {
      // Cancelar o compartilhamento não altera o vídeo.
    }
  };

  const activePost = videos[activeIndex];

  // Avisa o algoritmo quanto tempo cada vídeo ficou na tela.
  useEffect(() => {
    if (!activePost) return;
    const postId = activePost.id;
    const duration = activePost.media?.[0]?.duration_seconds ? Number(activePost.media[0].duration_seconds) : 0;
    const startedAt = Date.now();
    return () => {
      const seconds = (Date.now() - startedAt) / 1000;
      if (seconds < 2) return;
      const completed = duration > 0 ? seconds >= duration * 0.8 : seconds >= 15;
      void shortsService.recordView(postId, Math.round(seconds), completed).catch(() => undefined);
    };
  }, [activePost?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    async function checkFollow() {
      if (!activePost?.user_id) return;
      try {
        const follows = await socialService.isFollowing(activePost.user_id);
        if (alive) setFollowedIds((current) => {
          const next = new Set(current);
          if (follows) next.add(activePost.user_id);
          else next.delete(activePost.user_id);
          return next;
        });
      } catch {
        // A navegação ao perfil segue disponível mesmo se a consulta não responder.
      }
    }
    void checkFollow();
    return () => { alive = false; };
  }, [activePost?.user_id]);

  const toggleFollow = async (userId: string) => {
    if (followingBusy) return;
    setFollowingBusy(true);
    const wasFollowing = followedIds.has(userId);
    setFollowedIds((current) => {
      const next = new Set(current);
      if (wasFollowing) next.delete(userId); else next.add(userId);
      return next;
    });
    try {
      if (wasFollowing) await socialService.unfollow(userId);
      else await socialService.follow(userId);
    } catch {
      setFollowedIds((current) => {
        const next = new Set(current);
        if (wasFollowing) next.add(userId); else next.delete(userId);
        return next;
      });
    } finally {
      setFollowingBusy(false);
    }
  };

  const rowHeight = Math.max(400, viewportHeight || height - layout.tabBarHeight - 8);
  const renderItem = ({ item, index }: { item: Post; index: number }) => {
    const media = item.media?.[0];
    const tags = extractHashtags(item.caption ?? '');
    const isFollowing = followedIds.has(item.user_id);
    return (
      <View style={[styles.clipPage, { height: rowHeight, width }]}>
        <View style={[styles.videoStage, { height: rowHeight, width: Math.min(width, 760) }]}>
          {media ? <ClipPlayer uri={media.media_url} active={index === activeIndex} muted={muted} /> : <View style={styles.noVideo}><Clapperboard size={32} color={colors.textMuted} /></View>}
          <View pointerEvents="none" style={styles.topShade} />
          <View pointerEvents="none" style={styles.bottomShade} />
          <View pointerEvents="box-none" style={styles.clipOverlay}>
            <View style={styles.creatorLine}>
              <Pressable onPress={() => router.push({ pathname: '/user/[id]', params: { id: item.user_id } })} accessibilityRole="button" accessibilityLabel={`Abrir perfil de ${item.author?.username ?? 'usuário'}`}>
                <Avatar uri={item.author?.avatar_url} name={item.author?.display_name ?? item.author?.username} size={43} />
              </Pressable>
              <Pressable style={styles.creatorText} onPress={() => router.push({ pathname: '/user/[id]', params: { id: item.user_id } })}>
                <Text style={styles.creatorName} numberOfLines={1}>@{item.author?.username ?? 'usuario'}</Text>
                <Text style={styles.creatorSub}>Criador K</Text>
              </Pressable>
              {!isFollowing ? (
                <Pressable disabled={followingBusy} onPress={() => void toggleFollow(item.user_id)} style={styles.followButton} accessibilityRole="button" accessibilityLabel="Seguir criador">
                  <Text style={styles.followText}>{followingBusy ? '…' : 'Seguir'}</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.captionBlock}>
              {item.caption ? <Text style={styles.caption} numberOfLines={3}>{item.caption}</Text> : null}
              {tags.length ? (
                <View style={styles.tagsRow}>{tags.map((tag) => <Pressable key={tag} onPress={() => selectTag(tag)}><Text style={styles.tag}>#{tag}</Text></Pressable>)}</View>
              ) : null}
              <Pressable onPress={() => setMuted((value) => !value)} style={styles.audioPill} accessibilityRole="button" accessibilityLabel={muted ? 'Ativar áudio do vídeo' : 'Silenciar vídeo'}>
                {muted ? <VolumeX size={15} color={colors.white} /> : <Volume2 size={15} color={colors.white} />}
                <Text numberOfLines={1} style={styles.audioLabel}>{item.author?.username ?? 'Criador'} · áudio original</Text>
                <ArrowUpRight size={13} color="rgba(255,255,255,0.82)" />
              </Pressable>
            </View>

            <View style={styles.actionRail}>
              <Pressable style={styles.action} onPress={() => void like(item.id)} accessibilityRole="button" accessibilityLabel={item.liked_by_me ? 'Remover curtida' : 'Curtir vídeo'}>
                <Heart size={27} color={item.liked_by_me ? colors.accentBright : colors.white} fill={item.liked_by_me ? colors.accentBright : 'transparent'} strokeWidth={1.8} />
                <Text style={styles.actionCount}>{formatCount(item.likes_count)}</Text>
              </Pressable>
              <Pressable style={styles.action} onPress={() => setCommentsPostId(item.id)} accessibilityRole="button" accessibilityLabel="Comentar vídeo">
                <MessageCircle size={27} color={colors.white} strokeWidth={1.8} />
                <Text style={styles.actionCount}>{formatCount(item.comments_count)}</Text>
              </Pressable>
              <Pressable style={styles.action} onPress={() => void shareClip(item)} accessibilityRole="button" accessibilityLabel="Compartilhar vídeo">
                <Send size={26} color={colors.white} strokeWidth={1.8} />
                <Text style={styles.actionCaption}>Enviar</Text>
              </Pressable>
              <Pressable style={styles.action} onPress={() => void toggleBookmark(item.id)} accessibilityRole="button" accessibilityLabel={item.bookmarked_by_me ? 'Remover vídeo dos salvos' : 'Salvar vídeo'}>
                <Bookmark size={26} color={item.bookmarked_by_me ? '#D8B4FE' : colors.white} fill={item.bookmarked_by_me ? '#8B22E8' : 'transparent'} strokeWidth={1.8} />
                <Text style={styles.actionCaption}>{item.bookmarked_by_me ? 'Salvo' : 'Salvar'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']} onLayout={(event) => setViewportHeight(event.nativeEvent.layout.height)}>
      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={colors.accent} /><Text style={styles.emptyCopy}>Carregando vídeos...</Text></View>
      ) : videos.length ? (
        <FlatList
          ref={listRef}
          style={styles.videoList}
          data={videos}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          snapToInterval={rowHeight}
          decelerationRate="fast"
          onMomentumScrollEnd={(event) => setActiveIndex(Math.min(videos.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.y / rowHeight))))}
          getItemLayout={(_, index) => ({ length: rowHeight, offset: rowHeight * index, index })}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          windowSize={3}
          onEndReachedThreshold={1.5}
          onEndReached={() => void loadMore()}
        />
      ) : (
        <View style={styles.center}><Clapperboard size={36} color={colors.accent} /><Text style={styles.emptyTitle}>{activeTag ? `Ainda não há vídeos com #${activeTag}` : feedMode === 'following' ? 'Quem você segue ainda não postou vídeos' : 'Seu próximo vídeo pode aparecer aqui'}</Text><Text style={styles.emptyCopy}>Publique um vídeo curto e use hashtags para ajudar outras pessoas a encontrar você.</Text><Pressable onPress={() => router.push('/(tabs)/clips-create' as never)} style={styles.emptyButton}><Text style={styles.emptyButtonText}>Criar vídeo no K</Text></Pressable></View>
      )}

      <View pointerEvents="box-none" style={styles.chrome}>
        <View style={styles.header}>
          <View style={styles.titleLine}><Image source={require('../../assets/images/favicon-k.png')} style={styles.brandIcon} contentFit="contain" accessibilityLabel="K" /><Pressable onPress={() => { setActiveTag(''); setQuery(''); setFeedMode('for_you'); }} accessibilityRole="button"><Text style={[styles.tabText, feedMode === 'for_you' && !activeTag && styles.tabTextActive]}>Para você</Text></Pressable><Pressable onPress={() => { setActiveTag(''); setQuery(''); setFeedMode('following'); }} accessibilityRole="button"><Text style={[styles.tabText, feedMode === 'following' && !activeTag && styles.tabTextActive]}>Seguindo</Text></Pressable>{activeTag ? <Text style={[styles.tabText, styles.tabTextActive]}>#{activeTag}</Text> : null}</View>
          <View style={styles.headerActions}>
            <Pressable onPress={() => router.push('/(tabs)/clips-create' as never)} style={styles.headerButton} accessibilityRole="button" accessibilityLabel="Criar vídeo curto"><Camera size={22} color={colors.white} strokeWidth={1.8} /></Pressable>
            <Pressable onPress={() => setSearchOpen((value) => !value)} style={styles.headerButton} accessibilityRole="button" accessibilityLabel="Buscar vídeos e hashtags">{searchOpen ? <X size={22} color={colors.white} /> : <Search size={22} color={colors.white} strokeWidth={1.8} />}</Pressable>
          </View>
        </View>
        {searchOpen ? (
          <View style={styles.searchPanel}>
            <View style={styles.searchRow}><Search size={17} color={colors.textMuted} /><TextInput value={query} onChangeText={setQuery} onSubmitEditing={searchTag} returnKeyType="search" placeholder="Buscar #assunto" placeholderTextColor={colors.textMuted} style={styles.searchInput} autoCapitalize="none" autoCorrect={false} /><Pressable onPress={searchTag} style={styles.searchSubmit}><Text style={styles.searchAction}>Buscar</Text></Pressable></View>
            {trending.length ? <><Text style={styles.trendingTitle}>EM ALTA</Text><FlatList horizontal data={trending} keyExtractor={(item) => item.name} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.trendingContent} renderItem={({ item }) => <Pressable onPress={() => { selectTag(item.name); setSearchOpen(false); }} style={styles.tagChip}><Text style={styles.tagChipText}>#{item.name}</Text></Pressable>} /></> : null}
          </View>
        ) : null}
      </View>

      {publishNotice ? (
        <View style={styles.publishNotice} accessibilityRole="alert">
          <Text style={styles.publishNoticeText}>{publishNotice}</Text>
          <Pressable onPress={() => setDismissPublishNotice(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Fechar aviso">
            <X size={18} color={colors.white} />
          </Pressable>
        </View>
      ) : null}

      <CommentsModal visible={commentsPostId !== null} postId={commentsPostId} onClose={() => setCommentsPostId(null)} onCommentAdded={(postId) => setVideos((current) => current.map((post) => post.id === postId ? { ...post, comments_count: post.comments_count + 1 } : post))} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.black },
  videoList: { flex: 1 },
  clipPage: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.black },
  videoStage: { position: 'relative', maxWidth: 760, backgroundColor: colors.black, overflow: 'hidden' },
  noVideo: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0, height: 180, backgroundColor: 'rgba(0,0,0,0.26)' },
  bottomShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 255, backgroundColor: 'rgba(0,0,0,0.52)' },
  clipOverlay: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  tabText: { color: 'rgba(255,255,255,0.6)', fontSize: 17, fontWeight: '700', marginLeft: 14 },
  tabTextActive: { color: '#FFFFFF' },
  header: { minHeight: 54, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandIcon: { width: 32, height: 32 },
  title: { color: colors.white, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: 'rgba(8,8,10,0.12)' },
  chrome: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 },
  publishNotice: { position: 'absolute', zIndex: 12, top: 60, left: spacing.md, right: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: 'rgba(216,180,254,0.42)', backgroundColor: 'rgba(25,14,35,0.94)' },
  publishNoticeText: { flex: 1, color: colors.white, fontSize: typography.fontSize.xs, lineHeight: typography.lineHeight.sm },
  searchPanel: { marginHorizontal: spacing.md, marginTop: spacing.xs, padding: spacing.md, borderRadius: radius.lg, backgroundColor: 'rgba(10,10,12,0.9)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  searchRow: { minHeight: 42, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.full, backgroundColor: 'rgba(255,255,255,0.08)' },
  searchInput: { flex: 1, color: colors.textPrimary, fontSize: typography.fontSize.sm, paddingVertical: spacing.sm },
  searchSubmit: { paddingVertical: spacing.sm, paddingLeft: spacing.xs },
  searchAction: { color: '#D8B4FE', fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.bold },
  trendingTitle: { color: colors.textMuted, fontSize: 10, letterSpacing: 1, fontWeight: typography.fontWeight.bold, marginTop: spacing.md, marginBottom: spacing.xs },
  trendingContent: { gap: spacing.sm },
  tagChip: { paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radius.full, backgroundColor: 'rgba(255,255,255,0.09)' },
  tagChipText: { color: colors.white, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold },
  creatorLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginRight: 72, marginBottom: spacing.md },
  creatorText: { flex: 1, minWidth: 0 },
  creatorName: { color: colors.white, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold },
  creatorSub: { color: 'rgba(255,255,255,0.78)', fontSize: typography.fontSize.xs, marginTop: 2 },
  followButton: { minHeight: 34, paddingHorizontal: spacing.md, justifyContent: 'center', borderRadius: radius.full, borderWidth: 1, borderColor: 'rgba(255,255,255,0.72)', backgroundColor: 'rgba(0,0,0,0.24)' },
  followText: { color: colors.white, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.bold },
  captionBlock: { marginRight: 70, gap: spacing.sm },
  caption: { color: colors.white, fontSize: typography.fontSize.md, lineHeight: typography.lineHeight.md, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 3 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: { color: '#D8B4FE', fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold },
  audioPill: { minHeight: 34, maxWidth: '100%', alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radius.full, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', backgroundColor: 'rgba(20,20,24,0.7)' },
  audioLabel: { flexShrink: 1, color: colors.white, fontSize: typography.fontSize.xs },
  actionRail: { position: 'absolute', right: spacing.md, bottom: 106, gap: spacing.lg, alignItems: 'center' },
  action: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 4 },
  actionCount: { color: colors.white, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold, textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 3 },
  actionCaption: { color: colors.white, fontSize: 10, fontWeight: typography.fontWeight.semibold, textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 3 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  emptyTitle: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold, textAlign: 'center' },
  emptyCopy: { color: colors.textSecondary, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.md, textAlign: 'center' },
  emptyButton: { minHeight: 44, marginTop: spacing.sm, paddingHorizontal: spacing.xl, justifyContent: 'center', borderRadius: radius.full, backgroundColor: colors.accent },
  emptyButtonText: { color: colors.white, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
});
