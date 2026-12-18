import React from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

/** Símbolo K geométrico prateado, sem placa de fundo ou wordmark. */
export function KLogo({ size = 32 }: { size?: number }) {
  return (
    <View accessible accessibilityLabel="K" accessibilityRole="image">
      <Svg width={size} height={size} viewBox="0 0 40 40">
        <Defs>
          <LinearGradient id="kMetal" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" />
            <Stop offset="48%" stopColor="#D4D4D8" />
            <Stop offset="100%" stopColor="#FFFFFF" />
          </LinearGradient>
        </Defs>
        <Path d="M5 5H13V17.5L27.2 5H38L21.2 19.6L38 35H27L13 22.2V35H5V5Z" fill="url(#kMetal)" />
      </Svg>
    </View>
  );
}
