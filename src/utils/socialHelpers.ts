import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { demoProfiles } from '@/src/services/demoData';
import { socialService } from '@/src/services/socialService';
import type { Profile } from '@/src/types/database';

/**
 * Formata uma data ISO em tempo relativo curto (ex: "agora", "5m", "2h", "3d").
 */
export function formatRelativeTime(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return 'agora';

  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;

  return new Date(isoDate).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
}

/**
 * Formata horário curto de mensagem (ex: "14:32").
 */
export function formatMessageTime(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Retorna iniciais de um perfil para fallback de avatar.
 */
export function getProfileInitials(profile?: Profile | null): string {
  const source = profile?.display_name || profile?.username || 'K';
  return source.trim().slice(0, 2).toUpperCase();
}

/**
 * Busca perfis disponíveis para Close Friends ou novas conversas,
 * excluindo o usuário atual e respeitando bloqueios no modo demo.
 */
export async function searchAvailableProfiles(
  query: string,
  currentUserId: string,
): Promise<Profile[]> {
  const cleanQuery = query.trim().toLowerCase();

  if (!isSupabaseConfigured) {
    const candidates = Object.values(demoProfiles).filter((p) => p.id !== currentUserId);
    const visible: Profile[] = [];
    for (const candidate of candidates) {
      const profile = await socialService.getProfileById(candidate.id);
      if (!profile) continue;
      if (
        !cleanQuery ||
        profile.username.toLowerCase().includes(cleanQuery) ||
        profile.display_name.toLowerCase().includes(cleanQuery)
      ) {
        visible.push(profile);
      }
    }
    return visible;
  }

  let builder = supabase
    .from('profiles')
    .select('*')
    .neq('id', currentUserId)
    .order('display_name', { ascending: true })
    .limit(30);

  if (cleanQuery) {
    builder = builder.or(
      `username.ilike.%${cleanQuery}%,display_name.ilike.%${cleanQuery}%`,
    );
  }

  const { data, error } = await builder;
  if (error) {
    throw new Error(error.message || 'Não foi possível buscar usuários.');
  }
  return (data ?? []) as Profile[];
}

export interface BlockStatus {
  blockedByMe: boolean;
  blockedByOther: boolean;
}

/**
 * Verifica se existe bloqueio em qualquer direção entre o usuário atual e outro usuário.
 */
export async function checkBlockStatus(
  currentUserId: string,
  otherUserId: string,
): Promise<BlockStatus> {
  if (!currentUserId || !otherUserId) {
    return { blockedByMe: false, blockedByOther: false };
  }

  if (!isSupabaseConfigured) {
    const visibleProfile = await socialService.getProfileById(otherUserId);
    const existsInDemo = Boolean(demoProfiles[otherUserId]);
    return {
      blockedByMe: existsInDemo && !visibleProfile,
      blockedByOther: false,
    };
  }

  const { data, error } = await supabase
    .from('blocks')
    .select('blocker_id, blocked_id')
    .or(
      `and(blocker_id.eq.${currentUserId},blocked_id.eq.${otherUserId}),and(blocker_id.eq.${otherUserId},blocked_id.eq.${currentUserId})`,
    );

  if (error || !data) {
    return { blockedByMe: false, blockedByOther: false };
  }

  return {
    blockedByMe: data.some((b) => b.blocker_id === currentUserId),
    blockedByOther: data.some((b) => b.blocker_id === otherUserId),
  };
}
