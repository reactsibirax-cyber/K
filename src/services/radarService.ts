import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { assertNoError, requireAuthenticatedUser } from '@/src/services/serviceHelpers';

export interface RadarRecommendation {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  followers_count: number;
  posts_count: number;
}

export interface RadarSettings {
  discoverable: boolean;
}

function requireBackend(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Conecte o Supabase para salvar as configurações do K Radar.');
  }
}

export const radarService = {
  async getSettings(): Promise<RadarSettings> {
    if (!isSupabaseConfigured) return { discoverable: false };
    const user = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from('radar_preferences')
      .select('discoverable')
      .eq('user_id', user.id)
      .maybeSingle();
    assertNoError(error, 'Não foi possível carregar as preferências do Radar.');
    return { discoverable: Boolean(data?.discoverable) };
  },

  async setDiscoverable(discoverable: boolean): Promise<void> {
    requireBackend();
    await requireAuthenticatedUser();
    const { error } = await supabase.rpc('set_radar_discovery_opt_in', {
      p_enabled: discoverable,
    });
    assertNoError(error, 'Não foi possível atualizar a descoberta no Radar.');
  },

  async getMyInterests(): Promise<string[]> {
    if (!isSupabaseConfigured) return [];
    const user = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from('user_interests')
      .select('interest')
      .eq('user_id', user.id)
      .order('interest');
    assertNoError(error, 'Não foi possível carregar seus interesses.');
    return (data ?? []).map((row) => row.interest as string);
  },

  async replaceMyInterests(interests: string[]): Promise<string[]> {
    requireBackend();
    await requireAuthenticatedUser();
    const cleaned = Array.from(
      new Map(
        interests
          .map((interest) => interest.trim().normalize('NFC'))
          .filter((interest) => interest.length > 0 && interest.length <= 40)
          .map((interest) => [interest.toLocaleLowerCase(), interest] as const),
      ).values(),
    ).slice(0, 30);
    const { error } = await supabase.rpc('set_my_interests', { p_interests: cleaned });
    assertNoError(error, 'Não foi possível salvar seus interesses.');
    return cleaned;
  },

  async getRecommendations(limit = 20): Promise<RadarRecommendation[]> {
    if (!isSupabaseConfigured) return [];
    await requireAuthenticatedUser();
    const { data, error } = await supabase.rpc('get_radar_recommendations', {
      p_limit: Math.min(Math.max(Math.floor(limit), 1), 25),
    });
    assertNoError(error, 'Não foi possível carregar recomendações do Radar.');
    return (data ?? []).map((row: { profile_id: string; username: string; display_name: string; avatar_url: string | null; bio: string | null; followers_count: number; posts_count: number }) => ({
      id: row.profile_id,
      username: row.username,
      display_name: row.display_name,
      avatar_url: row.avatar_url,
      bio: row.bio,
      followers_count: row.followers_count,
      posts_count: row.posts_count,
    })) as RadarRecommendation[];
  },

  async setNearbyOptIn(_enabled: boolean): Promise<never> {
    throw new Error('Radar por proximidade permanece desativado até existir uma região aproximada segura e consentimento mútuo verificável.');
  },
};
