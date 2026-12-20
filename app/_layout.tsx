import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import 'react-native-reanimated';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KLogo } from '@/src/components/KLogo';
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
  const [logoIn] = useState(() => new Animated.Value(0));
  const [splashOpacity] = useState(() => new Animated.Value(1));
  const [splashGone, setSplashGone] = useState(false);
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
    AccessibilityInfo.isReduceMotionEnabled().then(setReducedMotion).catch(() => undefined);
  }, []);

  // Abertura: só o K grande surge, e depois esvanece revelando o feed.
  useEffect(() => {
    Animated.timing(logoIn, {
      toValue: 1,
      duration: reducedMotion ? 0 : 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    const timer = setTimeout(() => setIntroFinished(true), reducedMotion ? 150 : 1200);
    return () => clearTimeout(timer);
  }, [logoIn, reducedMotion]);

  const splashReady = !loading && introFinished;
  useEffect(() => {
    if (!splashReady) return;
    Animated.timing(splashOpacity, {
      toValue: 0,
      duration: reducedMotion ? 0 : 520,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => { if (finished) setSplashGone(true); });
  }, [reducedMotion, splashOpacity, splashReady]);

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

  const mfaGate = Boolean(profile && session && sessionConfirmed && mfaReadyFor !== session.user.id);

  const navigator = (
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
      <Stack.Screen name="superfan" options={{ headerShown: false, animation: 'fade_from_bottom' }} />
      <Stack.Screen name="highlight-viewer" options={{ headerShown: false, animation: 'fade' }} />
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

  return (
    <View style={styles.root}>
      {loading ? null : mfaGate ? (
        <View style={styles.gate}><ActivityIndicator size="large" color={colors.accent} /></View>
      ) : navigator}
      {splashGone ? null : (
        <Animated.View pointerEvents={splashReady ? 'none' : 'auto'} style={[styles.splash, { opacity: splashOpacity }]}>
          <Animated.View style={{ opacity: logoIn, transform: [{ scale: logoIn.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }}>
            <KLogo size={132} />
          </Animated.View>
        </Animated.View>
      )}
    </View>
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
  root: { flex: 1, backgroundColor: colors.background },
  gate: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  splash: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center', zIndex: 100 },
});
