import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Camera,
  CameraIcon,
  Grid2X2,
  Image as ImageIcon,
  Radio,
  SwitchCamera,
} from 'lucide-react-native';
import { colors, radius, spacing } from '../theme/tokens';

export type StoryCameraMode = 'photo' | 'video' | 'boomerang';

export interface StoryCameraControlsProps {
  mode: StoryCameraMode;
  boomerangAvailable?: boolean;
  onModeChange: (mode: StoryCameraMode) => void;
  onHandsFree: () => void;
  onShutterTap: () => void;
  onShutterPressIn: () => void;
  onShutterPressOut: () => void;
  recording: boolean;
  disabled?: boolean;
  onGallery: () => void;
  onFlip: () => void;
  facing: 'front' | 'back';
  onGrid: () => void;
  gridVisible: boolean;
  onLive: () => void;
}

type ModeKey = 'photo' | 'stories' | 'boomerang' | 'grid' | 'video' | 'hands-free' | 'live';

const MODE_ITEMS: { key: ModeKey; label: string }[] = [
  { key: 'photo', label: 'FOTO' },
  { key: 'stories', label: 'STORIES' },
  { key: 'boomerang', label: 'BOOMERANG' },
  { key: 'grid', label: 'GRADE' },
  { key: 'video', label: 'VÍDEO' },
  { key: 'hands-free', label: 'MÃOS LIVRES' },
  { key: 'live', label: 'LIVE' },
];

/** Camera controls separated from the preview so the capture screen can reuse them on mobile and web. */
export function StoryCameraControls({
  mode,
  boomerangAvailable = true,
  onModeChange,
  onHandsFree,
  onShutterTap,
  onShutterPressIn,
  onShutterPressOut,
  recording,
  disabled = false,
  onGallery,
  onFlip,
  facing,
  onGrid,
  gridVisible,
  onLive,
}: StoryCameraControlsProps) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const [selectedAlias, setSelectedAlias] = useState<'photo' | 'stories' | 'video' | 'hands-free'>('stories');
  const [glow] = useState(() => new Animated.Value(0));
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdStarted = useRef(false);
  const pressActive = useRef(false);
  const completedHold = useRef(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => mounted && setReduceMotion(value));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
      if (holdTimer.current) clearTimeout(holdTimer.current);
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
    if (key === 'live') return onLive();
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

  const startHoldDetection = () => {
    if (disabled || pressActive.current) return;
    completedHold.current = false;
    pressActive.current = true;
    holdStarted.current = false;
    holdTimer.current = setTimeout(() => {
      if (!pressActive.current) return;
      holdStarted.current = true;
      onShutterPressIn();
    }, 190);
  };

  const releaseShutter = () => {
    if (!pressActive.current) return;
    pressActive.current = false;
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    if (holdStarted.current) {
      completedHold.current = true;
      onShutterPressOut();
    }
    holdStarted.current = false;
  };

  const activateShutter = () => {
    if (completedHold.current) {
      completedHold.current = false;
      return;
    }
    onShutterTap();
  };

  return (
    <View style={styles.container}>
      <View style={styles.actionRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Abrir galeria"
          disabled={disabled}
          onPress={onGallery}
          style={({ pressed }) => [styles.sideButton, pressed && styles.pressed, disabled && styles.disabled]}
        >
          <ImageIcon size={23} color={colors.textPrimary} strokeWidth={1.8} />
        </Pressable>

        <View style={styles.shutterWrap}>
          <Animated.View
            pointerEvents="none"
            style={[styles.shutterAura, { opacity: glow, transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.08] }) }] }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={recording ? 'Parar gravação' : 'Toque para foto, segure para gravar vídeo'}
            accessibilityState={{ disabled, selected: recording }}
            disabled={disabled}
            onPressIn={startHoldDetection}
            onPressOut={releaseShutter}
            onPress={activateShutter}
            style={({ pressed }) => [styles.shutterOuter, recording && styles.shutterRecording, pressed && styles.shutterPressed, disabled && styles.disabled]}
          >
            <View style={[styles.shutterInner, recording && styles.shutterInnerRecording]} />
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={facing === 'back' ? 'Virar para câmera frontal' : 'Virar para câmera traseira'}
          disabled={disabled}
          onPress={onFlip}
          style={({ pressed }) => [styles.sideButton, pressed && styles.pressed, disabled && styles.disabled]}
        >
          <SwitchCamera size={25} color={colors.textPrimary} strokeWidth={1.8} />
        </Pressable>
      </View>

      {recording || selectedAlias === 'hands-free' ? <Text style={styles.captureHint}>
        {recording
          ? 'Gravando — solte ou toque para parar'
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
          const Icon = key === 'grid' ? Grid2X2 : key === 'live' ? Radio : key === 'video' || key === 'hands-free' ? Camera : CameraIcon;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected, disabled }}
              disabled={disabled}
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
  pressed: { opacity: 0.72, transform: [{ scale: 0.96 }] },
  disabled: { opacity: 0.45 },
  shutterWrap: { width: 92, height: 92, alignItems: 'center', justifyContent: 'center' },
  shutterAura: { position: 'absolute', width: 84, height: 84, borderRadius: 42, backgroundColor: 'rgba(139,92,246,0.23)', shadowColor: colors.accent, shadowOpacity: 0.75, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 12 },
  shutterOuter: { width: 74, height: 74, borderRadius: 37, borderWidth: 4, borderColor: colors.accent, backgroundColor: 'rgba(8,8,10,0.82)', alignItems: 'center', justifyContent: 'center' },
  shutterPressed: { transform: [{ scale: 0.94 }] },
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
