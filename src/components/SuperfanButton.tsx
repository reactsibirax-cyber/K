import { useRouter } from 'expo-router';
import { Star } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatBRL, isSubscriptionActive, superfanService, type SuperfanSettings } from '@/src/services/superfanService';
import { colors, glow, radius, spacing, typography } from '@/src/theme/tokens';

/** Botão do perfil: o criador configura; o visitante vira Superfã quando o criador ativou. */
export function SuperfanButton({ userId, isOwn }: { userId: string; isOwn: boolean }) {
  const router = useRouter();
  const [settings, setSettings] = useState<SuperfanSettings | null>(null);
  const [isFan, setIsFan] = useState(false);

  useEffect(() => {
    let active = true;
    void superfanService.getSettings(userId).then((value) => { if (active) setSettings(value); }).catch(() => undefined);
    if (!isOwn) {
      void superfanService.getMySubscription(userId).then((sub) => { if (active) setIsFan(isSubscriptionActive(sub)); }).catch(() => undefined);
    }
    return () => { active = false; };
  }, [isOwn, userId]);

  if (!isOwn && !settings?.enabled) return null;

  const label = isOwn
    ? settings?.enabled ? `Superfã ligado · ${formatBRL(settings.price_cents)}/mês` : 'Ativar assinatura Superfã'
    : isFan ? 'Você é Superfã' : `Virar Superfã · ${formatBRL(settings?.price_cents ?? 0)}/mês`;

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => router.push(isOwn ? '/superfan' : { pathname: '/superfan', params: { creatorId: userId } })}
        style={({ pressed }) => [styles.button, !isOwn && !isFan && glow, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <Star size={15} color={colors.white} fill={colors.white} />
        <Text style={styles.text}>{label}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  button: { height: 40, borderRadius: radius.full, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  text: { color: colors.white, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold },
});
