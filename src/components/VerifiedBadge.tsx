import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/src/theme/tokens';

// Selo "ondulado" (8 pontas suaves), igual ao do Instagram, em roxo sólido com o V branco.
function buildSealPath(): string {
  const points = 16;
  const outer = 11.4;
  const inner = 9.7;
  const coords = Array.from({ length: points }, (_, index) => {
    const angle = (Math.PI * 2 * index) / points - Math.PI / 2;
    const radius = index % 2 === 0 ? outer : inner;
    return [12 + radius * Math.cos(angle), 12 + radius * Math.sin(angle)] as const;
  });
  const mid = (a: readonly [number, number], b: readonly [number, number]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
  let d = '';
  coords.forEach((point, index) => {
    const next = coords[(index + 1) % points];
    const start = mid(coords[(index + points - 1) % points], point);
    const end = mid(point, next);
    d += index === 0 ? `M${start[0].toFixed(2)} ${start[1].toFixed(2)}` : '';
    d += ` Q${point[0].toFixed(2)} ${point[1].toFixed(2)} ${end[0].toFixed(2)} ${end[1].toFixed(2)}`;
  });
  return `${d} Z`;
}

const SEAL_PATH = buildSealPath();

/** Selo de verificado do K: roxo sólido com um V branco no meio. Vai sempre ao lado do @usuário. */
export function VerifiedBadge({ size = 16 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel="Conta verificada">
      <Path d={SEAL_PATH} fill={colors.accent} />
      <Path d="M7.6 12.4l3 3 5.9-6.2" fill="none" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
