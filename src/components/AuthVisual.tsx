import { Heart, MessageCircle, Plus, Sparkles } from 'lucide-react-native';
import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { spacing, typography } from '@/src/theme/tokens';

export function AuthMobileBrand({ subtitle }: { subtitle: string }) {
  return (
    <View style={styles.mobileBrand}>
      <View style={styles.mobileMarkWrap}>
        <View pointerEvents="none" style={styles.mobileGlow} />
        <Image source={require('../../assets/images/favicon-k.png')} style={styles.mobileMark} contentFit="contain" accessibilityLabel="K" />
      </View>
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
        <Image source={require('../../assets/images/favicon-k.png')} style={styles.desktopMark} contentFit="contain" accessibilityLabel="K" />
        <Text style={styles.heroSubtitle}>Conecte-se, compartilhe{ '\n' }e viva histórias.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mobileBrand: { alignItems: 'center', gap: 3, marginBottom: spacing.sm },
  mobileMarkWrap: { width: 86, height: 86, alignItems: 'center', justifyContent: 'center' },
  mobileGlow: { position: 'absolute', width: 76, height: 76, borderRadius: 38, backgroundColor: '#8B22E8', opacity: 0.18, shadowColor: '#A855F7', shadowOpacity: 0.8, shadowRadius: 28, elevation: 8 },
  mobileMark: { width: 78, height: 78, borderRadius: 20 },
  mobileSubtitle: { color: '#B7B3BF', fontSize: typography.fontSize.md, textAlign: 'center' },
  showcase: { flex: 1.15, minHeight: 560, maxWidth: 790, position: 'relative', overflow: 'hidden', justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderColor: 'rgba(168,85,247,0.14)' },
  heroContent: { alignItems: 'center', zIndex: 2 },
  desktopMark: { width: 156, height: 156, borderRadius: 30, shadowColor: '#A855F7', shadowOpacity: 0.32, shadowRadius: 32, elevation: 10 },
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
