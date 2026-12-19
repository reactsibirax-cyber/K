import type { Session } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { saveLastAccount } from '@/src/lib/lastAccount';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { authService } from '@/src/services/authService';
import type { Profile } from '@/src/types/database';

interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  sessionConfirmed: boolean;
  isDemoMode: boolean;
  refreshProfile: () => Promise<Profile | null>;
  signOut: () => Promise<void>;
  continueSavedSession: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Provedor global de autenticação da rede social K.
 * Gerencia a sessão do Supabase com fallback automático para o modo demo.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionConfirmed, setSessionConfirmed] = useState(false);

  const refreshProfile = useCallback(async (): Promise<Profile | null> => {
    try {
      const nextProfile = await authService.getCurrentProfile();
      setProfile(nextProfile);
      return nextProfile;
    } catch {
      setProfile(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      try {
        if (!isSupabaseConfigured) {
          const demoProfile = await authService.getCurrentProfile();
          if (mounted) {
            setProfile(demoProfile);
          }
          return;
        }

        const {
          data: { session: currentSession },
        } = await supabase.auth.getSession();

        if (!mounted) return;
        setSession(currentSession);
        // A sessão restaurada pelo Supabase já é a sessão persistida do usuário.
        // Marcá-la como confirmada evita que o RootNavigator redirecione ao login
        // ao abrir rotas protegidas diretamente, como /admin.
        setSessionConfirmed(Boolean(currentSession));

        if (currentSession) {
          const loadedProfile = await authService.getCurrentProfile();
          if (mounted) setProfile(loadedProfile);
        } else {
          setProfile(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    bootstrap();

    if (!isSupabaseConfigured) {
      return () => {
        mounted = false;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (event === 'SIGNED_IN') setSessionConfirmed(true);
      if (event === 'SIGNED_OUT') setSessionConfirmed(false);

      if (nextSession) {
        const loadedProfile = await authService.getCurrentProfile();
        if (mounted) setProfile(loadedProfile);
      } else {
        setProfile(null);
      }
      if (mounted) setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Lembra a conta usada (nome, @, foto, e-mail) para oferecer "Continuar como ..." no próximo acesso.
  useEffect(() => {
    if (!profile || !session) return;
    void saveLastAccount({
      userId: profile.id,
      displayName: profile.display_name || profile.username,
      username: profile.username,
      email: session.user.email ?? null,
      avatarUrl: profile.avatar_url ?? null,
      provider: typeof session.user.app_metadata?.provider === 'string' ? session.user.app_metadata.provider : null,
    });
  }, [profile, session]);

  const signOut = useCallback(async () => {
    await authService.signOut();
    setSession(null);
    setProfile(null);
    setSessionConfirmed(false);
  }, []);

  const continueSavedSession = useCallback(() => setSessionConfirmed(true), []);

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        loading,
        sessionConfirmed,
        isDemoMode: !isSupabaseConfigured,
        refreshProfile,
        signOut,
        continueSavedSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Hook para acessar o estado de autenticação e perfil do usuário atual.
 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider.');
  }
  return ctx;
}
