import { Link } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/src/components/Avatar';
import { AuthDesktopShowcase, AuthMobileBrand } from '@/src/components/AuthVisual';
import { CredentialsAuthForm } from '@/src/components/CredentialsAuthForm';
import { SocialAuthSection } from '@/src/components/SocialAuthSection';
import { getLastAccount, type LastAccount } from '@/src/lib/lastAccount';
import { getRememberSession, setRememberSession } from '@/src/lib/supabase';
import { authService } from '@/src/services/authService';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';
import { useAuth } from '@/src/context/AuthContext';

export default function LoginScreen() {
  const { profile, session, sessionConfirmed, continueSavedSession, signOut, refreshProfile } = useAuth();
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= 900;
  const [intro] = useState(() => new Animated.Value(0));
  React.useEffect(() => { Animated.timing(intro, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [intro]);
  const [error, setError] = useState<string | null>(null);
  const [rememberMe, setRememberMe] = useState(true);
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const [switchingBusy, setSwitchingBusy] = useState(false);
  const showSavedAccount = Boolean(profile && session && !sessionConfirmed && !switchingAccount);
  const [lastAccount, setLastAccount] = useState<LastAccount | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  useEffect(() => { void getRememberSession().then(setRememberMe); }, []);
  useEffect(() => { void getLastAccount().then(setLastAccount); }, []);
  // Sem sessão ativa, mas com uma conta Google usada antes: oferece entrar nela com um toque.
  const showLastGoogleAccount = Boolean(!session && lastAccount?.provider === 'google' && !switchingAccount);

  const continueWithLastGoogle = async () => {
    if (!lastAccount) return;
    setGoogleBusy(true);
    setError(null);
    try {
      await setRememberSession(true);
      await authService.signInWithOAuth('google', lastAccount.email);
      await refreshProfile();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha na autenticação.');
    } finally {
      setGoogleBusy(false);
    }
  };

  // Só confirma a conta. Quem leva para dentro do app é a guarda de rotas do _layout,
  // assim não existe a corrida entre "navegar para as abas" e "sessão ainda não confirmada",
  // que mandava a pessoa de volta para esta tela.
  const continueWithSavedAccount = () => {
    continueSavedSession();
  };

  const chooseAnotherAccount = async () => {
    setSwitchingBusy(true);
    setError(null);
    try {
      await signOut();
      setSwitchingAccount(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível trocar de conta.');
    } finally {
      setSwitchingBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={[styles.stage, isWideWeb && styles.stageWide]}>
        {isWideWeb ? <AuthDesktopShowcase /> : null}
        <ScrollView style={[styles.formPane, isWideWeb && styles.formPaneWide]} contentContainerStyle={styles.formScroll} keyboardShouldPersistTaps="handled">
          <Animated.View style={[styles.card, isWideWeb && styles.cardWide, { opacity: intro, transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
            {isWideWeb ? <View style={styles.heading}><Text style={styles.title}>Entrar no K</Text><Text style={styles.subtitle}>Conecte-se e compartilhe histórias.</Text></View> : <AuthMobileBrand subtitle="Conecte-se com o mundo" />}
            {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}
            {showSavedAccount ? (
              <View style={styles.savedAccountCard}>
                <Text style={styles.savedAccountEyebrow}>Conta salva neste dispositivo</Text>
                <View style={styles.savedAvatar}><Avatar uri={profile?.avatar_url} name={profile?.display_name ?? profile?.username} size={72} ring="normal" /></View>
                <Text style={styles.savedAccountName} numberOfLines={1}>{profile?.display_name || profile?.username || 'Sua conta K'}</Text>
                <Text style={styles.savedAccountHandle} numberOfLines={1}>@{profile?.username}</Text>
                <Text style={styles.savedAccountEmail} numberOfLines={1}>{session?.user.email}</Text>
                <Pressable onPress={continueWithSavedAccount} style={({ pressed }) => [styles.continueButton, pressed && styles.buttonPressed]} accessibilityRole="button">
                  <Text style={styles.continueButtonText} numberOfLines={1}>Continuar como {(profile?.display_name || profile?.username || 'esta conta').split(' ')[0]}</Text>
                </Pressable>
                <Pressable onPress={() => void chooseAnotherAccount()} disabled={switchingBusy} style={({ pressed }) => [styles.switchButton, pressed && styles.buttonPressed]} accessibilityRole="button">
                  <Text style={styles.switchButtonText}>{switchingBusy ? 'Trocando conta…' : 'Entrar com outra conta'}</Text>
                </Pressable>
              </View>
            ) : showLastGoogleAccount && lastAccount ? (
              <View style={styles.savedAccountCard}>
                <Text style={styles.savedAccountEyebrow}>Última conta usada</Text>
                <View style={styles.savedAvatar}><Avatar uri={lastAccount.avatarUrl} name={lastAccount.displayName} size={72} ring="normal" /></View>
                <Text style={styles.savedAccountName} numberOfLines={1}>{lastAccount.displayName}</Text>
                <Text style={styles.savedAccountHandle} numberOfLines={1}>@{lastAccount.username}</Text>
                {lastAccount.email ? <Text style={styles.savedAccountEmail} numberOfLines={1}>{lastAccount.email}</Text> : null}
                <Pressable onPress={() => void continueWithLastGoogle()} disabled={googleBusy} style={({ pressed }) => [styles.continueButton, pressed && styles.buttonPressed]} accessibilityRole="button">
                  <Text style={styles.continueButtonText} numberOfLines={1}>{googleBusy ? 'Entrando…' : `Continuar como ${lastAccount.displayName.split(' ')[0]}`}</Text>
                </Pressable>
                <Pressable onPress={() => setSwitchingAccount(true)} style={({ pressed }) => [styles.switchButton, pressed && styles.buttonPressed]} accessibilityRole="button">
                  <Text style={styles.switchButtonText}>Entrar com outra conta</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <CredentialsAuthForm mode="login" onError={setError} rememberMe={rememberMe} onRememberMeChange={(value) => { setRememberMe(value); void setRememberSession(value); }} />
                <SocialAuthSection onError={setError} rememberMe={rememberMe} />
                <View style={styles.footer}>
                  <Text style={styles.footerText}>Ainda não tem conta?</Text>
                  <Link href="/(auth)/register" asChild><Pressable hitSlop={8}><Text style={styles.footerLink}>Criar conta</Text></Pressable></Link>
                </View>
              </>
            )}
          </Animated.View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  stage: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.xl, overflow: 'hidden', backgroundColor: colors.background },
  stageWide: { width: '100%', maxWidth: 1500, alignSelf: 'center', flexDirection: 'row', paddingHorizontal: '5%', paddingVertical: 32, gap: 42 },
  formPane: { flex: 1, width: '100%', maxWidth: 480 },
  formPaneWide: { flex: 0.9, minWidth: 390, maxWidth: 480 },
  formScroll: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.md },
  card: { width: '100%', maxWidth: 460, backgroundColor: 'transparent', paddingHorizontal: spacing.md, paddingVertical: spacing.lg, gap: spacing.lg },
  cardWide: { maxWidth: 460, paddingHorizontal: 28, paddingVertical: 28, backgroundColor: colors.surface, borderWidth: 1, borderColor: 'rgba(168,85,247,0.25)', borderRadius: 22, shadowColor: '#7E22CE', shadowOpacity: 0.24, shadowRadius: 28, shadowOffset: { width: 0, height: 8 } },
  heading: { alignItems: 'center', gap: spacing.xs, marginBottom: spacing.xs },
  title: { color: colors.textPrimary, fontSize: 25, fontWeight: typography.fontWeight.bold },
  subtitle: { color: colors.textSecondary, fontSize: typography.fontSize.sm, textAlign: 'center', lineHeight: typography.lineHeight.sm },
  errorBox: { backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: colors.danger, borderRadius: radius.md, padding: spacing.md },
  errorText: { color: colors.danger, fontSize: typography.fontSize.sm, textAlign: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.xs },
  footerText: { color: colors.textSecondary, fontSize: typography.fontSize.sm },
  footerLink: { color: colors.accent, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold },
  savedAccountCard: { width: '100%', gap: spacing.sm, padding: spacing.lg, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: 'rgba(168,85,247,0.28)' },
  savedAccountEyebrow: { color: colors.textMuted, fontSize: typography.fontSize.xs, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 0.8 },
  savedAccountName: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold, textAlign: 'center' },
  savedAvatar: { alignItems: 'center', marginVertical: spacing.xs },
  savedAccountHandle: { color: colors.accentBright, fontSize: typography.fontSize.sm, textAlign: 'center', fontWeight: typography.fontWeight.semibold },
  savedAccountEmail: { color: colors.textSecondary, fontSize: typography.fontSize.sm, textAlign: 'center', marginBottom: spacing.sm },
  continueButton: { minHeight: 48, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  continueButtonText: { color: colors.white, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold },
  switchButton: { minHeight: 44, borderRadius: 12, backgroundColor: '#19171D', borderWidth: 1, borderColor: 'rgba(196,181,253,0.22)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  switchButtonText: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  buttonPressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
});
