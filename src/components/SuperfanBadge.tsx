import { Star } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '@/src/theme/tokens';

/** Selinho "Superfã" que aparece nos comentários de quem apoia o criador. */
export function SuperfanBadge() {
  return (
    <View style={styles.pill} accessibilityLabel="Superfã">
      <Star size={10} color={colors.white} fill={colors.white} />
      <Text style={styles.text}>Superfã</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.accent, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.full },
  text: { color: colors.white, fontSize: 10, fontWeight: '800' },
});
