import { useRouter } from 'expo-router';
import { ArrowLeft, KeyRound, Pencil, Sparkles } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/src/context/AuthContext';
import { isSupabaseConfigured } from '@/src/lib/supabase';
import { authService } from '@/src/services/authService';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';

export default function AccountSettingsScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordNotice, setPasswordNotice] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const openEditProfile = () => router.push({
    pathname: '/(tabs)/profile',
    params: { editProfile: '1' },
  });

  const savePassword = async () => {
    setPasswordError('');
    setPasswordNotice('');
    if (!password) {
      setPasswordError('Informe a nova senha.');
      return;
    }
    if (password !== confirmation) {
      setPasswordError('As senhas não coincidem.');
      return;
    }
    if (!isSupabaseConfigured) {
      setPasswordError('Conecte sua conta ao servidor para alterar a senha.');
      return;
    }

    setSavingPassword(true);
    try {
      await authService.updatePassword(password);
      setPasswordNotice('Senha atualizada.');
      setPassword('');
      setConfirmation('');
      setPasswordModalOpen(false);
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : 'Não foi possível atualizar a senha.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.shell}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={() => router.back()} hitSlop={8}>
            <ArrowLeft size={22} color={colors.textPrimary} />
          </Pressable>
          <Text style={styles.title}>Configurações da conta</Text>
          <View style={{ width: 22 }} />
        </View>
        <Pressable style={styles.row} onPress={openEditProfile}>
          <Pencil size={19} color={colors.textPrimary} />
          <Text style={styles.label}>Editar perfil</Text>
        </Pressable>
        <Pressable style={styles.row} onPress={() => { setPasswordError(''); setPasswordNotice(''); setPasswordModalOpen(true); }}>
          <KeyRound size={19} color={colors.textPrimary} />
          <Text style={styles.label}>Alterar senha</Text>
        </Pressable>
        <Pressable style={styles.row} onPress={() => router.push('/close-friends')}>
          <Sparkles size={19} color={colors.closeFriends} />
          <View style={styles.copy}>
            <Text style={styles.label}>Amigos Próximos</Text>
            <Text style={styles.detail}>Gerencie quem pode ver seus Stories reservados.</Text>
          </View>
        </Pressable>
        <Pressable style={[styles.row, styles.signOut]} onPress={signOut}>
          <Text style={[styles.label, { color: colors.danger }]}>Sair da conta</Text>
        </Pressable>
      </View>
      <Modal visible={passwordModalOpen} transparent animationType="slide" onRequestClose={() => setPasswordModalOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.passwordCard}>
            <Text style={styles.title}>Alterar senha</Text>
            <TextInput accessibilityLabel="Nova senha" value={password} onChangeText={setPassword} placeholder="Nova senha" placeholderTextColor={colors.textMuted} secureTextEntry autoCapitalize="none" style={styles.input} />
            <TextInput accessibilityLabel="Confirmar nova senha" value={confirmation} onChangeText={setConfirmation} placeholder="Confirmar nova senha" placeholderTextColor={colors.textMuted} secureTextEntry autoCapitalize="none" style={styles.input} />
            {passwordError ? <Text accessibilityRole="alert" style={styles.error}>{passwordError}</Text> : null}
            {passwordNotice ? <Text style={styles.success}>{passwordNotice}</Text> : null}
            <View style={styles.footer}>
              <Pressable disabled={savingPassword} onPress={() => setPasswordModalOpen(false)}><Text style={styles.label}>Cancelar</Text></Pressable>
              <Pressable disabled={savingPassword} onPress={savePassword} style={styles.save}>
                {savingPassword ? <ActivityIndicator size="small" color={colors.white} /> : <Text style={styles.saveText}>Salvar senha</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  shell: { flex: 1, width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', borderColor: colors.borderSubtle, borderLeftWidth: 1, borderRightWidth: 1 },
  header: { minHeight: layout.headerHeight, paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.textPrimary, fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold },
  row: { minHeight: 64, padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  copy: { flex: 1, gap: 3 },
  label: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.semibold },
  detail: { color: colors.textSecondary, fontSize: typography.fontSize.sm },
  signOut: { marginTop: spacing.xl },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: spacing.lg },
  passwordCard: { width: '100%', maxWidth: 420, alignSelf: 'center', backgroundColor: colors.surfaceElevated, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  input: { color: colors.textPrimary, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.md },
  error: { color: colors.danger, fontSize: typography.fontSize.sm },
  success: { color: colors.success, fontSize: typography.fontSize.sm },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: spacing.lg, marginTop: spacing.sm },
  save: { minHeight: 42, backgroundColor: colors.accent, borderRadius: radius.full, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: colors.white, fontWeight: typography.fontWeight.bold },
});

