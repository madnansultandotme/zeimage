'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { User } from 'firebase/auth';
import { configureRootFolder } from '@/lib/api-client';
import {
  fetchUserStorageConnection,
  googleSignIn,
  initAuth,
  logout,
  syncUserProfile,
} from '@/lib/firebase';
import type { UserProfile } from '@/types/domain';
import { useToast } from '@/components/ui/Toast';

interface AuthContextValue {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  /** True when this browser session holds a Google Drive access token. */
  driveConnected: boolean;
  isSigningIn: boolean;
  /** False until Firebase has reported the initial auth state. */
  authReady: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  setDriveConnected: (connected: boolean) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>.');
  return ctx;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();
  const router = useRouter();

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [driveConnected, setDriveConnected] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const signInInFlight = useRef(false);

  useEffect(() => {
    return initAuth(async (user, driveToken) => {
      setFirebaseUser(user);
      setDriveConnected(Boolean(driveToken));

      if (!user) {
        setUserProfile(null);
        setAuthReady(true);
        return;
      }
      try {
        setUserProfile(await syncUserProfile(user));
      } catch (err) {
        console.error('Failed to sync profile:', err);
      } finally {
        setAuthReady(true);
      }
    });
  }, []);

  const signIn = useCallback(async () => {
    if (signInInFlight.current) return;
    signInInFlight.current = true;
    setIsSigningIn(true);
    try {
      const { user } = await googleSignIn();
      setFirebaseUser(user);
      setDriveConnected(true);
      setUserProfile(await syncUserProfile(user));
      setAuthReady(true);

      // Provision the default ImageVault root folder on first sign-in.
      const connection = await fetchUserStorageConnection(user.uid);
      if (!connection?.rootFolderId || connection.status === 'disconnected') {
        try {
          await configureRootFolder({ mode: 'ensure_default', folderName: 'ImageVault' });
        } catch {
          // The user can choose a folder later in Settings → Storage.
        }
      }

      router.push('/dashboard');
      toast({ title: 'Connected to Google Drive', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Sign in cancelled or failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      signInInFlight.current = false;
      setIsSigningIn(false);
    }
  }, [router, toast]);

  const signOut = useCallback(async () => {
    await logout();
    setFirebaseUser(null);
    setUserProfile(null);
    setDriveConnected(false);
    router.push('/');
    toast({ title: 'Signed out', variant: 'info' });
  }, [router, toast]);

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      userProfile,
      driveConnected,
      isSigningIn,
      authReady,
      signIn,
      signOut,
      setDriveConnected,
    }),
    [firebaseUser, userProfile, driveConnected, isSigningIn, authReady, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
