import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, ShieldCheck, Smartphone } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';
import { mfaService } from '@/src/services/mfaService';
import { useAuth } from '@/src/context/AuthContext';

type EnrollmentDraft = { factorId: string; qrSvg: string; secret: string };

export default function MfaScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const { signOut } = useAuth();
  const isChallenge = params.mode === 'challenge';
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [factorId, setFactorId] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [draft, setDraft] = useState<EnrollmentDraft | null>(null);

  const loadFactors = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const status = await mfaService.getStatus();
      setEnabled(status.enabled);
      const selected = isChallenge ? status.verifiedFactorIds[0] : status.verifiedFactorIds[0];
      setFactorId(selected ?? null);
      if (isChallenge && !selected) {
        setError('Esta conta não tem um autenticador ativo. Entre novamente ou configure a verificação em duas etapas nas Configurações.');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar as opções de segurança.');
    } finally {
      setLoading(false);
    }
  }, [isChallenge]);

  useEffect(() => { void loadFactors(); }, [loadFactors]);

  const beginEnrollment = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const enrollment = await mfaService.beginEnrollment();
      setDraft(enrollment);
      setFactorId(enrollment.factorId);
      setCode('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível iniciar a configuração do autenticador.');
    } finally {
      setBusy(false);
    }
  };

  const confirmEnrollment = async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      await mfaService.verifyFactor(draft.factorId, code);
      setDraft(null);
      setCode('');
      setEnabled(true);
      setFactorId(draft.factorId);
      setNotice('Verificação em duas etapas ativada. Guarde o acesso ao aplicativo autenticador.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'O código não foi aceito. Confira o relógio do celular e tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  const verifySignIn = async () => {
    if (!factorId) return;
    setBusy(true);
    setError(null);
    try {
      await mfaService.verifyFactor(factorId, code);
      router.replace('/(tabs)');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Código inválido. Tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  const disableMfa = async () => {
    if (!factorId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await mfaService.removeFactor(factorId, code);
      setEnabled(false);
      setFactorId(null);
      setCode('');
      setNotice('Verificação em duas etapas desativada.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível desativar a verificação em duas etapas.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.shell}>
        {!isChallenge ? (
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={() => router.back()} hitSlop={8}>
              <ArrowLeft size={22} color={colors.textPrimary} />
            </Pressable>
            <Text style={styles.headerTitle}>Segurança da conta</Text>
            <View style={{ width: 22 }} />
          </View>
        ) : null}

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.icon}><ShieldCheck size={29} color={colors.accent} /></View>
          <Text style={styles.title}>{isChallenge ? 'Confirme sua identidade' : 'Verificação em duas etapas'}</Text>
          <Text style={styles.subtitle}>
            {isChallenge
              ? 'Digite o código temporário do seu aplicativo autenticador para continuar.'
              : 'Use um aplicativo autenticador para adicionar uma etapa de segurança ao entrar na sua conta.'}
          </Text>

          {loading ? <ActivityIndicator color={colors.accent} /> : null}

          {!loading && isChallenge ? (
            <View style={styles.card}>
              {factorId ? <>
                <Text style={styles.sectionTitle}>Código de segurança</Text>
                <TextInput value={code} onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 8))} keyboardType="number-pad" maxLength={8} placeholder="000000" placeholderTextColor={colors.textMuted} style={styles.codeInput} accessibilityLabel="Código do aplicativo autenticador" />
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Pressable disabled={busy || code.length < 6} onPress={() => void verifySignIn()} style={[styles.primary, (busy || code.length < 6) && styles.disabled]}>
                  {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryText}>Verificar e continuar</Text>}
                </Pressable>
                <Pressable disabled={busy} onPress={() => void signOut()} style={styles.secondary}><Text style={styles.secondaryText}>Sair desta conta</Text></Pressable>
              </> : <>
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Pressable onPress={() => router.replace('/(auth)/login')} style={styles.primary}><Text style={styles.primaryText}>Voltar para entrar</Text></Pressable>
              </>}
            </View>
          ) : null}

          {!loading && !isChallenge ? (
            <View style={styles.card}>
              <View style={styles.statusRow}>
                <Smartphone size={19} color={enabled ? colors.accent : colors.textMuted} />
                <View style={styles.statusCopy}>
                  <Text style={styles.sectionTitle}>Aplicativo autenticador</Text>
                  <Text style={styles.detail}>{enabled ? 'Ativo nesta conta' : 'Ainda não configurado'}</Text>
                </View>
                <View style={[styles.statusDot, enabled && styles.statusDotOn]} />
              </View>

              {draft ? <View style={styles.enrollment}>
                <Text style={styles.detail}>Escaneie o QR com Google Authenticator, Microsoft Authenticator, 1Password ou outro app compatível.</Text>
                <View style={styles.qrBox}>
                  <SvgXml xml={draft.qrSvg} width={220} height={220} />
                </View>
                <Text style={styles.secretLabel}>Se não conseguir escanear, digite este código no autenticador:</Text>
                <Text selectable style={styles.secret}>{draft.secret}</Text>
                <Text style={styles.sectionTitle}>Confirme com o código exibido no aplicativo</Text>
                <TextInput value={code} onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 8))} keyboardType="number-pad" maxLength={8} placeholder="000000" placeholderTextColor={colors.textMuted} style={styles.codeInput} accessibilityLabel="Código para ativar autenticação em duas etapas" />
                <Pressable disabled={busy || code.length < 6} onPress={() => void confirmEnrollment()} style={[styles.primary, (busy || code.length < 6) && styles.disabled]}>
                  {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryText}>Ativar verificação</Text>}
                </Pressable>
              </View> : null}

              {!draft && !enabled ? <Pressable disabled={busy} onPress={() => void beginEnrollment()} style={[styles.primary, busy && styles.disabled]}>
                {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryText}>Configurar autenticador</Text>}
              </Pressable> : null}

              {enabled ? <>
                <Text style={styles.detail}>Para desativar, confirme com o código atual. Seu próximo login não pedirá esta etapa.</Text>
                <TextInput value={code} onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 8))} keyboardType="number-pad" maxLength={8} placeholder="Código atual" placeholderTextColor={colors.textMuted} style={styles.codeInput} accessibilityLabel="Código atual para desativar MFA" />
                <Pressable disabled={busy || code.length < 6} onPress={() => void disableMfa()} style={[styles.danger, (busy || code.length < 6) && styles.disabled]}>
                  {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryText}>Desativar verificação</Text>}
                </Pressable>
              </> : null}
            </View>
          ) : null}

          {error && !isChallenge && !draft ? <Text style={styles.error}>{error}</Text> : null}
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  shell: { flex: 1, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.borderSubtle },
  header: { minHeight: layout.headerHeight, paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  content: { flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', padding: spacing.xl, gap: spacing.md, justifyContent: 'center' },
  icon: { width: 64, height: 64, alignSelf: 'center', borderRadius: 32, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.bold, textAlign: 'center' },
  subtitle: { color: colors.textSecondary, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.md, textAlign: 'center' },
  card: { marginTop: spacing.md, gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  statusCopy: { flex: 1, gap: 3 },
  sectionTitle: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.semibold },
  detail: { color: colors.textSecondary, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.md },
  statusDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.textMuted },
  statusDotOn: { backgroundColor: colors.success },
  enrollment: { gap: spacing.md, marginTop: spacing.md },
  qrBox: { alignSelf: 'center', width: 236, height: 236, alignItems: 'center', justifyContent: 'center', padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.white, overflow: 'hidden' },
  secretLabel: { color: colors.textSecondary, fontSize: typography.fontSize.xs, lineHeight: typography.lineHeight.sm },
  secret: { color: colors.textPrimary, fontFamily: 'monospace', fontSize: typography.fontSize.sm, letterSpacing: 1.2, textAlign: 'center', padding: spacing.md, backgroundColor: colors.background, borderRadius: radius.sm },
  codeInput: { minHeight: 52, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.background, color: colors.textPrimary, paddingHorizontal: spacing.md, fontSize: 22, fontWeight: typography.fontWeight.bold, letterSpacing: 6, textAlign: 'center' },
  primary: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.accent },
  danger: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.danger },
  primaryText: { color: colors.white, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold },
  secondary: { alignItems: 'center', padding: spacing.sm },
  secondaryText: { color: colors.textSecondary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  disabled: { opacity: 0.55 },
  error: { color: colors.danger, fontSize: typography.fontSize.sm, textAlign: 'center' },
  notice: { color: colors.success, fontSize: typography.fontSize.sm, textAlign: 'center', lineHeight: typography.lineHeight.md },
});
