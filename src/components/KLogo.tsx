import React from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

/** Símbolo K geométrico prateado, sem placa de fundo ou wordmark. */
export function KLogo({ size = 32, tone = 'silver' }: { size?: number; tone?: 'silver' | 'purple' }) {
  const gradientId = tone === 'purple' ? 'kPurple' : 'kMetal';
  const stops = tone === 'purple'
    ? ['#D8B4FE', '#A855F7', '#7C3AED']
    : ['#FFFFFF', '#D4D4D8', '#FFFFFF'];
  return (
    <View accessible accessibilityLabel="K" accessibilityRole="image">
      <Svg width={size} height={size} viewBox="0 0 40 40">
        <Defs>
          <LinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={stops[0]} />
            <Stop offset="48%" stopColor={stops[1]} />
            <Stop offset="100%" stopColor={stops[2]} />
          </LinearGradient>
        </Defs>
        <Path d="M5 5H13V17.5L27.2 5H38L21.2 19.6L38 35H27L13 22.2V35H5V5Z" fill={tone === 'purple' ? `url(#${gradientId})` : '#E4E4E7'} />
      </Svg>
    </View>
  );
}
