/**
 * Design Tokens exclusivos da marca "K".
 * Tema dark sofisticado, minimalista e de alto contraste para Web, Android e iOS.
 */

export const colors = {
  // Fundos e superfícies
  background: '#000000',
  surface: '#0B0B10',
  surfaceElevated: '#16161D',
  surfaceOverlay: 'rgba(0, 0, 0, 0.85)',

  // Bordas e divisores
  border: '#26262F',
  borderSubtle: '#17171E',

  // Tipografia
  textPrimary: '#FAFAFA',
  textSecondary: '#A1A1AA',
  textMuted: '#71717A',
  textInverse: '#09090B',

  // Identidade K (Acento & Gradiente)
  accent: '#8B25E8',
  accentPink: '#EC4899',
  accentSoft: 'rgba(139, 37, 232, 0.18)',
  accentBright: '#B15CFF',
  accentGlow: '#A020F0',
  bubbleOut: ['#8B25E8', '#6D1FD1'] as const,
  bubbleIn: '#262629',
  gradientK: ['#B15CFF', '#7A1FE0'] as const,

  // Semânticas exclusivas da rede
  closeFriends: '#22C55E',
  closeFriendsSoft: 'rgba(34, 197, 94, 0.16)',
  live: '#EF4444',
  like: '#A855F7',
  danger: '#EF4444',
  dangerSoft: 'rgba(239, 68, 68, 0.16)',
  warning: '#F59E0B',
  success: '#22C55E',

  // Utilitários
  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
} as const;

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

export const typography = {
  fontSize: {
    xs: 11,
    sm: 13,
    md: 15,
    lg: 17,
    xl: 20,
    xxl: 24,
    display: 32,
  },
  lineHeight: {
    xs: 16,
    sm: 18,
    md: 22,
    lg: 24,
    xl: 28,
    xxl: 32,
    display: 40,
  },
  fontWeight: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
    extrabold: '800' as const,
  },
} as const;

/** Brilho roxo da identidade K: usado só em pontos de destaque (anel de story, botão principal, curtir). */
export const glow = {
  shadowColor: '#A020F0',
  shadowOpacity: 0.55,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 0 },
  elevation: 8,
} as const;

/** Durações e curva únicas para toda a animação do app. */
export const motion = {
  fast: 140,
  base: 240,
  slow: 420,
} as const;

export const layout = {
  maxContentWidth: 600,
  headerHeight: 56,
  tabBarHeight: 60,
  avatarSize: {
    xs: 24,
    sm: 32,
    md: 40,
    lg: 56,
    xl: 84,
  },
} as const;

export const theme = {
  colors,
  spacing,
  radius,
  typography,
  layout,
  glow,
  motion,
} as const;

export type KTheme = typeof theme;
