import { useRouter } from 'expo-router';
import { ArrowLeft, Compass, Plus, Search, Users, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isSupabaseConfigured } from '@/src/lib/supabase';
import { communityService, type CommunityCatalogEntry } from '@/src/services/communityService';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

export default function CommunitiesRoute() {
  const router = useRouter();
  const [communities, setCommunities] = useState<CommunityCatalogEntry[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('geral');
  const [rulesText, setRulesText] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [discoverable, setDiscoverable] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCommunities(await communityService.list(query));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar comunidades.');
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 220);
    return () => clearTimeout(timer);
  }, [load]);

  const resetForm = () => {
    setName(''); setDescription(''); setCategory('geral'); setRulesText('');
    setIsPrivate(false); setDiscoverable(false);
  };

  const create = async () => {
    setSaving(true); setError(null);
    try {
      await communityService.create({
        name,
        description,
        category,
        isPrivate,
        discoverable,
        rules: rulesText.split('\n'),
      });
      setCreateOpen(false);
      resetForm();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível criar a comunidade.');
    } finally {
      setSaving(false);
    }
  };

  const join = async (item: CommunityCatalogEntry) => {
    setSaving(true); setError(null);
    try {
      await communityService.join(item.community_id, item.is_private);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível entrar na comunidade.');
    } finally {
      setSaving(false);
    }
  };

  const header = (
    <View>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={styles.iconButton} accessibilityLabel="Voltar">
          <ArrowLeft size={20} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.titleWrap}><Users size={19} color={colors.accent} /><Text style={styles.title}>K Communities</Text></View>
        <Pressable onPress={() => router.push('/radar' as never)} style={styles.linkButton}>
          <Compass size={16} color={colors.textSecondary} /><Text style={styles.linkText}>Radar</Text>
        </Pressable>
      </View>
      <View style={styles.searchRow}>
        <Search size={18} color={colors.textSecondary} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Buscar comunidades" placeholderTextColor={colors.textMuted} style={styles.searchInput} />
        {query ? <Pressable onPress={() => setQuery('')} hitSlop={8}><X size={18} color={colors.textSecondary} /></Pressable> : null}
      </View>
      <View style={styles.introRow}>
        <Text style={styles.secondary}>Explore grupos públicos e comunidades privadas que aceitam pedidos.</Text>
        <Pressable onPress={() => setCreateOpen(true)} style={styles.createButton}>
          <Plus size={16} color={colors.white} /><Text style={styles.createButtonText}>Criar</Text>
        </Pressable>
      </View>
      {!isSupabaseConfigured ? <Text style={styles.notice}>Comunidades exigem conexão Supabase. O catálogo não usa exemplos fictícios.</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? <ActivityIndicator color={colors.accent} style={styles.loader} /> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={loading ? [] : communities}
        keyExtractor={(item) => item.community_id}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const buttonLabel = item.joined_by_me ? 'Participando' : item.request_pending ? 'Pedido enviado' : item.is_private ? 'Solicitar entrada' : 'Entrar';
          return (
            <View style={styles.communityCard}>
              <View style={styles.cardTop}>
                <View style={styles.communityIcon}><Users size={18} color={colors.accent} /></View>
                <View style={styles.communityCopy}>
                  <Text style={styles.communityName}>{item.name}</Text>
                  <Text style={styles.meta}>{item.category} · {item.member_count} membros{item.is_private ? ' · Privada' : ''}</Text>
                </View>
                <Pressable onPress={() => void join(item)} disabled={item.joined_by_me || item.request_pending || saving || !isSupabaseConfigured} style={[styles.joinButton, (item.joined_by_me || item.request_pending || saving) && styles.joinDisabled]}>
                  <Text style={styles.joinButtonText}>{buttonLabel}</Text>
                </Pressable>
              </View>
              {item.description ? <Text style={styles.description}>{item.description}</Text> : item.is_private ? <Text style={styles.description}>Comunidade privada. O conteúdo aparece depois da aprovação.</Text> : null}
              <Pressable onPress={() => router.push({ pathname: '/community-admin', params: { communityId: item.community_id } } as never)} style={styles.manageLink}><Text style={styles.manageText}>Área de gestão</Text></Pressable>
            </View>
          );
        }}
        ListEmptyComponent={!loading ? <Text style={styles.empty}>{isSupabaseConfigured ? 'Nenhuma comunidade encontrada. Crie a primeira.' : 'O catálogo ficará disponível quando o backend estiver conectado.'}</Text> : undefined}
      />

      <Modal visible={createOpen} animationType="slide" transparent onRequestClose={() => setCreateOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Criar comunidade</Text>
              <Pressable onPress={() => setCreateOpen(false)} hitSlop={8}><X size={20} color={colors.textSecondary} /></Pressable>
            </View>
            <TextInput value={name} onChangeText={setName} placeholder="Nome" placeholderTextColor={colors.textMuted} maxLength={80} style={styles.field} />
            <TextInput value={category} onChangeText={setCategory} placeholder="Categoria" placeholderTextColor={colors.textMuted} maxLength={50} style={styles.field} />
            <TextInput value={description} onChangeText={setDescription} placeholder="Descrição (opcional)" placeholderTextColor={colors.textMuted} multiline maxLength={500} style={[styles.field, styles.multiline]} />
            <TextInput value={rulesText} onChangeText={setRulesText} placeholder="Regras, uma por linha (opcional)" placeholderTextColor={colors.textMuted} multiline maxLength={1000} style={[styles.field, styles.multiline]} />
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Comunidade privada</Text>
              <Switch value={isPrivate} onValueChange={setIsPrivate} />
            </View>
            {isPrivate ? (
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Permitir que apareça no catálogo</Text>
                <Switch value={discoverable} onValueChange={setDiscoverable} />
              </View>
            ) : null}
            <Text style={styles.helper}>Imagens e banner têm campos de armazenamento no banco; upload seguro será integrado depois que o contrato de mídia privada for definido.</Text>
            <Pressable onPress={() => void create()} disabled={!name.trim() || saving || !isSupabaseConfigured} style={[styles.submitButton, (!name.trim() || saving || !isSupabaseConfigured) && styles.submitDisabled]}>
              {saving ? <ActivityIndicator color={colors.white} /> : <Text style={styles.submitText}>Criar</Text>}
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  list: { paddingBottom: spacing.xxxl },
  topBar: { minHeight: 56, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconButton: { padding: spacing.xs },
  titleWrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.bold },
  linkButton: { flexDirection: 'row', alignItems: 'center', gap: 5, padding: spacing.xs },
  linkText: { color: colors.textSecondary, fontSize: typography.fontSize.xs },
  searchRow: { height: 44, marginHorizontal: spacing.lg, marginBottom: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceElevated, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  searchInput: { flex: 1, color: colors.textPrimary, fontSize: typography.fontSize.md },
  introRow: { marginHorizontal: spacing.lg, marginBottom: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  secondary: { flex: 1, color: colors.textSecondary, fontSize: typography.fontSize.sm },
  createButton: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.full, backgroundColor: colors.accent },
  createButtonText: { color: colors.white, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  notice: { marginHorizontal: spacing.lg, marginBottom: spacing.md, color: colors.warning, fontSize: typography.fontSize.sm },
  error: { marginHorizontal: spacing.lg, color: colors.danger, fontSize: typography.fontSize.sm },
  loader: { margin: spacing.lg },
  communityCard: { marginHorizontal: spacing.lg, marginTop: spacing.sm, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSubtle, gap: spacing.sm },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  communityIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  communityCopy: { flex: 1, gap: 3 },
  communityName: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.semibold },
  meta: { color: colors.textMuted, fontSize: typography.fontSize.xs },
  joinButton: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.full, backgroundColor: colors.accent },
  joinDisabled: { backgroundColor: colors.surfaceElevated },
  joinButtonText: { color: colors.textPrimary, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold },
  description: { color: colors.textSecondary, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.sm },
  manageLink: { alignSelf: 'flex-start', paddingVertical: spacing.xs },
  manageText: { color: colors.accent, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold },
  empty: { marginHorizontal: spacing.xl, marginTop: spacing.xl, color: colors.textSecondary, textAlign: 'center' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.65)' },
  modalCard: { maxHeight: '92%', padding: spacing.lg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, backgroundColor: colors.surface, gap: spacing.md },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  field: { minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceElevated, color: colors.textPrimary },
  multiline: { minHeight: 68, paddingTop: spacing.md, textAlignVertical: 'top' },
  switchRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  switchLabel: { flex: 1, color: colors.textPrimary, fontSize: typography.fontSize.sm },
  helper: { color: colors.textMuted, fontSize: typography.fontSize.xs, lineHeight: typography.lineHeight.xs },
  submitButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: colors.accent },
  submitDisabled: { opacity: 0.45 },
  submitText: { color: colors.white, fontWeight: typography.fontWeight.bold },
});

