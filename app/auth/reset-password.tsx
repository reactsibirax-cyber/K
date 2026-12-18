import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/src/lib/supabase';
import { authService } from '@/src/services/authService';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { phone: phoneParam } = useLocalSearchParams<{ phone?: string | string[] }>();
  const phone = (Array.isArray(phoneParam) ? phoneParam[0] : phoneParam)?.trim() ?? '';
  const isPhoneRecovery = Boolean(phone);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [checkingSession, setCheckingSession] = useState(!isPhoneRecovery);
  const [phoneCodeSent, setPhoneCodeSent] = useState(false);
  const [phoneCode, setPhoneCode] = useState('');
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (isPhoneRecovery) return;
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
  }, [isPhoneRecovery]);

  const handleSendPhoneCode = async () => {
    setLoading(true);
    setError(null);
    try {
      await authService.sendPasswordResetOtp(phone);
      setPhoneCodeSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível enviar o SMS.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPhoneCode = async () => {
    setLoading(true);
    setError(null);
    try {
      await authService.verifyPasswordResetOtp(phone, phoneCode);
      setPhoneVerified(true);
      setHasRecoverySession(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível confirmar o código.');
    } finally {
      setLoading(false);
    }
  };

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
            <Text style={styles.brandMark}>K</Text>
            <Text style={styles.title}>Redefinir senha</Text>
            {isPhoneRecovery && !phoneVerified ? (
              <>
                <Text style={styles.subtitle}>
                  Vamos enviar um código ao celular vinculado {phone ? `terminado em ${phone.slice(-4)}` : 'à sua conta'}.
                </Text>
                {phoneCodeSent ? (
                  <TextInput value={phoneCode} onChangeText={setPhoneCode} placeholder="Código recebido por SMS" placeholderTextColor={colors.textMuted} keyboardType="number-pad" autoComplete="sms-otp" style={styles.input} />
                ) : null}
                {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
                <Pressable onPress={phoneCodeSent ? handleVerifyPhoneCode : handleSendPhoneCode} disabled={loading} style={styles.button}>
                  {loading ? <ActivityIndicator color={colors.white} /> : <Text style={styles.buttonText}>{phoneCodeSent ? 'Confirmar código' : 'Enviar código SMS'}</Text>}
                </Pressable>
                {phoneCodeSent ? <Pressable onPress={handleSendPhoneCode} disabled={loading}><Text style={styles.linkText}>Reenviar código</Text></Pressable> : null}
              </>
            ) : checkingSession ? (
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
  brandMark: { color: '#E4E4E7', fontSize: 72, lineHeight: 78, fontWeight: '900', letterSpacing: -6, textShadowColor: 'rgba(228,228,231,0.14)', textShadowRadius: 18, textShadowOffset: { width: 0, height: 0 } },
  subtitle: { color: colors.textSecondary, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.sm, textAlign: 'center' },
  input: { width: '100%', height: 48, backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, color: colors.textPrimary, fontSize: typography.fontSize.md },
  button: { width: '100%', minHeight: 48, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', padding: spacing.md },
  buttonText: { color: colors.white, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold },
  error: { color: colors.danger, textAlign: 'center', fontSize: typography.fontSize.sm },
  success: { color: colors.success, textAlign: 'center', fontSize: typography.fontSize.sm },
  linkText: { color: colors.accent, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold, padding: spacing.sm },
});
