import { useRouter } from 'expo-router';
import React from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { socialService } from '@/src/services/socialService';
import { colors } from '@/src/theme/tokens';

const MENTION_OR_TAG = /(@[A-Za-z0-9_.]{2,30}|#[\p{L}\p{N}_]{2,40})/u;

/**
 * Mostra um texto com @menções e #hashtags clicáveis.
 * Tocar numa @menção abre o perfil da pessoa; numa #hashtag abre o Clips naquela hashtag.
 * Use dentro de um <Text> (devolve Text aninhado).
 */
export function MentionText({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  const router = useRouter();

  const openMention = async (username: string) => {
    try {
      const person = await socialService.getProfileByUsername(username);
      if (person) router.push(`/user/${person.id}` as never);
    } catch {
      // Se a pessoa não existir, nada acontece.
    }
  };

  const parts = text.split(MENTION_OR_TAG);
  return (
    <>
      {parts.map((part, index) => {
        if (part.startsWith('@') && part.length > 2) {
          return <Text key={index} style={[style, { color: colors.accentBright, fontWeight: '600' }]} onPress={() => void openMention(part.slice(1))} suppressHighlighting>{part}</Text>;
        }
        if (part.startsWith('#') && part.length > 2) {
          return <Text key={index} style={[style, { color: colors.accentBright }]} onPress={() => router.push('/(tabs)/clips' as never)} suppressHighlighting>{part}</Text>;
        }
        return <Text key={index} style={style}>{part}</Text>;
      })}
    </>
  );
}
