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

export type OAuthProvider = 'google' | 'apple' | 'facebook';

export interface SignUpParams {
  email: string;
  password: string;
  username: string;
  displayName?: string;
}

export interface SignInParams {
  email: string;
  password: string;
}

export interface UpdateProfileParams {
  username?: string;
  display_name?: string;
  avatar_url?: string | null;
  bio?: string | null;
  website?: string | null;
}

let demoSignedIn = true;

function getOAuthRedirectUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return window.location.origin;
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
  async signUp({ email, password, username, displayName }: SignUpParams): Promise<Profile | null> {
    if (!isSupabaseConfigured) {
      demoSignedIn = true;
      const base = demoProfiles[DEMO_CURRENT_USER_ID];
      const updated: Profile = {
        ...base,
        username: username.trim().toLowerCase() || base.username,
        display_name: displayName?.trim() || username.trim() || base.display_name,
        updated_at: new Date().toISOString(),
      };
      demoProfiles[DEMO_CURRENT_USER_ID] = updated;
      return updated;
    }

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          username: username.trim().toLowerCase(),
          display_name: displayName?.trim() || username.trim(),
        },
      },
    });

    assertNoError(error, 'Não foi possível criar a conta.');
    if (!data.user) return null;

    return authService.getCurrentProfile();
  },

  async signIn({ email, password }: SignInParams): Promise<Profile | null> {
    if (!isSupabaseConfigured) {
      demoSignedIn = true;
      return demoProfiles[DEMO_CURRENT_USER_ID];
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    assertNoError(error, 'Não foi possível entrar.');
    return authService.getCurrentProfile();
  },

  async signInWithOAuth(provider: OAuthProvider): Promise<Profile | null> {
    if (!isSupabaseConfigured) {
      demoSignedIn = true;
      return demoProfiles[DEMO_CURRENT_USER_ID];
    }

    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') {
        throw new Error('Autenticação OAuth na Web requer um ambiente de navegador.');
      }
      // Origem web: `detectSessionInUrl` (lib/supabase.ts) conclui a sessão no retorno.
      const redirectTo = window.location.origin;
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo },
      });
      assertNoError(error, 'Não foi possível iniciar a autenticação OAuth.');
      return null;
    }

    const redirectTo = getOAuthRedirectUrl();

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo,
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

  async signInWithPhoneOtp(phone: string): Promise<void> {
    if (!isSupabaseConfigured) {
      return;
    }

    const { error } = await supabase.auth.signInWithOtp({
      phone: phone.trim(),
    });
    assertNoError(error, 'Não foi possível enviar o código SMS.');
  },

  async verifyPhoneOtp(phone: string, token: string): Promise<Profile | null> {
    if (!isSupabaseConfigured) {
      demoSignedIn = true;
      return demoProfiles[DEMO_CURRENT_USER_ID];
    }

    const { error } = await supabase.auth.verifyOtp({
      phone: phone.trim(),
      token: token.trim(),
      type: 'sms',
    });
    assertNoError(error, 'Código de verificação inválido.');

    return authService.getCurrentProfile();
  },

  async resetPassword(email: string): Promise<void> {
    if (!email?.trim()) {
      throw new Error('Informe um e-mail válido para recuperação de senha.');
    }

    if (!isSupabaseConfigured) {
      return;
    }

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: getOAuthRedirectUrl(),
    });
    assertNoError(error, 'Não foi possível enviar o e-mail de recuperação de senha.');
  },

  async updatePassword(newPassword: string): Promise<void> {
    if (!newPassword) {
      throw new Error('Informe a nova senha.');
    }

    if (!isSupabaseConfigured) {
      return;
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    assertNoError(error, 'Não foi possível atualizar a senha.');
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
