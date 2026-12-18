import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { ProfileView } from '@/src/components/ProfileView';

export default function UserProfileScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  useEffect(() => {
    if (!id) {
      router.back();
    }
  }, [id, router]);

  if (!id) {
    return null;
  }

  return <ProfileView userId={id} showBackButton />;
}
