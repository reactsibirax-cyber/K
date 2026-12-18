import { Tabs } from 'expo-router';
import { Compass, House, MessageCircle, PlusSquare, User } from 'lucide-react-native';
import React from 'react';
import { Platform } from 'react-native';
import { colors, layout, typography } from '@/src/theme/tokens';
export default function TabLayout() {
  return <Tabs screenOptions={{ headerShown: false, tabBarShowLabel: false, tabBarActiveTintColor: colors.textPrimary, tabBarInactiveTintColor: colors.textSecondary, tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.borderSubtle, borderTopWidth: 1, height: Platform.OS === 'ios' ? 82 : layout.tabBarHeight, paddingTop: 9, paddingBottom: Platform.OS === 'ios' ? 24 : 8 }, tabBarIconStyle: { marginTop: 4 }, tabBarLabelStyle: { fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold } }}>
    <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: ({color,size,focused}) => <House size={size + (focused ? 1 : 0)} color={color} strokeWidth={focused ? 2.5 : 1.8} /> }} />
    <Tabs.Screen name="explore" options={{ title: 'Explorar', tabBarIcon: ({color,size}) => <Compass size={size} color={color} strokeWidth={1.8} /> }} />
    <Tabs.Screen name="create" options={{ title: 'Criar', tabBarIcon: ({color,size}) => <PlusSquare size={size+2} color={color} strokeWidth={1.8} /> }} />
    <Tabs.Screen name="directs" options={{ title: 'Mensagens', tabBarIcon: ({color,size}) => <MessageCircle size={size} color={color} strokeWidth={1.8} /> }} />
    <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: ({color,size}) => <User size={size} color={color} strokeWidth={1.8} /> }} />
    <Tabs.Screen name="lives" options={{ href: null }} />
    <Tabs.Screen name="two" options={{ href: null }} />
  </Tabs>;
}
