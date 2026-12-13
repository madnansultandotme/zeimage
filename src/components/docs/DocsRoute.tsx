'use client';

import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import { DocsPage } from './DocsPage';

export function DocsRoute() {
  const router = useRouter();
  const { firebaseUser, isSigningIn, signIn } = useAuth();

  return (
    <DocsPage
      isSignedIn={Boolean(firebaseUser)}
      isSigningIn={isSigningIn}
      onBack={() => router.push(firebaseUser ? '/dashboard' : '/')}
      onOpenDashboard={() => router.push('/dashboard')}
      onSignIn={() => void signIn()}
    />
  );
}
