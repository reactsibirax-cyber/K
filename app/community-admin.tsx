import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Check, Shield, ShieldOff, UserMinus, Users, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { communityService } from '@/src/services/communityService';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

type ProfileLink = { display_name?: string | null; username?: string | null };
type ProfileRelation = ProfileLink | ProfileLink[] | null;
type Member = Omit<Awaited<ReturnType<typeof communityService.listMembers>>[number], 'user'> & { user?: ProfileRelation };
type JoinRequest = Omit<Awaited<ReturnType<typeof communityService.listJoinRequests>>[number], 'requester'> & { requester?: ProfileRelation };
type Ban = Omit<Awaited<ReturnType<typeof communityService.listBans>>[number], 'user'> & { user?: ProfileRelation };

export default function CommunityAdminRoute() {
  const { communityId } = useLocalSearchParams<{ communityId: string }>();
  const router = useRouter();
  const [members, setMembers] = useState<Member[]>([]);
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [bans, setBans] = useState<Ban[]>([]);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!communityId) { setError('Comunidade inválida.'); setLoading(false); return; }
    setLoading(true); setError(null);
    try {
      const [nextMembers, nextRequests, nextBans, community] = await Promise.all([
        communityService.listMembers(communityId),
        communityService.listJoinRequests(communityId),
        communityService.listBans(communityId),
        communityService.getDetails(communityId),
      ]);
      setMembers(nextMembers); setRequests(nextRequests); setBans(nextBans);
      setOwnerId(community?.owner_id ?? null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Acesso indisponível ou falha ao carregar a gestão.');
      setMembers([]); setRequests([]); setBans([]);
    } finally { setLoading(false); }
  }, [communityId]);

  useEffect(() => { const timer = setTimeout(() => { void load(); }, 0); return () => clearTimeout(timer); }, [load]);

  const perform = async (action: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await action(); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'A ação não foi autorizada ou falhou.'); }
    finally { setBusy(false); }
  };

  const askBan = (userId: string, displayName: string, banned: boolean) => {
    Alert.alert(banned ? 'Remover banimento?' : 'Banir membro?', `${displayName}: ${banned ? 'a pessoa poderá solicitar entrada novamente.' : 'a pessoa perderá acesso à comunidade.'}`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: banned ? 'Desbanir' : 'Banir', style: banned ? 'default' : 'destructive', onPress: () => void perform(() => communityService.setBan(communityId, userId, !banned)) },
    ]);
  };

  const titleOf = (row: { requester?: ProfileRelation; user?: ProfileRelation }) => {
    const relation = row.requester ?? row.user;
    const person = Array.isArray(relation) ? relation[0] : relation;
    return person?.display_name || (person?.username ? `@${person.username}` : 'Conta');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={styles.iconButton} accessibilityLabel="Voltar"><ArrowLeft size={20} color={colors.textPrimary} /></Pressable>
        <View style={styles.heading}><Shield size={18} color={colors.accent} /><Text style={styles.title}>Gestão da comunidade</Text></View>
        <View style={styles.iconButton} />
      </View>
      <FlatList
        data={[]}
        keyExtractor={(_, index) => String(index)}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View>
            <Text style={styles.caption}>Pedidos de entrada</Text>
            {requests.length ? requests.map((request) => (
              <View key={request.id} style={styles.row}>
                <View style={styles.person}><Text style={styles.name}>{titleOf(request)}</Text><Text style={styles.meta}>Aguardando análise</Text></View>
                <Pressable disabled={busy} onPress={() => void perform(() => communityService.reviewJoinRequest(request.id, false))} style={styles.action} accessibilityLabel="Recusar pedido"><X size={18} color={colors.danger} /></Pressable>
                <Pressable disabled={busy} onPress={() => void perform(() => communityService.reviewJoinRequest(request.id, true))} style={styles.action} accessibilityLabel="Aprovar pedido"><Check size={18} color={colors.accent} /></Pressable>
              </View>
            )) : <Text style={styles.emptySmall}>Nenhum pedido pendente.</Text>}
            <Text style={styles.caption}>Membros e moderadores</Text>
            {members.map((member) => {
              const name = titleOf({ user: member.user });
              return <View key={member.id} style={styles.row}>
                <View style={styles.person}><Text style={styles.name}>{name}</Text><Text style={styles.meta}>{member.role === 'moderator' ? 'Moderador' : 'Membro'}</Text></View>
                {member.user_id !== ownerId ? <>
                  <Pressable disabled={busy} onPress={() => void perform(() => communityService.setModerator(communityId, member.user_id, member.role !== 'moderator'))} style={styles.action} accessibilityLabel={member.role === 'moderator' ? 'Remover papel de moderador' : 'Promover a moderador'}>
                    {member.role === 'moderator' ? <ShieldOff size={18} color={colors.textSecondary} /> : <Shield size={18} color={colors.accent} />}
                  </Pressable>
                  <Pressable disabled={busy} onPress={() => askBan(member.user_id, name, false)} style={styles.action} accessibilityLabel="Banir membro"><UserMinus size={18} color={colors.danger} /></Pressable>
                </> : null}
              </View>;
            })}
            <Text style={styles.caption}>Contas banidas</Text>
            {bans.length ? bans.map((ban) => <View key={ban.user_id} style={styles.row}>
              <View style={styles.person}><Text style={styles.name}>{titleOf(ban)}</Text><Text style={styles.meta}>{ban.reason || 'Sem motivo informado'}</Text></View>
              <Pressable disabled={busy} onPress={() => askBan(ban.user_id, titleOf(ban), true)} style={styles.action} accessibilityLabel="Remover banimento"><Users size={18} color={colors.accent} /></Pressable>
            </View>) : <Text style={styles.emptySmall}>Nenhuma conta banida.</Text>}
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
        }
        ListEmptyComponent={undefined}
      />
      {loading ? <View style={styles.loading}><ActivityIndicator color={colors.accent} /><Text style={styles.meta}>Carregando gestão…</Text></View> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  topBar: { minHeight: 56, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  caption: { marginTop: spacing.lg, marginBottom: spacing.sm, color: colors.textSecondary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.semibold },
  row: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  person: { flex: 1, gap: 3 },
  name: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.semibold },
  meta: { color: colors.textMuted, fontSize: typography.fontSize.xs },
  action: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: colors.surfaceElevated },
  emptySmall: { paddingVertical: spacing.md, color: colors.textMuted, fontSize: typography.fontSize.sm },
  error: { marginTop: spacing.md, color: colors.danger, fontSize: typography.fontSize.sm },
  loading: { position: 'absolute', top: '45%', alignSelf: 'center', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface },
});

