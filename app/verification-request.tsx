import { useRouter } from 'expo-router';
import { ArrowLeft, BadgeCheck } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/src/context/AuthContext';
import { assertNoError } from '@/src/services/serviceHelpers';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';

export default function VerificationRequestScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!isSupabaseConfigured || !profile?.id) { setLoading(false); return; }
      const { data, error: requestError } = await supabase.from('verification_requests')
        .select('status').eq('user_id', profile.id).order('requested_at', { ascending: false }).limit(1).maybeSingle();
      if (active) {
        if (requestError && requestError.code !== 'PGRST116') setError('Não foi possível carregar seu pedido.');
        setStatus(data?.status ?? null);
        setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [profile?.id]);

  const submit = async () => {
    if (message.trim().length < 20) { setError('Conte por que você quer solicitar o selo (mínimo 20 caracteres).'); return; }
    setSaving(true); setError(null);
    try {
      if (isSupabaseConfigured) {
        const { error: rpcError } = await supabase.rpc('submit_verification_request', { request_message: message.trim() });
        assertNoError(rpcError, 'Não foi possível enviar a solicitação.');
      } else {
        throw new Error('A solicitação de verificação precisa do Supabase conectado.');
      }
      setStatus('pending');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível enviar a solicitação.');
    } finally { setSaving(false); }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.shell}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} accessibilityLabel="Voltar"><ArrowLeft size={22} color={colors.textPrimary} /></Pressable>
          <Text style={styles.title}>Solicitar verificação</Text><View style={{ width: 22 }} />
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.icon}><BadgeCheck size={32} color={colors.accent} /></View>
          <Text style={styles.heading}>Peça seu selo no K</Text>
          <Text style={styles.description}>Envie uma explicação para a equipe. A administração vai analisar o pedido; o selo só aparece depois da aprovação.</Text>
          {loading ? <ActivityIndicator color={colors.accent} /> : status === 'pending' ? (
            <View style={styles.statusBox}><Text style={styles.statusTitle}>Pedido em análise</Text><Text style={styles.description}>Você já tem uma solicitação pendente.</Text></View>
          ) : profile?.is_verified ? (
            <View style={styles.statusBox}><Text style={styles.statusTitle}>Seu perfil já está verificado.</Text></View>
          ) : (
            <>
              <TextInput value={message} onChangeText={setMessage} maxLength={1000} multiline style={styles.input} placeholder="Explique quem você é e por que o perfil deve ser verificado..." placeholderTextColor={colors.textMuted} />
              <Text style={styles.counter}>{message.length}/1000</Text>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Pressable disabled={saving} onPress={() => void submit()} style={[styles.submit, saving && { opacity: 0.6 }]}><Text style={styles.submitText}>{saving ? 'Enviando...' : 'Enviar solicitação'}</Text></Pressable>
            </>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  shell: { flex: 1, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.borderSubtle },
  header: { minHeight: layout.headerHeight, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  content: { padding: spacing.xl, gap: spacing.md },
  icon: { width: 64, height: 64, alignSelf: 'center', borderRadius: 32, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xl },
  heading: { color: colors.textPrimary, fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.bold, textAlign: 'center' },
  description: { color: colors.textSecondary, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.md, textAlign: 'center' },
  input: { minHeight: 150, marginTop: spacing.lg, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, color: colors.textPrimary, textAlignVertical: 'top' },
  counter: { color: colors.textMuted, fontSize: typography.fontSize.xs, textAlign: 'right' },
  error: { color: colors.danger, textAlign: 'center', fontSize: typography.fontSize.sm },
  submit: { minHeight: 48, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  submitText: { color: colors.white, fontWeight: typography.fontWeight.bold },
  statusBox: { marginTop: spacing.xl, padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surface, gap: spacing.sm },
  statusTitle: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold, textAlign: 'center' },
});
