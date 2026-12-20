import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { assertNoError, requireAuthenticatedUser } from '@/src/services/serviceHelpers';
import type { Profile } from '@/src/types/database';

export interface SuperfanSettings {
  creator_id: string;
  enabled: boolean;
  price_cents: number;
  perks: string | null;
}

export interface SuperfanSubscription {
  id: string;
  creator_id: string;
  fan_id: string;
  status: 'pending' | 'active' | 'cancelled' | 'expired';
  amount_cents: number;
  current_period_end: string | null;
  created_at: string;
  fan?: Profile | null;
}

async function functionError(error: unknown, fallback: string): Promise<Error> {
  const context = (error as { context?: Response } | null)?.context;
  if (context && typeof context.json === 'function') {
    try {
      const body = await context.json();
      if (body?.error) return new Error(String(body.error));
    } catch {
      // usa a mensagem padrão
    }
  }
  return new Error(fallback);
}

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Superfã ativo = pago e dentro do período (cancelada vale até o fim do período já pago). */
export function isSubscriptionActive(sub: SuperfanSubscription | null): boolean {
  return Boolean(sub && (sub.status === 'active' || sub.status === 'cancelled') && sub.current_period_end && new Date(sub.current_period_end) > new Date());
}

export const superfanService = {
  async getSettings(creatorId: string): Promise<SuperfanSettings | null> {
    if (!isSupabaseConfigured) return null;
    const { data } = await supabase.from('superfan_settings').select('*').eq('creator_id', creatorId).maybeSingle();
    return (data as SuperfanSettings | null) ?? null;
  },

  async saveSettings({ enabled, priceCents, perks }: { enabled: boolean; priceCents: number; perks: string }): Promise<void> {
    const user = await requireAuthenticatedUser();
    const { error } = await supabase.from('superfan_settings').upsert({
      creator_id: user.id,
      enabled,
      price_cents: priceCents,
      perks: perks.trim() || null,
      updated_at: new Date().toISOString(),
    });
    assertNoError(error, 'Não foi possível salvar. O preço deve ficar entre R$ 5,00 e R$ 1.000,00 (migração 027 aplicada?).');
  },

  /** Minha assinatura mais recente com este criador (pendente, ativa ou cancelada ainda válida). */
  async getMySubscription(creatorId: string): Promise<SuperfanSubscription | null> {
    if (!isSupabaseConfigured) return null;
    const user = await requireAuthenticatedUser();
    const { data } = await supabase.from('superfan_subscriptions').select('*')
      .eq('creator_id', creatorId).eq('fan_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
    return (data as SuperfanSubscription | null) ?? null;
  },

  async checkout(creatorId: string, name: string, document: string): Promise<{ subscriptionId: string; pixCode: string; amountCents: number }> {
    const { data, error } = await supabase.functions.invoke('superfan-checkout', { body: { creatorId, name, document } });
    if (error) throw await functionError(error, 'Não foi possível gerar o Pix agora.');
    return data as { subscriptionId: string; pixCode: string; amountCents: number };
  },

  async cancel(subscriptionId: string): Promise<void> {
    const { error } = await supabase.functions.invoke('superfan-cancel', { body: { subscriptionId } });
    if (error) throw await functionError(error, 'Não foi possível cancelar agora.');
  },

  /** Quem assina o criador (visível só para ele). */
  async listSubscribers(creatorId: string): Promise<SuperfanSubscription[]> {
    if (!isSupabaseConfigured) return [];
    const { data, error } = await supabase.from('superfan_subscriptions')
      .select('*, fan:profiles!superfan_subscriptions_fan_id_fkey(*)')
      .eq('creator_id', creatorId).in('status', ['active', 'cancelled']).gt('current_period_end', new Date().toISOString())
      .order('created_at', { ascending: false });
    assertNoError(error, 'Não foi possível carregar seus Superfãs.');
    return (data ?? []) as unknown as SuperfanSubscription[];
  },

  /** Dos ids informados, quais são Superfãs ativos do criador (para o selo nos comentários). */
  async activeFanIds(creatorId: string, fanIds: string[]): Promise<Set<string>> {
    if (!isSupabaseConfigured || fanIds.length === 0) return new Set();
    const { data } = await supabase.rpc('superfan_active_fans', { p_creator: creatorId, p_fans: fanIds });
    return new Set(((data ?? []) as string[]));
  },
};
