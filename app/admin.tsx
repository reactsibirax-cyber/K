import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ArrowLeft, BadgeCheck, Ban, Check, CreditCard, Crown, DollarSign, Flag, Radio, Search, ShieldCheck, Users, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/src/context/AuthContext';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { socialService } from '@/src/services/socialService';
import type { AdminLiveSummary, AdminMaster, AdminSalesReport, PaymentGateway, Profile } from '@/src/types/database';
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
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  const [requests, setRequests] = useState<VerificationRequestRow[]>([]);
  const [reports, setReports] = useState<ProfileReportRow[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Profile[]>([]);
  const [bannedIds, setBannedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<'reports' | 'verification' | 'users' | 'sales' | 'live' | 'masters' | 'gateway'>('reports');
  const [salesReport, setSalesReport] = useState<AdminSalesReport | null>(null);
  const [liveSummary, setLiveSummary] = useState<AdminLiveSummary | null>(null);
  const [masters, setMasters] = useState<AdminMaster[]>([]);
  const [gateway, setGateway] = useState<PaymentGateway | null>(null);
  const [gatewayForm, setGatewayForm] = useState({ siteName: 'K', supportEmail: '', checkoutUrl: '', isEnabled: true });
  const [plans, setPlans] = useState<Array<{ id: string; name: string; price: number }>>([]);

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
    const [salesResult, liveResult, mastersResult, gatewayResult] = await Promise.all([
      supabase.rpc('admin_sales_report'),
      supabase.rpc('admin_live_summary'),
      supabase.rpc('admin_list_admins'),
      supabase.rpc('admin_get_payment_gateway'),
    ]);
    if (salesResult.error) setError('Relatório de vendas indisponível. Confirme a migração de administração.');
    else setSalesReport(salesResult.data as unknown as AdminSalesReport);
    if (liveResult.error) setError('Resumo de lives indisponível. Confirme a migração de lives.');
    else setLiveSummary(liveResult.data as unknown as AdminLiveSummary);
    if (mastersResult.error) setError('Lista de masters indisponível. Confirme a migração de administração.');
    else setMasters((mastersResult.data ?? []) as unknown as AdminMaster[]);
    if (gatewayResult.error) setError('Gateway de pagamento indisponível. Confirme a migração de administração.');
    else setGateway((gatewayResult.data as unknown as PaymentGateway) ?? null);
    const plansResult = await supabase.from('plans').select('id, name, price');
    if (plansResult.error) setError('Lista de planos indisponível. Confirme a migração de assinaturas.');
    else setPlans((plansResult.data ?? []) as Array<{ id: string; name: string; price: number }>);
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

  const toggleVerified = async (userId: string, verified: boolean) => {
    if (!isSupabaseConfigured) return;
    setBusyId(userId); setError(null);
    const { error: rpcError } = await supabase.rpc('admin_set_verified', { p_user_id: userId, p_verified: verified });
    if (rpcError) setError(rpcError.message);
    else setResults((current) => current.map((person) => person.id === userId ? { ...person, is_verified: verified } : person));
    setBusyId(null);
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

  const setMasterFlag = async (userId: string, value: boolean, person?: Profile) => {
    if (!isSupabaseConfigured) return;
    setBusyId(userId); setError(null);
    const { error: rpcError } = await supabase.rpc('admin_set_master', { p_user_id: userId, p_value: value });
    if (rpcError) setError(rpcError.message);
    else setMasters((current) => {
      if (value && person && !current.some((m) => m.id === userId)) {
        return [...current, { id: userId, username: person.username, display_name: person.display_name }];
      }
      return current.filter((m) => m.id !== userId);
    });
    setBusyId(null);
  };

  const saveGateway = async () => {
    if (!isSupabaseConfigured || !gateway) return;
    setBusyId('gateway'); setError(null);
    const { error: rpcError } = await supabase.rpc('admin_update_payment_gateway', {
      p_id: gateway.id,
      p_site_name: gatewayForm.siteName.trim() || 'K',
      p_support_email: gatewayForm.supportEmail.trim() || null,
      p_checkout_url: gatewayForm.checkoutUrl.trim() || null,
      p_is_enabled: gatewayForm.isEnabled,
    });
    if (rpcError) setError(rpcError.message);
    else {
      setGateway({ ...gateway, site_name: gatewayForm.siteName.trim() || gateway.site_name, support_email: gatewayForm.supportEmail.trim() || null, checkout_url: gatewayForm.checkoutUrl.trim() || null, is_enabled: gatewayForm.isEnabled });
    }
    setBusyId(null);
  };

  if (!profile?.is_admin) {
    return <SafeAreaView style={styles.safe}><View style={styles.denied}><ShieldCheck size={34} color={colors.textMuted} /><Text style={styles.deniedTitle}>Acesso restrito</Text><Text style={styles.deniedText}>Este painel só abre para contas que receberam o papel de administradora no Supabase.</Text><Pressable onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>Voltar</Text></Pressable></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.shell}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Voltar" style={styles.backIcon}><ArrowLeft size={20} color={colors.textPrimary} /></Pressable>
          <View style={styles.headerCopy}><Text style={styles.headerEyebrow}>ESPAÇO PRIVADO</Text><Text style={styles.title}>Painel K</Text></View>
          <View style={styles.headerShield}><ShieldCheck size={19} color={colors.accent} /></View>
        </View>
        <ScrollView contentContainerStyle={[styles.content, wide && styles.contentWide]}>
          <View style={styles.hero}>
            <View style={styles.heroText}>
              <Text style={styles.heroEyebrow}>CENTRAL DE MODERAÇÃO</Text>
              <Text style={styles.heroTitle}>Olá, {profile?.display_name?.split(' ')[0] ?? 'admin'}.</Text>
              <Text style={styles.heroSubtitle}>Revise solicitações e mantenha a comunidade segura.</Text>
            </View>
            <View style={styles.heroIcon}><ShieldCheck size={27} color="#E9D5FF" /></View>
          </View>

          <View style={[styles.statsRow, wide && styles.statsRowWide]}>
            <View style={styles.statCard}><View style={[styles.statIcon, styles.statIconDanger]}><Flag size={17} color="#FDA4AF" /></View><Text style={styles.statValue}>{reports.reduce((count, report) => count + report.pending_count, 0)}</Text><Text style={styles.statLabel}>Denúncias pendentes</Text></View>
            <View style={styles.statCard}><View style={[styles.statIcon, styles.statIconPurple]}><BadgeCheck size={17} color="#D8B4FE" /></View><Text style={styles.statValue}>{requests.length}</Text><Text style={styles.statLabel}>Pedidos de selo</Text></View>
            <View style={styles.statCard}><View style={[styles.statIcon, styles.statIconNeutral]}><Users size={17} color="#D4D4D8" /></View><Text style={styles.statValue}>{results.length}</Text><Text style={styles.statLabel}>Contas encontradas</Text></View>
            <View style={styles.statCard}><View style={[styles.statIcon, styles.statIconPurple]}><Crown size={17} color="#D8B4FE" /></View><Text style={styles.statValue}>{masters.length}</Text><Text style={styles.statLabel}>Masters</Text></View>
            <View style={styles.statCard}><View style={[styles.statIcon, styles.statIconNeutral]}><Radio size={17} color="#A78BFA" /></View><Text style={styles.statValue}>{liveSummary?.live_count ?? 0}</Text><Text style={styles.statLabel}>Lives ao vivo</Text></View>
            <View style={styles.statCard}><View style={[styles.statIcon, styles.statIconPurple]}><DollarSign size={17} color="#D8B4FE" /></View><Text style={styles.statValue}>{salesReport?.active_subscriptions ?? 0}</Text><Text style={styles.statLabel}>Assinaturas ativas</Text></View>
          </View>

          <View style={styles.sectionHeader}>
            <View><Text style={styles.sectionEyebrow}>GERENCIAMENTO</Text><Text style={styles.sectionTitle}>Fila administrativa</Text></View>
            <Text style={styles.queueStatus}>{loading ? 'ATUALIZANDO' : 'PRONTO'}</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sectionTabs}>
            <Pressable onPress={() => setActiveSection('reports')} style={[styles.sectionTab, activeSection === 'reports' && styles.sectionTabActive]}><Flag size={15} color={activeSection === 'reports' ? colors.white : colors.textMuted} /><Text style={[styles.sectionTabText, activeSection === 'reports' && styles.sectionTabTextActive]}>Denúncias <Text style={styles.tabCount}>{reports.length}</Text></Text></Pressable>
            <Pressable onPress={() => setActiveSection('verification')} style={[styles.sectionTab, activeSection === 'verification' && styles.sectionTabActive]}><BadgeCheck size={15} color={activeSection === 'verification' ? colors.white : colors.textMuted} /><Text style={[styles.sectionTabText, activeSection === 'verification' && styles.sectionTabTextActive]}>Verificação <Text style={styles.tabCount}>{requests.length}</Text></Text></Pressable>
            <Pressable onPress={() => setActiveSection('users')} style={[styles.sectionTab, activeSection === 'users' && styles.sectionTabActive]}><Users size={15} color={activeSection === 'users' ? colors.white : colors.textMuted} /><Text style={[styles.sectionTabText, activeSection === 'users' && styles.sectionTabTextActive]}>Usuários</Text></Pressable>
            <Pressable onPress={() => setActiveSection('sales')} style={[styles.sectionTab, activeSection === 'sales' && styles.sectionTabActive]}><DollarSign size={15} color={activeSection === 'sales' ? colors.white : colors.textMuted} /><Text style={[styles.sectionTabText, activeSection === 'sales' && styles.sectionTabTextActive]}>Vendas</Text></Pressable>
            <Pressable onPress={() => setActiveSection('live')} style={[styles.sectionTab, activeSection === 'live' && styles.sectionTabActive]}><Radio size={15} color={activeSection === 'live' ? colors.white : colors.textMuted} /><Text style={[styles.sectionTabText, activeSection === 'live' && styles.sectionTabTextActive]}>Lives</Text></Pressable>
            <Pressable onPress={() => setActiveSection('masters')} style={[styles.sectionTab, activeSection === 'masters' && styles.sectionTabActive]}><Crown size={15} color={activeSection === 'masters' ? colors.white : colors.textMuted} /><Text style={[styles.sectionTabText, activeSection === 'masters' && styles.sectionTabTextActive]}>Masters</Text></Pressable>
            <Pressable onPress={() => setActiveSection('gateway')} style={[styles.sectionTab, activeSection === 'gateway' && styles.sectionTabActive]}><CreditCard size={15} color={activeSection === 'gateway' ? colors.white : colors.textMuted} /><Text style={[styles.sectionTabText, activeSection === 'gateway' && styles.sectionTabTextActive]}>Gateway</Text></Pressable>
          </ScrollView>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          {activeSection === 'verification' ? <View style={styles.sectionBody}>
            <View style={styles.listHeading}><Text style={styles.listTitle}>Solicitações de selo</Text><Text style={styles.listSubtitle}>Os documentos são revisados manualmente.</Text></View>
            {loading ? <ActivityIndicator color={colors.accent} /> : requests.length ? requests.map((request) => (
            <View key={request.id} style={styles.requestCard}>
              <View style={styles.personRow}>{request.requester?.avatar_url ? <Image source={{ uri: request.requester.avatar_url }} style={styles.avatar} contentFit="cover" /> : <View style={styles.avatarFallback}><Text style={styles.avatarInitial}>{request.requester?.username?.[0]?.toUpperCase() ?? '?'}</Text></View>}<View style={styles.personCopy}><Text style={styles.name}>{request.requester?.display_name ?? 'Conta'}</Text><Text style={styles.username}>@{request.requester?.username ?? 'usuário'}</Text></View><BadgeCheck size={19} color={colors.accent} /></View>
              <Text style={styles.requestMessage}>{request.message}</Text>
              {request.document_path ? <Pressable onPress={() => void openVerificationDocument(request.document_path!)} style={styles.documentButton}><Text style={styles.documentButtonText}>Ver documento privado</Text></Pressable> : null}
              <View style={styles.actions}><Pressable disabled={busyId === request.id} onPress={() => void review(request.id, request.user_id, true)} style={[styles.actionButton, styles.approve]}><Check size={16} color={colors.white} /><Text style={styles.actionText}>Aprovar selo</Text></Pressable><Pressable disabled={busyId === request.id} onPress={() => void review(request.id, request.user_id, false)} style={[styles.actionButton, styles.reject]}><X size={16} color={colors.white} /><Text style={styles.actionText}>Recusar</Text></Pressable></View>
            </View>
          )) : <View style={styles.emptyCard}><View style={styles.emptyIcon}><BadgeCheck size={21} color={colors.accent} /></View><Text style={styles.emptyTitle}>Tudo em dia</Text><Text style={styles.empty}>Nenhum pedido de verificação aguarda revisão.</Text></View>}
          </View> : null}

          {activeSection === 'reports' ? <View style={styles.sectionBody}>
          <View style={styles.listHeading}><Text style={styles.listTitle}>Denúncias de perfis</Text><Text style={styles.listSubtitle}>Priorize os perfis com mais relatos pendentes.</Text></View>
          {loading ? <ActivityIndicator color={colors.accent} /> : reports.length ? reports.map((report) => (
            <View key={report.report_id} style={styles.requestCard}>
              <View style={styles.reportHeader}><Text style={styles.reportCategory}>{REPORT_LABELS[report.reason_category] ?? 'Outro'}</Text><Text style={styles.reportCount}>{report.pending_count} denúncia(s) pendente(s)</Text></View>
              <Text style={styles.username}>Perfil denunciado: {report.target_display_name ?? 'Conta'} · @{report.target_username ?? 'usuário'}</Text>
              <Text style={styles.requestMessage}>Relato de @{report.reporter_username ?? 'usuário'}{report.reporter_display_name ? ` (${report.reporter_display_name})` : ''}</Text>
              {report.reason ? <Text style={styles.requestMessage}>{report.reason}</Text> : <Text style={styles.empty}>Sem explicação adicional.</Text>}
              <View style={styles.actions}><Pressable disabled={busyId === report.report_id} onPress={() => void reviewReport(report.report_id, 'actioned')} style={[styles.actionButton, styles.approve]}><Check size={16} color={colors.white} /><Text style={styles.actionText}>Analisada</Text></Pressable><Pressable disabled={busyId === report.report_id} onPress={() => void reviewReport(report.report_id, 'dismissed')} style={[styles.actionButton, styles.reject]}><X size={16} color={colors.white} /><Text style={styles.actionText}>Arquivar</Text></Pressable></View>
            </View>
          )) : <View style={styles.emptyCard}><View style={styles.emptyIcon}><Flag size={21} color={colors.accent} /></View><Text style={styles.emptyTitle}>Nenhuma denúncia pendente</Text><Text style={styles.empty}>Quando houver um relato, ele aparecerá nesta fila para análise.</Text></View>}
          </View> : null}

          {activeSection === 'users' ? <View style={styles.sectionBody}>
          <View style={styles.listHeading}><Text style={styles.listTitle}>Contas e moderação</Text><Text style={styles.listSubtitle}>Busque pelo nome ou @usuário para revisar uma conta.</Text></View>
          <View style={styles.searchRow}><TextInput value={query} onChangeText={setQuery} onSubmitEditing={() => void search()} placeholder="Buscar @usuário" placeholderTextColor={colors.textMuted} style={styles.searchInput} autoCapitalize="none"/><Pressable onPress={() => void search()} style={styles.searchButton}><Search size={19} color={colors.white}/></Pressable></View>
          {results.map((person) => {
            const isBanned = bannedIds.has(person.id);
            return <View key={person.id} style={styles.userRow}><View style={styles.personCopy}><View style={styles.nameRow}><Text style={styles.name}>{person.display_name}</Text>{person.is_verified ? <BadgeCheck size={16} color={colors.accent} fill={colors.accentSoft} /> : null}</View><Text style={styles.username}>@{person.username}</Text></View>{!person.is_admin ? <Pressable disabled={busyId === person.id} onPress={() => void setMasterFlag(person.id, true, person)} style={[styles.banButton, styles.unbanButton]}><Crown size={15} color={colors.white}/><Text style={styles.actionText}>Master</Text></Pressable> : null}<Pressable disabled={busyId === person.id} onPress={() => void toggleVerified(person.id, !person.is_verified)} style={[styles.verifyButton, person.is_verified && styles.verifyButtonOn]}><BadgeCheck size={15} color={colors.white}/><Text style={styles.actionText}>{person.is_verified ? 'Tirar selo' : 'Dar selo'}</Text></Pressable><Pressable disabled={busyId === person.id} onPress={() => void toggleBan(person.id)} style={[styles.banButton, isBanned && styles.unbanButton]}>{isBanned ? <Check size={15} color={colors.white}/> : <Ban size={15} color={colors.white}/>}<Text style={styles.actionText}>{isBanned ? 'Desbanir' : 'Banir'}</Text></Pressable></View>;
          })}
          {results.length === 0 && query.trim() ? <View style={styles.emptyCard}><Text style={styles.emptyTitle}>Nenhuma conta encontrada</Text><Text style={styles.empty}>Confira o nome digitado e tente novamente.</Text></View> : null}
          </View> : null}

          {activeSection === 'sales' ? <View style={styles.sectionBody}>
          <View style={styles.listHeading}><Text style={styles.listTitle}>Vendas</Text><Text style={styles.listSubtitle}>Assinaturas ativas, por plano e receita.</Text></View>
          {!salesReport ? <View style={styles.emptyCard}><View style={styles.emptyIcon}><DollarSign size={21} color={colors.accent} /></View><Text style={styles.emptyTitle}>Sem dados</Text><Text style={styles.empty}>Confirme as migrações de assinaturas.</Text></View> : (
            <View style={styles.requestCard}>
              <Text style={styles.requestMessage}>Total de assinaturas: {salesReport.total_subscriptions}</Text>
              <Text style={styles.requestMessage}>Assinaturas ativas: {salesReport.active_subscriptions}</Text>
              <Text style={styles.requestMessage}>Receita ativa: R$ {(salesReport.total_revenue ?? 0).toFixed(2)}</Text>
              {Object.keys(salesReport.active_by_plan ?? {}).map((planId) => { const count = (salesReport?.active_by_plan ?? {})[planId] ?? 0; const plan = plans.find((item) => item.id === planId); return <Text key={planId} style={styles.requestMessage}>{plan ? `${plan.name} (${plan.price})` : planId}: {count}</Text>; })}
            </View>
          )}
          </View> : null}

          {activeSection === 'live' ? <View style={styles.sectionBody}>
          <View style={styles.listHeading}><Text style={styles.listTitle}>Lives ao vivo</Text><Text style={styles.listSubtitle}>Contagem real de lives e participantes.</Text></View>
          {!liveSummary ? <View style={styles.emptyCard}><View style={styles.emptyIcon}><Radio size={21} color={colors.accent} /></View><Text style={styles.emptyTitle}>Sem dados</Text><Text style={styles.empty}>Confirme a migração de lives.</Text></View> : (
            <View style={styles.requestCard}>
              <Text style={styles.requestMessage}>Lives ao vivo: {liveSummary.live_count}</Text>
              <Text style={styles.requestMessage}>Participantes ativos: {liveSummary.participant_count}</Text>
            </View>
          )}
          </View> : null}

          {activeSection === 'masters' ? <View style={styles.sectionBody}>
          <View style={styles.listHeading}><Text style={styles.listTitle}>Masters</Text><Text style={styles.listSubtitle}>Contas com papel de administração.</Text></View>
          {masters.length ? masters.map((m) => (
            <View key={m.id} style={styles.requestCard}>
              <View style={styles.personRow}><View style={styles.avatarFallback}><Text style={styles.avatarInitial}>{m.username?.[0]?.toUpperCase() ?? '?'}</Text></View><View style={styles.personCopy}><Text style={styles.name}>{m.display_name}</Text><Text style={styles.username}>@{m.username}</Text></View></View>
              <View style={styles.actions}><Pressable disabled={busyId === m.id} onPress={() => void setMasterFlag(m.id, false)} style={[styles.actionButton, styles.reject]}><X size={16} color={colors.white} /><Text style={styles.actionText}>Revogar master</Text></Pressable></View>
            </View>
          )) : <View style={styles.emptyCard}><View style={styles.emptyIcon}><Crown size={21} color={colors.accent} /></View><Text style={styles.emptyTitle}>Nenhum master</Text><Text style={styles.empty}>Não há contas com papel de administração.</Text></View>}
          </View> : null}

          {activeSection === 'gateway' ? <View style={styles.sectionBody}>
          <View style={styles.listHeading}><Text style={styles.listTitle}>Gateway Paradise Pay</Text><Text style={styles.listSubtitle}>Configuração PIX e checkout com a identidade do site.</Text></View>
          {!gateway ? <View style={styles.emptyCard}><View style={styles.emptyIcon}><CreditCard size={21} color={colors.accent} /></View><Text style={styles.emptyTitle}>Sem gateway</Text><Text style={styles.empty}>Configure o gateway Paradise Pay no Supabase.</Text></View> : (
            <View style={styles.requestCard}>
              <Text style={styles.requestMessage}>Provider: {gateway.provider}</Text>
              <Text style={styles.requestMessage}>Método: {gateway.method}</Text>
              <Text style={styles.requestMessage}>Habilitado: {gateway.is_enabled ? 'Sim' : 'Não'}</Text>
              <Text style={styles.requestMessage}>Identidade do site: {gateway.site_name}</Text>
              {gateway.support_email ? <Text style={styles.requestMessage}>Suporte: {gateway.support_email}</Text> : null}
              {gateway.checkout_url ? <Text style={styles.requestMessage}>Checkout: {gateway.checkout_url}</Text> : null}
            </View>
          )}
          {gateway ? (
            <View style={styles.listHeading}><Text style={styles.listTitle}>Editar gateway</Text><Text style={styles.listSubtitle}>Atualiza a identidade do site, e-mail de suporte e URL de checkout (PIX).</Text></View>
            <View style={styles.searchRow}>
              <TextInput value={gatewayForm.siteName} onChangeText={(value) => setGatewayForm((current) => ({ ...current, siteName: value }))} placeholder="Nome do site" placeholderTextColor={colors.textMuted} style={styles.searchInput} />
              <TextInput value={gatewayForm.supportEmail} onChangeText={(value) => setGatewayForm((current) => ({ ...current, supportEmail: value }))} placeholder="E-mail de suporte" placeholderTextColor={colors.textMuted} style={styles.searchInput} />
              <TextInput value={gatewayForm.checkoutUrl} onChangeText={(value) => setGatewayForm((current) => ({ ...current, checkoutUrl: value }))} placeholder="URL do checkout" placeholderTextColor={colors.textMuted} style={styles.searchInput} />
            </View>
            <View style={styles.actions}><Pressable onPress={() => void saveGateway()} style={[styles.actionButton, styles.approve]}><Check size={16} color={colors.white} /><Text style={styles.actionText}>Salvar gateway</Text></Pressable></View>
          ) : null}
          </View> : null}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  verifyButton: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: spacing.md, borderRadius: radius.full, backgroundColor: colors.accent, marginRight: spacing.sm },
  verifyButtonOn: { backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.accent },
  safe: { flex: 1, backgroundColor: colors.background },
  shell: { flex: 1, width: '100%', maxWidth: 1120, alignSelf: 'center', borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.borderSubtle, backgroundColor: '#09090C' },
  header: { minHeight: layout.headerHeight, paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.07)', flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: '#0B0A0F' },
  backIcon: { width: 38, height: 38, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.055)' },
  headerCopy: { flex: 1 },
  headerEyebrow: { color: '#A78BFA', fontSize: 9, letterSpacing: 1.4, fontWeight: '800' },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold, marginTop: 2 },
  headerShield: { width: 38, height: 38, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(168,85,247,0.3)', backgroundColor: 'rgba(139,92,246,0.12)' },
  content: { padding: spacing.md, gap: spacing.lg, paddingBottom: spacing.xxxl },
  contentWide: { padding: 28, gap: 22 },
  hero: { minHeight: 150, padding: spacing.lg, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(168,85,247,0.28)', backgroundColor: '#15111D', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', overflow: 'hidden' },
  heroText: { flex: 1, maxWidth: 630 },
  heroEyebrow: { color: '#C4B5FD', fontSize: 10, letterSpacing: 1.5, fontWeight: '800' },
  heroTitle: { color: colors.textPrimary, fontSize: 29, lineHeight: 36, fontWeight: typography.fontWeight.extrabold, marginTop: 7 },
  heroSubtitle: { color: '#B7B3BF', fontSize: typography.fontSize.sm, lineHeight: 21, marginTop: 4, maxWidth: 430 },
  heroIcon: { width: 58, height: 58, marginLeft: spacing.md, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(139,92,246,0.22)', borderWidth: 1, borderColor: 'rgba(216,180,254,0.28)', shadowColor: '#8B22E8', shadowOpacity: 0.4, shadowRadius: 22, elevation: 7 },
  statsRow: { flexDirection: 'row', gap: spacing.sm },
  statsRowWide: { gap: spacing.md },
  statCard: { flex: 1, minWidth: 86, minHeight: 112, padding: spacing.md, borderRadius: 17, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', backgroundColor: '#111116', justifyContent: 'space-between' },
  statIcon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  statIconDanger: { backgroundColor: 'rgba(244,63,94,0.13)' },
  statIconPurple: { backgroundColor: 'rgba(139,92,246,0.16)' },
  statIconNeutral: { backgroundColor: 'rgba(255,255,255,0.08)' },
  statValue: { color: colors.textPrimary, fontSize: 25, lineHeight: 30, fontWeight: typography.fontWeight.extrabold, marginTop: spacing.sm },
  statLabel: { color: colors.textMuted, fontSize: 10, lineHeight: 14, fontWeight: typography.fontWeight.semibold },
  sectionHeader: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: spacing.sm },
  sectionEyebrow: { color: colors.textMuted, fontSize: 9, letterSpacing: 1.3, fontWeight: '800' },
  sectionTitle: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold, marginTop: 4 },
  queueStatus: { color: '#C4B5FD', fontSize: 9, letterSpacing: 0.8, fontWeight: '800', paddingHorizontal: 9, paddingVertical: 6, borderRadius: radius.full, borderWidth: 1, borderColor: 'rgba(168,85,247,0.25)', backgroundColor: 'rgba(139,92,246,0.09)' },
  sectionTabs: { flexDirection: 'row', gap: spacing.sm, paddingVertical: 2 },
  sectionTab: { minHeight: 43, paddingHorizontal: spacing.md, borderRadius: radius.full, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', backgroundColor: '#111116', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  sectionTabActive: { borderColor: 'rgba(192,132,252,0.42)', backgroundColor: 'rgba(139,92,246,0.2)' },
  sectionTabText: { color: colors.textSecondary, fontSize: 11, fontWeight: typography.fontWeight.semibold },
  sectionTabTextActive: { color: colors.white },
  tabCount: { color: '#D8B4FE', fontWeight: '800' },
  sectionBody: { gap: spacing.md },
  listHeading: { gap: 3, marginBottom: spacing.xs },
  listTitle: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold },
  listSubtitle: { color: colors.textMuted, fontSize: typography.fontSize.xs, lineHeight: 17 },
  requestCard: { padding: spacing.lg, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', backgroundColor: '#111116', gap: spacing.md },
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
  empty: { color: colors.textMuted, fontSize: typography.fontSize.sm, lineHeight: 19, textAlign: 'center', paddingVertical: spacing.sm },
  emptyCard: { minHeight: 150, padding: spacing.lg, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.12)', backgroundColor: 'rgba(255,255,255,0.025)', gap: spacing.xs },
  emptyIcon: { width: 40, height: 40, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(139,92,246,0.14)', marginBottom: spacing.xs },
  emptyTitle: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold, textAlign: 'center' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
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
