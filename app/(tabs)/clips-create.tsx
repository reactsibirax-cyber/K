import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { ArrowLeft, Clapperboard, Film, Upload } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { MAX_VIDEO_BYTES } from '@/src/services/feedService';
import { shortsService } from '@/src/services/shortsService';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';

function VideoPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (video) => { video.loop = true; video.muted = true; video.play(); });
  return <VideoView player={player} style={styles.preview} contentFit="cover" nativeControls />;
}

export default function CreateClipScreen() {
  const router = useRouter();
  const [uri, setUri] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const chooseVideo = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { setError('Permita o acesso à galeria para escolher um vídeo.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'] });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > MAX_VIDEO_BYTES) { setError('Este vídeo é maior que 500 MB. Escolha um menor.'); return; }
      setUri(asset.uri); setError(null);
    }
  };

  const publish = async () => {
    if (!uri) { setError('Escolha um vídeo antes de publicar.'); return; }
    setSaving(true); setError(null); setProgress(0);
    try {
      const result = await shortsService.createVideo(uri, caption, setProgress);
      router.replace({
        pathname: '/(tabs)/clips',
        params: result.hashtagsIndexed ? {} : { notice: 'hashtags-pending' },
      } as never);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível publicar seu vídeo.');
    } finally { setSaving(false); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.shell}>
        <View style={styles.header}><Pressable onPress={() => router.back()} accessibilityLabel="Voltar"><ArrowLeft size={22} color={colors.textPrimary}/></Pressable><Text style={styles.title}>Novo K Clip</Text><Clapperboard size={21} color={colors.accent}/></View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => void chooseVideo()} style={styles.mediaBox}>
            {uri ? <VideoPreview uri={uri}/> : <View style={styles.pickPlaceholder}><Film size={38} color={colors.accent}/><Text style={styles.pickTitle}>Escolha um vídeo</Text><Text style={styles.pickHint}>Compartilhe um vídeo do seu aparelho</Text><View style={styles.pickAction}><Upload size={16} color={colors.white}/><Text style={styles.pickActionText}>Abrir galeria</Text></View></View>}
          </Pressable>
          {uri ? <Pressable onPress={() => void chooseVideo()} style={styles.change}><Text style={styles.changeText}>Trocar vídeo</Text></Pressable> : null}
          <Text style={styles.fieldLabel}>Legenda e hashtags</Text>
          <TextInput value={caption} onChangeText={setCaption} maxLength={1200} multiline style={styles.caption} placeholder={'Conte sobre seu vídeo e inclua #hashtags\nEx.: #dança #humor'} placeholderTextColor={colors.textMuted}/>
          <Text style={styles.note}>Hashtags ajudam pessoas a encontrar seu K Clip e entram nos assuntos em alta.</Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Pressable onPress={() => void publish()} disabled={saving} style={[styles.publish, saving && { opacity: 0.65 }]}>{saving ? <View style={styles.progressRow}><ActivityIndicator color={colors.white}/>{progress > 0 && progress < 100 ? <Text style={styles.publishText}>Enviando {progress}%</Text> : null}</View> : <Text style={styles.publishText}>Publicar no K Clips</Text>}</Pressable>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  shell: { flex: 1, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.borderSubtle },
  header: { height: layout.headerHeight, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  content: { padding: spacing.lg, gap: spacing.md },
  mediaBox: { width: '100%', aspectRatio: 9 / 14, maxHeight: 580, alignSelf: 'center', overflow: 'hidden', borderRadius: radius.lg, backgroundColor: colors.surface },
  preview: { flex: 1, backgroundColor: colors.black },
  pickPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', borderRadius: radius.lg },
  pickTitle: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.semibold },
  pickHint: { color: colors.textMuted, fontSize: typography.fontSize.sm },
  pickAction: { marginTop: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.full, backgroundColor: colors.accent },
  pickActionText: { color: colors.white, fontWeight: typography.fontWeight.semibold },
  change: { alignSelf: 'center', paddingVertical: spacing.xs },
  changeText: { color: colors.accent, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  fieldLabel: { marginTop: spacing.sm, color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  caption: { minHeight: 100, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, color: colors.textPrimary, textAlignVertical: 'top' },
  note: { color: colors.textMuted, fontSize: typography.fontSize.xs, lineHeight: typography.lineHeight.sm },
  error: { color: colors.danger, textAlign: 'center', fontSize: typography.fontSize.sm },
  publish: { height: 48, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  publishText: { color: colors.white, fontWeight: typography.fontWeight.bold },
});
