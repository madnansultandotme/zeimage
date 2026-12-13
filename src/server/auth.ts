import 'server-only';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirebaseConfig } from './config';
import { ApiError } from './http';

export interface Session {
  uid: string;
  email: string | null;
  /** The caller's Firebase ID token, forwarded to Firestore so security rules apply. */
  idToken: string;
  /** The caller's Google Drive OAuth access token, from the X-Drive-Token header. */
  driveToken: string | null;
}

function adminAuth() {
  const app = getApps().length
    ? getApp()
    : initializeApp({ projectId: getFirebaseConfig().projectId });
  return getAuth(app);
}

/**
 * Verifies the Firebase ID token in `Authorization: Bearer <token>`.
 * Pass `{ drive: true }` for routes that call Google Drive on the user's behalf.
 */
export async function requireSession(
  request: Request,
  options: { drive: true },
): Promise<Session & { driveToken: string }>;
export async function requireSession(request: Request, options?: { drive?: boolean }): Promise<Session>;
export async function requireSession(
  request: Request,
  options: { drive?: boolean } = {},
): Promise<Session> {
  const header = request.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) {
    throw new ApiError('Authentication required. Please sign in.', 401);
  }
  const idToken = header.slice('Bearer '.length).trim();
  if (!idToken) {
    throw new ApiError('Authentication required. Please sign in.', 401);
  }

  let decoded;
  try {
    decoded = await adminAuth().verifyIdToken(idToken);
  } catch (error) {
    console.error('[auth] ID token verification failed:', error);
    throw new ApiError('Invalid or expired session. Please sign in again.', 401);
  }

  const driveToken = request.headers.get('x-drive-token')?.trim() || null;
  if (options.drive && !driveToken) {
    throw new ApiError(
      'Google Drive is not connected for this session. Please connect Google Drive.',
      401,
      'DRIVE_TOKEN_MISSING',
    );
  }

  return { uid: decoded.uid, email: decoded.email ?? null, idToken, driveToken };
}
