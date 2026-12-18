import { Link, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KLogo } from '@/src/components/KLogo';
import { supabase } from '@/src/lib/supabase';
import { authService } from '@/src/services/authService';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) {
        setHasRecoverySession(Boolean(data.session));
        setCheckingSession(false);
      }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && (event === 'PASSWORD_RECOVERY' || session)) setHasRecoverySession(Boolean(session));
      if (active) setCheckingSession(false);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleUpdate = async () => {
    setError(null);
    if (password.length < 6) {
      setError('Use uma senha com pelo menos 6 caracteres.');
      return;
    }
    if (password !== confirmation) {
      setError('As senhas não coincidem.');
      return;
    }
    setLoading(true);
    try {
      await authService.updatePassword(password);
      setSuccess(true);
      setTimeout(() => router.replace('/(auth)/login'), 1200);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível atualizar a senha.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <KLogo size={48} />
            <Text style={styles.title}>Redefinir senha</Text>
            {checkingSession ? (
              <ActivityIndicator size="large" color={colors.accent} />
            ) : !hasRecoverySession ? (
              <>
                <Text style={styles.subtitle}>Este link expirou ou já foi usado. Peça um novo link na tela de entrada.</Text>
                <Link href="/(auth)/login" asChild>
                  <Pressable style={styles.button}><Text style={styles.buttonText}>Voltar para entrar</Text></Pressable>
                </Link>
              </>
            ) : (
              <>
                <Text style={styles.subtitle}>Escolha uma nova senha para sua conta.</Text>
                <TextInput value={password} onChangeText={setPassword} placeholder="Nova senha" placeholderTextColor={colors.textMuted} secureTextEntry autoCapitalize="none" style={styles.input} />
                <TextInput value={confirmation} onChangeText={setConfirmation} placeholder="Confirme a nova senha" placeholderTextColor={colors.textMuted} secureTextEntry autoCapitalize="none" style={styles.input} />
                {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
                {success ? <Text style={styles.success}>Senha atualizada. Voltando para a entrada…</Text> : null}
                <Pressable onPress={handleUpdate} disabled={loading || success} style={styles.button}>
                  {loading ? <ActivityIndicator color={colors.white} /> : <Text style={styles.buttonText}>Salvar nova senha</Text>}
                </Pressable>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  card: { width: '100%', maxWidth: 420, alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.xxl, fontWeight: typography.fontWeight.extrabold },
  subtitle: { color: colors.textSecondary, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.sm, textAlign: 'center' },
  input: { width: '100%', height: 48, backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, color: colors.textPrimary, fontSize: typography.fontSize.md },
  button: { width: '100%', minHeight: 48, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', padding: spacing.md },
  buttonText: { color: colors.white, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold },
  error: { color: colors.danger, textAlign: 'center', fontSize: typography.fontSize.sm },
  success: { color: colors.success, textAlign: 'center', fontSize: typography.fontSize.sm },
});
