import { Heart, MessageCircle, Plus, Sparkles } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { KLogo } from '@/src/components/KLogo';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

export function AuthMobileBrand({ subtitle }: { subtitle: string }) {
  return (
    <View style={styles.mobileBrand}>
      <View style={styles.logoGlow}><KLogo size={76} tone="purple" /></View>
      <Text style={styles.brandTitle}>K</Text>
      <Text style={styles.mobileSubtitle}>{subtitle}</Text>
    </View>
  );
}

export function AuthDesktopShowcase() {
  return (
    <View style={styles.showcase}>
      <View style={styles.glowTop} />
      <View style={styles.glowBottom} />
      <View style={[styles.floatCard, styles.floatCardTop]}>
        <View style={styles.skeletonAvatar} />
        <View style={styles.skeletonLines}><View style={styles.skeletonLong} /><View style={styles.skeletonShort} /></View>
        <Heart size={18} color="#C084FC" fill="#A855F7" />
      </View>
      <View style={[styles.floatCard, styles.floatPost]}>
        <View style={styles.postPhoto}><Sparkles size={25} color="#D8B4FE" /></View>
        <View style={styles.postMeta}><View style={styles.skeletonAvatarSmall} /><View style={styles.skeletonLong} /></View>
        <View style={styles.postActions}><Heart size={14} color="#C084FC" /><MessageCircle size={14} color="#A1A1AA" /><Plus size={14} color="#A1A1AA" /></View>
      </View>
      <View style={[styles.floatCard, styles.floatMessage]}>
        <View style={styles.skeletonAvatar} />
        <View style={styles.skeletonLines}><View style={styles.skeletonLong} /><View style={styles.skeletonShort} /></View>
        <MessageCircle size={17} color="#C084FC" />
      </View>
      <View style={styles.heroContent}>
        <View style={styles.heroLogo}><KLogo size={140} tone="purple" /></View>
        <Text style={styles.heroTitle}>K</Text>
        <Text style={styles.heroSubtitle}>Conecte-se, compartilhe{ '\n' }e viva histórias.</Text>
      </View>
      <View style={styles.purpleOrbOne} /><View style={styles.purpleOrbTwo} />
    </View>
  );
}

const styles = StyleSheet.create({
  mobileBrand: { alignItems: 'center', gap: 3, marginBottom: spacing.sm },
  logoGlow: { padding: 3, borderRadius: radius.full, shadowColor: '#A855F7', shadowOpacity: 0.48, shadowRadius: 24, shadowOffset: { width: 0, height: 4 } },
  brandTitle: { color: colors.white, fontSize: 30, lineHeight: 34, fontWeight: typography.fontWeight.extrabold },
  mobileSubtitle: { color: '#B7B3BF', fontSize: typography.fontSize.md, textAlign: 'center' },
  showcase: { flex: 1.15, minHeight: 560, maxWidth: 790, position: 'relative', overflow: 'hidden', justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderColor: 'rgba(168,85,247,0.14)' },
  heroContent: { alignItems: 'center', zIndex: 2 },
  heroLogo: { shadowColor: '#9333EA', shadowOpacity: 0.8, shadowRadius: 30, shadowOffset: { width: 0, height: 0 } },
  heroTitle: { color: colors.white, fontSize: 38, fontWeight: typography.fontWeight.extrabold, marginTop: spacing.md },
  heroSubtitle: { color: '#B7B3BF', textAlign: 'center', fontSize: 18, lineHeight: 27, marginTop: spacing.sm },
  glowTop: { position: 'absolute', top: 40, left: '15%', width: 300, height: 300, borderRadius: 200, backgroundColor: 'rgba(126,34,206,0.12)' },
  glowBottom: { position: 'absolute', bottom: -150, left: '30%', width: 560, height: 360, borderRadius: 300, backgroundColor: 'rgba(147,51,234,0.22)' },
  purpleOrbOne: { position: 'absolute', top: '34%', left: '17%', width: 30, height: 30, borderRadius: 20, backgroundColor: 'rgba(168,85,247,0.42)' },
  purpleOrbTwo: { position: 'absolute', bottom: '23%', right: '16%', width: 20, height: 20, borderRadius: 20, backgroundColor: 'rgba(192,132,252,0.5)' },
  floatCard: { position: 'absolute', zIndex: 1, backgroundColor: 'rgba(30,27,38,0.82)', borderColor: 'rgba(196,181,253,0.13)', borderWidth: 1, borderRadius: 13, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 9, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  floatCardTop: { top: '17%', left: '10%', width: 174 },
  floatMessage: { top: '26%', right: '9%', width: 172 },
  floatPost: { bottom: '14%', left: '13%', width: 184, flexDirection: 'column', alignItems: 'stretch', transform: [{ rotate: '-5deg' }] },
  skeletonAvatar: { width: 27, height: 27, borderRadius: 20, backgroundColor: '#55416D' },
  skeletonAvatarSmall: { width: 18, height: 18, borderRadius: 10, backgroundColor: '#705091' },
  skeletonLines: { flex: 1, gap: 5 },
  skeletonLong: { height: 5, flex: 1, borderRadius: 5, backgroundColor: '#5B5365' },
  skeletonShort: { height: 4, width: '58%', borderRadius: 5, backgroundColor: '#403B48' },
  postPhoto: { height: 75, borderRadius: 8, backgroundColor: '#3B2257', alignItems: 'center', justifyContent: 'center' },
  postMeta: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 10 },
  postActions: { flexDirection: 'row', gap: 10, marginTop: 10 },
});
