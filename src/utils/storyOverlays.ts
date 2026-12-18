import type { StoryOverlay, StoryVisualFilter } from '@/src/types/database';

const filterTints: Record<StoryVisualFilter, string | null> = {
  none: null,
  warm: 'rgba(255, 151, 77, 0.16)',
  cool: 'rgba(92, 162, 255, 0.14)',
  violet: 'rgba(139, 92, 246, 0.16)',
  rose: 'rgba(244, 114, 182, 0.18)',
  sunset: 'rgba(251, 146, 60, 0.20)',
  mint: 'rgba(52, 211, 153, 0.16)',
  night: 'rgba(30, 41, 59, 0.28)',
};

export function getStoryFilterTint(filter: StoryVisualFilter | undefined): string | null {
  return filter ? filterTints[filter] ?? null : null;
}

export function normalizeStoryVisualFilter(value: unknown): StoryVisualFilter {
  return value === 'warm' || value === 'cool' || value === 'violet' || value === 'rose' || value === 'sunset' || value === 'mint' || value === 'night' ? value : 'none';
}

export function normalizeStoryOverlays(value: unknown): StoryOverlay[] {
  if (!Array.isArray(value)) return [];

  const normalized: StoryOverlay[] = [];
  for (const [index, item] of value.entries()) {
    if (normalized.length >= 20 || !item || typeof item !== 'object') continue;
    const candidate = item as Record<string, unknown>;
    const kind = candidate.kind;
    if (kind !== 'sticker' && kind !== 'mention' && kind !== 'spotify_link') continue;
    if (typeof candidate.text !== 'string' || candidate.text.length === 0 || candidate.text.length > 120) continue;

    const targetUserId = typeof candidate.target_user_id === 'string'
      && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(candidate.target_user_id)
      ? candidate.target_user_id
      : null;
    const href = typeof candidate.href === 'string' ? normalizeSpotifyLink(candidate.href) : null;
    if (kind === 'mention' && !targetUserId) continue;
    if (kind === 'spotify_link' && !href) continue;

    const id = typeof candidate.id === 'string' && candidate.id.length <= 80
      ? candidate.id
      : `${kind}-${index}`;
    const x = typeof candidate.x === 'number' && Number.isFinite(candidate.x) ? candidate.x : 0.5;
    const y = typeof candidate.y === 'number' && Number.isFinite(candidate.y) ? candidate.y : 0.5;
    normalized.push({
      id,
      kind,
      text: candidate.text,
      x: Math.min(0.95, Math.max(0.05, x)),
      y: Math.min(0.9, Math.max(0.05, y)),
      ...(kind === 'mention' ? { target_user_id: targetUserId } : {}),
      ...(kind === 'spotify_link' ? { href } : {}),
    });
  }
  return normalized;
}

export function normalizeSpotifyLink(value: string): string | null {
  const link = value.trim();
  const officialSpotifyLink = /^https:\/\/(?:open\.spotify\.com|spotify\.link)\/[a-z0-9._~%/-]+(?:\?[a-z0-9._~%=&+-]*)?(?:#[a-z0-9._~%/-]*)?$/i;
  return officialSpotifyLink.test(link) ? link : null;
}
