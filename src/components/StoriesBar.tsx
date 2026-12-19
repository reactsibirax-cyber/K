import { useRouter } from 'expo-router';
import { Plus, Star } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { Avatar } from '@/src/components/Avatar';
import { useAuth } from '@/src/context/AuthContext';
import { socialService } from '@/src/services/socialService';
import { colors, layout, motion, radius, spacing, typography } from '@/src/theme/tokens';
import type { Story } from '@/src/types/database';

/**
 * Barra horizontal de Stories exibida no topo do Feed.
 */
export function StoriesBar() {
  const router = useRouter();
  const { profile } = useAuth();
  const [stories, setStories] = useState<Story[]>([]);

  useEffect(() => {
    let mounted = true;
    socialService
      .getStories()
      .then((data) => {
        if (mounted) setStories(data);
      })
      .catch(() => {
        // Silencia erro na barra de stories
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Agrupa um story representativo por autor
  const groupedByAuthor = React.useMemo(() => {
    const map = new Map<string, Story>();
    for (const story of stories) {
      if (story.user_id !== profile?.id && !map.has(story.user_id)) {
        map.set(story.user_id, story);
      }
    }
    return Array.from(map.values());
  }, [profile?.id, stories]);
  const ownStory = profile ? stories.find((story) => story.user_id === profile.id) : undefined;

  const openOwnStory = () => {
    if (ownStory) {
      router.push({ pathname: '/story-viewer', params: { userId: ownStory.user_id, storyId: ownStory.id } });
      return;
    }
    router.push('/create-story');
  };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
      style={styles.bar}
    >
      {/* Botão de criar story */}
      <Pressable onPress={openOwnStory} style={styles.item}>
        <View style={styles.createAvatarWrap}>
          <Avatar
            uri={profile?.avatar_url}
            name={profile?.display_name ?? profile?.username}
            size={layout.avatarSize.lg}
            ring={ownStory ? 'normal' : 'none'}
          />
          {/* O "+" sempre abre a câmera, mesmo quando já existe um story publicado. */}
          <Pressable
            onPress={() => router.push('/create-story')}
            hitSlop={8}
            style={styles.plusBadge}
            accessibilityRole="button"
            accessibilityLabel="Criar story"
          >
            <Plus size={12} color={colors.white} strokeWidth={3} />
          </Pressable>
        </View>
        <Text style={styles.label} numberOfLines={1}>
          Seu story
        </Text>
      </Pressable>

      {groupedByAuthor.map((story, index) => {
        const ring = story.audience === 'close_friends' ? 'close_friends' : 'normal';

        return (
          <Animated.View key={story.id} entering={FadeInRight.delay(Math.min(index, 6) * 50).duration(motion.base)}>
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/story-viewer',
                  params: { userId: story.user_id, storyId: story.id },
                })
              }
              style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
            >
              <View style={styles.storyAvatarWrap}>
                <Avatar
                  uri={story.author?.avatar_url}
                  name={story.author?.display_name ?? story.author?.username}
                  size={layout.avatarSize.lg}
                  ring={ring}
                />
                {ring === 'close_friends' ? (
                  <View style={styles.starBadge}>
                    <Star size={10} color={colors.white} fill={colors.white} />
                  </View>
                ) : null}
              </View>
              <Text style={styles.label} numberOfLines={1}>
                {story.author?.username ?? 'usuario'}
              </Text>
            </Pressable>
          </Animated.View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    backgroundColor: colors.background,
  },
  container: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  item: {
    alignItems: 'center',
    width: 68,
    gap: spacing.xs,
  },
  itemPressed: { transform: [{ scale: 0.95 }], opacity: 0.9 },
  starBadge: { position: 'absolute', right: 0, bottom: 0, width: 20, height: 20, borderRadius: radius.full, backgroundColor: colors.closeFriends, borderWidth: 2, borderColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  createAvatarWrap: {
    position: 'relative',
  },
  storyAvatarWrap: { position: 'relative' },
  plusBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 20,
    height: 20,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.xs,
    textAlign: 'center',
  },
});
