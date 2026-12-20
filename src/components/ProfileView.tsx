import { HighlightsRow } from '@/src/components/HighlightsRow';
import { SuperfanButton } from '@/src/components/SuperfanButton';
import { VerifiedBadge } from '@/src/components/VerifiedBadge';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  Ban,
  Film,
  Grid3X3,
  Layers,
  Link as LinkIcon,
  MessageCircle,
  Pencil,
  ShieldOff,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/src/components/Avatar';
import { AccountSettingsButton } from '@/src/components/AccountSettingsButton';
import { ProfileActionMenu } from '@/src/components/ProfileActionMenu';
import { ProfileReportModal } from '@/src/components/ProfileReportModal';
import { CommentsModal } from '@/src/components/CommentsModal';
import { PostCard } from '@/src/components/PostCard';
import { useAuth } from '@/src/context/AuthContext';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { authService } from '@/src/services/authService';
import { chatService } from '@/src/services/chatService';
import { feedService } from '@/src/services/feedService';
import { socialService } from '@/src/services/socialService';
import { socialFormatsService } from '@/src/services/socialFormatsService';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';
import type { Post, Profile } from '@/src/types/database';

interface ProfileViewProps {
  userId?: string;
  showBackButton?: boolean;
}

async function fetchUserPosts(userId: string): Promise<Post[]> {
  if (!isSupabaseConfigured) {
    const all = await feedService.getFeedPosts({ page: 0, limit: 50 });
    return all.filter((p) => p.user_id === userId);
  }

  const { data, error } = await supabase
    .from('posts')
    .select(
      `
      *,
      author:profiles!posts_user_id_fkey(*),
      media:post_media(*)
    `,
    )
    .eq('user_id', userId)
    .eq('is_archived', false)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  const posts = ((data ?? []) as Post[]).map((post) => ({
    ...post,
    media: [...(post.media ?? [])].sort((a, b) => a.order_index - b.order_index),
  }));;
  const { data: { user } } = await supabase.auth.getUser();
  if (user && posts.length) {
    const { data: bookmarks } = await supabase.from('post_bookmarks')
      .select('post_id').eq('user_id', user.id).in('post_id', posts.map((post) => post.id));
    const savedIds = new Set((bookmarks ?? []).map((row) => row.post_id as string));
    posts.forEach((post) => { post.bookmarked_by_me = savedIds.has(post.id); });
  }
  return socialFormatsService.hydratePosts(posts);
}

/**
 * Componente compartilhado de Perfil (usado no próprio perfil e no perfil de terceiros).
 */
export function ProfileView({ userId, showBackButton = false }: ProfileViewProps) {
  const router = useRouter();
  const { editProfile: editProfileParam } = useLocalSearchParams<{ editProfile?: string }>();
  const editParamHandled = useRef(false);
  const { width: windowWidth } = useWindowDimensions();
  const { profile: currentProfile, refreshProfile } = useAuth();

  const targetUserId = userId ?? currentProfile?.id ?? '';
  const isOwnProfile = Boolean(currentProfile?.id && targetUserId === currentProfile.id);

  const [profile, setProfile] = useState<Profile | null>(
    isOwnProfile ? currentProfile : null,
  );
  const [posts, setPosts] = useState<Post[]>([]);
  const [isFollowing, setIsFollowing] = useState(false);
  const [hasActiveStory, setHasActiveStory] = useState(false);
  const [isMutualFollow, setIsMutualFollow] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modal de edição de perfil
  const [editVisible, setEditVisible] = useState(false);
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [editAvatarUri, setEditAvatarUri] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Modal de detalhe de postagem
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [commentsPostId, setCommentsPostId] = useState<string | null>(null);

  const isDesktop = Platform.OS === 'web' && windowWidth >= 900;
  const desktopShellWidth = Math.min(935, windowWidth - (windowWidth >= 1264 ? 244 : 76) - 48);
  const contentWidth = isDesktop ? desktopShellWidth : Math.min(windowWidth, layout.maxContentWidth);
  const gridTileSize = isDesktop ? Math.floor((desktopShellWidth - 8) / 3) : Math.floor((contentWidth - 4) / 3);

  const loadData = useCallback(async () => {
    if (!targetUserId) {
      setLoading(false);
      return;
    }

    setError(null);
    try {
      const [loadedProfile, loadedPosts] = await Promise.all([
        isOwnProfile
          ? authService.getCurrentProfile()
          : socialService.getProfileById(targetUserId),
        fetchUserPosts(targetUserId),
      ]);

      setProfile(loadedProfile);
      setPosts(loadedPosts);

      if (!isOwnProfile && loadedProfile) {
        const [followingState, mutualFollowState] = await Promise.all([
          socialService.isFollowing(targetUserId),
          socialService.isMutualFollowing(targetUserId),
        ]);
        setIsFollowing(followingState);
        setIsMutualFollow(mutualFollowState);
        setIsBlocked(false);
      } else if (!isOwnProfile && !loadedProfile) {
        setIsBlocked(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar perfil.');
    } finally {
      setLoading(false);
    }
  }, [isOwnProfile, targetUserId]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  useEffect(() => {
    if (!isOwnProfile || !currentProfile) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setProfile(currentProfile);
    });
    return () => { active = false; };
  }, [currentProfile, isOwnProfile]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleFollowToggle = async () => {
    if (!profile || actionLoading) return;
    setActionLoading(true);
    try {
      if (isFollowing) {
        await socialService.unfollow(profile.id);
        setIsFollowing(false);
        setIsMutualFollow(false);
        setProfile((prev) =>
          prev
            ? { ...prev, followers_count: Math.max(0, prev.followers_count - 1) }
            : prev,
        );
      } else {
        await socialService.follow(profile.id);
        setIsFollowing(true);
        setIsMutualFollow(await socialService.isMutualFollowing(profile.id));
        setProfile((prev) =>
          prev ? { ...prev, followers_count: prev.followers_count + 1 } : prev,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar seguidor.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleBlockToggle = async () => {
    if (!targetUserId || actionLoading) return;
    setActionLoading(true);
    try {
      if (isBlocked) {
        await socialService.unblock(targetUserId);
        setIsBlocked(false);
        await loadData();
      } else {
        await socialService.block(targetUserId);
        setIsBlocked(true);
        setIsFollowing(false);
        setIsMutualFollow(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar bloqueio.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAddCloseFriend = async () => {
    if (!profile || actionLoading) return;
    setActionLoading(true);
    setActionMessage(null);
    try {
      await socialService.addCloseFriend(profile.id);
      setActionMessage({ text: 'Adicionado ou já incluído nos Amigos Próximos dos Stories.', isError: false });
    } catch (err) {
      setActionMessage({ text: err instanceof Error ? err.message : 'Não foi possível adicionar aos Amigos Próximos.', isError: true });
    } finally {
      setActionLoading(false);
    }
  };
  const handleOpenDirect = async () => {
    if (!profile || actionLoading) return;
    setActionLoading(true);
    try {
      const conv = await chatService.getOrCreateConversation(profile.id);
      router.push(`/chat/${conv.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível abrir a conversa.');
    } finally {
      setActionLoading(false);
    }
  };

  const openEditModal = useCallback(() => {
    if (!profile) return;
    setEditName(profile.display_name ?? '');
    setEditUsername(profile.username ?? '');
    setEditBio(profile.bio ?? '');
    setEditWebsite(profile.website ?? '');
    setEditAvatarUri(profile.avatar_url ?? null);
    setEditError(null);
    setEditVisible(true);
  }, [profile]);

  useEffect(() => {
    if (editProfileParam !== '1') {
      editParamHandled.current = false;
      return;
    }
    if (isOwnProfile && profile && !editParamHandled.current) {
      editParamHandled.current = true;
      openEditModal();
      router.setParams({ editProfile: undefined });
    }
  }, [editProfileParam, isOwnProfile, openEditModal, profile, router]);

  const handlePickAvatar = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setEditError('Permita o acesso à galeria para alterar o avatar.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });

    if (!result.canceled && result.assets[0]?.uri) {
      setEditAvatarUri(result.assets[0].uri);
    }
  };

  const handleSaveEdit = async () => {
    if (!profile || savingEdit) return;
    const cleanUsername = editUsername.trim().toLowerCase().replace(/[^a-z0-9._]/g, '');
    if (!cleanUsername) {
      setEditError('Informe um nome de usuário válido.');
      return;
    }

    setSavingEdit(true);
    setEditError(null);
    try {
      let avatarUrl = profile.avatar_url;
      if (editAvatarUri && editAvatarUri !== profile.avatar_url) {
        avatarUrl = await feedService.uploadMedia({
          uri: editAvatarUri,
          bucket: 'avatars',
          mediaType: 'image',
        });
      }

      const updated = await authService.updateProfile({
        display_name: editName.trim() || cleanUsername,
        username: cleanUsername,
        bio: editBio.trim() || null,
        website: editWebsite.trim() || null,
        avatar_url: avatarUrl,
      });

      setProfile(updated);
      await refreshProfile();
      setEditVisible(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleLike = async (postId: string) => {
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const nextLiked = !p.liked_by_me;
        const updated = {
          ...p,
          liked_by_me: nextLiked,
          likes_count: Math.max(0, p.likes_count + (nextLiked ? 1 : -1)),
        };
        if (selectedPost?.id === postId) setSelectedPost(updated);
        return updated;
      }),
    );

    try {
      await feedService.toggleLike(postId);
    } catch {
      // Silencia erro
    }
  };

  const handleToggleBookmark = async (postId: string) => {
    const current = posts.find((post) => post.id === postId) ?? selectedPost;
    const previous = Boolean(current?.bookmarked_by_me);
    const next = !previous;
    setPosts((items) => items.map((post) => post.id === postId ? { ...post, bookmarked_by_me: next } : post));
    setSelectedPost((post) => post?.id === postId ? { ...post, bookmarked_by_me: next } : post);
    try {
      const { bookmarked } = await feedService.toggleBookmark(postId);
      setPosts((items) => items.map((post) => post.id === postId ? { ...post, bookmarked_by_me: bookmarked } : post));
      setSelectedPost((post) => post?.id === postId ? { ...post, bookmarked_by_me: bookmarked } : post);
    } catch (err) {
      setPosts((items) => items.map((post) => post.id === postId ? { ...post, bookmarked_by_me: previous } : post));
      setSelectedPost((post) => post?.id === postId ? { ...post, bookmarked_by_me: previous } : post);
      setActionMessage({ text: err instanceof Error ? err.message : 'Não foi possível salvar esta publicação.', isError: true });
    }
  };

  const handlePostUpdated = useCallback((postId: string, caption: string | null, location: string | null) => {
    setPosts((prev) => prev.map((post) => post.id === postId ? { ...post, caption, location } : post));
    setSelectedPost((prev) => prev && prev.id === postId ? { ...prev, caption, location } : prev);
  }, []);

  const handlePostDeleted = useCallback((postId: string) => {
    setPosts((prev) => prev.filter((post) => post.id !== postId));
    setSelectedPost((prev) => prev?.id === postId ? null : prev);
  }, []);
  // A borda da foto só aparece quando a pessoa tem story ativo (como no Instagram).
  useEffect(() => {
    if (!profile?.id) { setHasActiveStory(false); return; }
    let active = true;
    void socialService.hasActiveStories(profile.id).then((value) => { if (active) setHasActiveStory(value); }).catch(() => undefined);
    return () => { active = false; };
  }, [profile?.id]);

  const openProfileStories = () => {
    if (!profile || !hasActiveStory) return;
    router.push({ pathname: '/story-viewer', params: { userId: profile.id } });
  };

  const renderAvatar = (size: number) => (
    <Pressable onPress={openProfileStories} disabled={!hasActiveStory} accessibilityRole={hasActiveStory ? 'button' : undefined} accessibilityLabel={hasActiveStory ? 'Ver stories' : undefined}>
      <Avatar uri={profile?.avatar_url} name={profile?.display_name ?? profile?.username} size={size} ring={hasActiveStory ? 'gradient' : 'none'} />
    </Pressable>
  );

  const renderMenu = (variant: 'chevron' | 'dots') => isOwnProfile ? (
    <ProfileActionMenu
      variant={variant}
      onBlock={handleBlockToggle}
      onRequestVerification={() => router.push('/verification-request' as never)}
      isOwnProfile
      isVerified={Boolean(profile?.is_verified)}
      following={false}
      mutualFollow={false}
      reportBackendReady={true}
      closeFriendsMutualFollowPolicyReady={true}
    />
  ) : !isBlocked ? (
    <ProfileActionMenu
      variant={variant}
      onBlock={handleBlockToggle}
      onReport={() => setReportModalVisible(true)}
      onAddCloseFriend={handleAddCloseFriend}
      onUnfollow={() => { void handleFollowToggle(); }}
      following={isFollowing}
      mutualFollow={isMutualFollow}
      reportBackendReady={true}
      closeFriendsMutualFollowPolicyReady={true}
    />
  ) : null;

  /** Botões do desktop: mesma altura, fonte e proporção do Instagram (Seguir | Enviar mensagem). */
  const renderDesktopButtons = () => isOwnProfile ? (
    <View style={styles.dBtnRow}>
      <Pressable onPress={openEditModal} style={({ pressed }) => [styles.dBtn, styles.dBtnSecondary, { flex: 1 }, pressed && { opacity: 0.8 }]} accessibilityRole="button">
        <Text style={styles.dBtnText}>Editar perfil</Text>
      </Pressable>
      <Pressable onPress={() => router.push('/superfan' as never)} style={({ pressed }) => [styles.dBtn, styles.dBtnSecondary, { flex: 1 }, pressed && { opacity: 0.8 }]} accessibilityRole="button">
        <Text style={styles.dBtnText}>Assinatura Superfã</Text>
      </Pressable>
    </View>
  ) : (
    <View style={styles.dBtnRow}>
      <Pressable onPress={handleFollowToggle} disabled={actionLoading} style={({ pressed }) => [styles.dBtn, isFollowing ? styles.dBtnSecondary : styles.dBtnPrimary, { flex: 1 }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <Text style={styles.dBtnText}>{isFollowing ? 'Seguindo' : 'Seguir'}</Text>
      </Pressable>
      <Pressable onPress={handleOpenDirect} disabled={actionLoading} style={({ pressed }) => [styles.dBtn, styles.dBtnSecondary, { flex: 1.2 }, pressed && { opacity: 0.8 }]} accessibilityRole="button">
        <Text style={styles.dBtnText}>Enviar mensagem</Text>
      </Pressable>
    </View>
  );

  const renderActions = (desktop: boolean) => (
isOwnProfile ? (
          <View style={[styles.actionsRow, desktop && styles.actionsRowDesktop]}>
            <Pressable
              onPress={openEditModal}
              style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.8 }]}
            >
              <Pencil size={15} color={colors.textPrimary} />
              <Text style={styles.secondaryBtnText}>Editar perfil</Text>
            </Pressable>
            <ProfileActionMenu
              onBlock={handleBlockToggle}
              onRequestVerification={() => router.push('/verification-request' as never)}
              isOwnProfile
              isVerified={Boolean(profile?.is_verified)}
              following={false}
              mutualFollow={false}
              reportBackendReady={true}
              closeFriendsMutualFollowPolicyReady={true}
            />
          </View>
        ) : (
          <View style={[styles.actionsRow, desktop && styles.actionsRowDesktop]}>
            <Pressable
              onPress={handleFollowToggle}
              disabled={actionLoading}
              style={({ pressed }) => [
                isFollowing ? styles.secondaryBtn : styles.primaryBtn,
                pressed && { opacity: 0.85 },
              ]}
            >
              {isFollowing ? (
                <>
                  <UserCheck size={15} color={colors.textPrimary} />
                  <Text style={styles.secondaryBtnText}>Seguindo</Text>
                </>
              ) : (
                <>
                  <UserPlus size={15} color={colors.white} />
                  <Text style={styles.primaryBtnText}>Seguir</Text>
                </>
              )}
            </Pressable>
            {!isBlocked ? (
              <ProfileActionMenu
                onBlock={handleBlockToggle}
                onReport={() => setReportModalVisible(true)}
                onAddCloseFriend={handleAddCloseFriend}
                onUnfollow={() => { void handleFollowToggle(); }}
                following={isFollowing}
                mutualFollow={isMutualFollow}
                reportBackendReady={true}
                closeFriendsMutualFollowPolicyReady={true}
              />
            ) : null}

            <Pressable
              onPress={handleOpenDirect}
              disabled={actionLoading}
              style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.8 }]}
            >
              <MessageCircle size={15} color={colors.textPrimary} />
              <Text style={styles.secondaryBtnText}>Direct</Text>
            </Pressable>
          </View>
        )
  );

  /** Perfil no computador, igual ao Instagram web: foto à esquerda; usuário, nome, números e bio à direita; botões embaixo. */
  const renderDesktopHeader = () => {
    if (!profile) return null;
    return (
      <View style={styles.dSection}>
        <View style={styles.dTop}>
          <View style={styles.dAvatarCol}>{renderAvatar(150)}</View>
          <View style={styles.dInfoCol}>
            <View style={styles.dUserRow}>
              <Text style={styles.dUsername} numberOfLines={1}>{profile.username}</Text>
              {profile.is_verified ? <VerifiedBadge size={18} /> : null}
              {renderMenu('dots')}
              {isOwnProfile ? <AccountSettingsButton /> : null}
            </View>
            <Text style={styles.dName}>{profile.display_name}</Text>
            <View style={styles.dStats}>
              <Text style={styles.dStat}><Text style={styles.dStatNum}>{posts.length || profile.posts_count}</Text> posts</Text>
              <Text style={styles.dStat}><Text style={styles.dStatNum}>{profile.followers_count}</Text> seguidores</Text>
              <Text style={styles.dStat}><Text style={styles.dStatNum}>{profile.following_count}</Text> seguindo</Text>
            </View>
            {profile.bio ? <Text style={styles.dBio}>{profile.bio}</Text> : null}
            {profile.website ? (
              <View style={styles.websiteRow}>
                <LinkIcon size={13} color={colors.textPrimary} />
                <Text style={styles.dLink}>{profile.website}</Text>
              </View>
            ) : null}
          </View>
        </View>
        {renderDesktopButtons()}
        {actionMessage ? <Text accessibilityRole="alert" style={actionMessage.isError ? styles.errorText : styles.successText}>{actionMessage.text}</Text> : null}
        {isOwnProfile ? null : <SuperfanButton userId={profile.id} isOwn={false} />}
        <HighlightsRow userId={profile.id} />
        <View style={styles.dTabs}>
          <View style={styles.dTab}>
            <Grid3X3 size={12} color={colors.textPrimary} />
            <Text style={styles.dTabText}>PUBLICAÇÕES</Text>
          </View>
        </View>
      </View>
    );
  };

  const renderProfileHeader = () => {
    if (!profile) return null;

    if (isDesktop) return renderDesktopHeader();

    return (
      <View style={styles.profileInfoSection}>
        <View style={styles.topRow}>
          {renderAvatar(layout.avatarSize.xl)}

          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{posts.length || profile.posts_count}</Text>
              <Text style={styles.statLabel}>Posts</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{profile.followers_count}</Text>
              <Text style={styles.statLabel}>Seguidores</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{profile.following_count}</Text>
              <Text style={styles.statLabel}>Seguindo</Text>
            </View>
          </View>
        </View>

        <View style={styles.bioBlock}>
          <View style={styles.displayNameRow}>
            <Text style={styles.displayName}>{profile.display_name}</Text>
          </View>
          {profile.bio ? <Text style={styles.bioText}>{profile.bio}</Text> : null}
          {profile.website ? (
            <View style={styles.websiteRow}>
              <LinkIcon size={13} color={colors.accent} />
              <Text style={styles.websiteText}>{profile.website}</Text>
            </View>
          ) : null}
        </View>

        <SuperfanButton userId={profile.id} isOwn={isOwnProfile} />
        <HighlightsRow userId={profile.id} />

        {renderActions(false)}
        {actionMessage ? <Text accessibilityRole="alert" style={actionMessage.isError ? styles.errorText : styles.successText}>{actionMessage.text}</Text> : null}

        <View style={styles.gridHeader}>
          <Grid3X3 size={16} color={colors.textPrimary} />
          <Text style={styles.gridHeaderText}>Publicações</Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={[styles.centeredShell, isDesktop && { maxWidth: 935, paddingTop: spacing.xl }]}>
        {/* Header Superior */}
        {isDesktop ? null : <View style={styles.header}>
          <View style={styles.headerLeft}>
            {showBackButton ? (
              <Pressable onPress={() => router.back()} hitSlop={8} style={styles.iconBtn}>
                <ArrowLeft size={22} color={colors.textPrimary} />
              </Pressable>
            ) : null}
            <Text style={styles.headerUsername} numberOfLines={1}>
              @{profile?.username ?? 'perfil'}
            </Text>
            {profile?.is_verified ? <VerifiedBadge size={16} /> : null}
          </View>

          <View style={styles.headerRight}>
            {isOwnProfile ? <AccountSettingsButton /> : isBlocked ? (
              <Pressable onPress={handleBlockToggle} hitSlop={8} style={styles.iconBtn} accessibilityLabel={isBlocked ? "Desbloquear usuário" : "Bloquear usuário"}>
                {isBlocked ? <ShieldOff size={20} color={colors.closeFriends} /> : <Ban size={20} color={colors.danger} />}
              </Pressable>
            ) : null}
          </View>
        </View>}

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : isBlocked ? (
          <View style={styles.centerBox}>
            <Ban size={36} color={colors.danger} />
            <Text style={styles.blockedTitle}>Usuário bloqueado</Text>
            <Text style={styles.blockedSubtitle}>
              Desbloqueie para visualizar o perfil e as publicações novamente.
            </Text>
            <Pressable onPress={handleBlockToggle} style={styles.primaryBtnCompact}>
              <Text style={styles.primaryBtnText}>Desbloquear</Text>
            </Pressable>
          </View>
        ) : !profile ? (
          <View style={styles.centerBox}>
            <Text style={styles.blockedTitle}>Perfil não encontrado</Text>
            {error ? <Text style={styles.blockedSubtitle}>{error}</Text> : null}
          </View>
        ) : (
          <FlatList
            data={posts}
            keyExtractor={(item) => item.id}
            numColumns={3}
            ListHeaderComponent={renderProfileHeader}
            columnWrapperStyle={[styles.gridRow, isDesktop && { gap: 4, marginBottom: 4 }]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={colors.accent}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyGrid}>
                <Text style={styles.emptyGridText}>Nenhuma publicação ainda.</Text>
              </View>
            }
            renderItem={({ item }) => {
              const firstMedia = item.media?.[0];
              const isCarousel = (item.media?.length ?? 0) > 1;
              const isVideo = firstMedia?.media_type === 'video';

              return (
                <Pressable
                  onPress={() => setSelectedPost(item)}
                  style={[
                    styles.gridTile,
                    { width: gridTileSize, height: gridTileSize },
                  ]}
                >
                  {firstMedia?.media_url ? (
                    <Image
                      source={{ uri: firstMedia.thumbnail_url ?? firstMedia.media_url }}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                    />
                  ) : (
                    <View style={styles.textOnlyTile}>
                      <Text style={styles.textOnlyTileLabel} numberOfLines={3}>
                        {item.caption ?? 'Post'}
                      </Text>
                    </View>
                  )}

                  {isCarousel ? (
                    <View style={styles.tileBadge}>
                      <Layers size={14} color={colors.white} />
                    </View>
                  ) : isVideo ? (
                    <View style={styles.tileBadge}>
                      <Film size={14} color={colors.white} />
                    </View>
                  ) : null}
                </Pressable>
              );
            }}
          />
        )}
      </View>

      {/* Modal Editar Perfil */}
      <Modal
        visible={editVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Editar perfil</Text>
              <Pressable onPress={() => setEditVisible(false)} hitSlop={8}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.modalForm}>
              <Pressable onPress={handlePickAvatar} style={styles.avatarEditRow}>
                <Avatar
                  uri={editAvatarUri}
                  name={editName || editUsername}
                  size={layout.avatarSize.lg}
                  ring="none"
                />
                <Text style={styles.changeAvatarText}>Alterar foto de perfil</Text>
              </Pressable>

              {editError ? <Text style={styles.errorText}>{editError}</Text> : null}

              <Text style={styles.fieldLabel}>Nome</Text>
              <TextInput
                value={editName}
                onChangeText={setEditName}
                placeholder="Seu nome"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>Usuário</Text>
              <TextInput
                value={editUsername}
                onChangeText={setEditUsername}
                placeholder="usuario"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                style={styles.input}
              />

              <Text style={styles.fieldLabel}>Bio</Text>
              <TextInput
                value={editBio}
                onChangeText={setEditBio}
                placeholder="Fale um pouco sobre você"
                placeholderTextColor={colors.textMuted}
                multiline
                style={[styles.input, styles.bioInput]}
              />

              <Text style={styles.fieldLabel}>Site</Text>
              <TextInput
                value={editWebsite}
                onChangeText={setEditWebsite}
                placeholder="https://..."
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                style={styles.input}
              />

              <Pressable
                onPress={handleSaveEdit}
                disabled={savingEdit}
                style={({ pressed }) => [
                  styles.saveBtn,
                  pressed && { opacity: 0.85 },
                ]}
              >
                {savingEdit ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.primaryBtnText}>Salvar alterações</Text>
                )}
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal Detalhe da Publicação */}
      <Modal
        visible={selectedPost !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedPost(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.postModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Publicação</Text>
              <Pressable onPress={() => setSelectedPost(null)} hitSlop={8}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>
            <ScrollView>
              {selectedPost ? (
                <PostCard
                  post={selectedPost}
                  onToggleLike={handleToggleLike}
                  onToggleBookmark={handleToggleBookmark}
                  onOpenComments={(id) => setCommentsPostId(id)}
                  onPostUpdated={handlePostUpdated}
                  onPostDeleted={handlePostDeleted}
                />
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
      {!isOwnProfile && profile ? (
        <ProfileReportModal
          targetUserId={profile.id}
          visible={reportModalVisible}
          onClose={() => setReportModalVisible(false)}
        />
      ) : null}

      <CommentsModal
        visible={commentsPostId !== null}
        postId={commentsPostId}
        onClose={() => setCommentsPostId(null)}
        onCommentAdded={(id) => {
          setPosts((prev) =>
            prev.map((p) =>
              p.id === id ? { ...p, comments_count: p.comments_count + 1 } : p,
            ),
          );
          setSelectedPost((prev) =>
            prev && prev.id === id
              ? { ...prev, comments_count: prev.comments_count + 1 }
              : prev,
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  actionsRowDesktop: { alignSelf: 'flex-start', paddingHorizontal: 0, paddingVertical: 0, marginTop: 0, gap: 8, flex: 0 },
  dSection: { paddingBottom: spacing.sm },
  dTop: { flexDirection: 'row', gap: 72, paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.lg },
  dAvatarCol: { width: 150, alignItems: 'center' },
  dInfoCol: { flex: 1, gap: 10 },
  dUserRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  dUsername: { color: colors.textPrimary, fontSize: 20, lineHeight: 24, fontWeight: '600', maxWidth: 300 },
  dName: { color: colors.textPrimary, fontSize: 14, lineHeight: 18 },
  dStats: { flexDirection: 'row', gap: 40 },
  dStat: { color: colors.textPrimary, fontSize: 16, lineHeight: 20 },
  dStatNum: { fontWeight: '600' },
  dBio: { color: colors.textPrimary, fontSize: 14, lineHeight: 18 },
  dLink: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  dBtnRow: { flexDirection: 'row', gap: 8, paddingHorizontal: spacing.xl, paddingBottom: spacing.lg },
  dBtn: { height: 38, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  dBtnPrimary: { backgroundColor: colors.accent },
  dBtnSecondary: { backgroundColor: '#25252B' },
  dBtnText: { color: colors.white, fontSize: 14, fontWeight: '600' },
  dTabs: { borderTopWidth: 1, borderTopColor: colors.borderSubtle, alignItems: 'center', marginTop: spacing.sm },
  dTab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.white, marginTop: -1 },
  dTabText: { color: colors.textPrimary, fontSize: 12, fontWeight: '600', letterSpacing: 1 },
  handleText: { color: colors.textSecondary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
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
  },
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
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerUsername: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
  },
  iconBtn: {
    padding: spacing.xs,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxxl,
    gap: spacing.md,
  },
  blockedTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
  },
  blockedSubtitle: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    textAlign: 'center',
  },
  profileInfoSection: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    gap: spacing.lg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  statsRow: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
    gap: 2,
  },
  statValue: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.extrabold,
  },
  statLabel: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.xs,
  },
  bioBlock: {
    gap: spacing.xs,
  },
  displayNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  displayName: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.bold,
  },
  bioText: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.sm,
    lineHeight: typography.lineHeight.sm,
  },
  websiteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  websiteText: {
    color: colors.accent,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  primaryBtn: {
    flex: 1,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  primaryBtnCompact: {
    height: 40,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: colors.white,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  secondaryBtn: {
    flex: 1,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  secondaryBtnText: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  closeFriendsBtn: {
    flex: 1,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.closeFriendsSoft,
    borderWidth: 1,
    borderColor: colors.closeFriends,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  closeFriendsBtnText: {
    color: colors.closeFriends,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  dangerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    marginHorizontal: -spacing.lg,
  },
  gridHeaderText: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  gridRow: {
    gap: 2,
    marginBottom: 2,
  },
  gridTile: {
    backgroundColor: colors.surfaceElevated,
    position: 'relative',
    overflow: 'hidden',
  },
  textOnlyTile: {
    flex: 1,
    padding: spacing.sm,
    justifyContent: 'center',
  },
  textOnlyTileLabel: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.xs,
  },
  tileBadge: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    backgroundColor: 'rgba(9, 9, 11, 0.72)',
    borderRadius: radius.xs,
    padding: 4,
  },
  emptyGrid: {
    paddingVertical: spacing.xxxl,
    alignItems: 'center',
  },
  emptyGridText: {
    color: colors.textMuted,
    fontSize: typography.fontSize.sm,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: layout.maxContentWidth - 80,
    maxHeight: '88%',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  postModalCard: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  modalTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
  },
  modalForm: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  avatarEditRow: {
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  changeAvatarText: {
    color: colors.accent,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semibold,
  },
  input: {
    height: 44,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
  },
  bioInput: {
    height: 88,
    paddingTop: spacing.sm,
    textAlignVertical: 'top',
  },
  successText: {
    color: colors.success,
    fontSize: typography.fontSize.sm,
  },
  errorText: {
    color: colors.danger,
    fontSize: typography.fontSize.sm,
  },
  saveBtn: {
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
  },
});











