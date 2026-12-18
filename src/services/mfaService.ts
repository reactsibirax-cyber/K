import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';

export interface MfaStatus {
  enabled: boolean;
  requiresChallenge: boolean;
  verifiedFactorIds: string[];
}

function assertMfaConfigured() {
  if (!isSupabaseConfigured) throw new Error('A autenticação em duas etapas precisa do Supabase conectado.');
}

function assertValidCode(code: string) {
  const cleanCode = code.replace(/\s/g, '');
  if (!/^\d{6,8}$/.test(cleanCode)) throw new Error('Digite o código atual de 6 a 8 números do aplicativo autenticador.');
  return cleanCode;
}

export const mfaService = {
  async getStatus(): Promise<MfaStatus> {
    assertMfaConfigured();
    const [{ data: factors, error: factorsError }, { data: assurance, error: assuranceError }] = await Promise.all([
      supabase.auth.mfa.listFactors(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    ]);
    if (factorsError) throw factorsError;
    if (assuranceError) throw assuranceError;
    const verifiedFactorIds = (factors.totp ?? []).map((factor) => factor.id);
    return {
      enabled: verifiedFactorIds.length > 0,
      requiresChallenge: assurance.currentLevel !== 'aal2' && assurance.nextLevel === 'aal2' && verifiedFactorIds.length > 0,
      verifiedFactorIds,
    };
  },

  async beginEnrollment() {
    assertMfaConfigured();
    const { data: existing, error: listError } = await supabase.auth.mfa.listFactors();
    if (listError) throw listError;
    for (const factor of (existing.all ?? []).filter((item) => item.factor_type === 'totp' && item.status === 'unverified')) {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
      if (error) throw error;
    }
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'K · autenticador',
      issuer: 'K',
    });
    if (error) throw error;
    return { factorId: data.id, qrSvg: data.totp.qr_code, secret: data.totp.secret };
  },

  async verifyFactor(factorId: string, code: string) {
    assertMfaConfigured();
    const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId });
    if (challengeError) throw challengeError;
    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.id,
      code: assertValidCode(code),
    });
    if (verifyError) throw verifyError;
  },

  async removeFactor(factorId: string, code: string) {
    assertMfaConfigured();
    await this.verifyFactor(factorId, code);
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) throw error;
  },
};
