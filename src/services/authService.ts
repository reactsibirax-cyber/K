import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { DEMO_CURRENT_USER_ID, demoProfiles } from '@/src/services/demoData';
import {
  assertNoError,
  getOptionalUser,
  requireAuthenticatedUser,
} from '@/src/services/serviceHelpers';
import type { Profile } from '@/src/types/database';

export type OAuthProvider = 'google' | 'apple';

export interface UpdateProfileParams {
  username?: string;
  display_name?: string;
  avatar_url?: string | null;
  bio?: string | null;
  website?: string | null;
  profile_completed?: boolean;
}

export interface CompleteProfileSetupParams {
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  birthDate: string;
}

let demoSignedIn = true;

function getOAuthRedirectUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/auth/callback`;
  }
  return Linking.createURL('auth/callback');
}

function extractOAuthError(url: string, queryParams: Record<string, unknown> | null): string | null {
  const queryError =
    typeof queryParams?.error_description === 'string'
      ? queryParams.error_description
      : typeof queryParams?.error === 'string'
        ? queryParams.error
        : null;
  if (queryError) return queryError;

  const hashFragment = url.split('#')[1] ?? '';
  if (!hashFragment) return null;
  const hashParams = new URLSearchParams(hashFragment);
  return hashParams.get('error_description') ?? hashParams.get('error');
}

export const authService = {
  async isUsernameAvailable(username: string): Promise<boolean> {
    const normalized = username.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_.]{2,30}$/.test(normalized)) return false;
    if (!isSupabaseConfigured) {
      return !Object.values(demoProfiles).some((item) => item.id !== DEMO_CURRENT_USER_ID && item.username.toLowerCase() === normalized);
    }
    const { data, error } = await supabase.rpc('is_username_available', { candidate_username: normalized });
    assertNoError(error, 'Não foi possível verificar este nome de usuário.');
    return data === true;
  },

  async completeProfileSetup(params: CompleteProfileSetupParams): Promise<Profile> {
    const normalizedUsername = params.username.trim().replace(/^@/, '').toLowerCase();
    if (!isSupabaseConfigured) {
      return authService.updateProfile({
        username: normalizedUsername,
        display_name: params.displayName.trim(),
        bio: params.bio.trim(),
        avatar_url: params.avatarUrl,
        profile_completed: true,
      });
    }
    const { data, error } = await supabase.rpc('complete_profile_setup', {
      requested_username: normalizedUsername,
      requested_display_name: params.displayName.trim(),
      requested_bio: params.bio.trim(),
      requested_avatar_url: params.avatarUrl,
      requested_birth_date: params.birthDate,
    });
    assertNoError(error, 'Não foi possível salvar seu perfil. Verifique se o @ ainda está disponível.');
    return data as Profile;
  },

  async signInWithOAuth(provider: OAuthProvider, loginHint?: string | null): Promise<Profile | null> {
    // Com o e-mail da última conta, o Google entra direto nela; sem ele, mostra a escolha de conta.
    const oauthQueryParams: Record<string, string> = loginHint
      ? { login_hint: loginHint }
      : { prompt: 'select_account' };
    if (!isSupabaseConfigured) {
      demoSignedIn = true;
      return demoProfiles[DEMO_CURRENT_USER_ID];
    }

    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') {
        throw new Error('Autenticação OAuth na Web requer um ambiente de navegador.');
      }
      // Origem web: `detectSessionInUrl` (lib/supabase.ts) conclui a sessão no retorno.
      const redirectTo = getOAuthRedirectUrl();
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo, queryParams: oauthQueryParams },
      });
      assertNoError(error, 'Não foi possível iniciar a autenticação OAuth.');
      return null;
    }

    const redirectTo = getOAuthRedirectUrl();

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo,
        queryParams: oauthQueryParams,
        skipBrowserRedirect: true,
      },
    });

    assertNoError(error, 'Não foi possível iniciar a autenticação OAuth.');
    if (!data.url) {
      throw new Error('Não foi possível iniciar a autenticação OAuth.');
    }

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success' || !result.url) {
      return null;
    }

    const parsed = Linking.parse(result.url);
    const oauthError = extractOAuthError(result.url, parsed.queryParams);
    if (oauthError) {
      throw new Error(`Falha ao concluir a autenticação OAuth: ${oauthError}`);
    }

    const code = typeof parsed.queryParams?.code === 'string' ? parsed.queryParams.code : null;

    if (code) {
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      assertNoError(exchangeError, 'Falha ao concluir autenticação OAuth.');
    } else {
      const hashFragment = result.url.split('#')[1] ?? '';
      const hashParams = new URLSearchParams(hashFragment);
      const accessToken = hashParams.get('access_token');
      const refreshToken = hashParams.get('refresh_token');

      if (accessToken && refreshToken) {
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        assertNoError(sessionError, 'Falha ao definir sessão OAuth.');
      }
    }

    return authService.getCurrentProfile();
  },

  async signOut(): Promise<void> {
    if (!isSupabaseConfigured) {
      demoSignedIn = false;
      return;
    }

    const { error } = await supabase.auth.signOut();
    assertNoError(error, 'Não foi possível sair da conta.');
  },

  async getCurrentProfile(): Promise<Profile | null> {
    if (!isSupabaseConfigured) {
      return demoSignedIn ? demoProfiles[DEMO_CURRENT_USER_ID] : null;
    }

    const user = await getOptionalUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    assertNoError(error, 'Não foi possível carregar o perfil.');
    return data as Profile | null;
  },

  async updateProfile(updates: UpdateProfileParams): Promise<Profile> {
    const normalizedUpdates: UpdateProfileParams = {
      ...updates,
      ...(updates.username !== undefined
        ? { username: updates.username.trim().toLowerCase() }
        : {}),
      ...(updates.display_name !== undefined
        ? { display_name: updates.display_name.trim() }
        : {}),
    };

    if (!isSupabaseConfigured) {
      const current = demoProfiles[DEMO_CURRENT_USER_ID];
      const updated: Profile = {
        ...current,
        ...normalizedUpdates,
        updated_at: new Date().toISOString(),
      };
      demoProfiles[DEMO_CURRENT_USER_ID] = updated;
      return updated;
    }

    const user = await requireAuthenticatedUser();

    const { data, error } = await supabase
      .from('profiles')
      .update(normalizedUpdates)
      .eq('id', user.id)
      .select('*')
      .single();

    assertNoError(error, 'Não foi possível atualizar o perfil.');
    return data as Profile;
  },
};
