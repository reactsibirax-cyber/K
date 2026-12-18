import { useRouter } from 'expo-router';
import { Flame, Plus } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '@/src/components/Avatar';
import { useAuth } from '@/src/context/AuthContext';
import { socialService } from '@/src/services/socialService';
import { colors, layout, radius, spacing, typography } from '@/src/theme/tokens';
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
            ring={ownStory ? (ownStory.audience === 'close_friends' ? 'close_friends' : ownStory.viewed_by_me ? 'normal' : 'gradient') : 'none'}
          />
          {ownStory ? <StoryFlameBadge /> : null}
          <View style={styles.plusBadge}>
            <Plus size={12} color={colors.white} strokeWidth={3} />
          </View>
        </View>
        <Text style={styles.label} numberOfLines={1}>
          Seu story
        </Text>
      </Pressable>

      {groupedByAuthor.map((story) => {
        const ring =
          story.audience === 'close_friends'
            ? 'close_friends'
            : story.viewed_by_me
              ? 'normal'
              : 'gradient';

        return (
          <Pressable
            key={story.id}
            onPress={() =>
              router.push({
                pathname: '/story-viewer',
                params: { userId: story.user_id, storyId: story.id },
              })
            }
            style={styles.item}
          >
            <View style={styles.storyAvatarWrap}>
              <Avatar
                uri={story.author?.avatar_url}
                name={story.author?.display_name ?? story.author?.username}
                size={layout.avatarSize.lg}
                ring={ring}
              />
              <StoryFlameBadge />
            </View>
            <Text style={styles.label} numberOfLines={1}>
              {story.author?.username ?? 'usuario'}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function StoryFlameBadge() {
  return (
    <View style={styles.flameBadge} accessibilityLabel="Story ativo">
      <Flame size={11} color="#D8B4FE" fill="#A855F7" strokeWidth={2.5} />
    </View>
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
  createAvatarWrap: {
    position: 'relative',
  },
  storyAvatarWrap: { position: 'relative' },
  flameBadge: {
    position: 'absolute',
    top: -1,
    right: -2,
    width: 19,
    height: 19,
    borderRadius: radius.full,
    backgroundColor: '#21152B',
    borderWidth: 1.5,
    borderColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#A855F7',
    shadowOpacity: 0.75,
    shadowRadius: 5,
    elevation: 3,
  },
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
