import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ArrowLeft, BadgeCheck, Ban, Check, Search, ShieldCheck, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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
  requester: Profile | null;
}

export default function AdminScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const [requests, setRequests] = useState<VerificationRequestRow[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Profile[]>([]);
  const [bannedIds, setBannedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isSupabaseConfigured || !profile?.is_admin) { setLoading(false); return; }
    setLoading(true);
    const { data, error: loadError } = await supabase.from('verification_requests')
      .select('*, requester:profiles!verification_requests_user_id_fkey(*)')
      .eq('status', 'pending').order('requested_at', { ascending: true });
    if (loadError) setError('Não foi possível carregar os pedidos. Confirme a migração de verificação.');
    else setRequests((data ?? []) as unknown as VerificationRequestRow[]);
    setLoading(false);
  }, [profile?.is_admin]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const search = async () => {
    if (!query.trim()) { setResults([]); return; }
    try { setResults(await socialService.searchProfiles(query.trim())); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Busca indisponível.'); }
  };

  const review = async (requestId: string, userId: string, approve: boolean) => {
    if (!isSupabaseConfigured) return;
    setBusyId(requestId); setError(null);
    const { error: rpcError } = await supabase.rpc('admin_review_verification', { p_request_id: requestId, p_approve: approve, p_note: null });
    if (rpcError) setError(rpcError.message);
    else {
      setRequests((current) => current.filter((item) => item.id !== requestId));
      if (approve) setResults((current) => current.map((person) => person.id === userId ? { ...person, is_verified: true } : person));
    }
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
              <View style={styles.actions}><Pressable disabled={busyId === request.id} onPress={() => void review(request.id, request.user_id, true)} style={[styles.actionButton, styles.approve]}><Check size={16} color={colors.white} /><Text style={styles.actionText}>Aprovar selo</Text></Pressable><Pressable disabled={busyId === request.id} onPress={() => void review(request.id, request.user_id, false)} style={[styles.actionButton, styles.reject]}><X size={16} color={colors.white} /><Text style={styles.actionText}>Recusar</Text></Pressable></View>
            </View>
          )) : <Text style={styles.empty}>Nenhum pedido pendente.</Text>}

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
