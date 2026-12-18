import { ChevronDown, Flag, UserRoundX, UsersRound } from 'lucide-react-native';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

interface Props {
  onBlock: () => void;
  onReport?: () => void;
  onAddCloseFriend?: () => void;
  mutualFollow: boolean;
  reportBackendReady: boolean;
  closeFriendsMutualFollowPolicyReady: boolean;
}

/** Only shown for reciprocal follows; unavailable server-gated actions stay disabled. */
export function ProfileActionMenu({ onBlock, onReport, onAddCloseFriend, mutualFollow, reportBackendReady, closeFriendsMutualFollowPolicyReady }: Props) {
  const [open, setOpen] = useState(false);
  const reportDisabled = !reportBackendReady || !onReport;
  const closeFriendsDisabled = !mutualFollow || !closeFriendsMutualFollowPolicyReady || !onAddCloseFriend;
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel="Mais ações do perfil" accessibilityState={{ expanded: open }} onPress={() => setOpen(true)} style={styles.trigger}>
        <ChevronDown size={17} color={colors.textPrimary} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <Pressable accessibilityRole="button" accessibilityLabel="Fechar menu" style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
          <View style={styles.menu}>
            <Pressable accessibilityRole="button" style={styles.item} onPress={() => { setOpen(false); onBlock(); }}>
              <UserRoundX size={16} color={colors.danger} /><Text style={styles.danger}>Bloquear</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: reportDisabled }} accessibilityHint={reportDisabled ? 'Denúncias serão habilitadas após a proteção do backend.' : undefined} disabled={reportDisabled} style={[styles.item, reportDisabled && styles.disabled]} onPress={() => { setOpen(false); onReport?.(); }}>
              <Flag size={16} color={reportDisabled ? colors.textMuted : colors.textPrimary} /><Text style={styles.label}>Denunciar</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: closeFriendsDisabled }} accessibilityHint={closeFriendsDisabled ? 'Adicionar exige follow recíproco protegido pelo servidor.' : undefined} disabled={closeFriendsDisabled} style={[styles.item, closeFriendsDisabled && styles.disabled]} onPress={() => { setOpen(false); onAddCloseFriend?.(); }}>
              <UsersRound size={16} color={colors.closeFriends} /><Text style={styles.label}>Adicionar aos Amigos Próximos</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: { minWidth: 38, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: colors.surfaceElevated },
  overlay: { flex: 1, paddingTop: 88, paddingHorizontal: spacing.md, alignItems: 'flex-end', justifyContent: 'flex-start', backgroundColor: 'rgba(0,0,0,0.45)' },
  menu: { width: '100%', maxWidth: 320, paddingVertical: spacing.xs, backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, shadowColor: colors.black, shadowOpacity: 0.35, shadowRadius: 12, elevation: 8 },
  item: { minHeight: 48, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { color: colors.textPrimary, fontSize: typography.fontSize.sm, flexShrink: 1 },
  danger: { color: colors.danger, fontSize: typography.fontSize.sm },
  disabled: { opacity: 0.45 },
});
