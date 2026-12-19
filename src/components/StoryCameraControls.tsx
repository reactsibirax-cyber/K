import React, { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView, type VideoThumbnail } from 'expo-video';
import {
  AccessibilityInfo,
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Camera,
  CameraIcon,
  Film,
  Grid2X2,
  Image as ImageIcon,
  Play,
  SwitchCamera,
} from 'lucide-react-native';
import { colors, radius, spacing } from '../theme/tokens';
import type { MediaType } from '../types/database';

export type StoryCameraMode = 'photo' | 'video' | 'boomerang';

export interface StoryCameraControlsProps {
  mode: StoryCameraMode;
  boomerangAvailable?: boolean;
  onModeChange: (mode: StoryCameraMode) => void;
  onHandsFree: () => void;
  onShutterTap: () => void;
  recording: boolean;
  disabled?: boolean;
  onGallery: () => void;
  previewUri?: string | null;
  previewType?: MediaType;
  onFlip: () => void;
  facing: 'front' | 'back';
  onGrid: () => void;
  gridVisible: boolean;
}

type ModeKey = 'photo' | 'stories' | 'boomerang' | 'grid' | 'video' | 'hands-free';

const MODE_ITEMS: { key: ModeKey; label: string }[] = [
  { key: 'photo', label: 'FOTO' },
  { key: 'stories', label: 'STORIES' },
  { key: 'boomerang', label: 'BOOMERANG' },
  { key: 'grid', label: 'GRADE' },
  { key: 'video', label: 'VÍDEO' },
  { key: 'hands-free', label: 'MÃOS LIVRES' },
];

function GalleryPreview({ uri, type }: { uri?: string | null; type?: MediaType }) {
  const [thumbnail, setThumbnail] = useState<VideoThumbnail | null>(null);
  const isVideo = type === 'video' && Boolean(uri);
  const player = useVideoPlayer(isVideo ? uri ?? null : null, (instance) => {
    instance.muted = true;
    instance.loop = true;
    if (Platform.OS === 'web' && isVideo) instance.play();
  });

  useEffect(() => {
    if (!isVideo || !uri || Platform.OS === 'web') return;
    let active = true;
    void player.generateThumbnailsAsync(0.08, { maxWidth: 120, maxHeight: 120 })
      .then((frames) => {
        if (active) setThumbnail(frames[0] ?? null);
      })
      .catch(() => {
        if (active) setThumbnail(null);
      });
    return () => { active = false; };
  }, [isVideo, player, uri]);

  useEffect(() => {
    if (!isVideo || Platform.OS !== 'web') return;
    player.play();
    return () => player.pause();
  }, [isVideo, player, uri]);

  if (uri && type === 'image') {
    return <Image source={{ uri }} style={styles.galleryThumbnail} contentFit="cover" transition={100} />;
  }

  if (isVideo && Platform.OS === 'web') {
    return <VideoView player={player} style={styles.galleryThumbnail} contentFit="cover" nativeControls={false} />;
  }

  if (thumbnail) {
    return <Image source={thumbnail} style={styles.galleryThumbnail} contentFit="cover" />;
  }

  return (
    <View style={[styles.galleryThumbnail, styles.galleryPlaceholder]}>
      {isVideo ? <Film size={20} color={colors.textPrimary} /> : <ImageIcon size={21} color={colors.textPrimary} strokeWidth={1.8} />}
    </View>
  );
}

/** Camera controls separated from the preview so the capture screen can reuse them on mobile and web. */
export function StoryCameraControls({
  mode,
  boomerangAvailable = true,
  onModeChange,
  onHandsFree,
  onShutterTap,
  recording,
  disabled = false,
  onGallery,
  previewUri,
  previewType,
  onFlip,
  facing,
  onGrid,
  gridVisible,
}: StoryCameraControlsProps) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const [selectedAlias, setSelectedAlias] = useState<'photo' | 'stories' | 'video' | 'hands-free'>('stories');
  const [glow] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => mounted && setReduceMotion(value));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      glow.setValue(recording ? 1 : 0.42);
      return;
    }
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: recording ? 1 : 0.75, duration: 680, useNativeDriver: true }),
        Animated.timing(glow, { toValue: recording ? 0.88 : 0.3, duration: 680, useNativeDriver: true }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [glow, recording, reduceMotion]);

  const isSelected = (key: ModeKey) => {
    if (key === 'grid') return gridVisible;
    if (key === 'boomerang') return mode === 'boomerang';
    if (key === 'video') return mode === 'video' && selectedAlias === 'video';
    if (key === 'hands-free') return mode === 'video' && selectedAlias === 'hands-free';
    if (key === 'photo' || key === 'stories') return mode === 'photo' && selectedAlias === key;
    return false;
  };

  const selectMode = (key: ModeKey) => {
    if (disabled) return;
    if (key === 'grid') return onGrid();
    if (key === 'boomerang') {
      setSelectedAlias('stories');
      return onModeChange('boomerang');
    }
    if (key === 'photo' || key === 'stories') {
      setSelectedAlias(key);
      return onModeChange('photo');
    }
    setSelectedAlias(key);
    onModeChange('video');
    if (key === 'hands-free') onHandsFree();
  };

  return (
    <View style={styles.container}>
      <View style={styles.actionRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={previewUri ? 'Abrir galeria; última mídia desta sessão' : 'Abrir galeria'}
          disabled={disabled || recording}
          onPress={onGallery}
          style={({ pressed }) => [styles.galleryButton, pressed && styles.pressed, disabled && styles.disabled]}
        >
          <GalleryPreview uri={previewUri} type={previewType} />
          {previewType === 'video' && previewUri ? (
            <View pointerEvents="none" style={styles.galleryPlayBadge}><Play size={11} color={colors.white} fill={colors.white} /></View>
          ) : null}
        </Pressable>

        <View style={styles.shutterWrap}>
          <Animated.View
            pointerEvents="none"
            style={[styles.shutterAura, { opacity: glow, transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.08] }) }] }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={recording ? 'Parar gravação' : mode === 'photo' ? 'Tirar foto' : mode === 'boomerang' ? 'Gravar Boomerang' : 'Iniciar gravação'}
            accessibilityState={{ disabled, selected: recording }}
            disabled={disabled}
            onPress={onShutterTap}
            style={({ pressed }) => [styles.shutterOuter, recording && styles.shutterRecording, pressed && styles.shutterPressed, disabled && styles.disabled, Platform.OS === 'web' && styles.webShutter]}
          >
            <View style={[styles.shutterInner, recording && styles.shutterInnerRecording]} />
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={facing === 'back' ? 'Virar para câmera frontal' : 'Virar para câmera traseira'}
          // Não depende da câmera estar pronta: se a troca falhar, ainda dá para voltar.
          disabled={recording}
          onPress={onFlip}
          style={({ pressed }) => [styles.sideButton, pressed && styles.pressed]}
        >
          <SwitchCamera size={25} color={colors.textPrimary} strokeWidth={1.8} />
        </Pressable>
      </View>

      {recording || selectedAlias === 'hands-free' ? <Text style={styles.captureHint}>
        {recording
          ? 'Gravando — toque para parar'
          : 'Toque para iniciar e parar a gravação'}
      </Text> : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.modeRail}
        accessibilityLabel="Modos de captura"
      >
        {MODE_ITEMS.filter(({ key }) => key !== 'boomerang' || boomerangAvailable).map(({ key, label }) => {
          const selected = isSelected(key);
          const Icon = key === 'grid' ? Grid2X2 : key === 'video' || key === 'hands-free' ? Camera : CameraIcon;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected, disabled }}
              disabled={disabled || recording}
              onPress={() => selectMode(key)}
              style={({ pressed }) => [styles.modeItem, selected && styles.modeItemSelected, pressed && styles.modePressed]}
            >
              <Icon size={14} color={selected ? colors.white : colors.textSecondary} strokeWidth={2} />
              <Text style={[styles.modeLabel, selected && styles.modeLabelSelected]}>{label}</Text>
              {selected && <View style={styles.modeDot} />}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', alignItems: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  actionRow: { width: '100%', maxWidth: 430, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  captureHint: { color: colors.textSecondary, fontSize: 11, marginTop: -spacing.xs, marginBottom: spacing.xs },
  sideButton: { width: 52, height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.04)' },
  galleryButton: { width: 58, height: 58, borderRadius: 12, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.72)', overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)' },
  galleryThumbnail: { width: '100%', height: '100%' },
  galleryPlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  galleryPlayBadge: { position: 'absolute', width: 22, height: 22, alignItems: 'center', justifyContent: 'center', right: 4, bottom: 4, borderRadius: 11, backgroundColor: 'rgba(8,8,10,0.72)' },
  pressed: { opacity: 0.72, transform: [{ scale: 0.96 }] },
  disabled: { opacity: 0.45 },
  shutterWrap: { width: 92, height: 92, alignItems: 'center', justifyContent: 'center' },
  shutterAura: { position: 'absolute', width: 84, height: 84, borderRadius: 42, backgroundColor: 'rgba(139,92,246,0.23)', shadowColor: colors.accent, shadowOpacity: 0.75, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 12 },
  shutterOuter: { width: 74, height: 74, borderRadius: 37, borderWidth: 4, borderColor: colors.accent, backgroundColor: 'rgba(8,8,10,0.82)', alignItems: 'center', justifyContent: 'center' },
  shutterPressed: { transform: [{ scale: 0.94 }] },
  webShutter: { userSelect: 'none', touchAction: 'manipulation' },
  shutterRecording: { borderColor: colors.live },
  shutterInner: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.white },
  shutterInnerRecording: { width: 25, height: 25, borderRadius: 7, backgroundColor: colors.live },
  modeRail: { minWidth: '100%', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, borderRadius: radius.full, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', backgroundColor: 'rgba(20,20,24,0.88)' },
  modeItem: { minHeight: 43, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: spacing.md, borderRadius: radius.full },
  modeItemSelected: { backgroundColor: colors.accentSoft },
  modePressed: { opacity: 0.7 },
  modeLabel: { color: colors.textSecondary, fontSize: 11, fontWeight: '600', letterSpacing: 0.5 },
  modeLabelSelected: { color: colors.white },
  modeDot: { position: 'absolute', bottom: 2, alignSelf: 'center', width: 4, height: 4, borderRadius: 2, backgroundColor: colors.accent },
});

export default StoryCameraControls;
