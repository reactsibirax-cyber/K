import { Smartphone, X } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '@/src/context/AuthContext';
import { authService, type OAuthProvider } from '@/src/services/authService';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';

interface SocialAuthSectionProps {
  onError: (message: string) => void;
}

const OAUTH_BUTTONS: { provider: OAuthProvider; label: string; shortBadge: string }[] = [
  { provider: 'google', label: 'Continuar com Google', shortBadge: 'G' },
  { provider: 'apple', label: 'Continuar com Apple (iCloud)', shortBadge: '' },
  { provider: 'facebook', label: 'Continuar com Meta (Facebook)', shortBadge: 'f' },
];

/**
 * Botões de login social (Google, Apple, Meta) e fluxo de SMS OTP por celular.
 */
export function SocialAuthSection({ onError }: SocialAuthSectionProps) {
  const { refreshProfile } = useAuth();
  const [loadingProvider, setLoadingProvider] = useState<OAuthProvider | null>(null);

  const [phoneModalVisible, setPhoneModalVisible] = useState(false);
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [phoneLoading, setPhoneLoading] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const handleOAuth = async (provider: OAuthProvider) => {
    setLoadingProvider(provider);
    onError('');
    try {
      await authService.signInWithOAuth(provider);
      await refreshProfile();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Falha na autenticação social.');
    } finally {
      setLoadingProvider(null);
    }
  };

  const handleSendOtp = async () => {
    const cleanPhone = phone.trim();
    if (!cleanPhone) {
      setPhoneError('Informe seu número com DDI (ex: +5511999999999).');
      return;
    }
    setPhoneLoading(true);
    setPhoneError(null);
    try {
      await authService.signInWithPhoneOtp(cleanPhone);
      setOtpSent(true);
    } catch (err) {
      setPhoneError(err instanceof Error ? err.message : 'Não foi possível enviar o SMS.');
    } finally {
      setPhoneLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    const cleanCode = otpCode.trim();
    if (!cleanCode) {
      setPhoneError('Digite o código recebido por SMS.');
      return;
    }
    setPhoneLoading(true);
    setPhoneError(null);
    try {
      await authService.verifyPhoneOtp(phone.trim(), cleanCode);
      setPhoneModalVisible(false);
      await refreshProfile();
    } catch (err) {
      setPhoneError(err instanceof Error ? err.message : 'Código inválido.');
    } finally {
      setPhoneLoading(false);
    }
  };

  const resetPhoneModal = () => {
    setPhoneModalVisible(false);
    setOtpSent(false);
    setOtpCode('');
    setPhoneError(null);
  };

  return (
    <View style={styles.container}>
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>ou continue com</Text>
        <View style={styles.dividerLine} />
      </View>

      <View style={styles.buttonsStack}>
        {OAUTH_BUTTONS.map((item) => {
          const isLoading = loadingProvider === item.provider;
          return (
            <Pressable
              key={item.provider}
              onPress={() => handleOAuth(item.provider)}
              disabled={loadingProvider !== null}
              style={({ pressed }) => [
                styles.socialBtn,
                pressed && styles.socialBtnPressed,
              ]}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color={colors.textPrimary} />
              ) : (
                <>
                  <View style={styles.badgeCircle}>
                    <Text style={styles.badgeText}>{item.shortBadge}</Text>
                  </View>
                  <Text style={styles.socialLabel}>{item.label}</Text>
                </>
              )}
            </Pressable>
          );
        })}

        <Pressable
          onPress={() => setPhoneModalVisible(true)}
          disabled={loadingProvider !== null}
          style={({ pressed }) => [styles.socialBtn, pressed && styles.socialBtnPressed]}
        >
          <View style={styles.badgeCircle}>
            <Smartphone size={14} color={colors.textPrimary} />
          </View>
          <Text style={styles.socialLabel}>Continuar com Celular (SMS)</Text>
        </Pressable>
      </View>

      <Modal
        visible={phoneModalVisible}
        transparent
        animationType="fade"
        onRequestClose={resetPhoneModal}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Entrar com Celular (SMS)</Text>
              <Pressable onPress={resetPhoneModal} hitSlop={8}>
                <X size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <Text style={styles.modalSubtitle}>
              {otpSent
                ? `Enviamos um código de verificação para ${phone}.`
                : 'Informe seu número com código do país (ex: +5511999999999).'}
            </Text>

            {phoneError ? <Text style={styles.errorText}>{phoneError}</Text> : null}

            <TextInput
              value={phone}
              onChangeText={setPhone}
              placeholder="+5511999999999"
              placeholderTextColor={colors.textMuted}
              keyboardType="phone-pad"
              editable={!otpSent}
              style={[styles.input, otpSent && styles.inputDisabled]}
            />

            {otpSent ? (
              <TextInput
                value={otpCode}
                onChangeText={setOtpCode}
                placeholder="Código de 6 dígitos"
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                maxLength={8}
                style={styles.input}
              />
            ) : null}

            <Pressable
              onPress={otpSent ? handleVerifyOtp : handleSendOtp}
              disabled={phoneLoading}
              style={({ pressed }) => [
                styles.primaryBtn,
                pressed && { opacity: 0.88 },
              ]}
            >
              {phoneLoading ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {otpSent ? 'Verificar código' : 'Enviar código SMS'}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: spacing.md,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: spacing.xs,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.borderSubtle,
  },
  dividerText: {
    color: colors.textMuted,
    fontSize: typography.fontSize.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  buttonsStack: {
    gap: spacing.sm,
  },
  socialBtn: {
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  socialBtnPressed: {
    opacity: 0.8,
  },
  badgeCircle: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  socialLabel: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: layout.maxContentWidth - 120,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
  },
  modalSubtitle: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    lineHeight: typography.lineHeight.sm,
  },
  input: {
    height: 46,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
  },
  inputDisabled: {
    opacity: 0.65,
  },
  errorText: {
    color: colors.danger,
    fontSize: typography.fontSize.sm,
  },
  primaryBtn: {
    height: 46,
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
