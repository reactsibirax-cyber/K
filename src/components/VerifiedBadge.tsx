import React from 'react';
import Svg, { Path, Polygon } from 'react-native-svg';

/** Selo exclusivo do K: cristal roxo com confirmação branca. */
export function VerifiedBadge({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel="Conta verificada">
      <Polygon
        points="12,0.8 15.1,3 19,2.8 20.1,6.5 23,9.1 21.8,12.8 22.4,16.6 18.8,18.2 16.6,21.4 12.8,20.9 9.2,23 6.5,20.1 2.8,19 3,15.1 0.8,12 3,8.9 2.8,5 6.5,3.9 9.2,0.8"
        fill="#8B5CF6"
      />
      <Path d="M6.8 12.1l3.3 3.2 7.1-7" fill="none" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
