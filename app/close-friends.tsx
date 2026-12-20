import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  Check,
  ChevronLeft,
  Plus,
  Search,
  Star,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/src/context/AuthContext';
import { socialService } from '@/src/services/socialService';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';
import type { CloseFriend, Profile } from '@/src/types/database';
import { getProfileInitials } from '@/src/utils/socialHelpers';


export default function CloseFriendsScreen() {
  const router = useRouter();

  const [closeFriends, setCloseFriends] = useState<CloseFriend[]>([]);
  const [candidates, setCandidates] = useState<Profile[]>([]);
  const { profile: me } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setErrorMessage(null);
      const [cfList, availableProfiles] = await Promise.all([
        socialService.getCloseFriends(),
        socialService.getEligibleCloseFriendProfiles(),
      ]);

      setCloseFriends(cfList);
      setCandidates(availableProfiles);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar sua lista de Close Friends.';
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  // Busca qualquer pessoa pelo @ ou nome, mesmo que vocês não se sigam.
  useEffect(() => {
    const term = searchQuery.trim().replace(/^@/, '');
    if (term.length < 2) { setSearchResults([]); return; }
    let active = true;
    const timer = setTimeout(() => {
      void socialService.searchProfiles(term).then((found) => {
        if (active) setSearchResults(found.filter((person) => person.id !== me?.id).slice(0, 20));
      }).catch(() => { if (active) setSearchResults([]); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [me?.id, searchQuery]);

  const closeFriendIdSet = useMemo(
    () => new Set(closeFriends.map((cf) => cf.friend_id)),
    [closeFriends],
  );

  // Combina amigos próximos primeiro, depois sugestões/busca sem duplicar
  const combinedProfiles = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    const map = new Map<string, Profile>();

    for (const cf of closeFriends) {
      if (cf.friend) {
        const matches =
          !queryLower ||
          cf.friend.username.toLowerCase().includes(queryLower) ||
          cf.friend.display_name.toLowerCase().includes(queryLower);
        if (matches) {
          map.set(cf.friend.id, cf.friend);
        }
      }
    }

    for (const candidate of candidates) {
      const matches = !queryLower || candidate.username.toLowerCase().includes(queryLower) || candidate.display_name.toLowerCase().includes(queryLower);
      if (!matches) continue;
      if (!map.has(candidate.id)) {
        map.set(candidate.id, candidate);
      }
    }

    for (const person of searchResults) {
      if (!map.has(person.id)) map.set(person.id, person);
    }

    return Array.from(map.values());
  }, [candidates, closeFriends, searchQuery, searchResults]);

  const handleToggle = useCallback(
    async (profile: Profile) => {
      const isAdded = closeFriendIdSet.has(profile.id);
      setPendingIds((prev) => new Set(prev).add(profile.id));
      setErrorMessage(null);

      try {
        if (isAdded) {
          await socialService.removeCloseFriend(profile.id);
          setCloseFriends((prev) =>
            prev.filter((cf) => cf.friend_id !== profile.id),
          );
        } else {
          await socialService.addCloseFriend(profile.id);
          await loadData();
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Não foi possível atualizar a lista.';
        setErrorMessage(message);
      } finally {
        setPendingIds((prev) => {
          const next = new Set(prev);
          next.delete(profile.id);
          return next;
        });
      }
    },
    [closeFriendIdSet, loadData],
  );

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }, [router]);

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={handleBack}
          style={styles.backButton}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Voltar"
        >
          <ChevronLeft size={22} color={colors.textPrimary} />
        </Pressable>

        <View style={styles.headerTitleRow}>
          <View style={styles.starCircle}>
            <Star size={14} color={colors.white} fill={colors.white} />
          </View>
          <Text style={styles.headerTitle}>Close Friends</Text>
        </View>

        <View style={styles.countBadge}>
          <Text style={styles.countBadgeText}>{closeFriends.length}</Text>
        </View>
      </View>

      <View style={styles.container}>
        {/* Info card */}
        <View style={styles.infoBanner}>
          <Text style={styles.infoText}>
            Pessoas na sua lista veem seus Stories exclusivos com anel verde.
            Elas não são notificadas quando você adiciona ou remove.
            Você escolhe quem entra: pesquise por @ ou nome e adicione qualquer pessoa, mesmo que ela não te siga.
          </Text>
        </View>

        {/* Busca */}
        <View style={styles.searchBar}>
          <Search size={18} color={colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Buscar usuário para adicionar..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        {Boolean(errorMessage) && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.closeFriends} />
          </View>
        ) : (
          <FlatList
            data={combinedProfiles}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>Nenhum usuário encontrado</Text>
                <Text style={styles.emptySubtitle}>
                  Tente buscar outro nome ou @username.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const isAdded = closeFriendIdSet.has(item.id);
              const isPending = pendingIds.has(item.id);
              const isDisabled = isPending;

              return (
                <View style={styles.userRow}>
                  <View style={styles.userLeft}>
                    <View
                      style={[
                        styles.avatarRing,
                        isAdded && styles.avatarRingActive,
                      ]}
                    >
                      {item.avatar_url ? (
                        <Image
                          source={{ uri: item.avatar_url }}
                          style={styles.avatarImage}
                          contentFit="cover"
                        />
                      ) : (
                        <View style={styles.avatarFallback}>
                          <Text style={styles.avatarInitials}>
                            {getProfileInitials(item)}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.userInfo}>
                      <Text style={styles.displayName} numberOfLines={1}>
                        {item.display_name}
                      </Text>
                      <Text style={styles.username} numberOfLines={1}>
                        @{item.username}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => handleToggle(item)}
                    disabled={isDisabled}
                    style={({ pressed }) => [
                      styles.toggleButton,
                      isAdded
                        ? styles.toggleButtonActive
                        : styles.toggleButtonInactive,
                      isDisabled && !isAdded && styles.disabled,
                      pressed && styles.pressed,
                    ]}
                  >
                    {isPending ? (
                      <ActivityIndicator
                        size="small"
                        color={isAdded ? colors.closeFriends : colors.white}
                      />
                    ) : isAdded ? (
                      <>
                        <Check size={15} color={colors.closeFriends} />
                        <Text style={styles.toggleTextActive}>Na lista</Text>
                      </>
                    ) : (
                      <>
                        <Plus size={15} color={colors.white} />
                        <Text style={styles.toggleTextInactive}>Adicionar</Text>
                      </>
                    )}
                  </Pressable>
                </View>
              );
            }}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    height: layout.headerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  starCircle: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    backgroundColor: colors.closeFriends,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
  },
  countBadge: {
    minWidth: 32,
    height: 26,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.closeFriendsSoft,
    borderWidth: 1,
    borderColor: colors.closeFriends,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadgeText: {
    color: colors.closeFriends,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  container: {
    flex: 1,
    maxWidth: layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  infoBanner: {
    backgroundColor: colors.closeFriendsSoft,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.35)',
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  infoText: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.xs,
    lineHeight: typography.lineHeight.sm,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    paddingHorizontal: spacing.lg,
    height: 44,
    marginBottom: spacing.md,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
  },
  errorBanner: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorText: {
    color: colors.danger,
    fontSize: typography.fontSize.sm,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
  },
  userLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  avatarRing: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    padding: 2,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  avatarRingActive: {
    borderColor: colors.closeFriends,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: radius.full,
  },
  avatarFallback: {
    flex: 1,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  avatarInitials: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.bold,
  },
  userInfo: {
    flex: 1,
  },
  displayName: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.semibold,
  },
  username: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
  },
  toggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    minWidth: 106,
  },
  toggleButtonActive: {
    backgroundColor: colors.closeFriendsSoft,
    borderWidth: 1,
    borderColor: colors.closeFriends,
  },
  toggleButtonInactive: {
    backgroundColor: colors.accent,
  },
  toggleTextActive: {
    color: colors.closeFriends,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  toggleTextInactive: {
    color: colors.white,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
  },
  disabled: { opacity: 0.45 },
  pressed: {
    opacity: 0.8,
  },
  emptyBox: {
    paddingVertical: spacing.xxl,
    alignItems: 'center',
    gap: spacing.xs,
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.semibold,
  },
  emptySubtitle: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
  },
});




