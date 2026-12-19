import AsyncStorage from '@react-native-async-storage/async-storage';

const LAST_ACCOUNT_KEY = 'k-last-account';

/** Dados públicos da última conta usada neste aparelho (nunca guarda senha nem token). */
export interface LastAccount {
  userId: string;
  displayName: string;
  username: string;
  email: string | null;
  avatarUrl: string | null;
  provider: string | null;
}

export async function saveLastAccount(account: LastAccount): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_ACCOUNT_KEY, JSON.stringify(account));
  } catch {
    // Não bloquear o login se o armazenamento local falhar.
  }
}

export async function getLastAccount(): Promise<LastAccount | null> {
  try {
    const raw = await AsyncStorage.getItem(LAST_ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastAccount>;
    if (!parsed.userId || !parsed.username) return null;
    return {
      userId: parsed.userId,
      displayName: parsed.displayName ?? parsed.username,
      username: parsed.username,
      email: parsed.email ?? null,
      avatarUrl: parsed.avatarUrl ?? null,
      provider: parsed.provider ?? null,
    };
  } catch {
    return null;
  }
}

export async function clearLastAccount(): Promise<void> {
  try {
    await AsyncStorage.removeItem(LAST_ACCOUNT_KEY);
  } catch {
    // Ignorado: é só uma conveniência.
  }
}
