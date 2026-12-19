import { usePathname, useRouter } from 'expo-router';
import {
  Clapperboard,
  Compass,
  Heart,
  House,
  Menu,
  Radio,
  Search,
  Send,
  ShieldCheck,
  SquarePlus,
  UserRound,
} from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '@/src/components/Avatar';
import { KLogo } from '@/src/components/KLogo';
import { useAuth } from '@/src/context/AuthContext';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

type Item = {
  key: string;
  label: string;
  href: string;
  icon: typeof House;
  match: (path: string) => boolean;
};

const ITEMS: Item[] = [
  { key: 'home', label: 'Página inicial', href: '/(tabs)', icon: House, match: (p) => p === '/' || p === '/index' },
  { key: 'search', label: 'Pesquisa', href: '/(tabs)/explore', icon: Search, match: (p) => p.startsWith('/explore') },
  { key: 'explore', label: 'Explorar', href: '/radar', icon: Compass, match: (p) => p.startsWith('/radar') },
  { key: 'reels', label: 'Reels', href: '/(tabs)/clips', icon: Clapperboard, match: (p) => p.startsWith('/clips') },
  { key: 'messages', label: 'Mensagens', href: '/(tabs)/directs', icon: Send, match: (p) => p.startsWith('/directs') || p.startsWith('/chat') },
  { key: 'notifications', label: 'Notificações', href: '/notifications', icon: Heart, match: (p) => p.startsWith('/notifications') },
  { key: 'create', label: 'Criar', href: '/(tabs)/create', icon: SquarePlus, match: (p) => p.startsWith('/create') },
  { key: 'lives', label: 'Lives', href: '/(tabs)/lives', icon: Radio, match: (p) => p.startsWith('/lives') || p.startsWith('/live/') },
];

/** Menu lateral fixo do computador, no estilo do Instagram web, com a identidade do K. */
export function DesktopSidebar({ compact }: { compact: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const { profile } = useAuth();
  const onProfile = pathname.startsWith('/profile');

  const renderRow = (key: string, label: string, active: boolean, onPress: () => void, icon: React.ReactNode) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
        styles.row,
        compact && styles.rowCompact,
        (hovered || pressed) && styles.rowHover,
      ]}
    >
      {icon}
      {compact ? null : <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>{label}</Text>}
    </Pressable>
  );

  return (
    <View style={[styles.root, compact ? styles.rootCompact : styles.rootFull]}>
      <Pressable onPress={() => router.push('/(tabs)')} accessibilityLabel="K — Página inicial" style={[styles.logo, compact && styles.logoCompact]}>
        <KLogo size={compact ? 34 : 38} />
      </Pressable>

      <View style={styles.list}>
        {ITEMS.map((item) => {
          const active = item.match(pathname);
          const Icon = item.icon;
          return renderRow(
            item.key,
            item.label,
            active,
            () => router.push(item.href as never),
            <Icon size={26} color={colors.textPrimary} strokeWidth={active ? 2.5 : 1.7} />,
          );
        })}
        {renderRow(
          'profile',
          'Perfil',
          onProfile,
          () => router.push('/(tabs)/profile'),
          profile ? (
            <View style={[styles.profileAvatar, onProfile && styles.profileAvatarActive]}>
              <Avatar uri={profile.avatar_url} name={profile.display_name ?? profile.username} size={26} ring="none" />
            </View>
          ) : <UserRound size={26} color={colors.textPrimary} strokeWidth={onProfile ? 2.5 : 1.7} />,
        )}
      </View>

      <View style={styles.footer}>
        {profile?.is_admin ? renderRow('admin', 'Painel admin', pathname.startsWith('/admin'), () => router.push('/admin' as never), <ShieldCheck size={26} color={colors.accentBright} strokeWidth={1.8} />) : null}
        {renderRow('more', 'Configurações', pathname.startsWith('/account-settings'), () => router.push('/account-settings' as never), <Menu size={26} color={colors.textPrimary} strokeWidth={1.7} />)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    height: '100%',
    backgroundColor: colors.background,
    borderRightWidth: 1,
    borderRightColor: colors.borderSubtle,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  rootFull: { width: 244 },
  rootCompact: { width: 76, alignItems: 'center' },
  logo: { height: 64, justifyContent: 'center', paddingHorizontal: spacing.md, marginBottom: spacing.sm },
  logoCompact: { paddingHorizontal: 0, alignItems: 'center' },
  list: { gap: 4, flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, height: 50, paddingHorizontal: spacing.md, borderRadius: radius.md },
  rowCompact: { width: 52, justifyContent: 'center', paddingHorizontal: 0 },
  rowHover: { backgroundColor: colors.surfaceElevated },
  label: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.regular },
  labelActive: { fontWeight: typography.fontWeight.bold },
  profileAvatar: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  profileAvatarActive: { borderColor: colors.white },
  footer: { paddingTop: spacing.md },
});
