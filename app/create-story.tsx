import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import {
  Camera,
  Grid3X3,
  FlipHorizontal,
  Image as ImageIcon,
  Send,
  Radio,
  Star,
  Users,
  Video,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { feedService } from '@/src/services/feedService';
import { socialService } from '@/src/services/socialService';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';
import { getStoryFilterTint } from '@/src/utils/storyOverlays';
import { StoryWebCamera, type StoryCaptureMode, type StoryWebCameraHandle } from '@/src/components/StoryWebCamera';
import type { MediaType, StoryAudience, StoryOverlay, StoryVisualFilter } from '@/src/types/database';

const STORY_FILTERS: { value: StoryVisualFilter; label: string }[] = [
  { value: 'none', label: 'Original' },
  { value: 'warm', label: 'Quente' },
  { value: 'cool', label: 'Frio' },
  { value: 'violet', label: 'Violeta' },
  { value: 'rose', label: 'Rosa' },
  { value: 'sunset', label: 'Pôr do sol' },
  { value: 'mint', label: 'Menta' },
  { value: 'night', label: 'Noite' },
];

function SelectedVideoPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = true;
    instance.muted = true;
    instance.play();
  });

  return (
    <VideoView
      player={player}
      style={styles.previewMedia}
      contentFit="cover"
      nativeControls={false}
    />
  );
}

export default function CreateStoryScreen() {
  const router = useRouter();
  const cameraRef = useRef<CameraView>(null);
  const webCameraRef = useRef<StoryWebCameraHandle>(null);
  const autoCameraStartedRef = useRef(false);
  const recordingHoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdRecordingStartedRef = useRef(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraMode, setCameraMode] = useState<StoryCaptureMode>('photo');
  const [cameraFacing, setCameraFacing] = useState<'front' | 'back'>('back');
  const [showGrid, setShowGrid] = useState(false);
  const [storyOverlays, setStoryOverlays] = useState<StoryOverlay[]>([]);
  const [mentionUsername, setMentionUsername] = useState('');
  const [visualFilter, setVisualFilter] = useState<StoryVisualFilter>('none');
  const [recording, setRecording] = useState(false);

  const [mediaUri, setMediaUri] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<MediaType>('image');
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState<StoryAudience>('public');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const draftOverlays: StoryOverlay[] = [
    ...storyOverlays,
    ...(mentionUsername.trim()
      ? [{ id: 'draft-mention', kind: 'mention' as const, text: `@${mentionUsername.trim().replace(/^@/, '')}`, x: 0.5, y: 0.68, target_user_id: null }]
      : []),
  ];

  const handleAddSticker = useCallback((sticker: string) => {
    setStoryOverlays((current) => {
      if (current.length >= 12) return current;
      const count = current.filter((overlay) => overlay.kind === 'sticker').length;
      return [...current, {
        id: `sticker-${Date.now()}-${count}`,
        kind: 'sticker',
        text: sticker,
        x: 0.18 + (count % 3) * 0.32,
        y: 0.4 + Math.floor(count / 3) * 0.1,
      }];
    });
  }, []);

  const handleClose = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }, [router]);

  const handlePickMedia = useCallback(async () => {
    setErrorMessage(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setErrorMessage('Permissão de acesso à galeria é necessária.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsEditing: true,
      quality: 0.9,
      videoMaxDuration: 30,
    });

    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    setMediaUri(asset.uri);
    setMediaType(asset.type === 'video' ? 'video' : 'image');
  }, []);

  const openCamera = useCallback(async () => {
    if (Platform.OS === 'web') {
      setErrorMessage(null);
      setCameraReady(false);
      setCameraOpen(true);
      return;
    }
    let permission = cameraPermission;
    if (!permission?.granted) permission = await requestCameraPermission();
    if (!permission.granted) {
      setErrorMessage('A câmera não foi autorizada. Você ainda pode escolher uma foto ou vídeo da galeria.');
      return;
    }
    setErrorMessage(null); setCameraReady(false); setCameraOpen(true);
  }, [cameraPermission, requestCameraPermission]);

  // O fluxo começa pela câmera em celular e navegador; o navegador solicita a permissão necessária.
  useEffect(() => {
    if (!autoCameraStartedRef.current) {
      autoCameraStartedRef.current = true;
      void openCamera();
    }
  }, [openCamera]);

  const handleWebCameraReady = useCallback(() => setCameraReady(true), []);
  const handleWebCameraError = useCallback((message: string) => {
    setErrorMessage(message);
    setCameraOpen(false);
  }, []);
  const handleWebCameraCapture = useCallback((media: { uri: string; type: 'image' | 'video' }) => {
    setMediaUri(media.uri);
    setMediaType(media.type);
    setCameraOpen(false);
  }, []);
  const handleWebRecordingChange = useCallback((active: boolean) => setRecording(active), []);

  const capturePhoto = useCallback(async () => {
    if (!cameraReady) return;
    if (Platform.OS === 'web') {
      webCameraRef.current?.takePhoto();
      return;
    }
    const camera = cameraRef.current;
    if (!camera) return;
    try {
      const photo = await camera.takePictureAsync({ quality: 0.9 });
      if (photo?.uri) {
        setMediaUri(photo.uri);
        setMediaType('image');
        setCameraOpen(false);
      }
    } catch {
      setErrorMessage('Não foi possível capturar a foto. Tente novamente.');
    }
  }, [cameraReady]);

  const startCameraRecording = useCallback((mode: Exclude<StoryCaptureMode, 'photo'>) => {
    if (!cameraReady || recording) return;
    if (Platform.OS === 'web') {
      webCameraRef.current?.startRecording(mode);
      return;
    }
    const camera = cameraRef.current;
    if (!camera) return;
    setRecording(true);
    void camera.recordAsync({ maxDuration: mode === 'boomerang' ? 1.3 : 30 })
      .then((clip) => {
        if (clip?.uri) {
          setMediaUri(clip.uri);
          setMediaType('video');
          setCameraOpen(false);
        }
      })
      .catch(() => setErrorMessage('Não foi possível gravar o vídeo. Tente novamente.'))
      .finally(() => setRecording(false));
  }, [cameraReady, recording]);

  const stopCameraRecording = useCallback(() => {
    if (Platform.OS === 'web') {
      webCameraRef.current?.stopRecording();
      return;
    }
    cameraRef.current?.stopRecording();
  }, []);

  const handleShutterPressIn = useCallback(() => {
    holdRecordingStartedRef.current = false;
    if (cameraMode === 'photo') return;
    if (recordingHoldTimerRef.current) clearTimeout(recordingHoldTimerRef.current);
    recordingHoldTimerRef.current = setTimeout(() => {
      holdRecordingStartedRef.current = true;
      startCameraRecording(cameraMode);
    }, 180);
  }, [cameraMode, startCameraRecording]);

  const handleShutterPressOut = useCallback(() => {
    if (recordingHoldTimerRef.current) clearTimeout(recordingHoldTimerRef.current);
    recordingHoldTimerRef.current = null;
    if (holdRecordingStartedRef.current) stopCameraRecording();
    holdRecordingStartedRef.current = false;
  }, [stopCameraRecording]);

  const handlePublish = useCallback(async () => {
    if (!mediaUri) {
      setErrorMessage('Selecione uma foto ou vídeo antes de publicar.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const isCloseFriendsStory = audience === 'close_friends';
      const persistedOverlays = [...storyOverlays];
      const normalizedMention = mentionUsername.trim().replace(/^@/, '').toLowerCase();
      if (normalizedMention) {
        if (!/^[a-z0-9_.]{2,30}$/.test(normalizedMention)) {
          throw new Error('Digite um @username válido para mencionar.');
        }
        const mentionedProfile = await socialService.getProfileByUsername(normalizedMention);
        if (!mentionedProfile) throw new Error('Não encontramos esse @username.');
        persistedOverlays.push({
          id: `mention-${mentionedProfile.id}`,
          kind: 'mention',
          text: `@${mentionedProfile.username}`,
          target_user_id: mentionedProfile.id,
          x: 0.5,
          y: 0.68,
        });
      }

      const uploadedMedia = await feedService.uploadMedia({
        uri: mediaUri,
        bucket: isCloseFriendsStory ? 'stories-private' : 'stories',
        mediaType,
      });

      await socialService.createStory({
        mediaUrl: isCloseFriendsStory ? undefined : uploadedMedia,
        mediaPath: isCloseFriendsStory ? uploadedMedia : undefined,
        mediaType,
        caption: caption.trim() || null,
        audience,
        overlays: persistedOverlays,
        visualFilter,
      });

      handleClose();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível publicar seu story.';
      setErrorMessage(message);
    } finally {
      setSubmitting(false);
    }
  }, [audience, caption, handleClose, mediaType, mediaUri, mentionUsername, storyOverlays, visualFilter]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={styles.header}>
          <Pressable
            onPress={handleClose}
            style={styles.iconButton}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Fechar criação de story"
          >
            <X size={22} color={colors.textPrimary} />
          </Pressable>

          <Text style={styles.headerTitle}>Novo Story</Text>

          <Pressable
            onPress={() => router.push('/close-friends')}
            style={styles.cfShortcut}
          >
            <Star size={14} color={colors.closeFriends} fill={colors.closeFriends} />
            <Text style={styles.cfShortcutText}>Lista</Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Preview / Picker */}
          <Pressable
            onPress={handlePickMedia}
            style={({ pressed }) => [
              styles.mediaCard,
              pressed && styles.pressed,
            ]}
          >
            {mediaUri ? (
              <View style={styles.previewWrapper}>
                {mediaType === 'video' ? (
                  <SelectedVideoPreview key={mediaUri} uri={mediaUri} />
                ) : (
                  <Image
                    source={{ uri: mediaUri }}
                    style={styles.previewMedia}
                    contentFit="cover"
                  />
                )}
                {getStoryFilterTint(visualFilter) ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: getStoryFilterTint(visualFilter) ?? 'transparent' }]} /> : null}
                <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                  {draftOverlays.map((overlay) => (
                    <View key={overlay.id} style={[styles.storyTextOverlay, { left: `${overlay.x * 100}%`, top: `${overlay.y * 100}%` }]}>
                      <Text style={styles.storyTextOverlayText}>{overlay.kind === 'spotify_link' ? '♫  Spotify' : overlay.text}</Text>
                    </View>
                  ))}
                </View>
                <View style={styles.changeMediaPill}>
                  {mediaType === 'video' ? (
                    <Video size={14} color={colors.white} />
                  ) : (
                    <ImageIcon size={14} color={colors.white} />
                  )}
                  <Text style={styles.changeMediaText}>Trocar mídia</Text>
                </View>
              </View>
            ) : (
              <View style={styles.pickerPlaceholder}>
                <View style={styles.cameraActions}>
                  <Pressable onPress={openCamera} style={styles.cameraAction}><Camera size={23} color={colors.textPrimary} /><Text style={styles.cameraActionText}>Câmera</Text></Pressable>
                  <Pressable onPress={handlePickMedia} style={styles.cameraAction}><ImageIcon size={23} color={colors.textPrimary} /><Text style={styles.cameraActionText}>Galeria</Text></Pressable>
                </View>
                <Text style={styles.pickerSubtitle}>Capture agora ou escolha uma foto ou vídeo</Text>
              </View>
            )}
          </Pressable>

          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Stickers</Text>
            <View style={styles.stickerRow}>
              {['💜', '✨', '🌸', '🔥', '🌙'].map((sticker) => (
                <Pressable
                  key={sticker}
                  onPress={() => handleAddSticker(sticker)}
                  style={styles.stickerButton}
                  accessibilityLabel={`Adicionar figurinha ${sticker}`}
                >
                  <Text style={styles.stickerText}>{sticker}</Text>
                </Pressable>
              ))}
              {storyOverlays.length > 0 ? <Pressable onPress={() => setStoryOverlays([])} style={styles.clearStickersButton}><Text style={styles.clearStickersText}>Limpar</Text></Pressable> : null}
            </View>
            <Text style={styles.overlayHint}>Os stickers são salvos como camadas e aparecem no visualizador.</Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Menção</Text>
            <TextInput value={mentionUsername} onChangeText={setMentionUsername} placeholder="@username" placeholderTextColor={colors.textMuted} autoCapitalize="none" autoCorrect={false} maxLength={31} style={styles.inlineInput} />
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Tom de cor</Text>
            <View style={styles.filterRow}>
            {STORY_FILTERS.map(({ value, label }) => (
                <Pressable key={value} onPress={() => setVisualFilter(value)} style={[styles.filterChip, visualFilter === value && styles.filterChipActive]}>
                  <Text style={[styles.filterText, visualFilter === value && styles.filterTextActive]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.overlayHint}>Sobreposição leve de cor, sem processamento da imagem ou efeitos faciais.</Text>
          </View>

          {/* Legenda opcional */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Legenda (opcional)</Text>
            <TextInput
              value={caption}
              onChangeText={setCaption}
              placeholder="Escreva algo sobre este momento..."
              placeholderTextColor={colors.textMuted}
              style={styles.captionInput}
              multiline
              maxLength={220}
            />
          </View>

          {/* Seletor de Público */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Quem pode ver</Text>
            <View style={styles.audienceRow}>
              <Pressable
                onPress={() => setAudience('public')}
                style={[
                  styles.audienceCard,
                  audience === 'public' && styles.audienceCardPublicActive,
                ]}
              >
                <View
                  style={[
                    styles.audienceIconBox,
                    audience === 'public' && styles.audienceIconPublicActive,
                  ]}
                >
                  <Users
                    size={18}
                    color={
                      audience === 'public' ? colors.white : colors.textSecondary
                    }
                  />
                </View>
                <View style={styles.audienceTextBlock}>
                  <Text
                    style={[
                      styles.audienceTitle,
                      audience === 'public' && styles.audienceTitleActive,
                    ]}
                  >
                    Todos
                  </Text>
                  <Text style={styles.audienceSubtitle}>
                    Seguidores e público
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => setAudience('close_friends')}
                style={[
                  styles.audienceCard,
                  audience === 'close_friends' && styles.audienceCardCfActive,
                ]}
              >
                <View
                  style={[
                    styles.audienceIconBox,
                    audience === 'close_friends' && styles.audienceIconCfActive,
                  ]}
                >
                  <Star
                    size={18}
                    color={
                      audience === 'close_friends'
                        ? colors.white
                        : colors.closeFriends
                    }
                    fill={
                      audience === 'close_friends'
                        ? colors.white
                        : colors.transparent
                    }
                  />
                </View>
                <View style={styles.audienceTextBlock}>
                  <Text
                    style={[
                      styles.audienceTitle,
                      audience === 'close_friends' && styles.audienceTitleCfActive,
                    ]}
                  >
                    Close Friends
                  </Text>
                  <Text style={styles.audienceSubtitle}>
                    Apenas lista verde
                  </Text>
                </View>
              </Pressable>
            </View>
          </View>

          {Boolean(errorMessage) && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          )}
        </ScrollView>

        {/* Rodapé: Publicar */}
        <View style={styles.footer}>
          <Pressable
            onPress={handlePublish}
            disabled={submitting || !mediaUri}
            style={({ pressed }) => [
              styles.publishButton,
              audience === 'close_friends' && styles.publishButtonCf,
              (!mediaUri || submitting) && styles.publishButtonDisabled,
              pressed && styles.pressed,
            ]}
          >
            {submitting ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <>
                <Send size={18} color={colors.white} />
                <Text style={styles.publishButtonText}>
                  {audience === 'close_friends'
                    ? 'Compartilhar com Close Friends'
                    : 'Publicar Story'}
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      <Modal visible={cameraOpen} animationType="slide" onRequestClose={() => setCameraOpen(false)}>
        <View style={styles.cameraScreen}>
          {Platform.OS === 'web' ? (
            <StoryWebCamera
              ref={webCameraRef}
              active={cameraOpen}
              facing={cameraFacing}
              onReady={handleWebCameraReady}
              onError={handleWebCameraError}
              onCapture={handleWebCameraCapture}
              onRecordingChange={handleWebRecordingChange}
            />
          ) : cameraPermission?.granted ? <CameraView ref={cameraRef} style={styles.cameraPreview} facing={cameraFacing} onCameraReady={() => setCameraReady(true)} /> : null}
          {getStoryFilterTint(visualFilter) ? <View pointerEvents="none" style={[styles.cameraFilterTint, { backgroundColor: getStoryFilterTint(visualFilter) ?? 'transparent' }]} /> : null}
          {showGrid ? <View pointerEvents="none" style={styles.cameraGrid}><View style={[styles.cameraGridVertical, styles.cameraGridVerticalOne]} /><View style={[styles.cameraGridVertical, styles.cameraGridVerticalTwo]} /><View style={[styles.cameraGridHorizontal, styles.cameraGridHorizontalOne]} /><View style={[styles.cameraGridHorizontal, styles.cameraGridHorizontalTwo]} /></View> : null}
          <SafeAreaView style={styles.cameraOverlay} edges={['top','bottom']}>
            <View style={styles.cameraTopBar}>
              <Pressable onPress={() => setCameraOpen(false)} style={styles.cameraRoundButton} accessibilityLabel="Fechar câmera"><X size={22} color={colors.white} /></Pressable>
              <Text style={styles.cameraTitle}>Story</Text>
              <View style={styles.cameraTopActions}>
                <Pressable onPress={() => { setCameraOpen(false); router.push('/(tabs)/lives'); }} style={styles.liveCameraButton} accessibilityRole="button" accessibilityLabel="Ir para transmissões ao vivo">
                  <Radio size={16} color={colors.white} />
                  <Text style={styles.liveCameraText}>AO VIVO</Text>
                </Pressable>
                <Pressable onPress={() => setCameraFacing((facing) => facing === 'back' ? 'front' : 'back')} style={styles.cameraRoundButton} accessibilityLabel="Virar câmera"><FlipHorizontal size={20} color={colors.white} /></Pressable>
                <Pressable onPress={() => setShowGrid((visible) => !visible)} style={styles.cameraRoundButton} accessibilityLabel={showGrid ? 'Ocultar grade' : 'Mostrar grade'}><Grid3X3 size={20} color={colors.white} /></Pressable>
              </View>
            </View>
            <View style={styles.cameraBottom}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cameraEffectRow}>
                {STORY_FILTERS.map(({ value, label }) => <Pressable key={value} onPress={() => setVisualFilter(value)} style={[styles.cameraEffectChip, visualFilter === value && styles.cameraEffectChipActive]}><Text style={styles.cameraEffectText}>{label}</Text></Pressable>)}
              </ScrollView>
              <View style={styles.modeRow}>{(Platform.OS === 'web' ? ['photo','video','boomerang'] as const : ['photo','video'] as const).map(mode => <Pressable key={mode} onPress={() => setCameraMode(mode)} style={[styles.modeChip,cameraMode===mode&&styles.modeChipActive]}><Text style={[styles.modeText,cameraMode===mode&&styles.modeTextActive]}>{mode==='video'?'Vídeo':mode==='boomerang'?'Boomerang':'Foto'}</Text></Pressable>)}</View>
              <View style={styles.shutterRow}>
                <Pressable onPress={() => { setCameraOpen(false); void handlePickMedia(); }} style={styles.cameraRoundButton} accessibilityLabel="Escolher da galeria"><ImageIcon size={21} color={colors.white} /></Pressable>
                <Pressable
                  onPress={() => { if (cameraMode === 'photo') void capturePhoto(); }}
                  onPressIn={handleShutterPressIn}
                  onPressOut={handleShutterPressOut}
                  disabled={!cameraReady}
                  accessibilityRole="button"
                  accessibilityLabel={cameraMode === 'photo' ? 'Tirar foto' : `Segure para gravar ${cameraMode === 'boomerang' ? 'Boomerang' : 'vídeo'}`}
                  style={[styles.shutterOuter,recording&&styles.shutterRecording,!cameraReady&&styles.shutterDisabled]}
                ><View style={styles.shutterInner} /></Pressable>
                <View style={styles.cameraRoundButton} />
              </View>
              {cameraMode !== 'photo' ? <Text style={styles.holdHint}>{recording ? 'Gravando… solte para parar' : 'Segure o botão para gravar'}</Text> : null}
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  cameraActions: { flexDirection: 'row', gap: 44, marginBottom: spacing.lg },
  cameraAction: { alignItems: 'center', gap: spacing.sm, minWidth: 72 },
  cameraActionText: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  cameraScreen: { flex: 1, backgroundColor: '#050507' }, cameraPreview: { ...StyleSheet.absoluteFill }, cameraFilterTint: { ...StyleSheet.absoluteFill }, cameraGrid: { ...StyleSheet.absoluteFill }, cameraGridVertical: { position: 'absolute', top: 0, bottom: 0, width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.65)' }, cameraGridVerticalOne: { left: '33.333%' }, cameraGridVerticalTwo: { left: '66.666%' }, cameraGridHorizontal: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.65)' }, cameraGridHorizontalOne: { top: '33.333%' }, cameraGridHorizontalTwo: { top: '66.666%' }, cameraOverlay: { flex: 1, justifyContent: 'space-between' },
  cameraTopBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg }, cameraTopActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm }, cameraTitle: { color: colors.white, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.semibold }, liveCameraButton: { height: 38, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, borderRadius: radius.full, backgroundColor: colors.live }, liveCameraText: { color: colors.white, fontSize: 10, fontWeight: typography.fontWeight.extrabold, letterSpacing: 0.4 },
  cameraRoundButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,10,12,0.45)' }, cameraBottom: { alignItems: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.md }, cameraEffectRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md }, cameraEffectChip: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: radius.full, backgroundColor: 'rgba(10,10,12,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' }, cameraEffectChipActive: { backgroundColor: colors.accent, borderColor: colors.accent }, cameraEffectText: { color: colors.white, fontSize: 10, fontWeight: typography.fontWeight.semibold }, holdHint: { color: colors.white, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold, marginTop: -spacing.md }, modeRow: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: spacing.sm }, modeChip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.full, backgroundColor: 'rgba(10,10,12,0.58)' }, modeChipActive: { backgroundColor: colors.accent }, modeText: { color: colors.white, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold }, modeTextActive: { color: colors.white },
  storyTextOverlay: { position: 'absolute', alignItems: 'center' }, storyTextOverlayText: { color: colors.white, backgroundColor: 'rgba(9,9,11,0.62)', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold, textAlign: 'center' }, stickerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }, stickerButton: { width: 42, height: 42, borderRadius: radius.full, backgroundColor: colors.surfaceElevated, alignItems: 'center', justifyContent: 'center' }, stickerText: { fontSize: 22 }, overlayHint: { color: colors.textMuted, fontSize: typography.fontSize.xs, lineHeight: typography.lineHeight.xs },
  inlineInput: { minHeight: 44, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, color: colors.textPrimary, fontSize: typography.fontSize.md }, clearStickersButton: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm }, clearStickersText: { color: colors.textSecondary, fontSize: typography.fontSize.xs }, filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }, filterChip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.full, backgroundColor: colors.surface }, filterChipActive: { backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accent }, filterText: { color: colors.textSecondary, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold }, filterTextActive: { color: colors.textPrimary },
  shutterRow: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.xl }, shutterOuter: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' }, shutterRecording: { borderColor: colors.live }, shutterDisabled: { opacity: 0.45 }, shutterInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.white },
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  header: {
    height: layout.headerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
  },
  cfShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.closeFriendsSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.closeFriends,
  },
  cfShortcutText: {
    color: colors.closeFriends,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.xl,
    maxWidth: layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  mediaCard: {
    width: '100%',
    aspectRatio: 9 / 12,
    maxHeight: 380,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: {
    opacity: 0.85,
  },
  previewWrapper: {
    flex: 1,
    position: 'relative',
  },
  previewMedia: {
    width: '100%',
    height: '100%',
  },
  changeMediaPill: {
    position: 'absolute',
    bottom: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surfaceOverlay,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  changeMediaText: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semibold,
  },
  pickerPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
  },
  pickerIconCircle: {
    width: 60,
    height: 60,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  pickerTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.semibold,
  },
  pickerSubtitle: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    textAlign: 'center',
  },
  section: {
    gap: spacing.sm,
  },
  sectionLabel: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  captionInput: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  audienceRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  audienceCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  audienceCardPublicActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  audienceCardCfActive: {
    borderColor: colors.closeFriends,
    backgroundColor: colors.closeFriendsSoft,
  },
  audienceIconBox: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  audienceIconPublicActive: {
    backgroundColor: colors.accent,
  },
  audienceIconCfActive: {
    backgroundColor: colors.closeFriends,
  },
  audienceTextBlock: {
    flex: 1,
  },
  audienceTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  audienceTitleActive: {
    color: colors.white,
  },
  audienceTitleCfActive: {
    color: colors.closeFriends,
  },
  audienceSubtitle: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.xs,
  },
  errorBanner: {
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
  footer: {
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.background,
    maxWidth: layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  publishButton: {
    height: 50,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  publishButtonCf: {
    backgroundColor: colors.closeFriends,
  },
  publishButtonDisabled: {
    opacity: 0.45,
  },
  publishButtonText: {
    color: colors.white,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.bold,
  },
});
