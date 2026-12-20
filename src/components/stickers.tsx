import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

/** Figurinhas próprias do K (desenhadas aqui, sem material de terceiros). */
export interface StickerDef {
  id: string;
  emoji: string;
  label: string;
  bg: string;
}

export const STICKERS: StickerDef[] = [
  { id: 'oi', emoji: '👋', label: 'Oi!', bg: '#4C1D95' },
  { id: 'haha', emoji: '😂', label: 'Haha', bg: '#6D28D9' },
  { id: 'amei', emoji: '😍', label: 'Amei', bg: '#7E22CE' },
  { id: 'valeu', emoji: '🙏', label: 'Valeu', bg: '#5B21B6' },
  { id: 'fogo', emoji: '🔥', label: 'Fogo', bg: '#86198F' },
  { id: 'uau', emoji: '🤯', label: 'Uau', bg: '#3730A3' },
  { id: 'fechou', emoji: '👍', label: 'Fechou', bg: '#4338CA' },
  { id: 'serio', emoji: '🤨', label: 'Sério?', bg: '#581C87' },
  { id: 'poxa', emoji: '🥺', label: 'Poxa', bg: '#6B21A8' },
  { id: 'parabens', emoji: '🎉', label: 'Parabéns', bg: '#7C3AED' },
  { id: 'zzz', emoji: '😴', label: 'Zzz', bg: '#312E81' },
  { id: 'bora', emoji: '💪', label: 'Bora', bg: '#5B21B6' },
  { id: 'k', emoji: '💜', label: 'K', bg: '#8B25E8' },
  { id: 'bomdia', emoji: '☀️', label: 'Bom dia', bg: '#7E22CE' },
  { id: 'boanoite', emoji: '🌙', label: 'Boa noite', bg: '#1E1B4B' },
  { id: 'kkk', emoji: '🤣', label: 'Kkkk', bg: '#6D28D9' },
];

const BY_ID = new Map(STICKERS.map((sticker) => [sticker.id, sticker]));

export function StickerView({ id, size = 120 }: { id: string; size?: number }) {
  const sticker = BY_ID.get(id);
  if (!sticker) {
    return <View style={[styles.base, { width: size, height: size, backgroundColor: '#26262F' }]}><Text style={styles.label}>Figurinha</Text></View>;
  }
  return (
    <View style={[styles.base, { width: size, height: size, borderRadius: size * 0.26, backgroundColor: sticker.bg }]}>
      <Text style={{ fontSize: size * 0.46 }}>{sticker.emoji}</Text>
      <Text style={[styles.label, { fontSize: Math.max(11, size * 0.12) }]} numberOfLines={1}>{sticker.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 2, borderColor: 'rgba(177,92,255,0.55)', overflow: 'hidden' },
  label: { color: '#FFFFFF', fontWeight: '800' },
});
