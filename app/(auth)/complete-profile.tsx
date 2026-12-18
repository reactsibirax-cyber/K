import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { Check, ImagePlus, LoaderCircle } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/src/context/AuthContext';
import { authService } from '@/src/services/authService';
import { feedService } from '@/src/services/feedService';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

function dateToIso(value: string): string | null {
  const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [, dayText, monthText, yearText] = match;
  const day = Number(dayText);
  const month = Number(monthText);
  const year = Number(yearText);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day || date > new Date()) return null;
  return yearText + '-' + monthText + '-' + dayText;
}

export default function CompleteProfileScreen() {
  const router = useRouter();
  const { profile, refreshProfile } = useAuth();
  const [username, setUsername] = useState(profile?.username ?? '');
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [birthDate, setBirthDate] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url ?? '');
  const [pickedAvatar, setPickedAvatar] = useState<string | null>(null);
  const [usernameAvailable, setUsernameAvailable] = useState(false);
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [intro] = useState(() => new Animated.Value(0));
  const isoBirthDate = useMemo(() => dateToIso(birthDate), [birthDate]);

  useEffect(() => {
    Animated.timing(intro, { toValue: 1, duration: 420, useNativeDriver: true }).start();
  }, [intro]);

  useEffect(() => {
    const normalized = username.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_.]{2,30}$/.test(normalized)) return;
    let current = true;
    const timer = setTimeout(() => {
      authService.isUsernameAvailable(normalized)
        .then((available) => { if (current) setUsernameAvailable(available); })
        .catch(() => { if (current) setUsernameAvailable(false); })
        .finally(() => { if (current) setCheckingUsername(false); });
    }, 350);
    return () => { current = false; clearTimeout(timer); };
  }, [username]);

  const handleUsernameChange = (value: string) => {
    const normalized = value.trim().replace(/^@/, '').toLowerCase();
    setUsername(value);
    setUsernameAvailable(false);
    setCheckingUsername(/^[a-z0-9_.]{2,30}$/.test(normalized));
  };

  const pickPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Permita o acesso à galeria para escolher uma foto.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.88 });
    if (!result.canceled && result.assets[0]) {
      setPickedAvatar(result.assets[0].uri);
      setAvatarUrl(result.assets[0].uri);
      setError(null);
    }
  };

  const saveProfile = async () => {
    if (!profile) return;
    if (!usernameAvailable) { setError('Escolha um @ disponível.'); return; }
    if (displayName.trim().length < 2) { setError('Informe seu nome.'); return; }
    if (!bio.trim()) { setError('Conte um pouco sobre você na bio.'); return; }
    if (!avatarUrl) { setError('Escolha uma foto de perfil.'); return; }
    if (!isoBirthDate) { setError('Informe uma data de nascimento válida no formato DD/MM/AAAA.'); return; }

    setSaving(true);
    setError(null);
    try {
      const savedAvatar = pickedAvatar
        ? await feedService.uploadMedia({ uri: pickedAvatar, bucket: 'avatars', mediaType: 'image', fileName: 'profile_' + Date.now() + '.jpg' })
        : avatarUrl;
      await authService.completeProfileSetup({
        username: username.trim().replace(/^@/, '').toLowerCase(),
        displayName,
        bio,
        avatarUrl: savedAvatar,
        birthDate: isoBirthDate,
      });
      await refreshProfile();
      router.replace('/(tabs)');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível salvar o perfil.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Animated.View style={[styles.card, { opacity: intro, transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>
          <Text style={styles.brand}>K</Text>
          <Text style={styles.title}>Complete seu perfil</Text>
          <Text style={styles.subtitle}>Só falta preparar seu espaço antes de entrar.</Text>

          <Pressable style={styles.photoButton} onPress={() => void pickPhoto()} accessibilityRole="button" accessibilityLabel="Escolher foto de perfil">
            {avatarUrl ? <Image source={{ uri: avatarUrl }} style={styles.avatar} contentFit="cover" /> : <View style={styles.avatarPlaceholder}><ImagePlus size={28} color={colors.accent} /></View>}
            <View style={styles.photoBadge}><ImagePlus size={15} color={colors.white} /></View>
          </Pressable>
          <Text style={styles.photoHint}>{avatarUrl ? 'Toque para trocar sua foto' : 'Adicione uma foto de perfil'}</Text>

          <Text style={styles.label}>Nome de usuário</Text>
          <View style={styles.usernameInputWrap}>
            <Text style={styles.at}>@</Text>
            <TextInput value={username} onChangeText={handleUsernameChange} autoCapitalize="none" autoCorrect={false} maxLength={30} style={styles.usernameInput} placeholder="seu_usuario" placeholderTextColor={colors.textMuted} />
            {checkingUsername ? <ActivityIndicator size="small" color={colors.accent} /> : usernameAvailable ? <Check size={18} color={colors.success} /> : null}
          </View>
          <Text style={[styles.hint, username && !usernameAvailable && !checkingUsername && styles.hintError]}>{usernameAvailable ? 'Este @ está disponível.' : 'Use de 2 a 30 letras, números, ponto ou sublinhado.'}</Text>

          <Text style={styles.label}>Seu nome</Text>
          <TextInput value={displayName} onChangeText={setDisplayName} maxLength={60} style={styles.input} placeholder="Como quer ser chamado" placeholderTextColor={colors.textMuted} />

          <Text style={styles.label}>Data de nascimento</Text>
          <TextInput value={birthDate} onChangeText={(value) => setBirthDate(value.replace(/[^0-9/]/g, '').slice(0, 10))} keyboardType="number-pad" maxLength={10} style={styles.input} placeholder="DD/MM/AAAA" placeholderTextColor={colors.textMuted} />
          <Text style={styles.hint}>Sua data fica privada e não aparece no perfil.</Text>

          <Text style={styles.label}>Bio</Text>
          <TextInput value={bio} onChangeText={setBio} maxLength={160} multiline style={[styles.input, styles.bioInput]} placeholder="Conte um pouco sobre você" placeholderTextColor={colors.textMuted} />
          <Text style={styles.counter}>{bio.length}/160</Text>

          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Pressable onPress={() => void saveProfile()} disabled={saving || !usernameAvailable} style={[styles.submit, (saving || !usernameAvailable) && styles.submitDisabled]}>
            {saving ? <LoaderCircle size={18} color={colors.white} /> : null}
            <Text style={styles.submitText}>{saving ? 'Salvando...' : 'Salvar e entrar no K'}</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  card: { width: '100%', maxWidth: 470, padding: spacing.xl, borderRadius: radius.xl, borderWidth: 1, borderColor: 'rgba(168,85,247,0.25)', backgroundColor: '#111015', gap: spacing.sm },
  brand: { alignSelf: 'center', color: colors.white, fontSize: 34, fontWeight: '800', marginBottom: spacing.xs },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.xxl, fontWeight: typography.fontWeight.bold, textAlign: 'center' },
  subtitle: { color: colors.textSecondary, fontSize: typography.fontSize.sm, textAlign: 'center', marginBottom: spacing.md },
  photoButton: { width: 94, height: 94, alignSelf: 'center', position: 'relative', marginTop: spacing.sm },
  avatar: { width: 94, height: 94, borderRadius: 47, backgroundColor: colors.surfaceElevated, borderWidth: 2, borderColor: colors.accent },
  avatarPlaceholder: { width: 94, height: 94, borderRadius: 47, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border },
  photoBadge: { position: 'absolute', right: 0, bottom: 0, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#111015' },
  photoHint: { color: colors.textSecondary, fontSize: typography.fontSize.xs, textAlign: 'center', marginBottom: spacing.sm },
  label: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold, marginTop: spacing.xs },
  usernameInputWrap: { height: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  at: { color: colors.accent, fontWeight: typography.fontWeight.bold },
  usernameInput: { flex: 1, color: colors.textPrimary, fontSize: typography.fontSize.md, outlineStyle: 'none' as never },
  input: { minHeight: 48, paddingHorizontal: spacing.md, paddingVertical: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, color: colors.textPrimary, fontSize: typography.fontSize.md, outlineStyle: 'none' as never },
  bioInput: { minHeight: 90, textAlignVertical: 'top' },
  hint: { color: colors.textMuted, fontSize: typography.fontSize.xs },
  hintError: { color: colors.warning },
  counter: { alignSelf: 'flex-end', color: colors.textMuted, fontSize: typography.fontSize.xs },
  error: { color: '#fca5a5', textAlign: 'center', fontSize: typography.fontSize.sm, paddingVertical: spacing.xs },
  submit: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.sm, borderRadius: radius.md, backgroundColor: colors.accent },
  submitDisabled: { opacity: 0.55 },
  submitText: { color: colors.white, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold },
});
