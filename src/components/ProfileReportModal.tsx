import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { socialService } from '@/src/services/socialService';
import type { ProfileReportCategory } from '@/src/types/database';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

const REASONS: { value: ProfileReportCategory; label: string; description: string }[] = [
  { value: 'adult_content', label: 'Conteúdo adulto', description: 'Conteúdo sexual ou impróprio para menores' },
  { value: 'pornography', label: 'Pornografia', description: 'Imagens ou vídeos pornográficos' },
  { value: 'minor_safety', label: 'Risco a menores', description: 'Exploração, aliciamento ou exposição de menores' },
  { value: 'bullying_harassment', label: 'Bullying ou assédio', description: 'Perseguição, humilhação ou ameaças repetidas' },
  { value: 'hate_speech_racism', label: 'Racismo ou discurso de ódio', description: 'Ataque a pessoas ou grupos protegidos' },
  { value: 'violence_threats', label: 'Violência ou ameaça', description: 'Ameaça real ou incentivo à violência' },
  { value: 'scam_spam', label: 'Golpe ou spam', description: 'Fraude, link enganoso ou mensagens em massa' },
  { value: 'impersonation', label: 'Falsidade de identidade', description: 'Finge ser outra pessoa ou organização' },
  { value: 'self_harm_risk', label: 'Risco de automutilação', description: 'Pedido de ajuda ou incentivo a se machucar' },
  { value: 'other', label: 'Outro motivo', description: 'Não encontrei o motivo acima' },
];

interface Props {
  targetUserId: string;
  visible: boolean;
  onClose: () => void;
}

export function ProfileReportModal({ targetUserId, visible, onClose }: Props) {
  const [category, setCategory] = useState<ProfileReportCategory | null>(null);
  const [details, setDetails] = useState('');
  const [step, setStep] = useState<1 | 2>(1);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);

  const handleClose = () => {
    if (submitting) return;
    setCategory(null);
    setDetails('');
    setStep(1);
    setResult(null);
    onClose();
  };

  const submit = async () => {
    if (!category) return;
    setSubmitting(true);
    setResult(null);
    try {
      await socialService.submitProfileReport(targetUserId, category, details);
      setResult({ success: true, message: 'Denúncia enviada para análise. Ela fica visível somente à moderação.' });
    } catch (error) {
      setResult({ success: false, message: error instanceof Error ? error.message : 'Não foi possível enviar a denúncia.' });
    } finally {
      setSubmitting(false);
    }
  };

  const selectedReason = REASONS.find((reason) => reason.value === category);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Fechar formulário de denúncia" style={StyleSheet.absoluteFill} onPress={handleClose} />
        <View style={styles.card}>
          {result?.success ? (
            <>
              <Text style={styles.title}>Denúncia enviada</Text>
              <Text accessibilityRole="alert" style={styles.success}>{result.message}</Text>
              <Pressable onPress={handleClose} style={styles.submit}><Text style={styles.submitText}>Concluir</Text></Pressable>
            </>
          ) : (
            <>
              <View style={styles.progressRow}>
                <Text style={styles.stepText}>ETAPA {step} DE 2</Text>
                <View style={styles.progressTrack}><View style={[styles.progressFill, step === 2 && styles.progressComplete]} /></View>
              </View>
              <Text style={styles.title}>{step === 1 ? 'Denunciar perfil' : 'Conte um pouco mais'}</Text>
              <Text style={styles.copy}>
                {step === 1 ? 'Qual é o motivo principal da denúncia?' : 'Uma explicação curta pode ajudar a equipe a analisar o caso.'}
              </Text>

              {step === 1 ? (
                <ScrollView style={styles.reasonList} contentContainerStyle={styles.reasonListContent}>
                  {REASONS.map((reason) => {
                    const selected = category === reason.value;
                    return (
                      <Pressable
                        key={reason.value}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() => setCategory(reason.value)}
                        style={[styles.reasonOption, selected && styles.reasonOptionSelected]}
                      >
                        <View style={[styles.radio, selected && styles.radioSelected]}>{selected ? <View style={styles.radioDot} /> : null}</View>
                        <View style={styles.reasonTextBlock}>
                          <Text style={styles.reasonTitle}>{reason.label}</Text>
                          <Text style={styles.reasonDescription}>{reason.description}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : (
                <>
                  <View style={styles.selectedSummary}>
                    <Text style={styles.summaryLabel}>MOTIVO SELECIONADO</Text>
                    <Text style={styles.summaryTitle}>{selectedReason?.label}</Text>
                  </View>
                  <TextInput
                    accessibilityLabel="Explicação opcional da denúncia"
                    value={details}
                    onChangeText={setDetails}
                    editable={!submitting}
                    maxLength={500}
                    multiline
                    textAlignVertical="top"
                    placeholder="O que aconteceu? (opcional)"
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                  />
                  <Text style={styles.counter}>{details.length}/500</Text>
                  <Text style={styles.privacyNote}>A denúncia e sua explicação ficam visíveis somente à moderação.</Text>
                </>
              )}

              {result && !result.success ? <Text accessibilityRole="alert" style={styles.error}>{result.message}</Text> : null}
              <View style={styles.footer}>
                <Pressable disabled={submitting} onPress={step === 1 ? handleClose : () => { setResult(null); setStep(1); }} style={styles.cancel}>
                  <Text style={styles.copy}>{step === 1 ? 'Cancelar' : 'Voltar'}</Text>
                </Pressable>
                {step === 1 ? (
                  <Pressable disabled={!category} onPress={() => setStep(2)} style={[styles.submit, !category && styles.disabled]}>
                    <Text style={styles.submitText}>Continuar</Text>
                  </Pressable>
                ) : (
                  <Pressable disabled={submitting} onPress={() => void submit()} style={[styles.submit, submitting && styles.disabled]}>
                    {submitting ? <ActivityIndicator size="small" color={colors.white} /> : <Text style={styles.submitText}>Enviar denúncia</Text>}
                  </Pressable>
                )}
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  card: { width: '100%', maxWidth: 440, maxHeight: '88%', backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: spacing.md },
  progressRow: { gap: spacing.xs },
  stepText: { color: colors.accent, fontSize: 10, fontWeight: typography.fontWeight.bold, letterSpacing: 1 },
  progressTrack: { height: 3, borderRadius: radius.full, backgroundColor: colors.border, overflow: 'hidden' },
  progressFill: { width: '50%', height: '100%', borderRadius: radius.full, backgroundColor: colors.accent },
  progressComplete: { width: '100%' },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  copy: { color: colors.textSecondary, fontSize: typography.fontSize.sm },
  reasonList: { flexGrow: 0, maxHeight: 390 },
  reasonListContent: { gap: spacing.xs, paddingVertical: spacing.xs },
  reasonOption: { minHeight: 57, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface },
  reasonOptionSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.textMuted, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: colors.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  reasonTextBlock: { flex: 1, gap: 2 },
  reasonTitle: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  reasonDescription: { color: colors.textMuted, fontSize: typography.fontSize.xs, lineHeight: typography.lineHeight.xs },
  selectedSummary: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.accentSoft, gap: 4 },
  summaryLabel: { color: colors.accent, fontSize: 9, fontWeight: typography.fontWeight.bold, letterSpacing: 0.8 },
  summaryTitle: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  input: { minHeight: 110, maxHeight: 180, color: colors.textPrimary, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.md },
  counter: { color: colors.textMuted, fontSize: typography.fontSize.xs, textAlign: 'right', marginTop: -spacing.sm },
  privacyNote: { color: colors.textMuted, fontSize: typography.fontSize.xs, lineHeight: typography.lineHeight.xs },
  error: { color: colors.danger, fontSize: typography.fontSize.sm },
  success: { color: colors.success, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.md },
  footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  cancel: { minHeight: 42, justifyContent: 'center', paddingHorizontal: spacing.md },
  submit: { minHeight: 42, minWidth: 112, backgroundColor: colors.accent, borderRadius: radius.full, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  submitText: { color: colors.white, fontWeight: typography.fontWeight.bold },
  disabled: { opacity: 0.45 },
});
