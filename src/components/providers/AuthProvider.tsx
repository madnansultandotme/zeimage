'use client';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { User } from 'firebase/auth';
import { DRIVE_DISCONNECTED_EVENT, startDriveConnect } from '@/lib/api-client';
import {
  fetchDriveConnected,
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
  /** True when the user has authorized Google Drive and the server holds a refresh token for them. */
  driveConnected: boolean;
  isSigningIn: boolean;
  /** False until Firebase and the Drive connection state have been loaded. */
  authReady: boolean;
  /** Signs in with Google. Sends first-time users on to the one-time Drive authorization. */
  signIn: () => Promise<void>;
  /** Starts (or repeats) the one-time Google Drive authorization. Redirects to Google. */
  connectDrive: () => Promise<void>;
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
  const connectInFlight = useRef(false);

  useEffect(() => {
    return initAuth(async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setDriveConnected(false);
        setUserProfile(null);
        setAuthReady(true);
        return;
      }
      try {
        const [profile, connected] = await Promise.all([syncUserProfile(user), fetchDriveConnected(user.uid)]);
        setUserProfile(profile);
        setDriveConnected(connected);
      } catch (err) {
        console.error('Failed to load profile or Drive connection:', err);
      } finally {
        setAuthReady(true);
      }
    });
  }, []);

  // The server reports that the stored Drive authorization was revoked or expired.
  useEffect(() => {
    const onDisconnected = () => setDriveConnected(false);
    window.addEventListener(DRIVE_DISCONNECTED_EVENT, onDisconnected);
    return () => window.removeEventListener(DRIVE_DISCONNECTED_EVENT, onDisconnected);
  }, []);

  const connectDrive = useCallback(async () => {
    if (connectInFlight.current) return;
    connectInFlight.current = true;
    try {
      window.location.assign(await startDriveConnect());
    } catch (err) {
      connectInFlight.current = false;
      toast({
        title: 'Unable to connect Google Drive',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  }, [toast]);

  const signIn = useCallback(async () => {
    if (signInInFlight.current) return;
    signInInFlight.current = true;
    setIsSigningIn(true);
    try {
      const { user } = await googleSignIn();
      setFirebaseUser(user);
      const [profile, connected] = await Promise.all([syncUserProfile(user), fetchDriveConnected(user.uid)]);
      setUserProfile(profile);
      setDriveConnected(connected);
      setAuthReady(true);
      if (!connected) {
        // First time (or after disconnecting): authorize Drive once. The page navigates away to Google.
        await connectDrive();
        return;
      }
      router.push('/dashboard');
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
  }, [connectDrive, router, toast]);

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
      connectDrive,
      signOut,
      setDriveConnected,
    }),
    [firebaseUser, userProfile, driveConnected, isSigningIn, authReady, signIn, connectDrive, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
