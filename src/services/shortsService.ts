import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { assertNoError, requireAuthenticatedUser } from '@/src/services/serviceHelpers';
import { feedService } from '@/src/services/feedService';
import type { Post } from '@/src/types/database';

export interface TrendingHashtag {
  name: string;
  videosCount: number;
}

export interface CreateShortVideoResult {
  post: Post;
  hashtagsIndexed: boolean;
}

export function extractHashtags(text: string): string[] {
  return [...new Set(Array.from(text.matchAll(/#([\p{L}\p{N}_]{1,50})/gu), (match) =>
    match[1].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(),
  ))].slice(0, 10);
}

const POST_SELECT = '*, author:profiles!posts_user_id_fkey(*), media:post_media(*)';

function onlyVideos(posts: Post[]): Post[] {
  return posts
    .map((post) => ({ ...post, media: (post.media ?? []).filter((item) => item.media_type === 'video').sort((a, b) => a.order_index - b.order_index) }))
    .filter((post) => (post.media?.length ?? 0) > 0);
}

/** Marca quais vídeos a pessoa já curtiu ou salvou, para o coração e o marcador abrirem corretos. */
async function withMyReactions(posts: Post[]): Promise<Post[]> {
  if (posts.length === 0) return posts;
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return posts;
  const ids = posts.map((post) => post.id);
  const [likes, saves] = await Promise.all([
    supabase.from('likes').select('post_id').eq('user_id', userId).in('post_id', ids),
    supabase.from('post_bookmarks').select('post_id').eq('user_id', userId).in('post_id', ids),
  ]);
  const liked = new Set((likes.data ?? []).map((row) => row.post_id as string));
  const saved = new Set((saves.data ?? []).map((row) => row.post_id as string));
  return posts.map((post) => ({ ...post, liked_by_me: liked.has(post.id), bookmarked_by_me: saved.has(post.id) }));
}

export const shortsService = {
  /** "Para você": ordenado pelo algoritmo de engajamento (curtidas, comentários, salvos, tempo assistido). */
  async getForYou({ offset = 0, limit = 12, seed = 0 }: { offset?: number; limit?: number; seed?: number } = {}): Promise<Post[]> {
    if (!isSupabaseConfigured) return [];
    await requireAuthenticatedUser();
    const { data: ranked, error: rankError } = await supabase.rpc('get_clips_for_you', { p_limit: limit, p_offset: offset, p_seed: seed });
    assertNoError(rankError, 'Não foi possível carregar o Para você. Aplique a migração 023 no Supabase.');
    const ids = ((ranked ?? []) as { clip_id: string }[]).map((row) => row.clip_id);
    if (ids.length === 0) return [];
    const { data, error } = await supabase.from('posts').select(POST_SELECT).in('id', ids);
    assertNoError(error, 'Não foi possível carregar o K Clips.');
    const byId = new Map(((data ?? []) as Post[]).map((post) => [post.id, post]));
    const ordered = ids.map((id) => byId.get(id)).filter((post): post is Post => Boolean(post));
    return withMyReactions(onlyVideos(ordered));
  },

  /** Só vídeos de quem a pessoa segue, do mais novo para o mais antigo. */
  async getFollowing(): Promise<Post[]> {
    if (!isSupabaseConfigured) return [];
    const user = await requireAuthenticatedUser();
    const { data: follows, error: followsError } = await supabase.from('follows').select('following_id').eq('follower_id', user.id);
    assertNoError(followsError, 'Não foi possível carregar quem você segue.');
    const followingIds = (follows ?? []).map((row) => row.following_id as string);
    if (followingIds.length === 0) return [];
    const { data, error } = await supabase.from('posts').select(POST_SELECT)
      .eq('post_type', 'short_video').eq('is_archived', false).in('user_id', followingIds)
      .order('created_at', { ascending: false }).limit(40);
    assertNoError(error, 'Não foi possível carregar os vídeos de quem você segue.');
    return withMyReactions(onlyVideos((data ?? []) as Post[]));
  },

  /** Avisa o algoritmo quanto tempo a pessoa assistiu. Falha em silêncio: é só telemetria. */
  async recordView(postId: string, watchSeconds: number, completed: boolean): Promise<void> {
    if (!isSupabaseConfigured) return;
    await supabase.rpc('record_clip_view', { p_post_id: postId, p_watch_seconds: watchSeconds, p_completed: completed });
  },

  async getVideos(tag = ''): Promise<Post[]> {
    if (!isSupabaseConfigured) return [];
    await requireAuthenticatedUser();
    let postIds: string[] | null = null;
    const cleanTag = tag.trim().replace(/^#/, '').toLowerCase();
    if (cleanTag) {
      const { data: hashtag, error: tagError } = await supabase.from('hashtags').select('id').eq('name', cleanTag).maybeSingle();
      assertNoError(tagError, 'Não foi possível buscar esta hashtag.');
      if (!hashtag) return [];
      const { data: links, error: linksError } = await supabase.from('post_hashtags').select('post_id').eq('hashtag_id', hashtag.id);
      assertNoError(linksError, 'Não foi possível carregar os vídeos desta hashtag.');
      postIds = (links ?? []).map((row) => row.post_id as string);
      if (!postIds.length) return [];
    }
    let query = supabase.from('posts')
      .select('*, author:profiles!posts_user_id_fkey(*), media:post_media(*)')
      .eq('post_type', 'short_video').eq('is_archived', false)
      .order('created_at', { ascending: false }).limit(40);
    if (postIds) query = query.in('id', postIds);
    const { data, error } = await query;
    assertNoError(error, 'Não foi possível carregar o K Clips.');
    return withMyReactions(onlyVideos((data ?? []) as Post[]));
  },

  async getTrendingHashtags(): Promise<TrendingHashtag[]> {
    if (!isSupabaseConfigured) return [];
    await requireAuthenticatedUser();
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: links, error: linksError } = await supabase.from('post_hashtags')
      .select('hashtag_id').gte('created_at', since).limit(1000);
    assertNoError(linksError, 'Não foi possível carregar os assuntos em alta.');
    const counts = new Map<string, number>();
    for (const link of links ?? []) counts.set(link.hashtag_id as string, (counts.get(link.hashtag_id as string) ?? 0) + 1);
    const ids = [...counts.keys()];
    if (!ids.length) return [];
    const { data: tags, error: tagsError } = await supabase.from('hashtags').select('id,name').in('id', ids);
    assertNoError(tagsError, 'Não foi possível carregar as hashtags.');
    return (tags ?? []).map((tag) => ({ name: tag.name as string, videosCount: counts.get(tag.id as string) ?? 0 }))
      .sort((a, b) => b.videosCount - a.videosCount).slice(0, 12);
  },

  async createVideo(uri: string, caption: string, onProgress?: (percent: number) => void): Promise<CreateShortVideoResult> {
    if (!uri.trim()) throw new Error('Escolha um vídeo curto.');
    if (!isSupabaseConfigured) throw new Error('A criação de K Clips precisa do Supabase conectado.');
    const uploaded = await feedService.uploadMedia({ uri, bucket: 'media', mediaType: 'video', onProgress });
    const post = await feedService.createPost({
      caption: caption.trim() || null,
      postType: 'short_video',
      media: [{ media_url: uploaded, media_type: 'video', order_index: 0 }],
    });
    const tags = extractHashtags(caption);
    if (tags.length === 0) return { post, hashtagsIndexed: true };
    const { error } = await supabase.rpc('set_short_video_hashtags', { short_post_id: post.id, hashtag_names: tags });
    // The video/post are already durable at this point. A missing migration or a
    // transient hashtag-index failure must not look like a failed publication:
    // retrying would create a duplicate post.
    return { post, hashtagsIndexed: !error };
  },
};
