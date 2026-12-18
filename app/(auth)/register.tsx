import { Link } from 'expo-router';
import { AtSign, Eye, EyeOff, Lock, Mail, Smartphone, User } from 'lucide-react-native';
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

export default function RegisterScreen() {
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= 900;
  const { refreshProfile } = useAuth();
  const [intro] = useState(() => new Animated.Value(0));
  useEffect(() => { Animated.timing(intro, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [intro]);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const [phoneOtpPending, setPhoneOtpPending] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [resendLoading, setResendLoading] = useState(false);

  const handleRegister = async () => {
    const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9._]/g, '');
    if (!cleanUsername || !email.trim() || !/^\+[1-9]\d{7,14}$/.test(phone.trim()) || password.length < 6) {
      setError('Informe usuário, e-mail, celular no formato +55... e senha com pelo menos 6 caracteres.');
      return;
    }

    setLoading(true);
    setError(null);
    setInfoMessage(null);
    try {
      const profile = await authService.signUp({
        email,
        phone,
        password,
        username: cleanUsername,
        displayName: displayName.trim() || cleanUsername,
      });

      if (!profile) {
        setPhoneOtpPending(true);
        setInfoMessage(`Enviamos um código SMS para ${phone}. Confirme o número para criar sua conta.`);
        return;
      }

      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar a conta.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendPhoneCode = async () => {
    setResendLoading(true);
    setError(null);
    try {
      await authService.resendPhoneSignupCode(phone);
      setInfoMessage(`Enviamos outro código SMS para ${phone}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível reenviar o código.');
    } finally {
      setResendLoading(false);
    }
  };

  const handleVerifyPhone = async () => {
    if (!phoneCode.trim()) {
      setError('Digite o código recebido por SMS.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await authService.verifyPhoneSignup(phone, phoneCode, email);
      setInfoMessage('Celular confirmado. Verifique seu e-mail para confirmar o endereço.');
      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível confirmar o celular.');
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
          <ScrollView style={[styles.formPane, isWideWeb && styles.formPaneWide]} contentContainerStyle={[styles.scrollContent, isWideWeb && styles.scrollContentWide]} keyboardShouldPersistTaps="handled">
          <Animated.View style={[styles.card, isWideWeb && styles.cardWide, { opacity: intro, transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
            <View style={styles.brandHeader}>
              {isWideWeb ? (
                <>
                  <Text style={styles.title}>Criar conta no K</Text>
                  <Text style={styles.subtitle}>Seu espaço para se conectar e compartilhar.</Text>
                </>
              ) : <AuthMobileBrand subtitle="Conecte-se com o mundo" />}
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {infoMessage ? (
              <View style={styles.infoBox}>
                <Text style={styles.infoText}>{infoMessage}</Text>
              </View>
            ) : null}

            <View style={styles.form}>
              {phoneOtpPending ? (
                <>
                  <TextInput
                    value={phoneCode}
                    onChangeText={setPhoneCode}
                    placeholder="Código recebido por SMS"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="number-pad"
                    autoComplete="sms-otp"
                    style={styles.otpInput}
                  />
                  <Pressable onPress={handleVerifyPhone} disabled={loading} style={styles.primaryBtn}>
                    {loading ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryBtnText}>Confirmar celular</Text>}
                  </Pressable>
                  <Pressable onPress={handleResendPhoneCode} disabled={resendLoading} style={styles.resendBtn}>
                    {resendLoading ? <ActivityIndicator size="small" color={colors.accent} /> : <Text style={styles.resendText}>Reenviar código</Text>}
                  </Pressable>
                </>
              ) : (
                <>
              <View style={styles.inputWrap}>
                <User size={18} color={colors.textMuted} />
                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="Nome completo"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                />
              </View>

              <View style={styles.inputWrap}>
                <AtSign size={18} color={colors.textMuted} />
                <TextInput
                  value={username}
                  onChangeText={setUsername}
                  placeholder="usuário (ex: marina.luz)"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  style={styles.input}
                />
              </View>

              <View style={styles.inputWrap}>
                <Mail size={18} color={colors.textMuted} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="E-mail"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                  style={styles.input}
                />
              </View>

              <View style={styles.inputWrap}>
                <Smartphone size={18} color={colors.textMuted} />
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="Celular com código do país (+55...)"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  style={styles.input}
                />
              </View>

              <View style={styles.inputWrap}>
                <Lock size={18} color={colors.textMuted} />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Senha (mínimo 6 caracteres)"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={!showPassword}
                  style={styles.input}
                  onSubmitEditing={handleRegister}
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
                onPress={handleRegister}
                disabled={loading}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  pressed && { opacity: 0.88 },
                ]}
              >
                {loading ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.primaryBtnText}>Cadastrar</Text>
                )}
              </Pressable>
                </>
              )}
            </View>

            <SocialAuthSection onError={(msg) => setError(msg || null)} />

            <View style={styles.footer}>
              <Text style={styles.footerText}>Já possui conta?</Text>
              <Link href="/(auth)/login" asChild>
                <Pressable hitSlop={8}>
                  <Text style={styles.footerLink}>Entrar</Text>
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
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  stage: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.md, overflow: 'hidden', backgroundColor: '#070609' },
  stageWide: { width: '100%', maxWidth: 1500, alignSelf: 'center', flexDirection: 'row', paddingHorizontal: '5%', paddingVertical: 28, gap: 38 },
  mobileGlowTop: { position: 'absolute', top: '8%', right: '-20%', width: 270, height: 270, borderRadius: 180, backgroundColor: 'rgba(126,34,206,0.11)' },
  mobileGlowBottom: { position: 'absolute', bottom: '-18%', left: '-22%', width: 330, height: 280, borderRadius: 190, backgroundColor: 'rgba(147,51,234,0.16)' },
  formPane: { flex: 1, width: '100%', maxWidth: 480 },
  formPaneWide: { flex: 0.9, minWidth: 390, maxWidth: 480 },
  scrollContentWide: { width: '100%', maxWidth: 460, padding: 0 },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: 'transparent',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.lg,
    gap: spacing.lg,
  },
  cardWide: { maxWidth: 460, paddingHorizontal: 28, paddingVertical: 24, backgroundColor: '#111015', borderWidth: 1, borderColor: 'rgba(168,85,247,0.25)', borderRadius: 22, shadowColor: '#7E22CE', shadowOpacity: 0.24, shadowRadius: 28, shadowOffset: { width: 0, height: 8 } },
  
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
  infoBox: {
    backgroundColor: colors.closeFriendsSoft,
    borderWidth: 1,
    borderColor: colors.closeFriends,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  infoText: {
    color: colors.closeFriends,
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
  otpInput: {
    height: 48,
    backgroundColor: '#101014',
    borderWidth: 1,
    borderColor: '#303039',
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    textAlign: 'center',
    letterSpacing: 4,
  },
  resendBtn: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  resendText: { color: colors.accent, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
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
