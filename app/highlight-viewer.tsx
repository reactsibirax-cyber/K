import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/src/context/AuthContext';
import { highlightService, type Highlight, type HighlightItem } from '@/src/services/highlightService';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

const IMAGE_MS = 5000;

function ItemVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (instance) => { instance.loop = false; instance.play(); });
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />;
}

/** Visualizador de Destaques: toque na direita avança, na esquerda volta. */
export default function HighlightViewerScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const [items, setItems] = useState<HighlightItem[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [width, setWidth] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!id) return;
    void highlightService.getItems(id).then(({ highlight: found, items: list }) => { setHighlight(found); setItems(list); }).finally(() => setLoading(false));
  }, [id]);

  const close = useCallback(() => { if (router.canGoBack()) router.back(); else router.replace('/(tabs)'); }, [router]);
  const next = useCallback(() => setIndex((value) => { if (value >= items.length - 1) { close(); return value; } return value + 1; }), [close, items.length]);
  const prev = useCallback(() => setIndex((value) => Math.max(0, value - 1)), []);

  const current = items[index];
  useEffect(() => {
    if (!current) return;
    progress.setValue(0);
    // Fotos duram 5 s; vídeos avançam sozinhos depois de 15 s no máximo.
    const animation = Animated.timing(progress, { toValue: 1, duration: current.media_type === 'video' ? 15000 : IMAGE_MS, useNativeDriver: false });
    animation.start(({ finished }) => { if (finished) next(); });
    return () => animation.stop();
  }, [current, next, progress]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') prev();
      else if (event.key === 'ArrowRight') next();
      else if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close, next, prev]);

  const removeCurrent = useCallback(async () => {
    if (!current) return;
    try {
      await highlightService.removeItem(current.id);
      const remaining = items.filter((item) => item.id !== current.id);
      if (remaining.length === 0) { if (highlight) await highlightService.deleteHighlight(highlight.id); close(); return; }
      setItems(remaining);
      setIndex((value) => Math.min(value, remaining.length - 1));
    } catch { /* mantém o item na tela */ }
  }, [close, current, highlight, items]);

  const isOwner = Boolean(profile?.id && highlight?.user_id === profile.id);

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={colors.accent} /></View>;
  if (!current) return <View style={styles.center}><Text style={styles.empty}>Este destaque está vazio.</Text><Pressable onPress={close} style={styles.closeBtn}><X size={22} color={colors.white} /></Pressable></View>;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onPress={(event) => (event.nativeEvent.locationX < (width || 1) * 0.35 ? prev() : next())}
        accessibilityLabel="Avançar ou voltar"
      >
        {current.media_type === 'video' ? <ItemVideo key={current.id} uri={current.media_url} /> : <Image key={current.id} source={{ uri: current.media_url }} style={StyleSheet.absoluteFill} contentFit="contain" />}
      </Pressable>

      <View style={styles.bars} pointerEvents="none">
        {items.map((item, itemIndex) => (
          <View key={item.id} style={styles.barTrack}>
            <Animated.View style={[styles.barFill, { width: itemIndex < index ? '100%' : itemIndex === index ? progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) : '0%' }]} />
          </View>
        ))}
      </View>

      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={1}>{highlight?.title}</Text>
        <View style={styles.headerActions}>
          {isOwner ? <Pressable onPress={() => void removeCurrent()} style={styles.closeBtn} accessibilityLabel="Remover do destaque"><Trash2 size={19} color={colors.white} /></Pressable> : null}
          <Pressable onPress={close} style={styles.closeBtn} accessibilityLabel="Fechar"><X size={22} color={colors.white} /></Pressable>
        </View>
      </View>

      {current.caption ? <View style={styles.captionBox} pointerEvents="none"><Text style={styles.caption}>{current.caption}</Text></View> : null}

      {Platform.OS === 'web' ? (
        <>
          {index > 0 ? <Pressable onPress={prev} style={[styles.arrow, { left: 10 }]} accessibilityLabel="Anterior"><ChevronLeft size={22} color={colors.white} /></Pressable> : null}
          <Pressable onPress={next} style={[styles.arrow, { right: 10 }]} accessibilityLabel="Próximo"><ChevronRight size={22} color={colors.white} /></Pressable>
        </>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  empty: { color: colors.textSecondary },
  bars: { position: 'absolute', top: 10, left: 12, right: 12, flexDirection: 'row', gap: 4 },
  barTrack: { flex: 1, height: 2.5, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#fff' },
  header: { position: 'absolute', top: 24, left: 14, right: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerActions: { flexDirection: 'row', gap: 10 },
  title: { color: colors.white, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold, flex: 1 },
  closeBtn: { width: 36, height: 36, borderRadius: radius.full, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  captionBox: { position: 'absolute', left: 16, right: 16, bottom: 28 },
  caption: { color: colors.white, fontSize: typography.fontSize.md, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  arrow: { position: 'absolute', top: '50%', width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
});
