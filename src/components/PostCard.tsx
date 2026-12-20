import { MentionText } from '@/src/components/MentionText';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import {
  Bookmark,
  Heart,
  MapPin,
  MessageCircle,
  MessageSquareQuote,
  Play,
  Send,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { VerifiedBadge } from '@/src/components/VerifiedBadge';
import { Avatar } from '@/src/components/Avatar';
import { OwnPostActions } from '@/src/components/OwnPostActions';
import { SocialFormatActions } from '@/src/components/SocialFormatActions';
import { useAuth } from '@/src/context/AuthContext';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';
import type { Post, PostMedia } from '@/src/types/database';

interface PostCardProps {
  post: Post;
  onToggleLike: (postId: string) => void;
  onToggleBookmark: (postId: string) => void;
  onOpenComments: (postId: string) => void;
  onPostUpdated: (postId: string, caption: string | null, location: string | null) => void;
  onPostDeleted: (postId: string) => void;
}

function formatTimeAgo(dateIso: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(dateIso).getTime());
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  return `${days} d`;
}

function formatCount(value: number): string {
  if (value >= 1_000_000) {
    const compact = value / 1_000_000;
    return `${compact.toFixed(compact < 10 && compact % 1 !== 0 ? 1 : 0).replace('.', ',')} mi`;
  }
  if (value >= 1_000) {
    const compact = value / 1_000;
    return `${compact.toFixed(compact < 10 && compact % 1 !== 0 ? 1 : 0).replace('.', ',')} mil`;
  }
  return String(value);
}

function PostVideoItem({
  media,
  width,
  height,
}: {
  media: PostMedia;
  width: number;
  height: number;
}) {
  const [hasError, setHasError] = useState(false);
  const player = useVideoPlayer(media.media_url, (instance) => {
    instance.loop = true;
    instance.muted = true;
  });

  if (hasError) {
    return (
      <View style={[styles.videoFallback, { width, height }]}>
        {media.thumbnail_url ? (
          <Image
            source={{ uri: media.thumbnail_url }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
          />
        ) : null}
        <View style={styles.videoFallbackOverlay}>
          <Play size={32} color={colors.white} />
          <Text style={styles.videoFallbackText}>Vídeo indisponível</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ width, height, backgroundColor: colors.black }}>
      <VideoView
        player={player}
        style={{ width, height }}
        contentFit="cover"
        nativeControls
        onFirstFrameRender={() => {
          setHasError(false);
        }}
      />
    </View>
  );
}

/**
 * Card de publicação do Feed K: suporta foto única, vídeo e carrossel paginado.
 */
export function PostCard({ post, onToggleLike, onToggleBookmark, onOpenComments, onPostUpdated, onPostDeleted }: PostCardProps) {
  const { profile: currentProfile } = useAuth();
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const defaultWidth = Math.min(windowWidth, layout.maxContentWidth);

  const [mediaWidth, setMediaWidth] = useState(defaultWidth);
  const [activeSlide, setActiveSlide] = useState(0);
  const [shareFeedback, setShareFeedback] = useState(false);

  const lastTapRef = useRef<number>(0);
  const [heartScale] = useState(() => new Animated.Value(0));
  const [heartOpacity] = useState(() => new Animated.Value(0));
  const [cardEntrance] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.timing(cardEntrance, { toValue: 1, duration: 300, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [cardEntrance]);

  const mediaList = post.media ?? [];
  const mediaHeight = Math.round(mediaWidth * 1.25);
  const author = post.author;

  const triggerHeartAnimation = useCallback(() => {
    heartScale.setValue(0.4);
    heartOpacity.setValue(1);
    Animated.sequence([
      Animated.spring(heartScale, {
        toValue: 1.15,
        friction: 5,
        useNativeDriver: true,
      }),
      Animated.timing(heartOpacity, {
        toValue: 0,
        duration: 280,
        delay: 180,
        useNativeDriver: true,
      }),
    ]).start();
  }, [heartOpacity, heartScale]);

  const handleMediaTap = useCallback(() => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      triggerHeartAnimation();
      if (!post.liked_by_me) {
        onToggleLike(post.id);
      }
      lastTapRef.current = 0;
    } else {
      lastTapRef.current = now;
    }
  }, [onToggleLike, post.id, post.liked_by_me, triggerHeartAnimation]);

  const handleCarouselScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (mediaWidth <= 0) return;
      const index = Math.round(event.nativeEvent.contentOffset.x / mediaWidth);
      if (index !== activeSlide && index >= 0 && index < mediaList.length) {
        setActiveSlide(index);
      }
    },
    [activeSlide, mediaList.length, mediaWidth],
  );

  const handleShare = useCallback(async () => {
    const message = post.caption
      ? `${author?.display_name ?? 'K'}: ${post.caption}`
      : `Confira esta publicação de @${author?.username ?? 'usuario'} no K!`;

    try {
      if (Platform.OS === 'web') {
        const nav = typeof navigator !== 'undefined' ? navigator : undefined;
        if (nav?.share) {
          await nav.share({ title: 'K', text: message });
        } else if (nav?.clipboard?.writeText) {
          await nav.clipboard.writeText(message);
          setShareFeedback(true);
          setTimeout(() => setShareFeedback(false), 1800);
        }
        return;
      }
      await Share.share({ message });
    } catch {
      // Usuário cancelou o compartilhamento
    }
  }, [author?.display_name, author?.username, post.caption]);

  const goToAuthorProfile = () => {
    router.push(`/user/${post.user_id}`);
  };

  const renderMediaItem = (item: PostMedia) => {
    if (item.media_type === 'video') {
      return <PostVideoItem key={item.id} media={item} width={mediaWidth} height={mediaHeight} />;
    }

    return (
      <Pressable key={item.id} onPress={handleMediaTap} style={{ width: mediaWidth, height: mediaHeight }}>
        <Image
          source={{ uri: item.media_url }}
          style={{ width: mediaWidth, height: mediaHeight }}
          contentFit="cover"
          transition={200}
        />
      </Pressable>
    );
  };

  return (
    <Animated.View style={[styles.card, { opacity: cardEntrance, transform: [{ translateY: cardEntrance.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}>
      {/* Cabeçalho do Post */}
      <View style={styles.header}>
        <Pressable onPress={goToAuthorProfile} style={styles.authorRow}>
          <Avatar
            uri={author?.avatar_url}
            name={author?.display_name ?? author?.username}
            size={layout.avatarSize.md}
            ring="none"
          />
          <View style={styles.authorInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.username} numberOfLines={1}>
                @{author?.username ?? 'usuario'}
              </Text>
              {author?.is_verified ? (
                <VerifiedBadge size={15} />
              ) : null}
              <Text style={styles.dot}>•</Text>
              <Text style={styles.timeText}>{formatTimeAgo(post.created_at)}</Text>
            </View>
            {post.location ? (
              <View style={styles.locationRow}>
                <MapPin size={11} color={colors.textMuted} />
                <Text style={styles.locationText} numberOfLines={1}>
                  {post.location}
                </Text>
              </View>
            ) : null}
          </View>
        </Pressable>
        {currentProfile?.id === post.user_id ? (
          <OwnPostActions post={post} onUpdated={onPostUpdated} onDeleted={onPostDeleted} />
        ) : null}
      </View>

      {/* Área de Mídia (Foto, Vídeo ou Carrossel) */}
      {mediaList.length > 0 ? (
        <View
          style={styles.mediaWrapper}
          onLayout={(e) => {
            const nextW = Math.round(e.nativeEvent.layout.width);
            if (nextW > 0 && nextW !== mediaWidth) {
              setMediaWidth(nextW);
            }
          }}
        >
          {mediaList.length === 1 ? (
            renderMediaItem(mediaList[0])
          ) : (
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onScroll={handleCarouselScroll}
              scrollEventThrottle={16}
              decelerationRate="fast"
            >
              {mediaList.map(renderMediaItem)}
            </ScrollView>
          )}

          {/* Coração animado de double-tap */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.doubleTapHeart,
              {
                opacity: heartOpacity,
                transform: [{ scale: heartScale }],
              },
            ]}
          >
            <Heart size={76} color={colors.white} fill={colors.like} />
          </Animated.View>

          {/* Contador 1/N do carrossel */}
          {mediaList.length > 1 ? (
            <View style={styles.carouselCounter}>
              <Text style={styles.carouselCounterText}>
                {activeSlide + 1}/{mediaList.length}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Indicadores de página do carrossel */}
      {mediaList.length > 1 ? (
        <View style={styles.dotsRow}>
          {mediaList.map((item, idx) => (
            <View
              key={item.id}
              style={[styles.dotIndicator, idx === activeSlide && styles.dotIndicatorActive]}
            />
          ))}
        </View>
      ) : null}

      {/* Barra de Ações */}
      <View style={styles.actionsRow}>
        <View style={styles.leftActions}>
          <Pressable
            onPress={() => onToggleLike(post.id)}
            hitSlop={8}
            accessibilityLabel={`${post.liked_by_me ? 'Descurtir' : 'Curtir'}: ${formatCount(post.likes_count)}`}
            style={({ pressed }) => [styles.actionBtn, pressed && styles.actionPressed]}
          >
            <Heart
              size={24}
              color={post.liked_by_me ? colors.like : colors.textPrimary}
              fill={post.liked_by_me ? colors.like : 'transparent'}
              strokeWidth={1.8}
            />
            <Text style={[styles.actionCount, post.liked_by_me && styles.actionCountActive]}>{formatCount(post.likes_count)}</Text>
          </Pressable>

          <Pressable
            onPress={() => onOpenComments(post.id)}
            hitSlop={8}
            accessibilityLabel={`Comentários: ${formatCount(post.comments_count)}`}
            style={({ pressed }) => [styles.actionBtn, pressed && styles.actionPressed]}
          >
            <MessageCircle size={24} color={colors.textPrimary} strokeWidth={1.8} />
            <Text style={styles.actionCount}>{formatCount(post.comments_count)}</Text>
          </Pressable>

          <Pressable onPress={() => router.push({ pathname: '/(tabs)/create', params: { quotePostId: post.id } })} hitSlop={8} accessibilityLabel="Citar publicação" style={({ pressed }) => [styles.actionBtn, pressed && styles.actionPressed]}>
            <MessageSquareQuote size={21} color={colors.textPrimary} strokeWidth={1.8} />
          </Pressable>

          <Pressable
            onPress={handleShare}
            hitSlop={8}
            style={({ pressed }) => [styles.actionBtn, pressed && styles.actionPressed]}
          >
            <Send size={22} color={colors.textPrimary} strokeWidth={1.8} />
          </Pressable>
        </View>

        {shareFeedback ? <Text style={styles.copiedText}>Copiado!</Text> : null}
        <Pressable
          onPress={() => onToggleBookmark(post.id)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={post.bookmarked_by_me ? 'Remover dos salvos' : 'Salvar publicação'}
          style={({ pressed }) => [styles.bookmarkButton, pressed && styles.actionPressed]}
        >
          <Bookmark size={23} color={post.bookmarked_by_me ? colors.accent : colors.textPrimary} fill={post.bookmarked_by_me ? colors.accent : 'transparent'} strokeWidth={1.8} />
        </Pressable>
      </View>

      {post.social?.thread ? <Text style={styles.threadLabel}>Thread · {post.social.thread.position === 0 ? 'início' : 'parte ' + (post.social.thread.position + 1)}{post.social.thread.total ? ' de ' + post.social.thread.total : ''}</Text> : null}
      {post.social?.citation?.post ? <View style={styles.quoteCard}><Text style={styles.quoteAuthor}>@{post.social.citation.post.author?.username ?? 'usuario'}</Text><Text style={styles.quoteText} numberOfLines={4}>{post.social.citation.post.caption ?? 'Publicação citada'}</Text></View> : null}
      {post.social ? <SocialFormatActions postId={post.id} poll={post.social.poll} selectedOption={post.social.poll?.selected_option_index} reposted={post.social.reposted_by_me} /> : null}
      {/* Contadores & Legenda */}
      <View style={styles.footer}>
        {post.caption ? (
          <Text style={styles.captionText}>
            <Text style={styles.captionAuthor} onPress={goToAuthorProfile}>
              @{author?.username ?? 'usuario'}{' '}
            </Text>
            <MentionText text={post.caption} />
          </Text>
        ) : null}

        {post.comments_count > 0 ? (
          <Pressable onPress={() => onOpenComments(post.id)} hitSlop={4}>
            <Text style={styles.viewCommentsText}>
              Ver {post.comments_count === 1 ? '1 comentário' : `todos os ${post.comments_count} comentários`}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingBottom: spacing.lg,
    marginBottom: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  authorRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  authorInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  username: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.bold,
    flexShrink: 1,
  },
  dot: {
    color: colors.textMuted,
    fontSize: typography.fontSize.xs,
  },
  timeText: {
    color: colors.textMuted,
    fontSize: typography.fontSize.xs,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  locationText: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.xs,
  },
  closeFriendsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.closeFriendsSoft,
    borderWidth: 1,
    borderColor: colors.closeFriends,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  closeFriendsText: {
    color: colors.closeFriends,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semibold,
  },
  mediaWrapper: {
    width: '100%',
    backgroundColor: colors.black,
    overflow: 'hidden',
    position: 'relative',
  },
  doubleTapHeart: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -38,
    marginTop: -38,
  },
  carouselCounter: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    backgroundColor: 'rgba(9, 9, 11, 0.72)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  carouselCounterText: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semibold,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: spacing.sm,
  },
  dotIndicator: {
    width: 6,
    height: 6,
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  dotIndicatorActive: {
    width: 16,
    backgroundColor: colors.accent,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  leftActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  actionBtn: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: 2,
  },
  bookmarkButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  actionCount: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  actionCountActive: { color: colors.accent },
  actionPressed: {
    opacity: 0.65,
  },
  copiedText: {
    color: colors.accent,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semibold,
  },
  threadLabel: { color: colors.accent, paddingHorizontal: spacing.lg, paddingBottom: spacing.xs, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold },
  quoteCard: { marginHorizontal: spacing.lg, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  quoteAuthor: { color: colors.textSecondary, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.bold },
  quoteText: { color: colors.textPrimary, fontSize: typography.fontSize.sm },
  footer: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
  },
  captionText: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    lineHeight: typography.lineHeight.md,
  },
  captionAuthor: {
    fontWeight: typography.fontWeight.bold,
    color: colors.textPrimary,
  },
  viewCommentsText: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    marginTop: 2,
  },
  videoFallback: {
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoFallbackOverlay: {
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: 'rgba(0,0,0,0.55)',
    padding: spacing.lg,
    borderRadius: radius.lg,
  },
  videoFallbackText: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
  },
});

