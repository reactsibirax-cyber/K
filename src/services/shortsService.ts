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

export const shortsService = {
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
    return ((data ?? []) as Post[])
      .map((post) => ({ ...post, media: (post.media ?? []).filter((item) => item.media_type === 'video').sort((a, b) => a.order_index - b.order_index) }))
      .filter((post) => (post.media?.length ?? 0) > 0);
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
