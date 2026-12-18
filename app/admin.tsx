import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ArrowLeft, BadgeCheck, Ban, Check, Search, ShieldCheck, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/src/context/AuthContext';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { socialService } from '@/src/services/socialService';
import type { Profile } from '@/src/types/database';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';

interface VerificationRequestRow {
  id: string;
  user_id: string;
  message: string;
  requested_at: string;
  document_path?: string | null;
  requester: Profile | null;
}

interface ProfileReportRow {
  report_id: string;
  target_id: string;
  target_username: string | null;
  target_display_name: string | null;
  reason_category: string;
  reason: string | null;
  created_at: string;
  reporter_username: string | null;
  reporter_display_name: string | null;
  pending_count: number;
}

const REPORT_LABELS: Record<string, string> = {
  adult_content: 'Conteúdo adulto', pornography: 'Pornografia', minor_safety: 'Risco a menores',
  bullying_harassment: 'Bullying ou assédio', hate_speech_racism: 'Racismo ou discurso de ódio',
  violence_threats: 'Violência ou ameaça', scam_spam: 'Golpe ou spam',
  impersonation: 'Falsidade de identidade', self_harm_risk: 'Risco de automutilação', other: 'Outro',
};

export default function AdminScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const [requests, setRequests] = useState<VerificationRequestRow[]>([]);
  const [reports, setReports] = useState<ProfileReportRow[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Profile[]>([]);
  const [bannedIds, setBannedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured || !profile?.is_admin) { setLoading(false); return; }
    setLoading(true);
    const [requestResult, reportResult] = await Promise.all([
      supabase.from('verification_requests')
        .select('*, requester:profiles!verification_requests_user_id_fkey(*)')
        .eq('status', 'pending').order('requested_at', { ascending: true }),
      supabase.rpc('admin_list_profile_reports'),
    ]);
    if (requestResult.error) setError('Não foi possível carregar os pedidos. Confirme as migrações administrativas.');
    else setRequests((requestResult.data ?? []) as unknown as VerificationRequestRow[]);
    if (reportResult.error) setError((current) => current ?? 'Fila de denúncias indisponível. Aplique a migração de denúncias estruturadas.');
    else setReports((reportResult.data ?? []) as unknown as ProfileReportRow[]);
    setLoading(false);
  }, [profile?.is_admin]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const search = async () => {
    if (!query.trim()) { setResults([]); return; }
    setBannedIds(new Set());
    try {
      const people = await socialService.searchProfiles(query.trim());
      setResults(people);
      if (people.length) {
        const { data, error: statusError } = await supabase.functions.invoke('user-moderation', {
          body: { action: 'status', userIds: people.map((person) => person.id) },
        });
        if (!statusError && Array.isArray(data?.statuses)) {
          setBannedIds(new Set(data.statuses.filter((status: { banned?: boolean }) => status.banned).map((status: { userId: string }) => status.userId)));
        }
      }
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Busca indisponível.'); }
  };

  const review = async (requestId: string, userId: string, approve: boolean) => {
    if (!isSupabaseConfigured) return;
    setBusyId(requestId); setError(null);
    const request = requests.find((item) => item.id === requestId);
    const { error: rpcError } = await supabase.rpc('admin_review_verification', { p_request_id: requestId, p_approve: approve, p_note: null });
    if (rpcError) setError(rpcError.message);
    else {
      setRequests((current) => current.filter((item) => item.id !== requestId));
      if (approve) setResults((current) => current.map((person) => person.id === userId ? { ...person, is_verified: true } : person));
      if (request?.document_path) {
        const { error: removeError } = await supabase.storage.from('verification-documents').remove([request.document_path]);
        if (!removeError) {
          const { error: clearError } = await supabase.rpc('admin_clear_verification_document', { p_request_id: requestId });
          if (clearError) setError('Pedido analisado, mas não foi possível limpar o caminho do documento. A rotina de retenção tentará novamente.');
        } else setError('Pedido analisado. A limpeza do arquivo falhou e será tentada pela rotina automática de retenção.');
      }
    }
    setBusyId(null);
  };

  const reviewReport = async (reportId: string, status: 'actioned' | 'dismissed') => {
    setBusyId(reportId); setError(null);
    const { error: rpcError } = await supabase.rpc('admin_review_profile_report', {
      p_report_id: reportId, p_status: status, p_note: null,
    });
    if (rpcError) setError(rpcError.message);
    else setReports((current) => current.filter((report) => report.report_id !== reportId));
    setBusyId(null);
  };

  const openVerificationDocument = async (path: string) => {
    const { data, error: urlError } = await supabase.storage.from('verification-documents').createSignedUrl(path, 180);
    if (urlError || !data?.signedUrl) { setError('Não foi possível abrir o documento privado.'); return; }
    await Linking.openURL(data.signedUrl);
  };

  const toggleBan = async (userId: string) => {
    const banned = !bannedIds.has(userId);
    setBusyId(userId); setError(null);
    const { error: invokeError } = await supabase.functions.invoke('user-moderation', {
      body: { userId, banned, reason: banned ? 'Ação aplicada pelo painel administrativo do K.' : 'Acesso restaurado pela administração do K.' },
    });
    if (invokeError) setError('A moderação não está disponível. Publique a função segura user-moderation no Supabase.');
    else setBannedIds((current) => {
      const next = new Set(current);
      if (banned) next.add(userId); else next.delete(userId);
      return next;
    });
    setBusyId(null);
  };

  if (!profile?.is_admin) {
    return <SafeAreaView style={styles.safe}><View style={styles.denied}><ShieldCheck size={34} color={colors.textMuted} /><Text style={styles.deniedTitle}>Acesso restrito</Text><Text style={styles.deniedText}>Este painel só abre para contas que receberam o papel de administradora no Supabase.</Text><Pressable onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>Voltar</Text></Pressable></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.shell}>
        <View style={styles.header}><Pressable onPress={() => router.back()} accessibilityLabel="Voltar"><ArrowLeft size={22} color={colors.textPrimary} /></Pressable><Text style={styles.title}>Administração K</Text><ShieldCheck size={20} color={colors.accent} /></View>
        <ScrollView contentContainerStyle={styles.content}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Text style={styles.sectionTitle}>Pedidos de verificação</Text>
          {loading ? <ActivityIndicator color={colors.accent} /> : requests.length ? requests.map((request) => (
            <View key={request.id} style={styles.requestCard}>
              <View style={styles.personRow}>{request.requester?.avatar_url ? <Image source={{ uri: request.requester.avatar_url }} style={styles.avatar} contentFit="cover" /> : <View style={styles.avatarFallback}><Text style={styles.avatarInitial}>{request.requester?.username?.[0]?.toUpperCase() ?? '?'}</Text></View>}<View style={styles.personCopy}><Text style={styles.name}>{request.requester?.display_name ?? 'Conta'}</Text><Text style={styles.username}>@{request.requester?.username ?? 'usuário'}</Text></View><BadgeCheck size={19} color={colors.accent} /></View>
              <Text style={styles.requestMessage}>{request.message}</Text>
              {request.document_path ? <Pressable onPress={() => void openVerificationDocument(request.document_path!)} style={styles.documentButton}><Text style={styles.documentButtonText}>Ver documento privado</Text></Pressable> : null}
              <View style={styles.actions}><Pressable disabled={busyId === request.id} onPress={() => void review(request.id, request.user_id, true)} style={[styles.actionButton, styles.approve]}><Check size={16} color={colors.white} /><Text style={styles.actionText}>Aprovar selo</Text></Pressable><Pressable disabled={busyId === request.id} onPress={() => void review(request.id, request.user_id, false)} style={[styles.actionButton, styles.reject]}><X size={16} color={colors.white} /><Text style={styles.actionText}>Recusar</Text></Pressable></View>
            </View>
          )) : <Text style={styles.empty}>Nenhum pedido pendente.</Text>}

          <Text style={[styles.sectionTitle, styles.userSection]}>Denúncias de perfis</Text>
          {reports.length ? reports.map((report) => (
            <View key={report.report_id} style={styles.requestCard}>
              <View style={styles.reportHeader}><Text style={styles.reportCategory}>{REPORT_LABELS[report.reason_category] ?? 'Outro'}</Text><Text style={styles.reportCount}>{report.pending_count} denúncia(s) pendente(s)</Text></View>
              <Text style={styles.username}>Perfil denunciado: {report.target_display_name ?? 'Conta'} · @{report.target_username ?? 'usuário'}</Text>
              <Text style={styles.requestMessage}>Relato de @{report.reporter_username ?? 'usuário'}{report.reporter_display_name ? ` (${report.reporter_display_name})` : ''}</Text>
              {report.reason ? <Text style={styles.requestMessage}>{report.reason}</Text> : <Text style={styles.empty}>Sem explicação adicional.</Text>}
              <View style={styles.actions}><Pressable disabled={busyId === report.report_id} onPress={() => void reviewReport(report.report_id, 'actioned')} style={[styles.actionButton, styles.approve]}><Check size={16} color={colors.white} /><Text style={styles.actionText}>Analisada</Text></Pressable><Pressable disabled={busyId === report.report_id} onPress={() => void reviewReport(report.report_id, 'dismissed')} style={[styles.actionButton, styles.reject]}><X size={16} color={colors.white} /><Text style={styles.actionText}>Arquivar</Text></Pressable></View>
            </View>
          )) : <Text style={styles.empty}>Nenhuma denúncia de perfil pendente.</Text>}

          <Text style={[styles.sectionTitle, styles.userSection]}>Contas e moderação</Text>
          <View style={styles.searchRow}><TextInput value={query} onChangeText={setQuery} onSubmitEditing={() => void search()} placeholder="Buscar @usuário" placeholderTextColor={colors.textMuted} style={styles.searchInput} autoCapitalize="none"/><Pressable onPress={() => void search()} style={styles.searchButton}><Search size={19} color={colors.white}/></Pressable></View>
          {results.map((person) => {
            const isBanned = bannedIds.has(person.id);
            return <View key={person.id} style={styles.userRow}><View style={styles.personCopy}><Text style={styles.name}>{person.display_name} {person.is_verified ? '✓' : ''}</Text><Text style={styles.username}>@{person.username}</Text></View><Pressable disabled={busyId === person.id} onPress={() => void toggleBan(person.id)} style={[styles.banButton, isBanned && styles.unbanButton]}>{isBanned ? <Check size={15} color={colors.white}/> : <Ban size={15} color={colors.white}/>}<Text style={styles.actionText}>{isBanned ? 'Desbanir' : 'Banir'}</Text></Pressable></View>;
          })}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  shell: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center', borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.borderSubtle },
  header: { minHeight: layout.headerHeight, paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  content: { padding: spacing.lg, gap: spacing.md },
  sectionTitle: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold, marginTop: spacing.sm },
  userSection: { marginTop: spacing.xl },
  requestCard: { padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: spacing.md },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  personCopy: { flex: 1, gap: 2 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surfaceElevated },
  avatarFallback: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  avatarInitial: { color: colors.white, fontWeight: typography.fontWeight.bold },
  name: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  username: { color: colors.textMuted, fontSize: typography.fontSize.xs },
  requestMessage: { color: colors.textSecondary, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.md },
  reportHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  reportCategory: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold },
  reportCount: { color: colors.danger, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold },
  documentButton: { minHeight: 42, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.accent, borderRadius: radius.md },
  documentButtonText: { color: colors.accent, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  actions: { flexDirection: 'row', gap: spacing.sm },
  actionButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: spacing.md, borderRadius: radius.md },
  approve: { flex: 1, backgroundColor: colors.accent },
  reject: { flex: 1, backgroundColor: '#3f3f46' },
  actionText: { color: colors.white, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold },
  empty: { color: colors.textMuted, fontSize: typography.fontSize.sm, paddingVertical: spacing.md },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  searchInput: { flex: 1, height: 44, paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, color: colors.textPrimary, borderWidth: 1, borderColor: colors.border },
  searchButton: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  userRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  banButton: { minWidth: 92, minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: radius.md, backgroundColor: colors.danger, paddingHorizontal: spacing.sm },
  unbanButton: { backgroundColor: colors.success },
  error: { color: '#fca5a5', fontSize: typography.fontSize.sm },
  denied: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  deniedTitle: { color: colors.textPrimary, fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.bold },
  deniedText: { maxWidth: 360, color: colors.textSecondary, fontSize: typography.fontSize.sm, textAlign: 'center', lineHeight: typography.lineHeight.md },
  backButton: { marginTop: spacing.md, paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceElevated },
  backText: { color: colors.textPrimary, fontWeight: typography.fontWeight.semibold },
});
