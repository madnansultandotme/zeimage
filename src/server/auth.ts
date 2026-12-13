import 'server-only';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { getFirebaseConfig } from './config';
import { getDriveAccessToken } from './drive-connection';
import { ApiError } from './http';

export interface Session {
  uid: string;
  email: string | null;
  /** The caller's Firebase ID token, forwarded to Firestore so security rules apply. */
  idToken: string;
  /** A Google Drive access token minted server-side from the user's stored refresh token. Only set when requested. */
  driveToken: string | null;
}

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

/** Verifies a Firebase ID token (RS256, issued by securetoken.google.com for this project). */
async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string; email: string | null }> {
  const { projectId } = getFirebaseConfig();
  const { payload } = await jwtVerify(idToken, FIREBASE_JWKS, {
    algorithms: ['RS256'],
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
  });
  if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('Token has no subject.');
  return { uid: payload.sub, email: typeof payload.email === 'string' ? payload.email : null };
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
    decoded = await verifyFirebaseIdToken(idToken);
  } catch (error) {
    console.error('[auth] ID token verification failed:', error);
    throw new ApiError('Invalid or expired session. Please sign in again.', 401);
  }

  const driveToken = options.drive ? await getDriveAccessToken(decoded.uid, idToken) : null;

  return { uid: decoded.uid, email: decoded.email, idToken, driveToken };
}
