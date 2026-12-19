import { Tabs } from 'expo-router';
import { Clapperboard, Compass, House, Plus, UserRound } from 'lucide-react-native';
import React from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import Svg, { Polygon } from 'react-native-svg';
import { DesktopSidebar } from '@/src/components/DesktopSidebar';
import { colors, glow, layout, motion } from '@/src/theme/tokens';

/** Ícone da aba com um ponto roxo que aparece na aba ativa. */
function TabIcon({ focused, children }: { focused: boolean; children: React.ReactNode }) {
  const dot = useAnimatedStyle(() => ({
    opacity: withTiming(focused ? 1 : 0, { duration: motion.fast }),
    transform: [{ scale: withTiming(focused ? 1 : 0.4, { duration: motion.fast }) }],
  }));
  return (
    <View style={styles.iconWrap}>
      {children}
      <Animated.View style={[styles.dot, dot]} />
    </View>
  );
}

/** Botão central de criar: hexágono roxo com brilho. */
function CreateHex() {
  return (
    <View style={styles.createWrap}>
      <Svg width={46} height={46} viewBox="0 0 46 46" style={StyleSheet.absoluteFill}>
        <Polygon points="23,2 41,12.5 41,33.5 23,44 5,33.5 5,12.5" fill={colors.accent} />
      </Svg>
      <Plus size={22} color={colors.white} strokeWidth={2.4} />
    </View>
  );
}

export default function TabLayout() {
  const { width } = useWindowDimensions();
  // No computador (navegador largo) o menu fica na lateral, como no Instagram web.
  const desktop = Platform.OS === 'web' && width >= 900;
  return (
    <View style={styles.shell}>
      {desktop ? <DesktopSidebar compact={width < 1264} /> : null}
      <View style={styles.content}>
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarActiveTintColor: colors.white,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: desktop ? { display: 'none' } : {
          backgroundColor: colors.background,
          borderTopColor: colors.borderSubtle,
          borderTopWidth: 1,
          height: Platform.OS === 'ios' ? 82 : layout.tabBarHeight + 4,
          paddingTop: 8,
          paddingBottom: Platform.OS === 'ios' ? 24 : 8,
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: ({ color, size, focused }) => <TabIcon focused={focused}><House size={size} color={color} strokeWidth={focused ? 2.2 : 1.6} /></TabIcon> }} />
      <Tabs.Screen name="explore" options={{ title: 'Explorar', tabBarIcon: ({ color, size, focused }) => <TabIcon focused={focused}><Compass size={size} color={color} strokeWidth={focused ? 2.2 : 1.6} /></TabIcon> }} />
      <Tabs.Screen name="create" options={{ title: 'Criar', tabBarIcon: () => <CreateHex /> }} />
      <Tabs.Screen name="clips" options={{ title: 'K Vídeos', tabBarIcon: ({ color, size, focused }) => <TabIcon focused={focused}><Clapperboard size={size} color={color} strokeWidth={focused ? 2.2 : 1.6} /></TabIcon> }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: ({ color, size, focused }) => <TabIcon focused={focused}><UserRound size={size} color={color} strokeWidth={focused ? 2.2 : 1.6} /></TabIcon> }} />
      <Tabs.Screen name="directs" options={{ href: null }} />
      <Tabs.Screen name="lives" options={{ href: null }} />
      <Tabs.Screen name="two" options={{ href: null }} />
      <Tabs.Screen name="clips-create" options={{ href: null }} />
    </Tabs>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row', backgroundColor: colors.background },
  content: { flex: 1 },
  iconWrap: { alignItems: 'center', justifyContent: 'center', height: 32, width: 40 },
  dot: { position: 'absolute', bottom: -8, width: 4, height: 4, borderRadius: 2, backgroundColor: colors.accent },
  createWrap: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', marginTop: -10, ...glow },
});
