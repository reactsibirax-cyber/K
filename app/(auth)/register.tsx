import { Link } from 'expo-router';
import React, { useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthDesktopShowcase, AuthMobileBrand } from '@/src/components/AuthVisual';
import { CredentialsAuthForm } from '@/src/components/CredentialsAuthForm';
import { SocialAuthSection } from '@/src/components/SocialAuthSection';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

export default function RegisterScreen() {
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= 900;
  const [intro] = useState(() => new Animated.Value(0));
  React.useEffect(() => { Animated.timing(intro, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [intro]);
  const [error, setError] = useState<string | null>(null);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={[styles.stage, isWideWeb && styles.stageWide]}>
        {isWideWeb ? <AuthDesktopShowcase /> : null}
        <ScrollView style={[styles.formPane, isWideWeb && styles.formPaneWide]} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <Animated.View style={[styles.card, isWideWeb && styles.cardWide, { opacity: intro, transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
            <View style={styles.brandHeader}>
              {isWideWeb ? <><Text style={styles.title}>Criar conta no K</Text><Text style={styles.subtitle}>Seu espaço para se conectar e compartilhar.</Text></> : <AuthMobileBrand subtitle="Conecte-se com o mundo" />}
            </View>
            {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View> : null}
            <CredentialsAuthForm mode="register" onError={setError} />
            <SocialAuthSection onError={setError} />
            <View style={styles.footer}>
              <Text style={styles.footerText}>Já possui conta?</Text>
              <Link href="/(auth)/login" asChild><Pressable hitSlop={8}><Text style={styles.footerLink}>Entrar</Text></Pressable></Link>
            </View>
          </Animated.View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  scrollContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  stage: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.md, overflow: 'hidden', backgroundColor: '#070609' },
  stageWide: { width: '100%', maxWidth: 1500, alignSelf: 'center', flexDirection: 'row', paddingHorizontal: '5%', paddingVertical: 28, gap: 38 },
  formPane: { flex: 1, width: '100%', maxWidth: 480 },
  formPaneWide: { flex: 0.9, minWidth: 390, maxWidth: 480 },
  card: { width: '100%', maxWidth: 420, backgroundColor: 'transparent', paddingHorizontal: spacing.md, paddingVertical: spacing.lg, gap: spacing.lg },
  cardWide: { maxWidth: 460, paddingHorizontal: 28, paddingVertical: 24, backgroundColor: '#111015', borderWidth: 1, borderColor: 'rgba(168,85,247,0.25)', borderRadius: 22, shadowColor: '#7E22CE', shadowOpacity: 0.24, shadowRadius: 28, shadowOffset: { width: 0, height: 8 } },
  brandHeader: { alignItems: 'center', gap: spacing.sm },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.xxl, fontWeight: typography.fontWeight.extrabold, marginTop: spacing.xs },
  subtitle: { color: colors.textSecondary, fontSize: typography.fontSize.sm, textAlign: 'center', lineHeight: typography.lineHeight.sm },
  errorBox: { backgroundColor: colors.dangerSoft, borderWidth: 1, borderColor: colors.danger, borderRadius: radius.md, padding: spacing.md },
  errorText: { color: colors.danger, fontSize: typography.fontSize.sm, textAlign: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.xs },
  footerText: { color: colors.textSecondary, fontSize: typography.fontSize.sm },
  footerLink: { color: colors.accent, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold },
});
