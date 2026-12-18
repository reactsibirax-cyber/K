import { router } from 'expo-router';
import { Ellipsis } from 'lucide-react-native';
import React from 'react';
import { Pressable } from 'react-native';
import { colors } from '@/src/theme/tokens';

/** Add to the own-profile header; settings route is registered in the root Stack. */
export function AccountSettingsButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Configurações da conta"
      hitSlop={10}
      onPress={() => router.push('/account-settings')}
      style={{ padding: 8 }}
    >
      <Ellipsis size={22} color={colors.textPrimary} />
    </Pressable>
  );
}
