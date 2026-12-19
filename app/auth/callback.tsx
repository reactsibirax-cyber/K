import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KLogo } from '@/src/components/KLogo';
import { useAuth } from '@/src/context/AuthContext';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

// Tolerância para a troca do código OAuth concluir e o AuthContext carregar o perfil.
const AUTH_TIMEOUT_MS = 8000;

function firstParam(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

export default function AuthCallbackScreen() {
  const router = useRouter();
  const { profile, loading, continueSavedSession } = useAuth();
  const { error, error_description } = useLocalSearchParams<{
    error?: string | string[];
    error_description?: string | string[];
  }>();
  const [timedOut, setTimedOut] = useState(false);
  const navigatedRef = useRef(false);

  const errorMessage = useMemo(
    () =>
      firstParam(error_description) ??
      firstParam(error) ??
      null,
    [error, error_description],
  );

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), AUTH_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (errorMessage || navigatedRef.current) return;

    if (profile) {
      navigatedRef.current = true;
      // Voltar do Google é um login explícito: confirma a sessão antes de entrar,
      // senão a guarda de rotas devolve para a tela "continuar com a conta".
      continueSavedSession();
      router.replace((profile.profile_completed === false ? '/(auth)/complete-profile' : '/(tabs)') as never);
      return;
    }

    if (timedOut && !loading) {
      navigatedRef.current = true;
      router.replace('/(auth)/login');
    }
  }, [continueSavedSession, errorMessage, loading, profile, router, timedOut]);

  const handleBackToLogin = () => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    router.replace('/(auth)/login');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <KLogo size={64} />

        {errorMessage ? (
          <>
            <Text style={styles.title}>Não foi possível entrar no K</Text>
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
            <Pressable
              onPress={handleBackToLogin}
              style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.88 }]}
            >
              <Text style={styles.primaryBtnText}>Voltar para entrar</Text>
            </Pressable>
          </>
        ) : (
          <>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={styles.title}>Entrando no K...</Text>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.lg,
  },
  title: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.xxl,
    fontWeight: typography.fontWeight.extrabold,
    textAlign: 'center',
  },
  errorBox: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    color: colors.danger,
    fontSize: typography.fontSize.sm,
    textAlign: 'center',
  },
  primaryBtn: {
    width: '100%',
    maxWidth: 420,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: colors.white,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.bold,
  },
});
