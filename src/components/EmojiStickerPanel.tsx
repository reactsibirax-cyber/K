import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { STICKERS, StickerView } from '@/src/components/stickers';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

const EMOJI_GROUPS: { label: string; icon: string; items: string[] }[] = [
  { label: 'Carinhas', icon: '😊', items: '😀 😃 😄 😁 😆 😅 😂 🤣 🥲 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😮‍💨 🤥 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 ☹️ 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 💩 🤡 👻 👽 🤖'.split(' ') },
  { label: 'Gestos', icon: '👍', items: '👍 👎 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 🤝 🙏 ✍️ 💅 🤳 💪 🦾 🙌 👏 🫶 🤲 👐 🫡 🫰 🫵'.split(' ') },
  { label: 'Corações', icon: '💜', items: '💜 ❤️ 🧡 💛 💚 💙 🤎 🖤 🤍 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 ♥️ 😻 💋 🫀'.split(' ') },
  { label: 'Natureza e comida', icon: '🌙', items: '🌙 ☀️ ⭐ ✨ ⚡ 🔥 🌈 ☁️ ❄️ 💧 🌊 🌸 🌹 🌻 🌴 🍀 🐶 🐱 🐭 🐰 🦊 🐻 🐼 🐯 🦁 🐸 🐵 🦄 🍎 🍌 🍉 🍓 🍕 🍔 🍟 🌮 🍣 🍩 🍫 🍺 🥂 ☕ 🧃'.split(' ') },
  { label: 'Atividades', icon: '🎉', items: '🎉 🎊 🎁 🎈 🏆 🥇 ⚽ 🏀 🏐 🎮 🎧 🎤 🎸 🎬 📸 🎯 🚗 ✈️ 🚀 🏖️ 🏠 💡 📱 💻 📷 🔔 🎂 💰 💎 🔑'.split(' ') },
];

/** Painel de emojis e figurinhas que abre acima da caixa de mensagem. */
export function EmojiStickerPanel({ onPickEmoji, onPickSticker }: { onPickEmoji: (emoji: string) => void; onPickSticker: (id: string) => void }) {
  const [tab, setTab] = useState<'emoji' | 'stickers'>('emoji');
  const [group, setGroup] = useState(0);

  return (
    <View style={styles.root}>
      <View style={styles.tabs}>
        <Pressable onPress={() => setTab('emoji')} style={[styles.tab, tab === 'emoji' && styles.tabActive]} accessibilityRole="button"><Text style={[styles.tabText, tab === 'emoji' && styles.tabTextActive]}>Emojis</Text></Pressable>
        <Pressable onPress={() => setTab('stickers')} style={[styles.tab, tab === 'stickers' && styles.tabActive]} accessibilityRole="button"><Text style={[styles.tabText, tab === 'stickers' && styles.tabTextActive]}>Figurinhas</Text></Pressable>
      </View>

      {tab === 'emoji' ? (
        <>
          <View style={styles.groups}>
            {EMOJI_GROUPS.map((item, index) => (
              <Pressable key={item.label} onPress={() => setGroup(index)} style={[styles.groupBtn, group === index && styles.groupBtnActive]} accessibilityLabel={item.label}><Text style={styles.groupIcon}>{item.icon}</Text></Pressable>
            ))}
          </View>
          <ScrollView contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
            {EMOJI_GROUPS[group].items.map((emoji, index) => (
              <Pressable key={`${emoji}-${index}`} onPress={() => onPickEmoji(emoji)} style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [styles.emojiBtn, (hovered || pressed) && styles.emojiBtnHover]} accessibilityLabel={emoji}>
                <Text style={styles.emoji}>{emoji}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : (
        <ScrollView contentContainerStyle={styles.stickerGrid} showsVerticalScrollIndicator={false}>
          {STICKERS.map((sticker) => (
            <Pressable key={sticker.id} onPress={() => onPickSticker(sticker.id)} style={({ pressed }) => [pressed && { opacity: 0.8, transform: [{ scale: 0.96 }] }]} accessibilityRole="button" accessibilityLabel={`Enviar figurinha ${sticker.label}`}>
              <StickerView id={sticker.id} size={84} />
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: 290, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  tabs: { flexDirection: 'row', paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.sm },
  tab: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full },
  tabActive: { backgroundColor: colors.accentSoft },
  tabText: { color: colors.textSecondary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  tabTextActive: { color: colors.accentBright },
  groups: { flexDirection: 'row', gap: 4, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  groupBtn: { width: 36, height: 32, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', opacity: 0.6 },
  groupBtnActive: { opacity: 1, backgroundColor: colors.surfaceElevated },
  groupIcon: { fontSize: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: spacing.sm, paddingBottom: spacing.md },
  emojiBtn: { width: '12.5%', minWidth: 40, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  emojiBtnHover: { backgroundColor: colors.surfaceElevated },
  emoji: { fontSize: 26 },
  stickerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, padding: spacing.md, justifyContent: 'flex-start' },
});
