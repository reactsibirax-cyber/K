import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import React, { useState } from 'react';
import { Ellipsis, Pencil, Trash2 } from 'lucide-react-native';
import type { Post } from '@/src/types/database';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';
import { postManagementService } from '@/src/services/postManagementService';

interface Props {
  post: Post;
  onUpdated: (postId: string, caption: string | null, location: string | null) => void;
  onDeleted: (postId: string) => void;
}

/** Mount only when post.user_id equals the authenticated profile id. */
export function OwnPostActions({ post, onUpdated, onDeleted }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [caption, setCaption] = useState(post.caption ?? '');
  const [location, setLocation] = useState(post.location ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await postManagementService.updateOwnPost(post.id, {
        caption: caption.trim() || null,
        location: location.trim() || null,
      });
      onUpdated(post.id, caption.trim() || null, location.trim() || null);
      setEditorOpen(false);
    } catch (value) {
      setError(value instanceof Error ? value.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  };

  const executeDelete = async () => {
    setBusy(true);
    setError('');
    try {
      await postManagementService.deleteOwnPost(post.id);
      setConfirmDelete(false);
      onDeleted(post.id);
    } catch (value) {
      setError(value instanceof Error ? value.message : 'Não foi possível excluir.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Abrir opções da publicação"
        accessibilityState={{ expanded: menuOpen }}
        disabled={busy}
        onPress={() => setMenuOpen(true)}
        style={({ pressed }) => [styles.menuButton, pressed && styles.menuButtonPressed]}
        hitSlop={8}
      >
        <Ellipsis size={22} color={colors.textPrimary} />
      </Pressable>
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.menuBackdrop}>
          <Pressable accessibilityRole="button" accessibilityLabel="Fechar opções" style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} />
          <View style={styles.menuCard}>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => { setMenuOpen(false); setCaption(post.caption ?? ''); setLocation(post.location ?? ''); setEditorOpen(true); }}
              style={({ pressed }) => [styles.menuAction, pressed && styles.menuActionPressed]}
            >
              <Pencil size={18} color={colors.textPrimary} />
              <Text style={styles.menuLabel}>Editar publicação</Text>
            </Pressable>
            <View style={styles.menuDivider} />
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => { setMenuOpen(false); setConfirmDelete(true); }}
              style={({ pressed }) => [styles.menuAction, pressed && styles.menuActionPressed]}
            >
              <Trash2 size={18} color={colors.danger} />
              <Text style={[styles.menuLabel, styles.deleteLabel]}>Excluir publicação</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={editorOpen} transparent animationType="slide" onRequestClose={() => setEditorOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.title}>Editar publicação</Text>
            <TextInput accessibilityLabel="Legenda" value={caption} onChangeText={setCaption} placeholder="Legenda" placeholderTextColor={colors.textMuted} multiline style={[styles.input, styles.caption]} />
            <TextInput accessibilityLabel="Localização" value={location} onChangeText={setLocation} placeholder="Localização (opcional)" placeholderTextColor={colors.textMuted} style={styles.input} />
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <View style={styles.footer}>
              <Pressable disabled={busy} onPress={() => setEditorOpen(false)}><Text style={styles.label}>Cancelar</Text></Pressable>
              <Pressable disabled={busy} onPress={save} style={styles.save}><Text style={styles.saveLabel}>{busy ? 'Salvando…' : 'Salvar'}</Text></Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <Modal visible={confirmDelete} transparent animationType="fade" onRequestClose={() => setConfirmDelete(false)}>
        <View style={styles.confirmBackdrop}>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancelar exclusão" style={StyleSheet.absoluteFill} onPress={() => setConfirmDelete(false)} />
          <View style={styles.card}>
            <Text style={styles.title}>Excluir publicação?</Text>
            <Text style={styles.label}>A publicação e as mídias associadas serão removidas.</Text>
            <View style={styles.footer}>
              <Pressable disabled={busy} onPress={() => setConfirmDelete(false)}><Text style={styles.label}>Cancelar</Text></Pressable>
              <Pressable disabled={busy} onPress={executeDelete} style={[styles.save, styles.delete]}><Text style={styles.saveLabel}>{busy ? 'Excluindo…' : 'Excluir'}</Text></Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center' },
  menuButton: { width: 36, height: 36, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  menuButtonPressed: { backgroundColor: colors.surface, opacity: 0.8 },
  menuBackdrop: { flex: 1, justifyContent: 'flex-end', padding: spacing.md, backgroundColor: 'rgba(0,0,0,0.48)' },
  menuCard: { width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, marginBottom: spacing.md },
  menuAction: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.sm },
  menuActionPressed: { opacity: 0.68 },
  menuLabel: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.semibold },
  deleteLabel: { color: colors.danger },
  menuDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borderSubtle, marginHorizontal: spacing.sm },
  label: { color: colors.textSecondary, fontSize: typography.fontSize.sm },
  error: { color: colors.danger, fontSize: typography.fontSize.sm, flexShrink: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: spacing.lg },
  confirmBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: spacing.lg, alignItems: 'center' },
  card: { width: '100%', maxWidth: 420, backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, alignSelf: 'center' },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  input: { color: colors.textPrimary, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.md },
  caption: { minHeight: 110, textAlignVertical: 'top' },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: spacing.lg, marginTop: spacing.sm },
  save: { backgroundColor: colors.accent, borderRadius: radius.full, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  delete: { backgroundColor: colors.danger },
  saveLabel: { color: colors.white, fontWeight: typography.fontWeight.bold },
});
