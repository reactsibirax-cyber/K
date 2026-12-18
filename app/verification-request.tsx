import { useRouter } from 'expo-router';
import { ArrowLeft, BadgeCheck, FileImage, ImagePlus, ShieldCheck, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { useAuth } from '@/src/context/AuthContext';
import { assertNoError } from '@/src/services/serviceHelpers';
import { feedService } from '@/src/services/feedService';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';

export default function VerificationRequestScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const [message, setMessage] = useState('');
  const [documentImage, setDocumentImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const pickDocument = async () => {
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.9,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (asset.mimeType && !asset.mimeType.startsWith('image/')) {
        setError('Escolha um arquivo de imagem.');
        return;
      }
      if (asset.fileSize && asset.fileSize > 8 * 1024 * 1024) {
        setError('A imagem deve ter no máximo 8 MB.');
        return;
      }
      setDocumentImage(asset);
    } catch {
      setError('Não foi possível abrir a galeria. Confira as permissões do aparelho e tente novamente.');
    }
  };

  useEffect(() => {
    let active = true;
    async function load() {
      if (!isSupabaseConfigured || !profile?.id) { setLoading(false); return; }
      const { data, error: requestError } = await supabase.from('verification_requests')
        .select('status').eq('user_id', profile.id).order('requested_at', { ascending: false }).limit(1).maybeSingle();
      if (active) {
        if (requestError && requestError.code !== 'PGRST116') setError('Não foi possível carregar seu pedido.');
        setStatus(data?.status ?? null);
        setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [profile?.id]);

  const submit = async () => {
    if (message.trim().length < 20) { setError('Conte por que você quer solicitar o selo (mínimo 20 caracteres).'); return; }
    if (!documentImage) { setError('Anexe uma imagem do documento escolhido para a análise manual.'); return; }
    if (!profile?.id) { setError('Entre na sua conta para continuar.'); return; }
    setSaving(true); setError(null);
    let uploadedPath: string | null = null;
    try {
      if (isSupabaseConfigured) {
        const expectedPath = `${profile.id}/identity-document`;
        if (status && status !== 'pending') {
          const { error: oldDocumentError } = await supabase.storage
            .from('verification-documents')
            .remove([expectedPath]);
          assertNoError(oldDocumentError, 'Não foi possível substituir o documento anterior.');
        }
        uploadedPath = await feedService.uploadMedia({
          uri: documentImage.uri,
          bucket: 'verification-documents',
          mediaType: 'image',
          fileName: 'identity-document',
        });
        const { error: rpcError } = await supabase.rpc('submit_verification_request', {
          request_message: message.trim(),
          p_document_path: uploadedPath,
        });
        assertNoError(rpcError, 'Não foi possível enviar a solicitação.');
      } else {
        throw new Error('A solicitação de verificação precisa do Supabase conectado.');
      }
      setStatus('pending');
      setDocumentImage(null);
    } catch (cause) {
      if (uploadedPath) {
        await supabase.storage.from('verification-documents').remove([uploadedPath]);
      }
      setError(cause instanceof Error ? cause.message : 'Não foi possível enviar a solicitação.');
    } finally { setSaving(false); }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.shell}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} accessibilityLabel="Voltar"><ArrowLeft size={22} color={colors.textPrimary} /></Pressable>
          <Text style={styles.title}>Solicitar verificação</Text><View style={{ width: 22 }} />
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.icon}><BadgeCheck size={32} color={colors.accent} /></View>
          <Text style={styles.heading}>Peça seu selo no K</Text>
          <Text style={styles.description}>Envie uma explicação e uma imagem de documento com foto. Uma pessoa da equipe confere o pedido manualmente; não usamos leitura automática nem reconhecimento facial.</Text>
          {loading ? <ActivityIndicator color={colors.accent} /> : status === 'pending' ? (
            <View style={styles.statusBox}><Text style={styles.statusTitle}>Pedido em análise</Text><Text style={styles.description}>Você já tem uma solicitação pendente.</Text></View>
          ) : profile?.is_verified ? (
            <View style={styles.statusBox}><Text style={styles.statusTitle}>Seu perfil já está verificado.</Text></View>
          ) : (
            <>
              <View style={styles.privacyNotice}>
                <ShieldCheck size={17} color={colors.accent} />
                <Text style={styles.privacyText}>O arquivo fica em armazenamento privado e só pode ser visto por você e pela administração. Ele é removido após a análise ou quando o pedido vencer, em até 30 dias.</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => void pickDocument()} style={styles.documentPicker}>
                {documentImage ? (
                  <>
                    <Image source={{ uri: documentImage.uri }} style={styles.documentPreview} contentFit="cover" />
                    <View style={styles.documentCopy}><FileImage size={18} color={colors.accent} /><Text style={styles.documentTitle}>Imagem anexada</Text><Text style={styles.documentSubtitle}>{documentImage.fileName ?? 'Documento com foto'}</Text></View>
                    <Pressable accessibilityRole="button" accessibilityLabel="Remover imagem" onPress={(event) => { event.stopPropagation(); setDocumentImage(null); }} style={styles.removeDocument}><X size={17} color={colors.textSecondary} /></Pressable>
                  </>
                ) : (
                  <><ImagePlus size={22} color={colors.accent} /><View style={styles.documentCopy}><Text style={styles.documentTitle}>Anexar documento</Text><Text style={styles.documentSubtitle}>RG, CNH ou outro documento com foto · até 8 MB</Text></View></>
                )}
              </Pressable>
              <TextInput value={message} onChangeText={setMessage} maxLength={1000} multiline style={styles.input} placeholder="Explique quem você é e por que o perfil deve ser verificado..." placeholderTextColor={colors.textMuted} />
              <Text style={styles.counter}>{message.length}/1000</Text>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Pressable disabled={saving} onPress={() => void submit()} style={[styles.submit, saving && { opacity: 0.6 }]}><Text style={styles.submitText}>{saving ? 'Enviando...' : 'Enviar solicitação'}</Text></Pressable>
            </>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  shell: { flex: 1, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.borderSubtle },
  header: { minHeight: layout.headerHeight, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  content: { padding: spacing.xl, gap: spacing.md },
  icon: { width: 64, height: 64, alignSelf: 'center', borderRadius: 32, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xl },
  heading: { color: colors.textPrimary, fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.bold, textAlign: 'center' },
  description: { color: colors.textSecondary, fontSize: typography.fontSize.sm, lineHeight: typography.lineHeight.md, textAlign: 'center' },
  input: { minHeight: 150, marginTop: spacing.lg, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, color: colors.textPrimary, textAlignVertical: 'top' },
  privacyNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, backgroundColor: colors.accentSoft, borderRadius: radius.md, marginTop: spacing.md },
  privacyText: { flex: 1, color: colors.textSecondary, fontSize: typography.fontSize.xs, lineHeight: typography.lineHeight.sm },
  documentPicker: { minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', backgroundColor: colors.surface, marginTop: spacing.md },
  documentPreview: { width: 58, height: 58, borderRadius: radius.sm, backgroundColor: colors.surfaceElevated },
  documentCopy: { flex: 1, gap: 4 },
  documentTitle: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  documentSubtitle: { color: colors.textMuted, fontSize: typography.fontSize.xs },
  removeDocument: { width: 34, height: 34, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceElevated },
  counter: { color: colors.textMuted, fontSize: typography.fontSize.xs, textAlign: 'right' },
  error: { color: colors.danger, textAlign: 'center', fontSize: typography.fontSize.sm },
  submit: { minHeight: 48, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  submitText: { color: colors.white, fontWeight: typography.fontWeight.bold },
  statusBox: { marginTop: spacing.xl, padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surface, gap: spacing.sm },
  statusTitle: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold, textAlign: 'center' },
});
