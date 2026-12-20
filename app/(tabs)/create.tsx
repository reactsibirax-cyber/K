import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Camera, Film, ImagePlus, MapPin, Trash2, UploadCloud } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedService, type CreatePostMediaInput } from '@/src/services/feedService';
import { shortsService } from '@/src/services/shortsService';
import { socialFormatsService, type SocialFormat } from '@/src/services/socialFormatsService';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';
import type { MediaType } from '@/src/types/database';

interface PickedMedia {
  id: string;
  uri: string;
  mediaType: MediaType;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
}

function SelectedVideoPreview({ uri, style }: { uri: string; style: object }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.muted = true;
    instance.loop = true;
  });

  return <VideoView player={player} style={style} contentFit="cover" nativeControls={false} />;
}

export default function CreatePostScreen() {
  const router = useRouter();
  const { quotePostId } = useLocalSearchParams<{ quotePostId?: string }>();
  const [format, setFormat] = useState<SocialFormat | 'media'>(quotePostId ? 'quote' : 'media');
  const [threadParts, setThreadParts] = useState(['', '']);
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [selectedMedia, setSelectedMedia] = useState<PickedMedia[]>([]);
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const handlePickMedia = async () => {
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        allowsMultipleSelection: true,
        quality: 0.85,
      });

      if (result.canceled || !result.assets.length) return;

      const mapped: PickedMedia[] = result.assets.map((asset, idx) => ({
        id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        uri: asset.uri,
        mediaType: asset.type === 'video' ? 'video' : 'image',
        width: asset.width ?? null,
        height: asset.height ?? null,
        durationSeconds: asset.duration ? Math.round(asset.duration / 1000) : null,
      }));

      setSelectedMedia((prev) => [...prev, ...mapped]);
    } catch {
      setError('Não foi possível abrir a galeria. Tente novamente ou confira as permissões do aparelho.');
    }
  };

  const handleCaptureMedia = async () => {
    setError(null);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setError('Permita o acesso à câmera ou escolha uma mídia da galeria.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        quality: 0.9,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setSelectedMedia((prev) => [...prev, {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        uri: asset.uri,
        mediaType: asset.type === 'video' ? 'video' : 'image',
        width: asset.width ?? null,
        height: asset.height ?? null,
        durationSeconds: asset.duration ? Math.round(asset.duration / 1000) : null,
      }]);
    } catch {
      setError('Não foi possível abrir a câmera. Você ainda pode escolher uma mídia da galeria.');
    }
  };

  const handleRemoveMedia = (id: string) => {
    setSelectedMedia((prev) => prev.filter((item) => item.id !== id));
  };

  const canPublish = format === 'media' ? selectedMedia.length > 0 : format === 'thread' ? threadParts.filter((part) => part.trim()).length >= 2 : format === 'poll' ? Boolean(caption.trim()) && pollOptions.filter((option) => option.trim()).length >= 2 : format === 'quote' ? Boolean(quotePostId && caption.trim()) : Boolean(caption.trim());
  const handlePublish = async () => {
    if (format !== 'media') {
      setSubmitting(true); setError(null);
      try {
        if (format === 'text') await socialFormatsService.createText(caption);
        else if (format === 'thread') await socialFormatsService.createThread(threadParts);
        else if (format === 'poll') await socialFormatsService.createPoll(caption, pollOptions);
        else if (format === 'quote' && quotePostId) await socialFormatsService.createQuote(quotePostId, caption);
        else throw new Error('Abra Citar em uma publicação para selecionar o conteúdo.');
        router.replace('/(tabs)');
      } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível publicar.'); }
      finally { setSubmitting(false); }
      return;
    }

    if (selectedMedia.length === 0) {
      setError('Selecione pelo menos uma foto ou vídeo para publicar.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setUploadProgress(0);
    try {
      // Todo vídeo vira K Clips (aba de vídeos, em loop, como um Reels). Se a publicação
      // também tiver fotos, as fotos seguem como publicação normal no feed.
      let mediaToPost = selectedMedia;
      const videoItems = selectedMedia.filter((item) => item.mediaType === 'video');
      if (videoItems.length > 0) {
        for (const video of videoItems) {
          await shortsService.createVideo(video.uri, caption, setUploadProgress);
        }
        const photoItems = selectedMedia.filter((item) => item.mediaType !== 'video');
        if (photoItems.length === 0) {
          setSelectedMedia([]);
          setCaption('');
          setLocation('');
          router.replace('/(tabs)/clips');
          return;
        }
        mediaToPost = photoItems;
      }

      const uploadedMedia: CreatePostMediaInput[] = [];

      for (let i = 0; i < mediaToPost.length; i += 1) {
        const item = mediaToPost[i];
        const publicUrl = await feedService.uploadMedia({
          uri: item.uri,
          bucket: 'media',
          mediaType: item.mediaType,
        });

        uploadedMedia.push({
          media_url: publicUrl,
          media_type: item.mediaType,
          width: item.width,
          height: item.height,
          duration_seconds: item.durationSeconds,
          order_index: i,
        });
      }

      await feedService.createPost({
        caption: caption.trim() || null,
        location: location.trim() || null,

        media: uploadedMedia,
      });

      setSelectedMedia([]);
      setCaption('');
      setLocation('');

      router.replace('/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível publicar.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <View style={styles.centeredShell}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Nova Publicação</Text>
            <Pressable
              onPress={handlePublish}
              disabled={submitting || !canPublish}
              style={({ pressed }) => [
                styles.publishBtn,
                (submitting || !canPublish) && styles.publishBtnDisabled,
                pressed && { opacity: 0.85 },
              ]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text style={styles.publishBtnText}>Publicar</Text>
              )}
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.formatChooser}>
              {([['media', 'Foto/vídeo'], ['text', 'Texto'], ['thread', 'Thread'], ['quote', 'Citação'], ['poll', 'Enquete']] as const).map(([value, label]) => (
                <Pressable key={value} onPress={() => setFormat(value)} style={[styles.formatChip, format === value && styles.formatChipActive]}>
                  <Text style={[styles.formatChipText, format === value && styles.formatChipTextActive]}>{label}</Text>
                </Pressable>
              ))}
            </ScrollView>
            {format === 'media' ? <>
            {/* Seletor / Pré-visualização de Mídias */}
            {selectedMedia.length === 0 ? (
              <View style={styles.emptyPicker}>
                <View style={styles.pickerIconCircle}>
                  <ImagePlus size={30} color={colors.accent} />
                </View>
                <Text style={styles.pickerTitle}>Compartilhe uma foto ou vídeo</Text>
                <Text style={styles.pickerSubtitle}>
                  Escolha uma ou mais fotos e vídeos para compartilhar.
                </Text>
                <View style={styles.mediaActions}>
                  <Pressable onPress={() => void handleCaptureMedia()} style={styles.mediaActionButton}><Camera size={17} color={colors.white} /><Text style={styles.mediaActionText}>Câmera</Text></Pressable>
                  <Pressable onPress={() => void handlePickMedia()} style={[styles.mediaActionButton, styles.mediaActionSecondary]}><ImagePlus size={17} color={colors.textPrimary} /><Text style={styles.mediaActionText}>Galeria</Text></Pressable>
                </View>
              </View>
            ) : (
              <View style={styles.mediaSection}>
                <View style={styles.mediaSectionHeader}>
                  <Text style={styles.sectionLabel}>
                    Mídias selecionadas ({selectedMedia.length})
                  </Text>
                  <View style={styles.addMediaActions}>
                    <Pressable onPress={() => void handleCaptureMedia()} hitSlop={8}><Text style={styles.addMoreText}>Câmera</Text></Pressable>
                    <Pressable onPress={() => void handlePickMedia()} hitSlop={8}><Text style={styles.addMoreText}>+ Galeria</Text></Pressable>
                  </View>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.previewList}
                >
                  {selectedMedia.map((item, idx) => (
                    <View key={item.id} style={styles.previewCard}>
                      {item.mediaType === 'video' ? (
                        <SelectedVideoPreview uri={item.uri} style={styles.previewImage} />
                      ) : (
                        <Image
                          source={{ uri: item.uri }}
                          style={styles.previewImage}
                          contentFit="cover"
                        />
                      )}
                      <View style={styles.orderPill}>
                        <Text style={styles.orderPillText}>{idx + 1}</Text>
                      </View>
                      {item.mediaType === 'video' ? (
                        <View style={styles.videoPill}>
                          <Film size={12} color={colors.white} />
                          <Text style={styles.videoPillText}>Vídeo</Text>
                        </View>
                      ) : null}
                      <Pressable
                        onPress={() => handleRemoveMedia(item.id)}
                        style={styles.removeBtn}
                        hitSlop={6}
                      >
                        <Trash2 size={14} color={colors.white} />
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Legenda */}
            <View style={styles.fieldGroup}>
              <Text style={styles.sectionLabel}>Legenda</Text>
              <TextInput
                value={caption}
                onChangeText={setCaption}
                placeholder="Escreva uma legenda para sua publicação..."
                placeholderTextColor={colors.textMuted}
                multiline
                maxLength={2200}
                style={styles.captionInput}
              />
            </View>

            {/* Localização */}
            <View style={styles.fieldGroup}>
              <Text style={styles.sectionLabel}>Localização (opcional)</Text>
              <View style={styles.locationWrap}>
                <MapPin size={18} color={colors.textMuted} />
                <TextInput
                  value={location}
                  onChangeText={setLocation}
                  placeholder="Ex: São Paulo, SP"
                  placeholderTextColor={colors.textMuted}
                  style={styles.locationInput}
                />
              </View>
            </View>

            <Text style={styles.storyAudienceNote}>Amigos Próximos é uma opção exclusiva dos Stories.</Text>

            {/* Botão secundário no rodapé para facilitar publicação */}
            <Pressable
              onPress={handlePublish}
              disabled={submitting || !canPublish}
              style={({ pressed }) => [
                styles.bigPublishBtn,
                (submitting || !canPublish) && styles.publishBtnDisabled,
                pressed && { opacity: 0.88 },
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <>
                  <UploadCloud size={18} color={colors.white} />
                  <Text style={styles.bigPublishText}>Publicar no K</Text>
                </>
              )}
            </Pressable>
              </> : <View style={styles.formatForm}>
                {format === 'quote' && !quotePostId ? <Text style={styles.errorText}>Abra Citar em uma publicação para escolher o conteúdo.</Text> : null}
                {format === 'thread' ? threadParts.map((part,index) => <TextInput key={'thread-'+index} value={part} onChangeText={(text) => setThreadParts((prev) => prev.map((item,i) => i===index?text:item))} placeholder={'Parte '+(index+1)+' da thread'} placeholderTextColor={colors.textMuted} multiline maxLength={2200} style={styles.captionInput} />) : <TextInput value={caption} onChangeText={setCaption} placeholder={format==='poll'?'Pergunta da enquete':format==='quote'?'Comentário da citação':'Escreva uma publicação de texto'} placeholderTextColor={colors.textMuted} multiline maxLength={2200} style={styles.captionInput} />}
                {format === 'thread' && threadParts.length<10 ? <Pressable onPress={() => setThreadParts((prev)=>[...prev,''])}><Text style={styles.addMoreText}>+ Adicionar parte</Text></Pressable> : null}
                {format === 'poll' ? pollOptions.map((option,index)=><TextInput key={'option-'+index} value={option} onChangeText={(text)=>setPollOptions((prev)=>prev.map((item,i)=>i===index?text:item))} placeholder={'Opção '+(index+1)} placeholderTextColor={colors.textMuted} maxLength={80} style={styles.locationInput}/>) : null}
                {format === 'poll' && pollOptions.length<4 ? <Pressable onPress={()=>setPollOptions((prev)=>[...prev,''])}><Text style={styles.addMoreText}>+ Adicionar opção</Text></Pressable> : null}
                <Pressable onPress={handlePublish} disabled={submitting || !canPublish} style={[styles.bigPublishBtn,(submitting || !canPublish)&&styles.publishBtnDisabled]}><Text style={styles.bigPublishText}>{submitting?(uploadProgress>0&&uploadProgress<100?`Enviando ${uploadProgress}%`:'Publicando…'):'Publicar no K'}</Text></Pressable>
              </View>}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  centeredShell: {
    flex: 1,
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.borderSubtle,
  },
  header: {
    height: layout.headerHeight,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    backgroundColor: colors.surface,
  },
  headerTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
  },
  publishBtn: {
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.full,
    minWidth: 88,
    alignItems: 'center',
  },
  publishBtnDisabled: {
    opacity: 0.45,
  },
  publishBtnText: {
    color: colors.white,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  formatChooser: { gap: spacing.xs, paddingBottom: spacing.sm },
  formatChip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.full, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  formatChipActive: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  formatChipText: { color: colors.textSecondary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  formatChipTextActive: { color: colors.accent },
  formatForm: { gap: spacing.md },
  formatField: { gap: spacing.xs },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.xl,
  },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    color: colors.danger,
    fontSize: typography.fontSize.sm,
  },
  emptyPicker: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border,
    borderRadius: radius.xl,
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  pickerIconCircle: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  pickerTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
  },
  pickerSubtitle: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    textAlign: 'center',
    lineHeight: typography.lineHeight.sm,
  },
  mediaActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  mediaActionButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.lg, borderRadius: radius.full, backgroundColor: colors.accent },
  mediaActionSecondary: { backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border },
  mediaActionText: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  mediaSection: {
    gap: spacing.sm,
  },
  mediaSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addMediaActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  sectionLabel: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  addMoreText: {
    color: colors.accent,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  previewList: {
    gap: spacing.md,
  },
  previewCard: {
    width: 170,
    height: 210,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  orderPill: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    width: 24,
    height: 24,
    borderRadius: radius.full,
    backgroundColor: 'rgba(9, 9, 11, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderPillText: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  videoPill: {
    position: 'absolute',
    bottom: spacing.sm,
    left: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(9, 9, 11, 0.78)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  videoPillText: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semibold,
  },
  removeBtn: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: 'rgba(239, 68, 68, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldGroup: {
    gap: spacing.sm,
  },
  captionInput: {
    minHeight: 110,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    textAlignVertical: 'top',
  },
  locationWrap: {
    height: 46,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  locationInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
  },
  storyAudienceNote: {
    color: colors.textMuted,
    fontSize: typography.fontSize.xs,
  },
  bigPublishBtn: {
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  bigPublishText: {
    color: colors.white,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.bold,
  },
});


