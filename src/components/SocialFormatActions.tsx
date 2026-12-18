import { Repeat, Vote } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { socialFormatsService } from '@/src/services/socialFormatsService';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';
import type { PollOption } from '@/src/types/database';

export interface SocialFormatActionsProps {
  postId: string;
  poll?: { id: string; question: string; options: PollOption[] };
  selectedOption?: number;
  reposted?: boolean;
  onChanged?: () => void;
}

/** Ações K Social para montar no rodapé do PostCard; o servidor/RLS autoriza cada escrita. */
export function SocialFormatActions({ postId, poll, selectedOption, reposted = false, onChanged }: SocialFormatActionsProps) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [selected, setSelected] = useState(selectedOption);
  const [hasReposted, setHasReposted] = useState(reposted);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true); setMessage(null);
    try { await action(); onChanged?.(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'A ação não foi concluída.'); }
    finally { setBusy(false); }
  };
  return <View style={styles.wrap}>
    {poll ? <View style={styles.poll}>
      <Text style={styles.question}>{poll.question}</Text>
      {poll.options.map((option, index) => <Pressable key={option.id} disabled={busy || selected !== undefined}
        onPress={() => run(async () => { await socialFormatsService.vote(poll.id, index); setSelected(index); })} style={styles.option}>
        <Vote size={15} color={selected === index ? colors.accent : colors.textSecondary} />
        <Text style={styles.optionText}>{option.text}{selected === index ? ' · Seu voto' : ''}</Text>
      </Pressable>)}
    </View> : null}
    <Pressable disabled={busy} onPress={() => run(async () => { const next = await socialFormatsService.toggleRepost(postId); setHasReposted(next); })} style={styles.repost}>
      <Repeat size={17} color={hasReposted ? colors.accent : colors.textSecondary} />
      <Text style={styles.repostText}>{hasReposted ? 'Repostado' : 'Repostar'}</Text>
    </Pressable>
    {message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  poll: { borderWidth: 1, borderColor: colors.borderSubtle, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  question: { color: colors.textPrimary, fontWeight: typography.fontWeight.bold, fontSize: typography.fontSize.md },
  option: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: spacing.md },
  optionText: { color: colors.textPrimary, fontSize: typography.fontSize.sm },
  repost: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, alignSelf: 'flex-start' },
  repostText: { color: colors.textSecondary, fontSize: typography.fontSize.sm },
  error: { color: colors.danger, fontSize: typography.fontSize.xs },
});
