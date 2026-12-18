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
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthDesktopShowcase, AuthMobileBrand } from '@/src/components/AuthVisual';
import { SocialAuthSection } from '@/src/components/SocialAuthSection';
import { useAuth } from '@/src/context/AuthContext';
import { authService } from '@/src/services/authService';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

export default function LoginScreen() {
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= 900;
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
        <View style={[styles.stage, isWideWeb && styles.stageWide]}>
          {!isWideWeb ? <><View pointerEvents="none" style={styles.mobileGlowTop} /><View pointerEvents="none" style={styles.mobileGlowBottom} /></> : null}
          {isWideWeb ? <AuthDesktopShowcase /> : null}
          <ScrollView
            style={[styles.formPane, isWideWeb && styles.formPaneWide]}
            contentContainerStyle={styles.formScroll}
            keyboardShouldPersistTaps="handled"
          >
          <Animated.View style={[styles.card, isWideWeb && styles.cardWide, { opacity: intro, transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
            {isWideWeb ? (
              <View style={styles.desktopHeading}>
                <Text style={styles.desktopTitle}>Entrar no K</Text>
                <Text style={styles.subtitle}>Conecte-se e compartilhe histórias.</Text>
              </View>
            ) : <AuthMobileBrand subtitle="Conecte-se com o mundo" />}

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
        </View>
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
  stage: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.xl, overflow: 'hidden', backgroundColor: '#070609' },
  stageWide: { width: '100%', maxWidth: 1500, alignSelf: 'center', flexDirection: 'row', paddingHorizontal: '5%', paddingVertical: 32, gap: 42 },
  mobileGlowTop: { position: 'absolute', top: '9%', right: '-20%', width: 270, height: 270, borderRadius: 180, backgroundColor: 'rgba(126,34,206,0.11)' },
  mobileGlowBottom: { position: 'absolute', bottom: '-18%', left: '-22%', width: 330, height: 280, borderRadius: 190, backgroundColor: 'rgba(147,51,234,0.16)' },
  formPane: { flex: 1, width: '100%', maxWidth: 480 },
  formPaneWide: { flex: 0.9, minWidth: 390, maxWidth: 480 },
  formScroll: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.md },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: 'transparent',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.lg,
    gap: spacing.lg,
  },
  cardWide: { maxWidth: 460, paddingHorizontal: 28, paddingVertical: 28, backgroundColor: '#111015', borderWidth: 1, borderColor: 'rgba(168,85,247,0.25)', borderRadius: 22, shadowColor: '#7E22CE', shadowOpacity: 0.24, shadowRadius: 28, shadowOffset: { width: 0, height: 8 } },
  desktopHeading: { alignItems: 'center', gap: spacing.xs, marginBottom: spacing.xs },
  desktopTitle: { color: colors.textPrimary, fontSize: 25, fontWeight: typography.fontWeight.bold },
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
    backgroundColor: '#17151B',
    borderWidth: 1,
    borderColor: 'rgba(196,181,253,0.27)',
    borderRadius: 12,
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
    height: 50,
    borderRadius: 12,
    backgroundColor: '#8B25E8',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#A020F0', shadowOpacity: 0.42, shadowRadius: 13, shadowOffset: { width: 0, height: 5 },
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
