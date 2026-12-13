'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, Loader2 } from 'lucide-react';
import { completeDriveConnect, configureRootFolder } from '@/lib/api-client';
import { fetchUserStorageConnection } from '@/lib/firebase';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/ui/Toast';

/**
 * Landing page for Google's OAuth redirect. Hands the one-time `code` to the server, which stores an
 * encrypted refresh token so Drive stays connected across reloads, devices and token expiry.
 */
export function DriveCallbackView() {
  const router = useRouter();
  const params = useSearchParams();
  const { toast } = useToast();
  const { authReady, firebaseUser, setDriveConnected } = useAuth();
  const started = useRef(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  const googleError = params.get('error');
  const code = params.get('code');
  const state = params.get('state');

  // Problems that are already known from the URL or sign-in state need no effect.
  let error = requestError;
  if (googleError) {
    error =
      googleError === 'access_denied'
        ? 'Google Drive access was not granted. ZeImage needs it to store your images.'
        : `Google returned an error: ${googleError}.`;
  } else if (!code || !state) {
    error = 'The Google response was incomplete. Please try connecting again.';
  } else if (authReady && !firebaseUser) {
    error = 'You are signed out. Sign in first, then connect Google Drive.';
  }

  useEffect(() => {
    if (!authReady || !firebaseUser || !code || !state || googleError || started.current) return;
    started.current = true;

    void (async () => {
      try {
        await completeDriveConnect(code, state);
        setDriveConnected(true);
        // Provision the default ZeImage root folder the first time Drive is connected.
        const connection = await fetchUserStorageConnection(firebaseUser.uid);
        if (!connection?.rootFolderId || connection.status === 'disconnected') {
          try {
            await configureRootFolder({ mode: 'ensure_default', folderName: 'ZeImage' });
          } catch {
            // The user can choose a folder later in Settings → Storage.
          }
        }
        toast({ title: 'Google Drive connected', variant: 'success' });
        router.replace('/dashboard');
      } catch (err) {
        setRequestError(err instanceof Error ? err.message : 'Unable to connect Google Drive. Please try again.');
      }
    })();
  }, [authReady, firebaseUser, code, state, googleError, router, setDriveConnected, toast]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        {error ? (
          <>
            <AlertCircle className="mx-auto h-8 w-8 text-red-600" aria-hidden />
            <h1 className="mt-3 text-base font-semibold text-slate-900">Google Drive was not connected</h1>
            <p className="mt-2 text-sm text-slate-600">{error}</p>
            <button
              type="button"
              onClick={() => router.replace(firebaseUser ? '/dashboard' : '/')}
              className="mt-5 inline-flex h-10 items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              {firebaseUser ? 'Back to dashboard' : 'Back to home'}
            </button>
          </>
        ) : (
          <>
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-slate-500" aria-hidden />
            <h1 className="mt-3 text-base font-semibold text-slate-900">Connecting Google Drive…</h1>
            <p className="mt-2 text-sm text-slate-600">This only takes a moment.</p>
          </>
        )}
      </div>
    </div>
  );
}
