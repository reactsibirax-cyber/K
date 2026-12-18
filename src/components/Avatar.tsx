import { Image } from 'expo-image';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { colors, glow, layout, typography } from '@/src/theme/tokens';

export type AvatarRing = 'none' | 'normal' | 'gradient' | 'close_friends';

interface AvatarProps {
  uri?: string | null;
  name?: string | null;
  size?: number;
  ring?: AvatarRing;
  showOnlineDot?: boolean;
}

function getInitials(name?: string | null): string {
  const clean = name?.trim();
  if (!clean) return 'K';
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

/**
 * Avatar circular reutilizável com suporte a anel normal, gradiente K ou Close Friends.
 */
export function Avatar({
  uri,
  name,
  size = layout.avatarSize.md,
  ring = 'none',
  showOnlineDot = false,
}: AvatarProps) {
  const [failed, setFailed] = useState(false);

  const ringStroke = ring === 'none'
    ? 0
    : ring === 'gradient' || ring === 'normal'
      ? Math.max(2, Math.round(size * 0.055))
      : Math.max(2, Math.round(size * 0.03));
  const ringGap = ring === 'none' ? 0 : Math.max(2, Math.round(size * 0.035));
  const outerSize = size + (ringStroke + ringGap) * 2;
  const initials = useMemo(() => getInitials(name), [name]);
  const showImage = Boolean(uri) && !failed;

  return (
    <View
      style={[
        styles.wrapper,
        {
          width: outerSize,
          height: outerSize,
          borderRadius: outerSize / 2,
        },
        ring === 'gradient' || ring === 'normal' ? glow : null,
        ring === 'close_friends' ? { ...glow, shadowColor: colors.closeFriends } : null,
      ]}
    >
      {ring === 'gradient' || ring === 'normal' ? (
        <Svg width={outerSize} height={outerSize} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="avatarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={colors.gradientK[0]} />
              <Stop offset="100%" stopColor={colors.gradientK[1]} />
            </LinearGradient>
          </Defs>
          <Circle
            cx={outerSize / 2}
            cy={outerSize / 2}
            r={(outerSize - ringStroke) / 2}
            stroke="url(#avatarGrad)"
            strokeWidth={ringStroke}
            fill="none"
          />
        </Svg>
      ) : ring !== 'none' ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: outerSize / 2,
              borderWidth: ringStroke,
              borderColor: colors.closeFriends,
            },
          ]}
        />
      ) : null}

      <View
        style={[
          styles.imageContainer,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
          },
        ]}
      >
        {showImage ? (
          <Image
            source={{ uri: uri as string }}
            style={styles.image}
            contentFit="cover"
            transition={150}
            onError={() => setFailed(true)}
          />
        ) : (
          <Text
            style={[
              styles.initials,
              {
                fontSize: Math.max(11, Math.round(size * 0.36)),
              },
            ]}
          >
            {initials}
          </Text>
        )}
      </View>

      {showOnlineDot ? (
        <View
          style={[
            styles.onlineDot,
            {
              width: Math.max(10, Math.round(size * 0.24)),
              height: Math.max(10, Math.round(size * 0.24)),
              borderRadius: Math.max(5, Math.round(size * 0.12)),
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageContainer: {
    backgroundColor: colors.surfaceElevated,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  initials: {
    color: colors.textPrimary,
    fontWeight: typography.fontWeight.bold,
  },
  onlineDot: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    backgroundColor: colors.success,
    borderWidth: 2,
    borderColor: colors.background,
  },
});
