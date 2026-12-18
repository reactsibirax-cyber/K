import { Heart, MessageCircle, Plus, Sparkles } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

export function AuthMobileBrand({ subtitle }: { subtitle: string }) {
  return (
    <View style={styles.mobileBrand}>
      <Text style={styles.mobileWordmark}>K</Text>
      <Text style={styles.mobileSubtitle}>{subtitle}</Text>
    </View>
  );
}

export function AuthDesktopShowcase() {
  return (
    <View style={styles.showcase}>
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
        <Text style={styles.desktopWordmark}>K</Text>
        <Text style={styles.heroSubtitle}>Conecte-se, compartilhe{ '\n' }e viva histórias.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mobileBrand: { alignItems: 'center', gap: 3, marginBottom: spacing.sm },
  mobileWordmark: { color: '#E4E4E7', fontSize: 92, lineHeight: 100, fontWeight: '900', letterSpacing: -8, textShadowColor: 'rgba(228,228,231,0.16)', textShadowRadius: 18, textShadowOffset: { width: 0, height: 0 } },
  mobileSubtitle: { color: '#B7B3BF', fontSize: typography.fontSize.md, textAlign: 'center' },
  showcase: { flex: 1.15, minHeight: 560, maxWidth: 790, position: 'relative', overflow: 'hidden', justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderColor: 'rgba(168,85,247,0.14)' },
  heroContent: { alignItems: 'center', zIndex: 2 },
  desktopWordmark: { color: '#E4E4E7', fontSize: 180, lineHeight: 190, fontWeight: '900', letterSpacing: -18, textShadowColor: 'rgba(228,228,231,0.14)', textShadowRadius: 24, textShadowOffset: { width: 0, height: 0 } },
  heroSubtitle: { color: '#B7B3BF', textAlign: 'center', fontSize: 18, lineHeight: 27, marginTop: spacing.lg },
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
