import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { assertNoError, getOptionalUser, requireAuthenticatedUser } from '@/src/services/serviceHelpers';
import type { Post, PollOption, PostSocialData } from '@/src/types/database';

export type SocialFormat = 'text' | 'thread' | 'quote' | 'poll';

async function createOwnedPost(input: { type: SocialFormat; caption: string }) {
  if (!isSupabaseConfigured) throw new Error('Conecte o K para publicar este formato.');
  const user = await requireAuthenticatedUser();
  const { data, error } = await supabase.from('posts').insert({
    user_id: user.id,
    caption: input.caption.trim(),
    location: null,
    is_close_friends: false,
    post_type: input.type,
  }).select('*').single();
  assertNoError(error, 'Não foi possível publicar.');
  return data as Post;
}

async function removePartialPost(postId: string) {
  await supabase.from('posts').delete().eq('id', postId);
}

export const socialFormatsService = {
  async createText(caption: string) {
    if (!caption.trim()) throw new Error('Escreva o texto da publicação.');
    return createOwnedPost({ type: 'text', caption });
  },

  async createThread(parts: string[]) {
    const clean = parts.map((part) => part.trim()).filter(Boolean);
    if (clean.length < 2 || clean.length > 10) throw new Error('Uma thread precisa ter de 2 a 10 partes.');
    const posts: Post[] = [];
    try {
      for (const caption of clean) posts.push(await createOwnedPost({ type: 'thread', caption }));
      const root = posts[0];
      const links = posts.slice(1).map((post, index) => ({
        root_post_id: root.id,
        child_post_id: post.id,
        position: index + 1,
      }));
      const { error } = await supabase.from('post_threads').insert(links);
      assertNoError(error, 'As partes foram criadas, mas não foi possível vinculá-las como thread.');
      return posts;
    } catch (error) {
      await Promise.all(posts.map((post) => removePartialPost(post.id)));
      throw error;
    }
  },

  async createQuote(quotedPostId: string, comment: string) {
    if (!comment.trim()) throw new Error('Adicione um comentário à citação.');
    const post = await createOwnedPost({ type: 'quote', caption: comment });
    const user = await requireAuthenticatedUser();
    const { error } = await supabase.from('post_citations').insert({
      source_post_id: post.id,
      quoted_post_id: quotedPostId,
      user_id: user.id,
      comment: comment.trim(),
    });
    if (error) {
      await removePartialPost(post.id);
      assertNoError(error, 'Não foi possível citar esta publicação.');
    }
    return post;
  },

  async createPoll(question: string, optionTexts: string[]) {
    const cleanQuestion = question.trim();
    const options = optionTexts.map((text) => text.trim()).filter(Boolean);
    if (!cleanQuestion) throw new Error('Informe a pergunta da enquete.');
    if (options.length < 2 || options.length > 4) throw new Error('A enquete precisa ter de 2 a 4 opções.');
    if (new Set(options.map((text) => text.toLocaleLowerCase())).size !== options.length) {
      throw new Error('As opções da enquete devem ser diferentes.');
    }
    const post = await createOwnedPost({ type: 'poll', caption: cleanQuestion });
    const { error } = await supabase.from('polls').insert({
      post_id: post.id,
      question: cleanQuestion,
      options: options.map((text, index) => ({ id: String(index), text })),
    });
    if (error) {
      await removePartialPost(post.id);
      assertNoError(error, 'Não foi possível criar a enquete.');
    }
    return post;
  },

  async toggleRepost(originalPostId: string) {
    const user = await requireAuthenticatedUser();
    const { data: existing, error: readError } = await supabase.from('reposts')
      .select('id').eq('original_post_id', originalPostId).eq('user_id', user.id).maybeSingle();
    assertNoError(readError, 'Não foi possível verificar o repost.');
    if (existing) {
      const { error } = await supabase.from('reposts').delete().eq('id', existing.id);
      assertNoError(error, 'Não foi possível desfazer o repost.');
      return false;
    }
    const { error } = await supabase.from('reposts').insert({ original_post_id: originalPostId, user_id: user.id });
    assertNoError(error, 'Não foi possível repostar.');
    return true;
  },

  async vote(pollId: string, optionIndex: number) {
    const user = await requireAuthenticatedUser();
    const { error } = await supabase.from('poll_votes').insert({ poll_id: pollId, user_id: user.id, option_index: optionIndex });
    assertNoError(error, 'Não foi possível registrar seu voto.');
  },

  async hydratePosts(posts: Post[]): Promise<Post[]> {
    const postIds = posts.map((post) => post.id);
    if (!postIds.length || !isSupabaseConfigured) return posts;
    const user = await getOptionalUser();
    const [{ data: polls, error: pollError }, { data: citations, error: citationError }, { data: rootThreads, error: rootThreadError }, { data: childThreads, error: childThreadError }] = await Promise.all([
      supabase.from('polls').select('*').in('post_id', postIds),
      supabase.from('post_citations').select('*').in('source_post_id', postIds),
      supabase.from('post_threads').select('*').in('root_post_id', postIds),
      supabase.from('post_threads').select('*').in('child_post_id', postIds),
    ]);
    assertNoError(pollError); assertNoError(citationError); assertNoError(rootThreadError); assertNoError(childThreadError);
    const pollRows = polls ?? [];
    const citationRows = citations ?? [];
    const threadRows = [...new Map([...(rootThreads ?? []), ...(childThreads ?? [])].map((row) => [row.id, row])).values()];
    const quoteIds = [...new Set(citationRows.map((row) => row.quoted_post_id as string))];
    const pollIds = pollRows.map((row) => row.id as string);
    const [{ data: quotedPosts, error: quoteError }, { data: ownVotes, error: voteError }, { data: ownReposts, error: repostError }] = await Promise.all([
      quoteIds.length
        ? supabase.from('posts').select('*, author:profiles!posts_user_id_fkey(*), media:post_media(*)').in('id', quoteIds)
        : Promise.resolve({ data: [], error: null }),
      user && pollIds.length
        ? supabase.from('poll_votes').select('poll_id,option_index').eq('user_id', user.id).in('poll_id', pollIds)
        : Promise.resolve({ data: [], error: null }),
      user
        ? supabase.from('reposts').select('original_post_id').eq('user_id', user.id).in('original_post_id', postIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    assertNoError(quoteError); assertNoError(voteError); assertNoError(repostError);
    const quoteById = new Map((quotedPosts ?? []).map((post) => [post.id as string, post as Post]));
    const voteByPoll = new Map((ownVotes ?? []).map((vote) => [vote.poll_id as string, vote.option_index as number]));
    const repostIds = new Set((ownReposts ?? []).map((row) => row.original_post_id as string));
    const childrenByRoot = new Map<string, number>();
    for (const row of threadRows) childrenByRoot.set(row.root_post_id as string, (childrenByRoot.get(row.root_post_id as string) ?? 0) + 1);
    return posts.map((post) => {
      const social: PostSocialData = {};
      const poll = pollRows.find((row) => row.post_id === post.id);
      if (poll) social.poll = {
        id: poll.id as string, question: poll.question as string,
        options: (Array.isArray(poll.options) ? poll.options : []) as PollOption[],
        ...(voteByPoll.has(poll.id as string) ? { selected_option_index: voteByPoll.get(poll.id as string) } : {}),
      };
      const citation = citationRows.find((row) => row.source_post_id === post.id);
      if (citation) social.citation = { post: quoteById.get(citation.quoted_post_id as string) ?? null };
      const child = threadRows.find((row) => row.child_post_id === post.id);
      const total = childrenByRoot.get(post.id);
      if (child) social.thread = { position: child.position as number, ...(total ? { total: total + 1 } : {}) };
      else if (total) social.thread = { position: 0, total: total + 1 };
      if (user) social.reposted_by_me = repostIds.has(post.id);
      return { ...post, social };
    });
  },
};
