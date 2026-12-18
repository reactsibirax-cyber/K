import { useRouter } from 'expo-router';
import { ArrowLeft, KeyRound, Pencil, ShieldCheck, Sparkles } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/src/context/AuthContext';
import { colors, layout, spacing, typography } from '@/src/theme/tokens';

export default function AccountSettingsScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const openEditProfile = () => router.push({
    pathname: '/(tabs)/profile',
    params: { editProfile: '1' },
  });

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
        <View style={styles.row}>
          <KeyRound size={19} color={colors.textPrimary} />
          <View style={styles.copy}>
            <Text style={styles.label}>Senha e recuperação</Text>
            <Text style={styles.detail}>Gerencie pelo Google ou pela sua Conta Apple.</Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" style={styles.row} onPress={() => router.push('/mfa?mode=manage')}>
          <ShieldCheck size={19} color={colors.accent} />
          <View style={styles.copy}>
            <Text style={styles.label}>Verificação em duas etapas</Text>
            <Text style={styles.detail}>Proteja sua conta com um aplicativo autenticador.</Text>
          </View>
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
});

