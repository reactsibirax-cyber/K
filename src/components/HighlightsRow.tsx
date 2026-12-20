import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Play } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { highlightService, type Highlight } from '@/src/services/highlightService';
import { colors, glow, spacing, typography } from '@/src/theme/tokens';

/** Fileira de Destaques no perfil, no estilo do Instagram. */
export function HighlightsRow({ userId, refreshKey = 0 }: { userId: string; refreshKey?: number }) {
  const router = useRouter();
  const [highlights, setHighlights] = useState<Highlight[]>([]);

  const load = useCallback(async () => {
    try { setHighlights(await highlightService.listForUser(userId)); } catch { setHighlights([]); }
  }, [userId]);

  useEffect(() => { void load(); }, [load, refreshKey]);

  if (highlights.length === 0) return null;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {highlights.map((highlight) => {
        const firstImage = highlight.items?.find((item) => item.media_type === 'image')?.media_url ?? null;
        const cover = highlight.cover_url ?? firstImage;
        return (
          <Pressable
            key={highlight.id}
            onPress={() => router.push({ pathname: '/highlight-viewer', params: { id: highlight.id } })}
            style={({ pressed }) => [styles.item, pressed && { opacity: 0.8, transform: [{ scale: 0.96 }] }]}
            accessibilityRole="button"
            accessibilityLabel={`Abrir destaque ${highlight.title}`}
          >
            <View style={styles.ring}>
              {cover ? (
                <Image source={{ uri: cover }} style={styles.cover} contentFit="cover" />
              ) : (
                <View style={[styles.cover, styles.coverEmpty]}><Play size={22} color={colors.white} fill={colors.white} /></View>
              )}
            </View>
            <Text style={styles.title} numberOfLines={1}>{highlight.title}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.lg },
  item: { width: 68, alignItems: 'center', gap: 6 },
  ring: { width: 66, height: 66, borderRadius: 33, padding: 3, borderWidth: 1.5, borderColor: colors.border, ...glow, shadowOpacity: 0.25 },
  cover: { width: '100%', height: '100%', borderRadius: 30 },
  coverEmpty: { backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.xs, maxWidth: 68, textAlign: 'center' },
});
