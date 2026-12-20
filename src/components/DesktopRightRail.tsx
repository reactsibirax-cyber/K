import { VerifiedBadge } from '@/src/components/VerifiedBadge';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '@/src/components/Avatar';
import { useAuth } from '@/src/context/AuthContext';
import { socialService } from '@/src/services/socialService';
import { colors, spacing, typography } from '@/src/theme/tokens';
import type { Profile } from '@/src/types/database';

/** Coluna da direita do feed no computador: sua conta e sugestões para seguir. */
export function DesktopRightRail() {
  const router = useRouter();
  const { profile, signOut } = useAuth();
  const [suggestions, setSuggestions] = useState<Profile[]>([]);
  const [followed, setFollowed] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    void socialService.getSuggestedProfiles(5).then((items) => { if (active) setSuggestions(items); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const follow = useCallback(async (person: Profile) => {
    setFollowed((current) => new Set(current).add(person.id));
    try {
      await socialService.follow(person.id);
    } catch {
      setFollowed((current) => { const next = new Set(current); next.delete(person.id); return next; });
    }
  }, []);

  return (
    <View style={styles.root}>
      {profile ? (
        <View style={styles.me}>
          <Pressable onPress={() => router.push('/(tabs)/profile')} accessibilityRole="link">
            <Avatar uri={profile.avatar_url} name={profile.display_name ?? profile.username} size={48} ring="none" />
          </Pressable>
          <View style={styles.meCopy}>
            <View style={styles.userRow}><Text style={styles.username} numberOfLines={1}>{profile.username}</Text>{profile.is_verified ? <VerifiedBadge size={13} /> : null}</View>
            <Text style={styles.name} numberOfLines={1}>{profile.display_name}</Text>
          </View>
          <Pressable onPress={() => void signOut()} accessibilityRole="button"><Text style={styles.link}>Trocar</Text></Pressable>
        </View>
      ) : null}

      {suggestions.length > 0 ? (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Sugestões para você</Text>
            <Pressable onPress={() => router.push('/(tabs)/explore')} accessibilityRole="link"><Text style={styles.seeAll}>Ver tudo</Text></Pressable>
          </View>
          {suggestions.map((person) => {
            const isFollowed = followed.has(person.id);
            return (
              <View key={person.id} style={styles.suggestion}>
                <Pressable onPress={() => router.push({ pathname: '/user/[id]', params: { id: person.id } })} accessibilityRole="link">
                  <Avatar uri={person.avatar_url} name={person.display_name ?? person.username} size={44} ring="none" />
                </Pressable>
                <View style={styles.meCopy}>
                  <View style={styles.userRow}><Text style={styles.username} numberOfLines={1}>{person.username}</Text>{person.is_verified ? <VerifiedBadge size={13} /> : null}</View>
                  <Text style={styles.name} numberOfLines={1}>{person.display_name}</Text>
                </View>
                <Pressable disabled={isFollowed} onPress={() => void follow(person)} accessibilityRole="button">
                  <Text style={[styles.link, isFollowed && styles.linkDone]}>{isFollowed ? 'Seguindo' : 'Seguir'}</Text>
                </Pressable>
              </View>
            );
          })}
        </>
      ) : null}

      <Text style={styles.footer}>© 2026 K</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: 320, paddingTop: spacing.xl, gap: spacing.md },
  me: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  meCopy: { flex: 1 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  username: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold },
  name: { color: colors.textMuted, fontSize: typography.fontSize.sm },
  link: { color: colors.accentBright, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.bold },
  linkDone: { color: colors.textMuted },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.md },
  sectionTitle: { color: colors.textSecondary, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold },
  seeAll: { color: colors.textPrimary, fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  footer: { color: colors.textMuted, fontSize: typography.fontSize.xs, marginTop: spacing.xl },
});
