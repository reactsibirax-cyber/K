import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import 'react-native-reanimated';
import { AccessibilityInfo, ActivityIndicator, Animated, Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/src/context/AuthContext';
import { mfaService } from '@/src/services/mfaService';
import { colors } from '@/src/theme/tokens';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { profile, session, sessionConfirmed, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const [pulse] = useState(() => new Animated.Value(0));
  const [arrival] = useState(() => new Animated.Value(0));
  const [flare] = useState(() => new Animated.Value(0));
  const [reducedMotion, setReducedMotion] = useState(false);
  const [introFinished, setIntroFinished] = useState(false);
  const [mfaReadyFor, setMfaReadyFor] = useState<string | null>(null);
  const [mfaMustChallenge, setMfaMustChallenge] = useState(false);

  useEffect(() => {
    if (!session || !profile || !sessionConfirmed) return;
    let active = true;
    setMfaReadyFor(null);
    void mfaService.getStatus().then((status) => {
      if (!active) return;
      setMfaMustChallenge(status.requiresChallenge);
      setMfaReadyFor(session.user.id);
    }).catch(() => {
      if (!active) return;
      // Fail closed: do not enter the app if the account's second-factor state
      // cannot be confirmed from Supabase.
      setMfaMustChallenge(true);
      setMfaReadyFor(session.user.id);
    });
    return () => { active = false; };
  }, [profile?.id, session?.access_token, session?.user.id, sessionConfirmed]);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReducedMotion(enabled);
    }).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      arrival.setValue(1);
      flare.setValue(0);
      const frame = requestAnimationFrame(() => setIntroFinished(true));
      return () => cancelAnimationFrame(frame);
    }
    const entrance = Animated.sequence([
      Animated.parallel([
        Animated.timing(arrival, { toValue: 1, duration: 760, useNativeDriver: true }),
        Animated.sequence([
          Animated.delay(380),
          Animated.timing(flare, { toValue: 1, duration: 150, useNativeDriver: true }),
          Animated.timing(flare, { toValue: 0, duration: 520, useNativeDriver: true }),
        ]),
      ]),
    ]);
    entrance.start(({ finished }) => {
      if (finished) setIntroFinished(true);
    });
    return () => entrance.stop();
  }, [arrival, flare, reducedMotion]);

  useEffect(() => {
    if (!loading || reducedMotion) return;
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 850, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 850, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [loading, pulse, reducedMotion]);

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === '(auth)' || segments[0] === 'auth';
    const inMfaScreen = segments[0] === 'mfa';
    const inProfileSetup = String(segments[1] ?? '') === 'complete-profile';
    if (!profile && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (profile?.profile_completed === false && !inProfileSetup) {
      router.replace('/(auth)/complete-profile' as never);
    } else if (profile?.profile_completed !== false && inProfileSetup) {
      router.replace('/(tabs)' as never);
    } else if (profile && session && !sessionConfirmed && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (profile && session && sessionConfirmed && mfaReadyFor !== session.user.id) {
      return;
    } else if (profile && session && sessionConfirmed && mfaMustChallenge && !inMfaScreen) {
      router.replace('/mfa?mode=challenge');
    } else if (profile && inAuthGroup && !inProfileSetup && (!session || sessionConfirmed) && !mfaMustChallenge) {
      router.replace('/(tabs)');
    }
  }, [loading, mfaMustChallenge, mfaReadyFor, profile, router, segments, session, sessionConfirmed]);

  if (loading || !introFinished) {
    return (
      <View style={styles.loadingScreen}>
        <Animated.View style={[styles.brandGlow, { opacity: Animated.add(flare.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.72] }), pulse.interpolate({ inputRange: [0, 1], outputRange: [0, 0.12] })), transform: [{ scale: Animated.add(flare.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1.55] }), pulse.interpolate({ inputRange: [0, 1], outputRange: [0, 0.08] })) }] }]} />
        <Animated.View style={[styles.brandIconFrame, {
          opacity: arrival,
          transform: [
            { perspective: 900 },
            { translateY: arrival.interpolate({ inputRange: [0, 1], outputRange: [-96, 0] }) },
            { rotateX: arrival.interpolate({ inputRange: [0, 1], outputRange: ['-46deg', '0deg'] }) },
            { rotateY: arrival.interpolate({ inputRange: [0, 1], outputRange: ['-22deg', '0deg'] }) },
            { scale: arrival.interpolate({ inputRange: [0, 0.72, 1], outputRange: [0.55, 1.16, 1] }) },
          ],
        }]}>
          <Image source={require('../assets/images/k-app-icon.png')} style={styles.brandIcon} />
        </Animated.View>
        <Text style={styles.loadingTagline}>Conecte-se com o mundo</Text>
        <View style={styles.loadingDots}><View style={styles.loadingDot} /><View style={[styles.loadingDot, styles.loadingDotSecond]} /><View style={[styles.loadingDot, styles.loadingDotThird]} /></View>
      </View>
    );
  }

  if (profile && session && sessionConfirmed && mfaReadyFor !== session.user.id) {
    return <View style={styles.loadingScreen}><ActivityIndicator size="large" color={colors.accent} /><Text style={styles.loadingTagline}>Verificando a segurança da conta…</Text></View>;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        animationDuration: 220,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)/complete-profile" options={{ headerShown: false, animation: 'fade_from_bottom' }} />
      <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="radar" options={{ headerShown: false }} />
      <Stack.Screen name="communities" options={{ headerShown: false }} />
      <Stack.Screen name="community-admin" options={{ headerShown: false }} />
      <Stack.Screen name="user/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="notifications" options={{ headerShown: false }} />
      <Stack.Screen
        name="story-viewer"
        options={{ headerShown: false, presentation: 'fullScreenModal' }}
      />
      <Stack.Screen
        name="create-story"
        options={{ headerShown: false, presentation: 'modal' }}
      />
      <Stack.Screen name="close-friends" options={{ headerShown: false }} />
      <Stack.Screen name="account-settings" options={{ headerShown: false }} />
      <Stack.Screen name="mfa" options={{ headerShown: false, animation: 'fade_from_bottom' }} />
      <Stack.Screen name="verification-request" options={{ headerShown: false, animation: 'fade_from_bottom' }} />
      <Stack.Screen name="admin" options={{ headerShown: false, animation: 'fade_from_bottom' }} />
      <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
      <Stack.Screen
        name="live/[id]"
        options={{ headerShown: false, presentation: 'fullScreenModal' }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  brandGlow: { position: 'absolute', width: 190, height: 190, borderRadius: 95, backgroundColor: colors.accent, opacity: 0.5 },
  brandIconFrame: { width: 82, height: 82, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', shadowColor: colors.accent, shadowOpacity: 0.52, shadowRadius: 26, elevation: 14 },
  brandIcon: { width: '100%', height: '100%' },
  loadingTagline: { color: '#A1A1AA', fontSize: 14 },
  loadingDots: { flexDirection: 'row', gap: 6, marginTop: 22 },
  loadingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  loadingDotSecond: { backgroundColor: '#C084FC' },
  loadingDotThird: { backgroundColor: '#EC4899' },
});


