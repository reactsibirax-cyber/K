import { Heart } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { colors, motion } from '@/src/theme/tokens';

const PARTICLES = [
  { dx: -14, rise: 70, size: 10, delay: 0 },
  { dx: 10, rise: 96, size: 14, delay: 60 },
  { dx: -4, rise: 124, size: 18, delay: 110 },
  { dx: 16, rise: 84, size: 9, delay: 160 },
];

function Particle({ dx, rise, size, delay, burst }: (typeof PARTICLES)[number] & { burst: number }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    if (burst === 0) return;
    progress.value = 0;
    progress.value = withDelay(delay, withTiming(1, { duration: motion.slow * 2, easing: Easing.out(Easing.cubic) }));
  }, [burst, delay, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value === 0 ? 0 : 1 - progress.value,
    transform: [
      { translateY: -rise * progress.value },
      { translateX: dx * progress.value },
      { scale: 0.6 + 0.4 * (1 - progress.value) },
    ],
  }));

  return (
    <Animated.View style={[styles.particle, style]}>
      <Heart size={size} color={colors.accentBright} fill={colors.accentBright} />
    </Animated.View>
  );
}

/**
 * Corações roxos que sobem e somem. Aumente `burst` para disparar de novo
 * (por exemplo, um contador a cada curtida). Não captura toques.
 */
export function LikeBurst({ burst }: { burst: number }) {
  return (
    <View pointerEvents="none" style={styles.root}>
      {PARTICLES.map((particle, index) => (
        <Particle key={index} {...particle} burst={burst} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  particle: { position: 'absolute' },
});
