'use client';

import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import { LandingPage } from './LandingPage';

export function LandingRoute() {
  const router = useRouter();
  const { firebaseUser, isSigningIn, signIn } = useAuth();

  return (
    <LandingPage
      isSignedIn={Boolean(firebaseUser)}
      isSigningIn={isSigningIn}
      onSignIn={() => void signIn()}
      onOpenDashboard={() => router.push('/dashboard')}
      onOpenDocs={() => router.push('/docs')}
    />
  );
}
