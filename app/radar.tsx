import { useRouter } from 'expo-router';
import { ArrowLeft, Compass, Users } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/src/components/Avatar';
import { isSupabaseConfigured } from '@/src/lib/supabase';
import { radarService, type RadarRecommendation } from '@/src/services/radarService';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

export default function RadarRoute() {
  const router = useRouter();
  const [discoverable, setDiscoverable] = useState(false);
  const [interests, setInterests] = useState<string[]>([]);
  const [interestDraft, setInterestDraft] = useState('');
  const [recommendations, setRecommendations] = useState<RadarRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [settings, savedInterests, people] = await Promise.all([
        radarService.getSettings(),
        radarService.getMyInterests(),
        radarService.getRecommendations(),
      ]);
      setDiscoverable(settings.discoverable);
      setInterests(savedInterests);
      setRecommendations(people);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível carregar o Radar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { const timer = setTimeout(() => { void load(); }, 0); return () => clearTimeout(timer); }, [load]);

  const handleDiscoverable = async (value: boolean) => {
    setSaving(true);
    setError(null);
    try {
      await radarService.setDiscoverable(value);
      setDiscoverable(value);
      setRecommendations(await radarService.getRecommendations());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar a preferência.');
    } finally {
      setSaving(false);
    }
  };

  const addInterest = async () => {
    const next = interestDraft.trim();
    if (!next || interests.some((item) => item.toLocaleLowerCase() === next.toLocaleLowerCase())) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await radarService.replaceMyInterests([...interests, next]);
      setInterests(updated);
      setInterestDraft('');
      setRecommendations(await radarService.getRecommendations());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar seus interesses.');
    } finally {
      setSaving(false);
    }
  };

  const removeInterest = async (removed: string) => {
    setSaving(true);
    setError(null);
    try {
      const updated = await radarService.replaceMyInterests(interests.filter((item) => item !== removed));
      setInterests(updated);
      setRecommendations(await radarService.getRecommendations());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível remover o interesse.');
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
        <View style={styles.titleWrap}>
          <Compass size={19} color={colors.accent} />
          <Text style={styles.title}>K Radar</Text>
        </View>
        <Pressable onPress={() => router.push('/communities' as never)} style={styles.linkButton}>
          <Users size={16} color={colors.textSecondary} />
          <Text style={styles.linkText}>Comunidades</Text>
        </Pressable>
      </View>

      {!isSupabaseConfigured ? (
        <Text style={styles.notice}>O Radar precisa de uma conexão Supabase para salvar interesses e mostrar recomendações reais.</Text>
      ) : null}

      <View style={styles.card}>
        <View style={styles.switchRow}>
          <View style={styles.switchCopy}>
            <Text style={styles.cardTitle}>Aparecer no Radar</Text>
            <Text style={styles.secondary}>Quando ligado, seu perfil pode ser recomendado a pessoas com interesses em comum.</Text>
          </View>
          <Switch value={discoverable} onValueChange={handleDiscoverable} disabled={saving || !isSupabaseConfigured} />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Seus interesses</Text>
        <Text style={styles.secondary}>Ficam privados. O Radar calcula correspondências no servidor e não revela sua lista.</Text>
        <View style={styles.inputRow}>
          <TextInput
            value={interestDraft}
            onChangeText={setInterestDraft}
            placeholder="Ex.: fotografia, corrida"
            placeholderTextColor={colors.textMuted}
            maxLength={40}
            returnKeyType="done"
            onSubmitEditing={() => void addInterest()}
            style={styles.input}
          />
          <Pressable onPress={() => void addInterest()} disabled={!interestDraft.trim() || saving || !isSupabaseConfigured} style={styles.addButton}>
            <Text style={styles.addButtonText}>Adicionar</Text>
          </Pressable>
        </View>
        <View style={styles.chips}>
          {interests.map((interest) => (
            <Pressable key={interest} onPress={() => void removeInterest(interest)} disabled={saving} style={styles.chip} accessibilityLabel={`Remover ${interest}`}>
              <Text style={styles.chipText}>{interest}  ×</Text>
            </Pressable>
          ))}
          {interests.length === 0 ? <Text style={styles.emptySmall}>Adicione até 30 interesses para personalizar as recomendações.</Text> : null}
        </View>
      </View>

      <View style={styles.nearbyCard}>
        <Text style={styles.nearbyTitle}>Pessoas próximas</Text>
        <Text style={styles.secondary}>Desativado. O K ainda não tem uma forma segura de calcular uma região aproximada com consentimento mútuo.</Text>
      </View>

      <Text style={styles.sectionTitle}>Pessoas com interesses em comum</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? <ActivityIndicator color={colors.accent} style={styles.loader} /> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={loading ? [] : recommendations}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable style={styles.person} onPress={() => router.push(`/user/${item.id}` as never)}>
            <Avatar uri={item.avatar_url} name={item.display_name} size={48} />
            <View style={styles.personCopy}>
              <Text style={styles.personName}>{item.display_name}</Text>
              <Text style={styles.secondary}>@{item.username} · {item.followers_count} seguidores</Text>
              {item.bio ? <Text style={styles.bio} numberOfLines={2}>{item.bio}</Text> : null}
            </View>
          </Pressable>
        )}
        ListEmptyComponent={!loading ? <Text style={styles.empty}>{isSupabaseConfigured ? 'Ainda não há perfis opt-in com interesses em comum.' : 'As recomendações aparecerão depois que o backend estiver conectado.'}</Text> : undefined}
      />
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
  notice: { marginHorizontal: spacing.lg, marginBottom: spacing.md, color: colors.warning, fontSize: typography.fontSize.sm },
  card: { marginHorizontal: spacing.lg, marginTop: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSubtle, gap: spacing.md },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchCopy: { flex: 1, gap: spacing.xs },
  cardTitle: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.semibold },
  secondary: { color: colors.textSecondary, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.sm },
  inputRow: { flexDirection: 'row', gap: spacing.sm },
  input: { flex: 1, minHeight: 42, borderRadius: radius.md, paddingHorizontal: spacing.md, color: colors.textPrimary, backgroundColor: colors.surfaceElevated },
  addButton: { justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.accent },
  addButtonText: { color: colors.white, fontWeight: typography.fontWeight.semibold },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full, backgroundColor: colors.accentSoft },
  chipText: { color: colors.textPrimary, fontSize: typography.fontSize.sm },
  emptySmall: { color: colors.textMuted, fontSize: typography.fontSize.sm },
  nearbyCard: { marginHorizontal: spacing.lg, marginTop: spacing.md, padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, gap: spacing.xs },
  nearbyTitle: { color: colors.textPrimary, fontWeight: typography.fontWeight.semibold },
  sectionTitle: { marginHorizontal: spacing.lg, marginTop: spacing.xl, marginBottom: spacing.sm, color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  error: { marginHorizontal: spacing.lg, marginBottom: spacing.sm, color: colors.danger, fontSize: typography.fontSize.sm },
  loader: { marginVertical: spacing.lg },
  person: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  personCopy: { flex: 1, gap: 3 },
  personName: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.semibold },
  bio: { color: colors.textMuted, fontSize: typography.fontSize.sm },
  empty: { marginHorizontal: spacing.xl, marginTop: spacing.md, color: colors.textSecondary, textAlign: 'center' },
});
