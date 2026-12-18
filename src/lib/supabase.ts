import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';
const REMEMBER_LOGIN_KEY = 'k-remember-login';
let authTokenStorageKey: string | null = null;
const transientAuthStorage = new Map<string, string>();

/** Define se a sessão pode ser recuperada depois de fechar o app/navegador. */
export async function setRememberSession(remember: boolean): Promise<void> {
  await AsyncStorage.setItem(REMEMBER_LOGIN_KEY, remember ? 'true' : 'false');
  if (!remember && authTokenStorageKey) {
    await AsyncStorage.removeItem(authTokenStorageKey);
    transientAuthStorage.delete(authTokenStorageKey);
  }
}

export async function getRememberSession(): Promise<boolean> {
  return (await AsyncStorage.getItem(REMEMBER_LOGIN_KEY)) !== 'false';
}

/**
 * Indica se as variáveis de ambiente do Supabase estão configuradas com valores reais.
 * Quando false, os serviços operam em modo demo/offline para pré-visualização imediata.
 */
export const isSupabaseConfigured: boolean =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  !supabaseUrl.includes('your-project-id') &&
  !supabaseAnonKey.includes('your-anon-key');

/** Endpoint TUS público do projeto; usa host Storage direto quando o domínio é Supabase. */
export function getResumableStorageEndpoint(): string | null {
  if (!isSupabaseConfigured) return null;
  try {
    const endpoint = new URL(`${supabaseUrl.replace(/\/+$/, '')}/storage/v1/upload/resumable`);
    if (/\.supabase\.(co|in|red)$/.test(endpoint.hostname) && !endpoint.hostname.includes('storage.supabase.')) {
      endpoint.hostname = endpoint.hostname.replace('supabase.', 'storage.supabase.');
    }
    return endpoint.toString();
  } catch {
    return null;
  }
}

/**
 * Adaptador de storage seguro para SSR/Web (onde `window` pode não existir) e React Native.
 */
const safeStorage: SupportedStorage = {
  getItem: async (key: string): Promise<string | null> => {
    if (Platform.OS === 'web' && typeof window === 'undefined') {
      return null;
    }
    if (key.endsWith('-auth-token')) {
      authTokenStorageKey = key;
      if ((await AsyncStorage.getItem(REMEMBER_LOGIN_KEY)) === 'false') {
        return transientAuthStorage.get(key) ?? null;
      }
    }
    return AsyncStorage.getItem(key);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web' && typeof window === 'undefined') {
      return;
    }
    if (key.endsWith('-auth-token')) {
      authTokenStorageKey = key;
      if ((await AsyncStorage.getItem(REMEMBER_LOGIN_KEY)) === 'false') {
        transientAuthStorage.set(key, value);
        await AsyncStorage.removeItem(key);
        return;
      }
    }
    await AsyncStorage.setItem(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    if (Platform.OS === 'web' && typeof window === 'undefined') {
      return;
    }
    transientAuthStorage.delete(key);
    await AsyncStorage.removeItem(key);
  },
};

export const supabase = createClient(
  isSupabaseConfigured ? supabaseUrl : 'https://placeholder.supabase.co',
  isSupabaseConfigured ? supabaseAnonKey : 'placeholder-anon-key',
  {
    auth: {
      storage: safeStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web' && typeof window !== 'undefined',
    },
  },
);
