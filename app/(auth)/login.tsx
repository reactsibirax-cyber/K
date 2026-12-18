import { Link } from 'expo-router';
import { Eye, EyeOff, Lock, Mail, Sparkles } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KLogo } from '@/src/components/KLogo';
import { SocialAuthSection } from '@/src/components/SocialAuthSection';
import { useAuth } from '@/src/context/AuthContext';
import { authService } from '@/src/services/authService';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

export default function LoginScreen() {
  const { isDemoMode, refreshProfile } = useAuth();
  const [intro] = useState(() => new Animated.Value(0));
  useEffect(() => { Animated.timing(intro, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [intro]);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  const handleLogin = async () => {
    if (!identifier.trim() || !password) {
      setError('Preencha seu e-mail, @usuário ou celular e a senha.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await authService.signIn({ identifier, password });
      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!identifier.trim()) {
      setResetSuccess(null);
      setError('Digite o e-mail da conta para redefinir a senha.');
      return;
    }

    setResetLoading(true);
    setError(null);
    setResetSuccess(null);
    try {
      await authService.resetPassword(identifier);
      setResetSuccess('Enviamos um link de redefinição para seu e-mail.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar o link de redefinição.',
      );
    } finally {
      setResetLoading(false);
    }
  };

  const handleEnterDemo = async () => {
    setLoading(true);
    setError(null);
    try {
      await authService.signIn({ identifier: 'demo@k.social', password: 'demo' });
      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao entrar no modo demo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View style={[styles.card, { opacity: intro, transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
            <View style={styles.brandHeader}>
              <KLogo size={48} />
              <Text style={styles.title}>Entrar no K</Text>
              <Text style={styles.subtitle}>
                Conecte-se ao seu círculo, stories e momentos com quem importa.
              </Text>
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.form}>
              <View style={styles.inputWrap}>
                <Mail size={18} color={colors.textMuted} />
                <TextInput
                  value={identifier}
                  onChangeText={setIdentifier}
                  placeholder="E-mail, @usuário ou celular"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  autoComplete="username"
                  style={styles.input}
                />
              </View>

              <View style={styles.inputWrap}>
                <Lock size={18} color={colors.textMuted} />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Senha"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={!showPassword}
                  autoComplete="password"
                  style={styles.input}
                  onSubmitEditing={handleLogin}
                />
                <Pressable onPress={() => setShowPassword((prev) => !prev)} hitSlop={8}>
                  {showPassword ? (
                    <EyeOff size={18} color={colors.textMuted} />
                  ) : (
                    <Eye size={18} color={colors.textMuted} />
                  )}
                </Pressable>
              </View>

              <Pressable
                onPress={handleForgotPassword}
                disabled={resetLoading}
                accessibilityRole="button"
                accessibilityLabel="Esqueceu sua senha?"
                style={({ pressed }) => [
                  styles.forgotPasswordBtn,
                  pressed && { opacity: 0.72 },
                ]}
              >
                {resetLoading ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : null}
                <Text style={styles.forgotPasswordText}>Esqueceu sua senha?</Text>
              </Pressable>

              {resetSuccess ? (
                <View style={styles.successBox}>
                  <Text style={styles.successText}>{resetSuccess}</Text>
                </View>
              ) : null}

              <Pressable
                onPress={handleLogin}
                disabled={loading}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  pressed && { opacity: 0.88 },
                ]}
              >
                {loading ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.primaryBtnText}>Entrar</Text>
                )}
              </Pressable>

              {isDemoMode ? (
                <Pressable
                  onPress={handleEnterDemo}
                  disabled={loading}
                  style={({ pressed }) => [
                    styles.demoBtn,
                    pressed && { opacity: 0.82 },
                  ]}
                >
                  <Sparkles size={16} color={colors.accent} />
                  <Text style={styles.demoBtnText}>Entrar no Modo Demo</Text>
                </Pressable>
              ) : null}
            </View>

            <SocialAuthSection onError={(msg) => setError(msg || null)} />

            <View style={styles.footer}>
              <Text style={styles.footerText}>Ainda não tem conta?</Text>
              <Link href="/(auth)/register" asChild>
                <Pressable hitSlop={8}>
                  <Text style={styles.footerLink}>Criar conta</Text>
                </Pressable>
              </Link>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    gap: spacing.lg,
  },
  brandHeader: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.xxl,
    fontWeight: typography.fontWeight.extrabold,
    marginTop: spacing.xs,
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    textAlign: 'center',
    lineHeight: typography.lineHeight.sm,
  },
  errorBox: {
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
  forgotPasswordBtn: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: -spacing.xs,
  },
  forgotPasswordText: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  successBox: {
    backgroundColor: colors.closeFriendsSoft,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  successText: {
    color: colors.success,
    fontSize: typography.fontSize.sm,
    textAlign: 'center',
  },
  form: {
    gap: spacing.md,
  },
  inputWrap: {
    height: 48,
    backgroundColor: "#101014",
    borderWidth: 1,
    borderColor: "#303039",
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  input: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
  },
  primaryBtn: {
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
  demoBtn: {
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  demoBtnText: {
    color: colors.accent,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
  },
  footerText: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
  },
  footerLink: {
    color: colors.accent,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
});
