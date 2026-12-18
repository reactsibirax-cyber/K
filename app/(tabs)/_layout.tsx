import { Tabs } from 'expo-router';
import { Clapperboard, Compass, House, Plus, UserRound } from 'lucide-react-native';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { colors, layout, typography } from '@/src/theme/tokens';
export default function TabLayout() {
  return <Tabs screenOptions={{ headerShown: false, tabBarShowLabel: false, tabBarActiveTintColor: '#C084FC', tabBarInactiveTintColor: '#D4D4D8', tabBarStyle: { backgroundColor: 'rgba(12,12,15,0.98)', borderTopColor: 'rgba(255,255,255,0.12)', borderTopWidth: 1, height: Platform.OS === 'ios' ? 82 : layout.tabBarHeight + 4, paddingTop: 9, paddingBottom: Platform.OS === 'ios' ? 24 : 8 }, tabBarIconStyle: { marginTop: 4 }, tabBarLabelStyle: { fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold } }}>
    <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: ({color,size,focused}) => <House size={size + (focused ? 1 : 0)} color={color} strokeWidth={focused ? 2.2 : 1.6} /> }} />
    <Tabs.Screen name="explore" options={{ title: 'Explorar', tabBarIcon: ({color,size}) => <Compass size={size} color={color} strokeWidth={1.6} /> }} />
    <Tabs.Screen name="create" options={{ title: 'Criar', tabBarIcon: () => <View style={styles.createButton}><Plus size={24} color={colors.white} strokeWidth={2.3} /></View> }} />
    <Tabs.Screen name="clips" options={{ title: 'K Vídeos', tabBarIcon: ({color,size,focused}) => <Clapperboard size={size + (focused ? 1 : 0)} color={color} strokeWidth={focused ? 2.2 : 1.6} /> }} />
    <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: ({color,size}) => <UserRound size={size} color={color} strokeWidth={1.6} /> }} />
    <Tabs.Screen name="directs" options={{ href: null }} />
    <Tabs.Screen name="lives" options={{ href: null }} />
    <Tabs.Screen name="two" options={{ href: null }} />
    <Tabs.Screen name="clips-create" options={{ href: null }} />
  </Tabs>;
}

const styles = StyleSheet.create({ createButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#8B25E8', alignItems: 'center', justifyContent: 'center', marginTop: -11, shadowColor: '#A020F0', shadowOpacity: 0.36, shadowRadius: 10, shadowOffset: { width: 0, height: 2 }, elevation: 6 } });
