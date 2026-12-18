import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { assertNoError, requireAuthenticatedUser } from '@/src/services/serviceHelpers';
import type { Community, CommunityMember, CommunityRole } from '@/src/types/database';

export interface CommunityCatalogEntry {
  community_id: string;
  name: string;
  description: string | null;
  category: string;
  is_private: boolean;
  member_count: number;
  joined_by_me: boolean;
  request_pending: boolean;
}

export interface CommunityDetails extends Community {
  category: string;
  rules: string[];
  discoverable: boolean;
  avatar_path: string | null;
  banner_path: string | null;
}

export interface CreateCommunityInput {
  name: string;
  description?: string;
  category: string;
  isPrivate: boolean;
  discoverable?: boolean;
  rules?: string[];
}

function requireBackend(): void {
  if (!isSupabaseConfigured) throw new Error('Conecte o Supabase para usar comunidades.');
}

export const communityService = {
  async list(query = ''): Promise<CommunityCatalogEntry[]> {
    if (!isSupabaseConfigured) return [];
    await requireAuthenticatedUser();
    const { data, error } = await supabase.rpc('list_communities', {
      p_query: query.trim() || null,
      p_limit: 40,
    });
    assertNoError(error, 'Não foi possível carregar comunidades.');
    return (data ?? []) as CommunityCatalogEntry[];
  },

  async create(input: CreateCommunityInput): Promise<CommunityDetails> {
    requireBackend();
    const user = await requireAuthenticatedUser();
    const name = input.name.trim();
    const category = input.category.trim() || 'geral';
    if (name.length < 2 || name.length > 80) throw new Error('O nome deve ter de 2 a 80 caracteres.');
    if (category.length > 50) throw new Error('A categoria pode ter até 50 caracteres.');
    const rules = (input.rules ?? []).map((rule) => rule.trim()).filter(Boolean).slice(0, 20);
    const { data, error } = await supabase
      .from('communities')
      .insert({
        owner_id: user.id,
        name,
        description: input.description?.trim() || null,
        category,
        is_private: input.isPrivate,
        discoverable: input.isPrivate ? Boolean(input.discoverable) : true,
        rules,
      })
      .select('*')
      .single();
    assertNoError(error, 'Não foi possível criar a comunidade.');
    return data as CommunityDetails;
  },

  async join(communityId: string, isPrivate: boolean): Promise<'joined' | 'pending'> {
    requireBackend();
    const user = await requireAuthenticatedUser();
    if (isPrivate) {
      const { error } = await supabase.rpc('request_community_join', {
        p_community_id: communityId,
      });
      assertNoError(error, 'Não foi possível solicitar entrada.');
      return 'pending';
    }
    const { error } = await supabase.from('community_members').upsert(
      { community_id: communityId, user_id: user.id, role: 'member' },
      { onConflict: 'community_id,user_id', ignoreDuplicates: true },
    );
    assertNoError(error, 'Não foi possível entrar na comunidade.');
    return 'joined';
  },

  async leave(communityId: string): Promise<void> {
    requireBackend();
    const user = await requireAuthenticatedUser();
    const { error } = await supabase
      .from('community_members')
      .delete()
      .eq('community_id', communityId)
      .eq('user_id', user.id);
    assertNoError(error, 'Não foi possível sair da comunidade.');
  },

  async getDetails(communityId: string): Promise<CommunityDetails | null> {
    if (!isSupabaseConfigured) return null;
    await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from('communities')
      .select('*')
      .eq('id', communityId)
      .maybeSingle();
    assertNoError(error, 'Não foi possível carregar a comunidade.');
    return data as CommunityDetails | null;
  },

  async updateDetails(communityId: string, input: Partial<Pick<CommunityDetails, 'name' | 'description' | 'category' | 'is_private' | 'discoverable' | 'rules' | 'avatar_path' | 'banner_path'>>): Promise<void> {
    requireBackend();
    await requireAuthenticatedUser();
    const { error } = await supabase.from('communities').update(input).eq('id', communityId);
    assertNoError(error, 'Não foi possível atualizar a comunidade.');
  },

  async listMembers(communityId: string): Promise<CommunityMember[]> {
    if (!isSupabaseConfigured) return [];
    await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from('community_members')
      .select('id, community_id, user_id, role, created_at, user:profiles!community_members_user_id_fkey(*)')
      .eq('community_id', communityId)
      .order('created_at');
    assertNoError(error, 'Não foi possível carregar os membros.');
    return (data ?? []) as CommunityMember[];
  },

  async listJoinRequests(communityId: string) {
    if (!isSupabaseConfigured) return [];
    await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from('community_join_requests')
      .select('id, community_id, user_id, status, requested_at, handled_by, handled_at, requester:profiles!community_join_requests_user_id_fkey(id,username,display_name,avatar_url)')
      .eq('community_id', communityId)
      .eq('status', 'pending')
      .order('requested_at');
    assertNoError(error, 'Não foi possível carregar os pedidos.');
    return data ?? [];
  },

  async reviewJoinRequest(requestId: string, approve: boolean): Promise<void> {
    requireBackend();
    await requireAuthenticatedUser();
    const { error } = await supabase.rpc('review_community_join_request', {
      p_request_id: requestId,
      p_approve: approve,
    });
    assertNoError(error, 'Não foi possível revisar o pedido.');
  },

  async listBans(communityId: string) {
    if (!isSupabaseConfigured) return [];
    await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from('community_bans')
      .select('community_id, user_id, reason, created_at, user:profiles!community_bans_user_id_fkey(id,username,display_name,avatar_url)')
      .eq('community_id', communityId)
      .order('created_at', { ascending: false });
    assertNoError(error, 'Não foi possível carregar os banimentos.');
    return data ?? [];
  },
  async setModerator(communityId: string, userId: string, enabled: boolean): Promise<void> {
    requireBackend();
    await requireAuthenticatedUser();
    const { error } = await supabase.rpc('set_community_member_moderator', {
      p_community_id: communityId,
      p_user_id: userId,
      p_make_moderator: enabled,
    });
    assertNoError(error, 'Não foi possível alterar a função do membro.');
  },

  async setBan(communityId: string, userId: string, banned: boolean, reason?: string): Promise<void> {
    requireBackend();
    await requireAuthenticatedUser();
    const { error } = await supabase.rpc('set_community_member_ban', {
      p_community_id: communityId,
      p_user_id: userId,
      p_banned: banned,
      p_reason: reason?.trim().slice(0, 500) || null,
    });
    assertNoError(error, 'Não foi possível atualizar a moderação.');
  },

  async pinPost(communityId: string, postId: string): Promise<void> {
    requireBackend();
    const user = await requireAuthenticatedUser();
    const { error } = await supabase.from('community_pins').insert({
      community_id: communityId,
      post_id: postId,
      pinned_by: user.id,
    });
    assertNoError(error, 'Não foi possível fixar a publicação.');
  },

  async unpinPost(communityId: string, postId: string): Promise<void> {
    requireBackend();
    await requireAuthenticatedUser();
    const { error } = await supabase.from('community_pins')
      .delete().eq('community_id', communityId).eq('post_id', postId);
    assertNoError(error, 'Não foi possível desafixar a publicação.');
  },
};

export type { CommunityRole };

