import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import {
  DEMO_CURRENT_USER_ID,
  demoProfiles,
  demoStories,
} from '@/src/services/demoData';
import {
  assertNoError,
  getOptionalUser,
  requireAuthenticatedUser,
} from '@/src/services/serviceHelpers';
import type {
  CloseFriend,
  MediaType,
  ProfileReportCategory,
  Profile,
  Story,
  StoryAudience,
  StoryOverlay,
  StoryVisualFilter,
} from '@/src/types/database';
import { normalizeStoryOverlays, normalizeStoryVisualFilter } from '@/src/utils/storyOverlays';

export interface CreateStoryParams {
  mediaUrl?: string;
  mediaPath?: string;
  mediaType: MediaType;
  caption?: string | null;
  audience?: StoryAudience;
  overlays?: StoryOverlay[];
  visualFilter?: StoryVisualFilter;
}

const demoFollowingIds = new Set<string>(['00000000-0000-0000-0000-000000000002']);
const demoBlockedIds = new Set<string>();
const demoCloseFriendIds = new Set<string>(['00000000-0000-0000-0000-000000000002']);
const demoViewedStoryIds = new Set<string>();

export const socialService = {
  async follow(targetUserId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      if (targetUserId === DEMO_CURRENT_USER_ID) return;
      if (!demoFollowingIds.has(targetUserId)) {
        demoFollowingIds.add(targetUserId);
        const me = demoProfiles[DEMO_CURRENT_USER_ID];
        const target = demoProfiles[targetUserId];
        if (me) me.following_count += 1;
        if (target) target.followers_count += 1;
      }
      return;
    }

    const user = await requireAuthenticatedUser();
    if (targetUserId === user.id) return;

    const { error } = await supabase
      .from('follows')
      .upsert(
        { follower_id: user.id, following_id: targetUserId },
        { onConflict: 'follower_id,following_id', ignoreDuplicates: true },
      );

    assertNoError(error, 'Não foi possível seguir este usuário.');
  },

  async unfollow(targetUserId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      if (demoFollowingIds.delete(targetUserId)) {
        const me = demoProfiles[DEMO_CURRENT_USER_ID];
        const target = demoProfiles[targetUserId];
        if (me) me.following_count = Math.max(0, me.following_count - 1);
        if (target) target.followers_count = Math.max(0, target.followers_count - 1);
      }
      return;
    }

    const user = await requireAuthenticatedUser();

    const { error } = await supabase
      .from('follows')
      .delete()
      .eq('follower_id', user.id)
      .eq('following_id', targetUserId);

    assertNoError(error, 'Não foi possível deixar de seguir este usuário.');
  },

  async isFollowing(targetUserId: string): Promise<boolean> {
    if (!isSupabaseConfigured) {
      return demoFollowingIds.has(targetUserId);
    }

    const user = await getOptionalUser();
    if (!user || targetUserId === user.id) return false;

    const { data, error } = await supabase
      .from('follows')
      .select('follower_id')
      .eq('follower_id', user.id)
      .eq('following_id', targetUserId)
      .maybeSingle();

    assertNoError(error, 'Não foi possível verificar se você segue este usuário.');
    return Boolean(data);
  },

  async isMutualFollowing(targetUserId: string): Promise<boolean> {
    if (!isSupabaseConfigured) return false;
    const user = await requireAuthenticatedUser();
    if (targetUserId === user.id) return false;

    const [outgoing, incoming] = await Promise.all([
      supabase.from('follows').select('follower_id').eq('follower_id', user.id).eq('following_id', targetUserId).maybeSingle(),
      supabase.from('follows').select('follower_id').eq('follower_id', targetUserId).eq('following_id', user.id).maybeSingle(),
    ]);
    assertNoError(outgoing.error, 'Não foi possível verificar o follow recíproco.');
    assertNoError(incoming.error, 'Não foi possível verificar o follow recíproco.');
    return Boolean(outgoing.data && incoming.data);
  },

  async submitProfileReport(
    targetUserId: string,
    reasonCategory: ProfileReportCategory,
    reason: string,
  ): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Denúncias exigem uma conta conectada ao servidor.');
    }
    const user = await requireAuthenticatedUser();
    const cleanReason = reason.trim();
    if (!targetUserId || targetUserId === user.id) {
      throw new Error('Não é possível denunciar este perfil.');
    }
    if (cleanReason.length > 500) {
      throw new Error('A explicação pode ter até 500 caracteres.');
    }

    const { error } = await supabase.rpc('submit_profile_report', {
      target_user_id: targetUserId,
      reason_category: reasonCategory,
      reason: cleanReason || null,
    });
    assertNoError(error, 'Não foi possível enviar a denúncia.');
  },
  async getEligibleCloseFriendProfiles(query = ''): Promise<Profile[]> {
    if (!isSupabaseConfigured) return [];
    const user = await requireAuthenticatedUser();
    const [following, followers, existing, blockedByMe, blockedMe] = await Promise.all([
      supabase.from('follows').select('following_id').eq('follower_id', user.id),
      supabase.from('follows').select('follower_id').eq('following_id', user.id),
      supabase.from('close_friends').select('friend_id').eq('user_id', user.id),
      supabase.from('blocks').select('blocked_id').eq('blocker_id', user.id),
      supabase.from('blocks').select('blocker_id').eq('blocked_id', user.id),
    ]);
    assertNoError(following.error, 'Não foi possível carregar quem você segue.');
    assertNoError(followers.error, 'Não foi possível carregar seus seguidores.');
    assertNoError(existing.error, 'Não foi possível carregar Amigos Próximos.');
    assertNoError(blockedByMe.error, 'Não foi possível carregar bloqueios.');
    assertNoError(blockedMe.error, 'Não foi possível carregar bloqueios.');

    const followerIds = new Set((followers.data ?? []).map((row) => row.follower_id as string));
    const alreadyAdded = new Set((existing.data ?? []).map((row) => row.friend_id as string));
    const blockedIds = new Set([
      ...(blockedByMe.data ?? []).map((row) => row.blocked_id as string),
      ...(blockedMe.data ?? []).map((row) => row.blocker_id as string),
    ]);
    // Sugestões: quem você segue ou quem segue você. Qualquer outra pessoa pode ser achada pela busca.
    const eligibleIds = Array.from(new Set([
      ...(following.data ?? []).map((row) => row.following_id as string),
      ...followerIds,
    ])).filter((id) => !alreadyAdded.has(id) && !blockedIds.has(id));
    if (eligibleIds.length === 0) return [];

    const { data, error } = await supabase.from('profiles').select('*').in('id', eligibleIds).order('display_name');
    assertNoError(error, 'Não foi possível carregar perfis com follow recíproco.');
    const profiles = (data ?? []) as Profile[];
    const cleanQuery = query.trim().toLocaleLowerCase();
    if (!cleanQuery) return profiles;
    return profiles.filter((profile) => profile.username.toLocaleLowerCase().includes(cleanQuery) || profile.display_name.toLocaleLowerCase().includes(cleanQuery));
  },
  async block(targetUserId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      if (targetUserId === DEMO_CURRENT_USER_ID) return;
      demoBlockedIds.add(targetUserId);
      demoFollowingIds.delete(targetUserId);
      demoCloseFriendIds.delete(targetUserId);
      return;
    }

    const user = await requireAuthenticatedUser();
    if (targetUserId === user.id) return;

    const { error } = await supabase
      .from('blocks')
      .upsert(
        { blocker_id: user.id, blocked_id: targetUserId },
        { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true },
      );

    assertNoError(error, 'Não foi possível bloquear este usuário.');
  },

  async unblock(targetUserId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      demoBlockedIds.delete(targetUserId);
      return;
    }

    const user = await requireAuthenticatedUser();

    const { error } = await supabase
      .from('blocks')
      .delete()
      .eq('blocker_id', user.id)
      .eq('blocked_id', targetUserId);

    assertNoError(error, 'Não foi possível desbloquear este usuário.');
  },

  async getProfileById(userId: string): Promise<Profile | null> {
    if (!userId.trim()) return null;

    if (!isSupabaseConfigured) {
      if (demoBlockedIds.has(userId)) return null;
      return demoProfiles[userId] ?? null;
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    assertNoError(error, 'Não foi possível carregar o perfil.');
    return data as Profile | null;
  },

  async getProfileByUsername(username: string): Promise<Profile | null> {
    const normalizedUsername = username.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_.]{2,30}$/.test(normalizedUsername)) return null;

    if (!isSupabaseConfigured) {
      return Object.values(demoProfiles).find(
        (profile) => profile.username.toLowerCase() === normalizedUsername,
      ) ?? null;
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('username', normalizedUsername)
      .maybeSingle();

    assertNoError(error, 'Não foi possível encontrar este perfil.');
    return data as Profile | null;
  },

  async getCloseFriends(): Promise<CloseFriend[]> {
    if (!isSupabaseConfigured) {
      const nowIso = new Date().toISOString();
      return Array.from(demoCloseFriendIds).map((friendId) => ({
        user_id: DEMO_CURRENT_USER_ID,
        friend_id: friendId,
        created_at: nowIso,
        friend: demoProfiles[friendId],
      }));
    }

    const user = await requireAuthenticatedUser();

    const { data, error } = await supabase
      .from('close_friends')
      .select('*, friend:profiles!close_friends_friend_id_fkey(*)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    assertNoError(error, 'Não foi possível carregar os amigos próximos.');
    return (data ?? []) as CloseFriend[];
  },

  async addCloseFriend(friendId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Adicione Amigos Próximos depois de conectar a conta ao servidor.');
    }
    const user = await requireAuthenticatedUser();
    if (friendId === user.id) return;

    const { error } = await supabase.rpc('add_mutual_close_friend', { target_user_id: friendId });
    assertNoError(error, 'Não foi possível adicionar esta pessoa aos Melhores Amigos.');
  },

  async removeCloseFriend(friendId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      demoCloseFriendIds.delete(friendId);
      return;
    }

    const user = await requireAuthenticatedUser();

    const { error } = await supabase
      .from('close_friends')
      .delete()
      .eq('user_id', user.id)
      .eq('friend_id', friendId);

    assertNoError(error, 'Não foi possível remover dos amigos próximos.');
  },

  async getStories(): Promise<Story[]> {
    if (!isSupabaseConfigured) {
      const nowMs = Date.now();
      return demoStories
        .filter((s) => !demoBlockedIds.has(s.user_id) && new Date(s.expires_at).getTime() > nowMs)
        .map((s) => ({
          ...s,
          viewed_by_me: demoViewedStoryIds.has(s.id) || Boolean(s.viewed_by_me),
        }));
    }

    const user = await getOptionalUser();

    const { data, error } = await supabase
      .from('stories')
      .select('*, author:profiles!stories_user_id_fkey(*)')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });

    assertNoError(error, 'Não foi possível carregar os stories.');

    const stories = await Promise.all(
      ((data ?? []) as Story[]).map(async (story) => {
        const normalizedStory: Story = {
          ...story,
          overlays: normalizeStoryOverlays(story.overlays),
          visual_filter: normalizeStoryVisualFilter(story.visual_filter),
        };
        if (!story.media_path || !user) return normalizedStory;
        const { data: signed, error: signedError } = await supabase.storage
          .from('stories-private')
          .createSignedUrl(story.media_path, 180);
        assertNoError(signedError, 'Não foi possível abrir a mídia privada do story.');
        if (!signed) {
          throw new Error('Não foi possível abrir a mídia privada do story.');
        }
        return { ...normalizedStory, media_url: signed.signedUrl };
      }),
    );
    if (stories.length === 0 || !user) return stories;

    const storyIds = stories.map((s) => s.id);
    const { data: viewsData } = await supabase
      .from('story_views')
      .select('story_id')
      .eq('viewer_id', user.id)
      .in('story_id', storyIds);

    const viewedIds = new Set((viewsData ?? []).map((v) => v.story_id as string));

    return stories.map((story) => ({
      ...story,
      viewed_by_me: viewedIds.has(story.id),
    }));
  },

  async createStory({
    mediaUrl,
    mediaType,
    caption = null,
    audience = 'public',
    mediaPath,
    overlays = [],
    visualFilter = 'none',
  }: CreateStoryParams): Promise<Story> {
    if (!mediaUrl && !mediaPath) {
      throw new Error('Selecione uma mídia antes de publicar o story.');
    }
    if (mediaPath && audience !== 'close_friends') {
      throw new Error('O caminho privado de mídia só pode ser usado em Stories Close Friends.');
    }
    const safeOverlays = normalizeStoryOverlays(overlays);
    const safeVisualFilter = normalizeStoryVisualFilter(visualFilter);
    if (!isSupabaseConfigured) {
      const nowMs = Date.now();
      const newStory: Story = {
        id: `demo-story-${nowMs}`,
        user_id: DEMO_CURRENT_USER_ID,
        media_url: mediaUrl ?? mediaPath ?? null,
        media_type: mediaType,
        visual_filter: safeVisualFilter,
        overlays: safeOverlays,
        caption,
        audience,
        expires_at: new Date(nowMs + 24 * 3_600_000).toISOString(),
        created_at: new Date(nowMs).toISOString(),
        author: demoProfiles[DEMO_CURRENT_USER_ID],
        viewed_by_me: false,
        views_count: 0,
      };
      demoStories.unshift(newStory);
      return newStory;
    }

    const user = await requireAuthenticatedUser();

    const { data, error } = await supabase
      .from('stories')
      .insert({
        user_id: user.id,
        media_url: mediaUrl ?? null,
        media_path: mediaPath ?? null,
        media_type: mediaType,
        visual_filter: safeVisualFilter,
        overlays: safeOverlays,
        caption,
        audience,
      })
      .select('*, author:profiles!stories_user_id_fkey(*)')
      .single();

    assertNoError(error, 'Não foi possível publicar o story.');
    return {
      ...(data as Story),
      viewed_by_me: false,
    };
  },

  /** Tira o story do ar na hora: apaga o registro e, se houver, o arquivo privado. Só o autor consegue. */
  async deleteStory(story: Pick<Story, 'id' | 'media_path'>): Promise<void> {
    if (!isSupabaseConfigured) {
      const index = demoStories.findIndex((item) => item.id === story.id);
      if (index >= 0) demoStories.splice(index, 1);
      return;
    }
    const { error } = await supabase.from('stories').delete().eq('id', story.id);
    assertNoError(error, 'Não foi possível excluir o story.');
    if (story.media_path) {
      // Limpeza do arquivo é "melhor esforço": o story já saiu do ar.
      await supabase.storage.from('stories-private').remove([story.media_path]).catch(() => undefined);
    }
  },

  /** A pessoa tem pelo menos um story ativo (que eu posso ver)? Usado para a borda da foto do perfil. */
  async hasActiveStories(userId: string): Promise<boolean> {
    if (!isSupabaseConfigured) return demoStories.some((story) => story.user_id === userId);
    const { count, error } = await supabase
      .from('stories')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gt('expires_at', new Date().toISOString());
    if (error) return false;
    return (count ?? 0) > 0;
  },

  async markStoryViewed(storyId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      demoViewedStoryIds.add(storyId);
      const target = demoStories.find((s) => s.id === storyId);
      if (target) {
        target.viewed_by_me = true;
        target.views_count = (target.views_count ?? 0) + 1;
      }
      return;
    }

    const user = await requireAuthenticatedUser();

    const { error } = await supabase
      .from('story_views')
      .upsert(
        { story_id: storyId, viewer_id: user.id },
        { onConflict: 'story_id,viewer_id', ignoreDuplicates: true },
      );

    assertNoError(error, 'Não foi possível registrar visualização do story.');
  },

  async getStoryEngagement(storyId: string): Promise<{ liked: boolean; likesCount: number; viewsCount: number }> {
    if (!isSupabaseConfigured) return { liked: false, likesCount: 0, viewsCount: 0 };
    const user = await requireAuthenticatedUser();
    const [like, likes, views] = await Promise.all([
      supabase.from('story_likes').select('story_id').eq('story_id', storyId).eq('user_id', user.id).maybeSingle(),
      supabase.from('story_likes').select('*', { count: 'exact', head: true }).eq('story_id', storyId),
      supabase.from('story_views').select('*', { count: 'exact', head: true }).eq('story_id', storyId),
    ]);
    assertNoError(like.error, 'Não foi possível carregar a curtida do story.');
    assertNoError(likes.error, 'Não foi possível carregar as curtidas do story.');
    assertNoError(views.error, 'Não foi possível carregar as visualizações do story.');
    return { liked: Boolean(like.data), likesCount: likes.count ?? 0, viewsCount: views.count ?? 0 };
  },

  async toggleStoryLike(storyId: string): Promise<{ liked: boolean; likesCount: number }> {
    if (!isSupabaseConfigured) return { liked: true, likesCount: 1 };
    const user = await requireAuthenticatedUser();
    const { data: existing, error: findError } = await supabase.from('story_likes')
      .select('story_id').eq('story_id', storyId).eq('user_id', user.id).maybeSingle();
    assertNoError(findError, 'Não foi possível verificar a curtida.');
    if (existing) {
      const { error } = await supabase.from('story_likes').delete().eq('story_id', storyId).eq('user_id', user.id);
      assertNoError(error, 'Não foi possível remover a curtida.');
    } else {
      const { error } = await supabase.from('story_likes').insert({ story_id: storyId, user_id: user.id });
      assertNoError(error, 'Não foi possível curtir este story.');
    }
    const { count, error } = await supabase.from('story_likes').select('*', { count: 'exact', head: true }).eq('story_id', storyId);
    assertNoError(error, 'Não foi possível atualizar a contagem de curtidas.');
    return { liked: !existing, likesCount: count ?? 0 };
  },

  async getStoryViewers(storyId: string): Promise<Profile[]> {
    if (!isSupabaseConfigured) return [];
    const { data, error } = await supabase.from('story_views')
      .select('viewer:profiles!story_views_viewer_id_fkey(*)')
      .eq('story_id', storyId).order('viewed_at', { ascending: false });
    assertNoError(error, 'Não foi possível carregar quem viu o story.');
    return (data ?? []).map((row) => row.viewer as unknown as Profile).filter(Boolean);
  },

  async searchProfiles(query: string): Promise<Profile[]> {
    const term = query.trim();

    if (!isSupabaseConfigured) {
      const normalizeText = (value: string): string =>
        value
          .normalize('NFD')
          .replace(/[̀-ͯ]/g, '')
          .toLowerCase();

      const candidates = Object.values(demoProfiles).filter(
        (profile) =>
          profile.id !== DEMO_CURRENT_USER_ID && !demoBlockedIds.has(profile.id),
      );

      if (!term) {
        return [...candidates]
          .sort((a, b) => b.followers_count - a.followers_count)
          .slice(0, 20);
      }

      const normalizedTerm = normalizeText(term);
      return candidates
        .filter(
          (profile) =>
            normalizeText(profile.username).includes(normalizedTerm) ||
            normalizeText(profile.display_name).includes(normalizedTerm),
        )
        .slice(0, 20);
    }

    const user = await getOptionalUser();
    // Remove caracteres que quebram a sintaxe do `.or()` do PostgREST.
    const cleanTerm = term.replace(/[,()%]/g, '').trim();

    let builder = supabase.from('profiles').select('*');
    if (user) {
      builder = builder.neq('id', user.id);
    }

    if (!cleanTerm) {
      builder = builder.order('followers_count', { ascending: false }).limit(20);
    } else {
      builder = builder
        .or(`username.ilike.%${cleanTerm}%,display_name.ilike.%${cleanTerm}%`)
        .limit(20);
    }

    const { data, error } = await builder;

    assertNoError(error, 'Não foi possível buscar usuários.');
    return (data ?? []) as Profile[];
  },

  async getSuggestedProfiles(limit = 5): Promise<Profile[]> {
    const safeLimit = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 5;

    if (!isSupabaseConfigured) {
      return Object.values(demoProfiles)
        .filter(
          (profile) =>
            profile.id !== DEMO_CURRENT_USER_ID && !demoBlockedIds.has(profile.id),
        )
        .sort((a, b) => b.followers_count - a.followers_count)
        .slice(0, safeLimit);
    }

    const user = await getOptionalUser();

    let builder = supabase.from('profiles').select('*');
    if (user) {
      builder = builder.neq('id', user.id);
    }
    builder = builder.order('followers_count', { ascending: false }).limit(safeLimit);

    const { data, error } = await builder;

    assertNoError(error, 'Não foi possível carregar sugestões de perfis.');
    return (data ?? []) as Profile[];
  },
};


