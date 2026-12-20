import { BadgeCheck, ChevronDown, Flag, MoreHorizontal, UserMinus, UserRoundX, UsersRound } from 'lucide-react-native';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

interface Props {
  onBlock: () => void;
  onReport?: () => void;
  onAddCloseFriend?: () => void;
  onUnfollow?: () => void;
  onRequestVerification?: () => void;
  isOwnProfile?: boolean;
  isVerified?: boolean;
  following?: boolean;
  mutualFollow: boolean;
  reportBackendReady: boolean;
  closeFriendsMutualFollowPolicyReady: boolean;
  /** 'chevron' (celular) ou 'dots' (três pontinhos, desktop). */
  variant?: 'chevron' | 'dots';
}

/** Actions for a profile; Close Friends is only offered after a mutual follow. */
export function ProfileActionMenu({
  onBlock,
  onReport,
  onAddCloseFriend,
  onUnfollow,
  onRequestVerification,
  isOwnProfile = false,
  isVerified = false,
  following = false,
  mutualFollow,
  reportBackendReady,
  closeFriendsMutualFollowPolicyReady,
  variant = 'chevron',
}: Props) {
  const [open, setOpen] = useState(false);
  const reportDisabled = !reportBackendReady || !onReport;
  // Melhores Amigos: qualquer pessoa pode ser adicionada manualmente, sem seguir de volta.
  const canAddCloseFriend = !isOwnProfile && closeFriendsMutualFollowPolicyReady && Boolean(onAddCloseFriend);
  const requestVerification = isOwnProfile && !isVerified && Boolean(onRequestVerification);

  const runAction = (action?: () => void) => {
    setOpen(false);
    action?.();
  };

  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel="Mais ações do perfil" accessibilityState={{ expanded: open }} onPress={() => setOpen(true)} style={variant === 'dots' ? styles.triggerDots : styles.trigger}>
        {variant === 'dots' ? <MoreHorizontal size={22} color={colors.textPrimary} /> : <ChevronDown size={17} color={colors.textPrimary} />}
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <Pressable accessibilityRole="button" accessibilityLabel="Fechar menu" style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
          <View style={styles.menu}>
            {requestVerification ? (
              <Pressable accessibilityRole="button" style={styles.item} onPress={() => runAction(onRequestVerification)}>
                <BadgeCheck size={16} color={colors.accent} /><Text style={styles.label}>Solicitar selo de verificado</Text>
              </Pressable>
            ) : null}
            {!isOwnProfile && following && onUnfollow ? (
              <Pressable accessibilityRole="button" style={styles.item} onPress={() => runAction(onUnfollow)}>
                <UserMinus size={16} color={colors.textPrimary} /><Text style={styles.label}>Deixar de seguir</Text>
              </Pressable>
            ) : null}
            {canAddCloseFriend ? (
              <Pressable accessibilityRole="button" style={styles.item} onPress={() => runAction(onAddCloseFriend)}>
                <UsersRound size={16} color={colors.accent} /><Text style={styles.label}>Adicionar aos Amigos Próximos</Text>
              </Pressable>
            ) : null}
            {!isOwnProfile ? (
              <>
                <Pressable accessibilityRole="button" style={styles.item} onPress={() => runAction(onBlock)}>
                  <UserRoundX size={16} color={colors.danger} /><Text style={styles.danger}>Bloquear</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityState={{ disabled: reportDisabled }} accessibilityHint={reportDisabled ? 'Denúncias estão indisponíveis no momento.' : undefined} disabled={reportDisabled} style={[styles.item, reportDisabled && styles.disabled]} onPress={() => runAction(onReport)}>
                  <Flag size={16} color={reportDisabled ? colors.textMuted : colors.textPrimary} /><Text style={styles.label}>Denunciar</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: { minWidth: 38, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: colors.surfaceElevated },
  triggerDots: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  overlay: { flex: 1, paddingTop: 88, paddingHorizontal: spacing.md, alignItems: 'flex-end', justifyContent: 'flex-start', backgroundColor: 'rgba(0,0,0,0.45)' },
  menu: { width: '100%', maxWidth: 320, paddingVertical: spacing.xs, backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, shadowColor: colors.black, shadowOpacity: 0.35, shadowRadius: 12, elevation: 8 },
  item: { minHeight: 48, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { color: colors.textPrimary, fontSize: typography.fontSize.sm, flexShrink: 1 },
  danger: { color: colors.danger, fontSize: typography.fontSize.sm },
  disabled: { opacity: 0.45 },
});
