import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Copy, Star, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '@/src/components/Avatar';
import { useAuth } from '@/src/context/AuthContext';
import { socialService } from '@/src/services/socialService';
import {
  formatBRL,
  isSubscriptionActive,
  superfanService,
  type SuperfanSettings,
  type SuperfanSubscription,
} from '@/src/services/superfanService';
import { colors, glow, radius, spacing, typography } from '@/src/theme/tokens';
import type { Profile } from '@/src/types/database';

function maskCpf(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 14);
  if (digits.length <= 11) {
    return digits.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  }
  return digits.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2');
}

export default function SuperfanScreen() {
  const router = useRouter();
  const { profile: me } = useAuth();
  const { creatorId } = useLocalSearchParams<{ creatorId?: string }>();
  const isCreatorMode = !creatorId || creatorId === me?.id;

  const close = useCallback(() => { if (router.canGoBack()) router.back(); else router.replace('/(tabs)'); }, [router]);

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{isCreatorMode ? 'Assinatura Superfã' : 'Virar Superfã'}</Text>
        <Pressable onPress={close} hitSlop={10} accessibilityLabel="Fechar"><X size={22} color={colors.textPrimary} /></Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {isCreatorMode ? <CreatorSettings /> : <FanCheckout creatorId={creatorId as string} />}
      </ScrollView>
    </SafeAreaView>
  );
}

/* ---------- Criador: liga a assinatura, define o preço e vê quem assina ---------- */
function CreatorSettings() {
  const { profile: me } = useAuth();
  const [enabled, setEnabled] = useState(false);
  const [price, setPrice] = useState('9,90');
  const [perks, setPerks] = useState('');
  const [subscribers, setSubscribers] = useState<SuperfanSubscription[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!me?.id) return;
    void superfanService.getSettings(me.id).then((settings) => {
      if (!settings) return;
      setEnabled(settings.enabled);
      setPrice((settings.price_cents / 100).toFixed(2).replace('.', ','));
      setPerks(settings.perks ?? '');
    }).catch(() => undefined);
    void superfanService.listSubscribers(me.id).then(setSubscribers).catch(() => setSubscribers([]));
  }, [me?.id]);

  const save = async () => {
    const cents = Math.round(parseFloat(price.replace(/\./g, '').replace(',', '.')) * 100);
    if (!Number.isFinite(cents) || cents < 500 || cents > 100000) { setMessage('O preço deve ficar entre R$ 5,00 e R$ 1.000,00.'); return; }
    setSaving(true); setMessage(null);
    try {
      await superfanService.saveSettings({ enabled, priceCents: cents, perks });
      setMessage('Salvo! ' + (enabled ? 'Seu perfil já mostra o botão Virar Superfã.' : 'A assinatura está desligada.'));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível salvar.');
    } finally { setSaving(false); }
  };

  return (
    <View style={styles.block}>
      <Text style={styles.lead}>Seus fãs apoiam você todo mês por Pix e ganham o selo Superfã nos comentários dos seus posts.</Text>
      <View style={styles.rowBetween}>
        <Text style={styles.label}>Aceitar Superfãs</Text>
        <Switch value={enabled} onValueChange={setEnabled} trackColor={{ true: colors.accent, false: colors.border }} thumbColor={colors.white} />
      </View>
      <Text style={styles.label}>Preço por mês (R$)</Text>
      <TextInput value={price} onChangeText={setPrice} keyboardType="decimal-pad" style={styles.input} placeholder="9,90" placeholderTextColor={colors.textMuted} />
      <Text style={styles.label}>O que o Superfã ganha (opcional)</Text>
      <TextInput value={perks} onChangeText={setPerks} maxLength={280} multiline style={[styles.input, { height: 90, paddingTop: 12 }]} placeholder="Ex.: selo nos comentários, meu agradecimento especial…" placeholderTextColor={colors.textMuted} />
      <Pressable disabled={saving} onPress={() => void save()} style={[styles.primary, glow, saving && { opacity: 0.6 }]} accessibilityRole="button">
        <Text style={styles.primaryText}>{saving ? 'Salvando…' : 'Salvar'}</Text>
      </Pressable>
      {message ? <Text style={styles.note}>{message}</Text> : null}

      <Text style={[styles.label, { marginTop: spacing.lg }]}>Seus Superfãs ({subscribers.length})</Text>
      {subscribers.length === 0 ? <Text style={styles.note}>Ninguém assina ainda.</Text> : subscribers.map((sub) => (
        <View key={sub.id} style={styles.fanRow}>
          <Avatar uri={sub.fan?.avatar_url} name={sub.fan?.display_name ?? sub.fan?.username} size={36} ring="none" />
          <View style={{ flex: 1 }}><Text style={styles.fanName}>@{sub.fan?.username}</Text><Text style={styles.note}>{formatBRL(sub.amount_cents)}/mês{sub.status === 'cancelled' ? ' · não renova' : ''}</Text></View>
        </View>
      ))}
      <Text style={[styles.note, { marginTop: spacing.md }]}>O valor das assinaturas cai na conta da plataforma. O repasse aos criadores é combinado à parte por enquanto.</Text>
    </View>
  );
}

/* ---------- Fã: gera o Pix e acompanha a confirmação ---------- */
function FanCheckout({ creatorId }: { creatorId: string }) {
  const [creator, setCreator] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<SuperfanSettings | null>(null);
  const [sub, setSub] = useState<SuperfanSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [document, setDocument] = useState('');
  const [pixCode, setPixCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = useCallback(async () => {
    const [mySub, creatorSettings] = await Promise.all([superfanService.getMySubscription(creatorId), superfanService.getSettings(creatorId)]);
    setSub(mySub); setSettings(creatorSettings);
    return mySub;
  }, [creatorId]);

  useEffect(() => {
    void (async () => {
      try {
        const [person] = await Promise.all([socialService.getProfileById(creatorId), refresh()]);
        setCreator(person);
      } catch { /* mostra o que carregou */ } finally { setLoading(false); }
    })();
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [creatorId, refresh]);

  // Depois de gerar o Pix, confere a cada 5 s se o pagamento foi confirmado.
  useEffect(() => {
    if (!pixCode) return;
    pollRef.current = setInterval(() => {
      void refresh().then((mySub) => { if (isSubscriptionActive(mySub)) { setPixCode(null); } }).catch(() => undefined);
    }, 5000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [pixCode, refresh]);

  const generate = async () => {
    setBusy(true); setError(null);
    try {
      const result = await superfanService.checkout(creatorId, name.trim(), document.replace(/\D/g, ''));
      setPixCode(result.pixCode);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível gerar o Pix.'); } finally { setBusy(false); }
  };

  const copy = async () => {
    if (!pixCode) return;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) await navigator.clipboard.writeText(pixCode);
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* o código fica selecionável na tela */ }
  };

  const cancel = async () => {
    if (!sub) return;
    setBusy(true); setError(null);
    try { await superfanService.cancel(sub.id); await refresh(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível cancelar.'); } finally { setBusy(false); }
  };

  if (loading) return <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />;
  if (!settings?.enabled) return <Text style={styles.lead}>Este perfil não aceita Superfãs no momento.</Text>;

  const active = isSubscriptionActive(sub);

  return (
    <View style={styles.block}>
      <View style={styles.creatorCard}>
        <Avatar uri={creator?.avatar_url} name={creator?.display_name ?? creator?.username} size={72} ring="normal" />
        <Text style={styles.creatorName}>{creator?.display_name}</Text>
        <Text style={styles.note}>@{creator?.username}</Text>
        <Text style={styles.price}>{formatBRL(settings.price_cents)}<Text style={styles.note}> / mês</Text></Text>
        {settings.perks ? <Text style={styles.lead}>{settings.perks}</Text> : <Text style={styles.lead}>Apoie esse criador e ganhe o selo Superfã nos comentários.</Text>}
      </View>

      {active ? (
        <View style={styles.block}>
          <View style={styles.okRow}><Check size={18} color={colors.success} /><Text style={styles.okText}>{sub?.status === 'cancelled' ? 'Renovação cancelada' : 'Você é Superfã'}</Text></View>
          <Text style={styles.note}>Acesso até {sub?.current_period_end ? new Date(sub.current_period_end).toLocaleDateString('pt-BR') : '-'}.</Text>
          {sub?.status === 'active' ? <Pressable disabled={busy} onPress={() => void cancel()} style={styles.secondary} accessibilityRole="button"><Text style={styles.secondaryText}>{busy ? 'Cancelando…' : 'Cancelar renovação'}</Text></Pressable> : null}
        </View>
      ) : pixCode ? (
        <View style={styles.block}>
          <Text style={styles.label}>Pague o Pix para ativar</Text>
          <View style={styles.qrBox}><QRCode value={pixCode} size={200} backgroundColor="#FFFFFF" color="#000000" /></View>
          <Text style={styles.code} selectable numberOfLines={3}>{pixCode}</Text>
          <Pressable onPress={() => void copy()} style={[styles.primary, glow]} accessibilityRole="button">
            <Copy size={16} color={colors.white} /><Text style={styles.primaryText}>{copied ? 'Copiado!' : 'Copiar código Pix'}</Text>
          </Pressable>
          <View style={styles.okRow}><ActivityIndicator size="small" color={colors.accent} /><Text style={styles.note}>Aguardando a confirmação do pagamento…</Text></View>
          <Text style={styles.note}>As próximas cobranças mensais chegam como novo Pix no seu banco.</Text>
        </View>
      ) : (
        <View style={styles.block}>
          <Text style={styles.label}>Nome completo</Text>
          <TextInput value={name} onChangeText={setName} style={styles.input} placeholder="Como está no seu CPF" placeholderTextColor={colors.textMuted} autoCapitalize="words" />
          <Text style={styles.label}>CPF</Text>
          <TextInput value={maskCpf(document)} onChangeText={setDocument} style={styles.input} placeholder="000.000.000-00" placeholderTextColor={colors.textMuted} keyboardType="number-pad" />
          <Text style={styles.note}>O CPF é exigido pelo Pix e é enviado direto ao processador de pagamento; o K não o guarda.</Text>
          <Pressable disabled={busy || name.trim().length < 3 || document.replace(/\D/g, '').length < 11} onPress={() => void generate()} style={[styles.primary, glow, (busy || name.trim().length < 3 || document.replace(/\D/g, '').length < 11) && { opacity: 0.5 }]} accessibilityRole="button">
            <Star size={16} color={colors.white} fill={colors.white} /><Text style={styles.primaryText}>{busy ? 'Gerando Pix…' : `Gerar Pix de ${formatBRL(settings.price_cents)}`}</Text>
          </Pressable>
        </View>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, height: 56, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  headerTitle: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  content: { padding: spacing.lg, alignItems: 'center' },
  block: { width: '100%', maxWidth: 440, gap: spacing.sm },
  lead: { color: colors.textSecondary, fontSize: typography.fontSize.md, textAlign: 'center', lineHeight: 22 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: spacing.sm },
  label: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold, marginTop: spacing.xs },
  input: { height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, color: colors.textPrimary, paddingHorizontal: spacing.md, fontSize: typography.fontSize.md },
  primary: { height: 48, borderRadius: radius.full, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.sm },
  primaryText: { color: colors.white, fontWeight: typography.fontWeight.bold, fontSize: typography.fontSize.md },
  secondary: { height: 46, borderRadius: radius.full, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  secondaryText: { color: colors.textPrimary, fontWeight: typography.fontWeight.semibold },
  note: { color: colors.textMuted, fontSize: typography.fontSize.xs, lineHeight: 17 },
  error: { color: colors.danger, fontSize: typography.fontSize.sm, textAlign: 'center' },
  fanRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  fanName: { color: colors.textPrimary, fontWeight: typography.fontWeight.semibold },
  creatorCard: { alignItems: 'center', gap: 4, paddingVertical: spacing.lg },
  creatorName: { color: colors.textPrimary, fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.bold },
  price: { color: colors.accentBright, fontSize: 30, fontWeight: '800', marginVertical: spacing.xs },
  okRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  okText: { color: colors.success, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold },
  qrBox: { alignSelf: 'center', backgroundColor: '#FFFFFF', padding: 12, borderRadius: 16 },
  code: { color: colors.textMuted, fontSize: 11, textAlign: 'center' },
});
