import type { User } from '@supabase/supabase-js';
import { supabase } from '@/src/lib/supabase';
import type { Profile } from '@/src/types/database';

/**
 * Converte erros do Supabase (PostgrestError, AuthError, StorageError) ou desconhecidos
 * em instâncias padrão de `Error` com mensagem legível.
 */
export function toServiceError(
  error: unknown,
  fallbackMessage = 'Ocorreu um erro inesperado.',
): Error {
  if (error instanceof Error) {
    return error;
  }

  if (typeof error === 'object' && error !== null && 'message' in error) {
    const rawMessage = (error as { message?: unknown }).message;
    if (typeof rawMessage === 'string' && rawMessage.trim().length > 0) {
      return new Error(rawMessage);
    }
  }

  if (typeof error === 'string' && error.trim().length > 0) {
    return new Error(error);
  }

  return new Error(fallbackMessage);
}

/**
 * Lança um `Error` padronizado caso o resultado do Supabase contenha `error`.
 */
export function assertNoError(
  error: unknown,
  fallbackMessage = 'Ocorreu um erro na operação.',
): void {
  if (error) {
    throw toServiceError(error, fallbackMessage);
  }
}

/**
 * Retorna o usuário autenticado atual ou `null` caso não haja sessão ativa.
 */
export async function getOptionalUser(): Promise<User | null> {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return user;
}

/**
 * Garante que há um usuário autenticado antes de executar operações protegidas.
 */
export async function requireAuthenticatedUser(): Promise<User> {
  const user = await getOptionalUser();
  if (!user) {
    throw new Error('Usuário não autenticado.');
  }
  return user;
}

/**
 * Busca o perfil público de um usuário para enriquecer payloads de Realtime.
 * Retorna `undefined` em caso de falha para não interromper o stream.
 */
export async function fetchProfileById(userId: string): Promise<Profile | undefined> {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) {
      return undefined;
    }

    return data as Profile;
  } catch {
    return undefined;
  }
}

/**
 * Registra um listener em memória para eventos em modo demo e retorna a função de cleanup.
 */
export function subscribeDemoListener<T>(
  listenersMap: Map<string, Set<(item: T) => void>>,
  key: string,
  callback: (item: T) => void,
): () => void {
  const listeners = listenersMap.get(key) ?? new Set<(item: T) => void>();
  listeners.add(callback);
  listenersMap.set(key, listeners);

  return () => {
    listeners.delete(callback);
    if (listeners.size === 0) {
      listenersMap.delete(key);
    }
  };
}

/**
 * Notifica todos os listeners em memória associados a uma chave no modo demo.
 */
export function emitDemoListener<T>(
  listenersMap: Map<string, Set<(item: T) => void>>,
  key: string,
  item: T,
): void {
  listenersMap.get(key)?.forEach((cb) => cb(item));
}
