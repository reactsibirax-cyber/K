import { Tabs } from 'expo-router';
import { Clapperboard, Compass, House, MessageCircle, Plus, User } from 'lucide-react-native';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { colors, layout, typography } from '@/src/theme/tokens';
export default function TabLayout() {
  return <Tabs screenOptions={{ headerShown: false, tabBarShowLabel: false, tabBarActiveTintColor: '#C084FC', tabBarInactiveTintColor: '#8B8991', tabBarStyle: { backgroundColor: '#09080C', borderTopColor: 'rgba(168,85,247,0.2)', borderTopWidth: 1, height: Platform.OS === 'ios' ? 82 : layout.tabBarHeight + 4, paddingTop: 9, paddingBottom: Platform.OS === 'ios' ? 24 : 8 }, tabBarIconStyle: { marginTop: 4 }, tabBarLabelStyle: { fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semibold } }}>
    <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: ({color,size,focused}) => <House size={size + (focused ? 1 : 0)} color={color} strokeWidth={focused ? 2.5 : 1.8} /> }} />
    <Tabs.Screen name="explore" options={{ title: 'Explorar', tabBarIcon: ({color,size}) => <Compass size={size} color={color} strokeWidth={1.8} /> }} />
    <Tabs.Screen name="clips" options={{ title: 'K Clips', tabBarIcon: ({color,size,focused}) => <Clapperboard size={size + (focused ? 1 : 0)} color={color} strokeWidth={focused ? 2.5 : 1.8} /> }} />
    <Tabs.Screen name="create" options={{ title: 'Criar', tabBarIcon: () => <View style={styles.createButton}><Plus size={24} color={colors.white} strokeWidth={2.6} /></View> }} />
    <Tabs.Screen name="directs" options={{ title: 'Mensagens', tabBarIcon: ({color,size}) => <MessageCircle size={size} color={color} strokeWidth={1.8} /> }} />
    <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: ({color,size}) => <User size={size} color={color} strokeWidth={1.8} /> }} />
    <Tabs.Screen name="lives" options={{ href: null }} />
    <Tabs.Screen name="two" options={{ href: null }} />
    <Tabs.Screen name="clips-create" options={{ href: null }} />
  </Tabs>;
}

const styles = StyleSheet.create({ createButton: { width: 43, height: 43, borderRadius: 24, backgroundColor: '#8B25E8', alignItems: 'center', justifyContent: 'center', marginTop: -13, shadowColor: '#A020F0', shadowOpacity: 0.48, shadowRadius: 12, shadowOffset: { width: 0, height: 3 }, elevation: 7 } });
