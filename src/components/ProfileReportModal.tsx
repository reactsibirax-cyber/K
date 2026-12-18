import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { socialService } from '@/src/services/socialService';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

interface Props {
  targetUserId: string;
  visible: boolean;
  onClose: () => void;
}

export function ProfileReportModal({ targetUserId, visible, onClose }: Props) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);


  const handleClose = () => {
    setReason('');
    setResult(null);
    onClose();
  };

  const submit = async () => {
    setResult(null);
    if (!reason.trim()) {
      setResult({ success: false, message: 'Informe o motivo da denúncia.' });
      return;
    }

    setSubmitting(true);
    try {
      await socialService.submitProfileReport(targetUserId, reason);
      setResult({ success: true, message: 'Denúncia enviada para análise.' });
      setReason('');
    } catch (error) {
      setResult({ success: false, message: error instanceof Error ? error.message : 'Não foi possível enviar a denúncia.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fechar formulário de denúncia" style={StyleSheet.absoluteFill} onPress={handleClose} />
        <View style={styles.card}>
          <Text style={styles.title}>Denunciar perfil</Text>
          <Text style={styles.copy}>Descreva o motivo. A denúncia será enviada para análise.</Text>
          <TextInput
            accessibilityLabel="Motivo da denúncia"
            value={reason}
            onChangeText={setReason}
            editable={!submitting && !result?.success}
            maxLength={500}
            multiline
            textAlignVertical="top"
            placeholder="Motivo da denúncia"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />
          {result ? <Text accessibilityRole="alert" style={result.success ? styles.success : styles.error}>{result.message}</Text> : null}
          <View style={styles.footer}>
            <Pressable disabled={submitting} onPress={handleClose} style={styles.cancel}>
              <Text style={styles.copy}>{result?.success ? 'Concluir' : 'Cancelar'}</Text>
            </Pressable>
            {!result?.success ? (
              <Pressable disabled={submitting} onPress={submit} style={[styles.submit, submitting && styles.disabled]}>
                {submitting ? <ActivityIndicator size="small" color={colors.white} /> : <Text style={styles.submitText}>Enviar denúncia</Text>}
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  card: { width: '100%', maxWidth: 440, backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.md },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  copy: { color: colors.textSecondary, fontSize: typography.fontSize.sm },
  input: { minHeight: 120, maxHeight: 220, color: colors.textPrimary, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.md },
  error: { color: colors.danger, fontSize: typography.fontSize.sm },
  success: { color: colors.success, fontSize: typography.fontSize.sm },
  footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  cancel: { minHeight: 42, justifyContent: 'center', paddingHorizontal: spacing.md },
  submit: { minHeight: 42, backgroundColor: colors.accent, borderRadius: radius.full, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  submitText: { color: colors.white, fontWeight: typography.fontWeight.bold },
  disabled: { opacity: 0.5 },
});
