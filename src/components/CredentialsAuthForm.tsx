import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '@/src/context/AuthContext';
import { isSupabaseConfigured, setRememberSession, supabase } from '@/src/lib/supabase';
import { colors, spacing, typography } from '@/src/theme/tokens';

interface CredentialsAuthFormProps {
  mode: 'login' | 'register';
  onError: (message: string) => void;
  rememberMe?: boolean;
  onRememberMeChange?: (value: boolean) => void;
}

export function CredentialsAuthForm({ mode, onError, rememberMe = true, onRememberMeChange }: CredentialsAuthFormProps) {
  const router = useRouter();
  const { refreshProfile } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const registering = mode === 'register';

  const submit = async () => {
    onError('');
    setNotice(null);
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      onError('Digite um e-mail válido.');
      return;
    }
    if (password.length < 8) {
      onError('Use uma senha com pelo menos 8 caracteres.');
      return;
    }
    if (!isSupabaseConfigured) {
      onError('Conecte o Supabase para criar uma conta ou entrar com e-mail.');
      return;
    }

    setLoading(true);
    try {
      await setRememberSession(registering || rememberMe);
      if (registering) {
        const { data, error } = await supabase.auth.signUp({ email: normalizedEmail, password });
        if (error) throw error;
        if (!data.session) {
          setNotice('Enviamos um link de confirmação para seu e-mail. Confirme e depois entre no K.');
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
        if (error) throw error;
      }
      const profile = await refreshProfile();
      router.replace((profile?.profile_completed === false ? '/(auth)/complete-profile' : '/(tabs)') as never);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Não foi possível autenticar. Confira seus dados e tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <TextInput
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        placeholder="Seu e-mail"
        placeholderTextColor={colors.textMuted}
        accessibilityLabel="E-mail"
        style={styles.input}
        editable={!loading}
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
        autoComplete={registering ? 'new-password' : 'current-password'}
        textContentType={registering ? 'newPassword' : 'password'}
        secureTextEntry
        placeholder="Senha (mínimo 8 caracteres)"
        placeholderTextColor={colors.textMuted}
        accessibilityLabel="Senha"
        style={styles.input}
        editable={!loading}
      />
      {notice ? <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
      <Pressable
        onPress={submit}
        disabled={loading}
        accessibilityRole="button"
        style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, loading && styles.disabled]}
      >
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{registering ? 'Criar conta' : 'Entrar'}</Text>}
      </Pressable>
      {!registering ? (
        <Pressable
          onPress={() => onRememberMeChange?.(!rememberMe)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: rememberMe }}
          style={styles.rememberRow}
        >
          <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>{rememberMe ? <Text style={styles.checkMark}>✓</Text> : null}</View>
          <Text style={styles.sessionNote}>Manter login salvo neste aparelho</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', gap: spacing.sm },
  input: { minHeight: 48, color: colors.textPrimary, backgroundColor: '#17151B', borderWidth: 1, borderColor: 'rgba(196,181,253,0.22)', borderRadius: 12, paddingHorizontal: spacing.md, fontSize: typography.fontSize.sm },
  primaryButton: { height: 48, borderRadius: 12, backgroundColor: '#8B22E8', alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs, shadowColor: '#A855F7', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
  primaryText: { color: '#fff', fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold },
  pressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  disabled: { opacity: 0.65 },
  notice: { color: '#D8B4FE', fontSize: typography.fontSize.sm, textAlign: 'center', lineHeight: 20 },
  sessionNote: { color: colors.textMuted, fontSize: typography.fontSize.xs, textAlign: 'center', lineHeight: 18, marginTop: spacing.xs },
  rememberRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.sm, paddingVertical: spacing.xs },
  checkbox: { width: 19, height: 19, borderRadius: 5, borderWidth: 1, borderColor: 'rgba(196,181,253,0.55)', alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: '#8B22E8', borderColor: '#A855F7' },
  checkMark: { color: '#fff', fontSize: 13, lineHeight: 16, fontWeight: '700' },
});
