import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/src/context/AuthContext';
import { authService, type OAuthProvider } from '@/src/services/authService';
import { setRememberSession } from '@/src/lib/supabase';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

interface SocialAuthSectionProps {
  onError: (message: string) => void;
  rememberMe?: boolean;
  loginHint?: string | null;
}

const OAUTH_BUTTONS: { provider: OAuthProvider; label: string; badge: string }[] = [
  { provider: 'google', label: 'Continuar com Google', badge: 'G' },
];

/** Google fica disponível; Apple/iCloud permanece visível como opção futura, sem iniciar OAuth. */
export function SocialAuthSection({ onError, rememberMe = true, loginHint = null }: SocialAuthSectionProps) {
  const { refreshProfile } = useAuth();
  const [loadingProvider, setLoadingProvider] = useState<OAuthProvider | null>(null);

  const handleOAuth = async (provider: OAuthProvider) => {
    setLoadingProvider(provider);
    onError('');
    try {
      await setRememberSession(rememberMe);
      await authService.signInWithOAuth(provider, loginHint);
      await refreshProfile();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Falha na autenticação.');
    } finally {
      setLoadingProvider(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>ou continue com</Text>
        <View style={styles.dividerLine} />
      </View>
      <View style={styles.buttonsStack}>
        {OAUTH_BUTTONS.map((item) => (
          <Pressable
            key={item.provider}
            onPress={() => handleOAuth(item.provider)}
            disabled={loadingProvider !== null}
            accessibilityRole="button"
            style={({ pressed }) => [styles.socialBtn, pressed && styles.socialBtnPressed]}
          >
            {loadingProvider === item.provider ? (
              <ActivityIndicator size="small" color={colors.textPrimary} />
            ) : (
              <>
                <View style={styles.badgeCircle}>
                  <Text style={item.provider === 'apple' ? styles.appleBadge : styles.badgeText}>{item.badge}</Text>
                </View>
                <Text style={styles.socialLabel}>{item.label}</Text>
              </>
            )}
          </Pressable>
        ))}
        <View style={[styles.socialBtn, styles.comingSoonBtn]} accessibilityRole="text">
          <View style={[styles.badgeCircle, styles.comingSoonBadge]}><Text style={styles.appleBadge}>A</Text></View>
          <View style={styles.appleCopy}>
            <Text style={styles.socialLabel}>Apple / iCloud</Text>
            <Text style={styles.comingSoonText}>Em breve no K</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', gap: spacing.md },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginVertical: spacing.xs },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.borderSubtle },
  dividerText: { color: colors.textMuted, fontSize: typography.fontSize.xs, textTransform: 'uppercase', letterSpacing: 0.6 },
  buttonsStack: { gap: spacing.sm },
  socialBtn: { height: 48, borderRadius: 12, backgroundColor: '#19171D', borderWidth: 1, borderColor: 'rgba(196,181,253,0.22)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  socialBtnPressed: { opacity: 0.8 },
  comingSoonBtn: { opacity: 0.62, justifyContent: 'center' },
  comingSoonBadge: { backgroundColor: '#2A2730' },
  appleCopy: { alignItems: 'flex-start' },
  comingSoonText: { color: colors.textMuted, fontSize: typography.fontSize.xs },
  badgeCircle: { width: 24, height: 24, borderRadius: radius.full, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold },
  appleBadge: { color: colors.textPrimary, fontSize: 17, lineHeight: 20, fontWeight: '700' },
  socialLabel: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
});
