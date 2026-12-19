import { Platform } from 'react-native';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import {
  DEMO_CURRENT_USER_ID,
  demoComments,
  demoPosts,
  demoProfiles,
} from '@/src/services/demoData';
import {
  assertNoError,
  getOptionalUser,
  requireAuthenticatedUser,
} from '@/src/services/serviceHelpers';
import type { Comment, MediaType, Post, PostMedia, PostType } from '@/src/types/database';
import { socialFormatsService } from '@/src/services/socialFormatsService';
import { uploadResumableIfSupported } from '@/src/services/resumableStorageUpload';

export interface GetFeedPostsParams {
  page?: number;
  limit?: number;
}

export interface CreatePostMediaInput {
  media_url: string;
  media_type: MediaType;
  thumbnail_url?: string | null;
  width?: number | null;
  height?: number | null;
  duration_seconds?: number | null;
  order_index?: number;
}

export interface CreatePostParams {
  caption?: string | null;
  location?: string | null;
  postType?: PostType;
  media: CreatePostMediaInput[];
}

export interface AddCommentParams {
  postId: string;
  content: string;
  parentId?: string | null;
}

export interface UploadMediaParams {
  uri: string;
  bucket?: 'avatars' | 'media' | 'stories' | 'stories-private' | 'verification-documents';
  mediaType?: MediaType;
  fileName?: string;
  /** Progresso do envio, de 0 a 100 (só para arquivos grandes). */
  onProgress?: (percent: number) => void;
}

/** Limite do app para vídeos. O limite real também depende do plano/projeto Supabase. */
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
const SMALL_UPLOAD_BYTES = 6 * 1024 * 1024;

function guessContentType(uri: string, mediaType: MediaType): string {
  const lower = uri.toLowerCase();
  if (mediaType === 'video' || lower.endsWith('.mp4') || lower.endsWith('.mov')) {
    return lower.endsWith('.mov') ? 'video/quicktime' : 'video/mp4';
  }
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.heic')) return 'image/heic';
  if (lower.endsWith('.heif')) return 'image/heif';
  return 'image/jpeg';
}

function normalizeUploadContentType(
  detectedMimeType: string | undefined,
  uri: string,
  mediaType: MediaType,
): string {
  const normalized = detectedMimeType?.split(';', 1)[0]?.trim().toLowerCase();
  const expectedPrefix = mediaType === 'video' ? 'video/' : 'image/';
  // Browsers and Android content providers sometimes report application/octet-stream.
  // Prefer the asset URI's extension in that case so Storage receives a usable MIME type.
  if (normalized?.startsWith(expectedPrefix)) return normalized;
  return guessContentType(uri, mediaType);
}

function uploadErrorMessage(message: string, bucket: string): string {
  const normalized = message.toLowerCase();
  if (normalized.includes('bucket not found') || normalized.includes('bucket') && normalized.includes('not found')) {
    return `O armazenamento “${bucket}” não existe neste projeto Supabase. Aplique a migration que cria esse bucket e tente novamente.`;
  }
  if (normalized.includes('mime') || normalized.includes('content type') || normalized.includes('not allowed')) {
    return 'O Supabase recusou o formato deste arquivo. Tente exportar a mídia como JPG, PNG, MP4 ou MOV e enviar novamente.';
  }
  if (normalized.includes('too large') || normalized.includes('payload') || normalized.includes('size limit') || normalized.includes('entity too large')) {
    return 'O arquivo excede o limite de tamanho configurado no Supabase. Aumente o limite do bucket/projeto ou envie uma versão menor.';
  }
  return message;
}

function extensionFromMimeType(mimeType: string, mediaType: MediaType): string {
  const normalized = mimeType.toLowerCase();
  if (normalized === 'video/webm' || normalized.startsWith('video/webm;')) return 'webm';
  if (normalized === 'image/png') return 'png';
  if (normalized === 'image/webp') return 'webp';
  if (normalized === 'image/heic') return 'heic';
  if (normalized === 'image/heif') return 'heif';
  if (normalized === 'video/quicktime') return 'mov';
  if (normalized.startsWith('video/')) return 'mp4';
  if (normalized.startsWith('image/')) return 'jpg';
  return mediaType === 'video' ? 'mp4' : 'jpg';
}

function guessExtension(uri: string, mediaType: MediaType, mimeType?: string): string {
  const cleanUri = uri.split('?')[0].split('#')[0];
  if (!cleanUri.startsWith('blob:') && !cleanUri.startsWith('data:')) {
    const match = cleanUri.match(/\.([a-zA-Z0-9]+)$/);
    if (match?.[1]) return match[1].toLowerCase();
  }
  if (mimeType) {
    return extensionFromMimeType(mimeType, mediaType);
  }
  return mediaType === 'video' ? 'mp4' : 'jpg';
}

export const feedService = {
  async getFeedPosts({ page = 0, limit = 10 }: GetFeedPostsParams = {}): Promise<Post[]> {
    const safePage = Math.max(0, page);
    const safeLimit = Math.max(1, limit);

    if (!isSupabaseConfigured) {
      const start = safePage * safeLimit;
      return demoPosts.slice(start, start + safeLimit);
    }

    const user = await getOptionalUser();

    const from = safePage * safeLimit;
    const to = from + safeLimit - 1;

    const { data, error } = await supabase
      .from('posts')
      .select(
        `
        *,
        author:profiles!posts_user_id_fkey(*),
        media:post_media(*)
      `,
      )
      .eq('is_archived', false)
      // Vídeos curtos vivem no K Clips, não no feed.
      .or('post_type.is.null,post_type.neq.short_video')
      .order('created_at', { ascending: false })
      .range(from, to);

    assertNoError(error, 'Não foi possível carregar o feed.');

    const posts = (data ?? []) as Post[];
    if (posts.length === 0) return [];

    let likedPostIds = new Set<string>();
    let bookmarkedPostIds = new Set<string>();
    if (user) {
      const postIds = posts.map((p) => p.id);
      const [{ data: likesData }, { data: bookmarksData }] = await Promise.all([
        supabase.from('likes').select('post_id').eq('user_id', user.id).in('post_id', postIds),
        supabase.from('post_bookmarks').select('post_id').eq('user_id', user.id).in('post_id', postIds),
      ]);

      likedPostIds = new Set((likesData ?? []).map((row) => row.post_id as string));
      bookmarkedPostIds = new Set((bookmarksData ?? []).map((row) => row.post_id as string));
    }

    const decorated = posts.map((post) => ({
      ...post,
      media: [...(post.media ?? [])].sort((a, b) => a.order_index - b.order_index),
      liked_by_me: likedPostIds.has(post.id),
      bookmarked_by_me: bookmarkedPostIds.has(post.id),
    }));
    return socialFormatsService.hydratePosts(decorated);
  },

  async createPost({
    caption = null,
    location = null,
    postType = 'media',
    media,
  }: CreatePostParams): Promise<Post> {
    if (!isSupabaseConfigured) {
      const nowIso = new Date().toISOString();
      const postId = `demo-post-${Date.now()}`;
      const newMedia: PostMedia[] = media.map((item, idx) => ({
        id: `demo-media-${Date.now()}-${idx}`,
        post_id: postId,
        media_url: item.media_url,
        media_type: item.media_type,
        thumbnail_url: item.thumbnail_url ?? null,
        width: item.width ?? null,
        height: item.height ?? null,
        duration_seconds: item.duration_seconds ?? null,
        order_index: item.order_index ?? idx,
        created_at: nowIso,
      }));
      const newPost: Post = {
        id: postId,
        user_id: DEMO_CURRENT_USER_ID,
        caption,
        location,
        likes_count: 0,
        comments_count: 0,
        is_archived: false,
        is_close_friends: false,
        post_type: postType,
        created_at: nowIso,
        updated_at: nowIso,
        author: demoProfiles[DEMO_CURRENT_USER_ID],
        media: newMedia,
        liked_by_me: false,
      };
      demoPosts.unshift(newPost);
      return newPost;
    }

    const user = await requireAuthenticatedUser();

    const { data: postData, error: postError } = await supabase
      .from('posts')
      .insert({
        user_id: user.id,
        caption,
        location,
        is_close_friends: false,
        post_type: postType,
      })
      .select('*, author:profiles!posts_user_id_fkey(*)')
      .single();

    assertNoError(postError, 'Não foi possível criar a publicação.');

    let insertedMedia: PostMedia[] = [];
    if (media.length > 0) {
      const mediaRows = media.map((item, idx) => ({
        post_id: postData.id as string,
        media_url: item.media_url,
        media_type: item.media_type,
        thumbnail_url: item.thumbnail_url ?? null,
        width: item.width ?? null,
        height: item.height ?? null,
        duration_seconds: item.duration_seconds ?? null,
        order_index: item.order_index ?? idx,
      }));

      const { data: mediaData, error: mediaError } = await supabase
        .from('post_media')
        .insert(mediaRows)
        .select('*');

      assertNoError(mediaError, 'Não foi possível salvar as mídias da publicação.');
      insertedMedia = ((mediaData ?? []) as PostMedia[]).sort(
        (a, b) => a.order_index - b.order_index,
      );
    }

    return {
      ...(postData as Post),
      media: insertedMedia,
      liked_by_me: false,
      bookmarked_by_me: false,
    };
  },

  async toggleLike(postId: string): Promise<{ liked: boolean }> {
    if (!isSupabaseConfigured) {
      const post = demoPosts.find((p) => p.id === postId);
      if (!post) return { liked: false };
      const nextLiked = !post.liked_by_me;
      post.liked_by_me = nextLiked;
      post.likes_count = Math.max(0, post.likes_count + (nextLiked ? 1 : -1));
      return { liked: nextLiked };
    }

    const user = await requireAuthenticatedUser();

    const { data: existing, error: selectError } = await supabase
      .from('likes')
      .select('id')
      .eq('post_id', postId)
      .eq('user_id', user.id)
      .maybeSingle();

    assertNoError(selectError, 'Não foi possível verificar curtida.');

    if (existing) {
      const { error: deleteError } = await supabase
        .from('likes')
        .delete()
        .eq('id', existing.id);
      assertNoError(deleteError, 'Não foi possível remover a curtida.');
      return { liked: false };
    }

    const { error: insertError } = await supabase.from('likes').insert({
      post_id: postId,
      user_id: user.id,
    });
    assertNoError(insertError, 'Não foi possível curtir a publicação.');
    return { liked: true };
  },

  async toggleBookmark(postId: string): Promise<{ bookmarked: boolean }> {
    if (!isSupabaseConfigured) {
      const post = demoPosts.find((item) => item.id === postId);
      if (!post) return { bookmarked: false };
      post.bookmarked_by_me = !post.bookmarked_by_me;
      return { bookmarked: Boolean(post.bookmarked_by_me) };
    }

    const user = await requireAuthenticatedUser();
    const { data: existing, error: selectError } = await supabase
      .from('post_bookmarks')
      .select('post_id')
      .eq('post_id', postId)
      .eq('user_id', user.id)
      .maybeSingle();

    assertNoError(selectError, 'Não foi possível verificar o item salvo. Aplique a migração 018.');

    if (existing) {
      const { error: deleteError } = await supabase.from('post_bookmarks')
        .delete().eq('post_id', postId).eq('user_id', user.id);
      assertNoError(deleteError, 'Não foi possível remover o item dos salvos.');
      return { bookmarked: false };
    }

    const { error: insertError } = await supabase.from('post_bookmarks')
      .insert({ post_id: postId, user_id: user.id });
    assertNoError(insertError, 'Não foi possível salvar a publicação.');
    return { bookmarked: true };
  },

  async getComments(postId: string): Promise<Comment[]> {
    if (!isSupabaseConfigured) {
      return demoComments.filter((c) => c.post_id === postId);
    }

    const { data, error } = await supabase
      .from('comments')
      .select('*, author:profiles!comments_user_id_fkey(*)')
      .eq('post_id', postId)
      .order('created_at', { ascending: true });

    assertNoError(error, 'Não foi possível carregar os comentários.');
    return (data ?? []) as Comment[];
  },

  async addComment({ postId, content, parentId = null }: AddCommentParams): Promise<Comment> {
    const trimmed = content.trim();
    if (!trimmed) {
      throw new Error('O comentário não pode estar vazio.');
    }

    if (!isSupabaseConfigured) {
      const nowIso = new Date().toISOString();
      const comment: Comment = {
        id: `demo-comment-${Date.now()}`,
        post_id: postId,
        user_id: DEMO_CURRENT_USER_ID,
        parent_id: parentId,
        content: trimmed,
        created_at: nowIso,
        updated_at: nowIso,
        author: demoProfiles[DEMO_CURRENT_USER_ID],
      };
      demoComments.push(comment);
      const post = demoPosts.find((p) => p.id === postId);
      if (post) post.comments_count += 1;
      return comment;
    }

    const user = await requireAuthenticatedUser();

    const { data, error } = await supabase
      .from('comments')
      .insert({
        post_id: postId,
        user_id: user.id,
        parent_id: parentId,
        content: trimmed,
      })
      .select('*, author:profiles!comments_user_id_fkey(*)')
      .single();

    assertNoError(error, 'Não foi possível enviar o comentário.');
    return data as Comment;
  },

  async uploadMedia({
    uri,
    bucket = 'media',
    mediaType = 'image',
    fileName,
    onProgress,
  }: UploadMediaParams): Promise<string> {
    const cleanUri = uri.trim();
    if (!cleanUri) {
      throw new Error('URI de mídia inválida.');
    }

    if (!isSupabaseConfigured) {
      return cleanUri;
    }

    const user = await requireAuthenticatedUser();

    const response = await fetch(cleanUri);
    if (!response.ok) {
      throw new Error(`Falha ao ler o arquivo de mídia (status ${response.status}).`);
    }

    let fileBody: Blob | ArrayBuffer;
    let detectedMimeType: string | undefined;

    if (Platform.OS === 'web') {
      const blob = await response.blob();
      fileBody = blob;
      if (mediaType === 'video' && blob.size > MAX_VIDEO_BYTES) {
        throw new Error('Este vídeo é maior que 500 MB. Escolha um vídeo menor ou comprima antes de enviar.');
      }
      detectedMimeType = blob.type || undefined;
    } else if (mediaType === 'video') {
      // Vídeos grandes não podem ser carregados inteiros na memória do celular:
      // mantemos o Blob e enviamos em partes. Só os pequenos viram ArrayBuffer.
      const blob = await response.blob();
      if (blob.size > MAX_VIDEO_BYTES) {
        throw new Error('Este vídeo é maior que 500 MB. Escolha um vídeo menor ou comprima antes de enviar.');
      }
      detectedMimeType = blob.type || undefined;
      fileBody = blob.size > SMALL_UPLOAD_BYTES
        ? blob
        : await (await fetch(cleanUri)).arrayBuffer();
    } else if (typeof response.arrayBuffer === 'function') {
      fileBody = await response.arrayBuffer();
    } else {
      const blob = await response.blob();
      fileBody = blob;
      detectedMimeType = blob.type || undefined;
    }

    const contentType = normalizeUploadContentType(detectedMimeType, cleanUri, mediaType);
    const ext = guessExtension(cleanUri, mediaType, contentType);
    const safeName = fileName ?? `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const filePath = `${user.id}/${safeName}`;

    const upsert = bucket !== 'stories-private' && bucket !== 'verification-documents';
    const uploadedResumably = await uploadResumableIfSupported({ blob: fileBody, bucket, filePath, contentType, upsert, onProgress });
    if (!uploadedResumably) {
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(filePath, fileBody, { contentType, upsert });

      if (uploadError) {
        throw new Error(uploadErrorMessage(uploadError.message, bucket));
      }
    }

    if (bucket === 'stories-private' || bucket === 'verification-documents') return filePath;

    const {
      data: { publicUrl },
    } = supabase.storage.from(bucket).getPublicUrl(filePath);

    return publicUrl;
  },
};

