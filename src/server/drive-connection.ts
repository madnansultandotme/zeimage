import 'server-only';
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';
import { getDriveOAuthConfig } from './config';
import { commit, getDoc } from './firestore';
import { ApiError } from './http';

/**
 * Persistent Google Drive access.
 *
 * The user authorizes Drive once through the OAuth authorization-code flow (`access_type=offline`).
 * Google returns a long-lived refresh token, which is stored AES-256-GCM encrypted in Firestore at
 * `driveCredentials/{uid}`. The key lives only in the server environment, so the stored value is
 * useless to the browser or anyone who can read the database. For each request the server exchanges
 * the refresh token for a short-lived access token (cached in memory) and never sends it to the client.
 */

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const STATE_AUDIENCE = 'zeimage-drive-oauth';
const COLLECTION = 'driveCredentials';
/** Renew access tokens this long before Google says they expire. */
const EXPIRY_MARGIN_MS = 60_000;

export const DRIVE_NOT_CONNECTED_CODE = 'DRIVE_TOKEN_MISSING';

function notConnected(message = 'Google Drive is not connected. Please connect Google Drive.'): ApiError {
  return new ApiError(message, 401, DRIVE_NOT_CONNECTED_CODE);
}

function deriveKey(purpose: 'encrypt' | 'state'): Buffer {
  const { encryptionSecret } = getDriveOAuthConfig();
  return Buffer.from(hkdfSync('sha256', encryptionSecret, 'zeimage-drive', `zeimage-${purpose}-v1`, 32));
}

// --- Refresh-token encryption -------------------------------------------------------------------

/** Encrypts `plain`, binding the ciphertext to `uid` so one user's blob cannot be replayed for another. */
export function encryptToken(plain: string, uid: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', deriveKey('encrypt'), iv);
  cipher.setAAD(Buffer.from(uid));
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv, data, tag].map((part) => (typeof part === 'string' ? part : part.toString('base64url'))).join('.');
}

export function decryptToken(stored: string, uid: string): string {
  const [version, iv, data, tag] = stored.split('.');
  if (version !== 'v1' || !iv || !data || !tag) throw new Error('Unsupported credential format.');
  const decipher = createDecipheriv('aes-256-gcm', deriveKey('encrypt'), Buffer.from(iv, 'base64url'));
  decipher.setAAD(Buffer.from(uid));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
}

// --- Google token endpoint ----------------------------------------------------------------------

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

async function tokenRequest(params: Record<string, string>): Promise<{ ok: boolean; data: TokenResponse }> {
  const { clientId, clientSecret } = getDriveOAuthConfig();
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...params }),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as TokenResponse;
  return { ok: res.ok, data };
}

// --- Access-token cache (per server instance, memory only) --------------------------------------

const accessTokens = new Map<string, { token: string; expiresAt: number }>();
const inFlight = new Map<string, Promise<string>>();

function cacheAccessToken(uid: string, token: string, expiresInSeconds: number | undefined): void {
  accessTokens.set(uid, { token, expiresAt: Date.now() + (expiresInSeconds ?? 3600) * 1000 });
}

/** Returns a valid Drive access token for the user, refreshing it from the stored refresh token. */
export async function getDriveAccessToken(uid: string, idToken: string): Promise<string> {
  const cached = accessTokens.get(uid);
  if (cached && cached.expiresAt - EXPIRY_MARGIN_MS > Date.now()) return cached.token;

  const pending = inFlight.get(uid);
  if (pending) return pending;

  const refresh = (async () => {
    const credential = await getDoc(COLLECTION, uid, idToken);
    if (!credential?.refreshToken) throw notConnected();

    let refreshToken: string;
    try {
      refreshToken = decryptToken(String(credential.refreshToken), uid);
    } catch (error) {
      // Wrong key or corrupted value: the stored credential is unusable, so ask the user to reconnect.
      console.error('[drive] Stored refresh token could not be decrypted:', error);
      throw notConnected('Google Drive authorization could not be read. Please reconnect Google Drive.');
    }

    const { ok, data } = await tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken });
    if (!ok || !data.access_token) {
      if (data.error === 'invalid_grant') {
        // Revoked by the user, password change, or unused for 6 months: drop it so the UI offers reconnecting.
        accessTokens.delete(uid);
        await commit([{ op: 'delete', collection: COLLECTION, id: uid }], idToken).catch(() => undefined);
        throw notConnected('Google Drive access was revoked or expired. Please reconnect Google Drive.');
      }
      console.error('[drive] Token refresh failed:', data.error, data.error_description);
      throw new ApiError('Unable to refresh Google Drive access. Please try again.', 502);
    }
    cacheAccessToken(uid, data.access_token, data.expires_in);
    return data.access_token;
  })().finally(() => inFlight.delete(uid));

  inFlight.set(uid, refresh);
  return refresh;
}

// --- Connect flow -------------------------------------------------------------------------------

/**
 * Builds the Google consent URL. `state` is a signed, 10-minute token that carries the user's uid and
 * the exact redirect URI, so the callback can be tied to the user who started the flow.
 */
export async function buildConnectUrl(input: {
  uid: string;
  email: string | null;
  baseUrl: string;
}): Promise<string> {
  const { clientId } = getDriveOAuthConfig();
  const redirectUri = `${input.baseUrl}/drive/callback`;
  const state = await new SignJWT({ uid: input.uid, ru: redirectUri })
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(STATE_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(deriveKey('state'));

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: DRIVE_SCOPE,
    // offline + consent make Google issue a refresh token every time.
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  if (input.email) params.set('login_hint', input.email);
  return `${AUTH_URL}?${params}`;
}

/** Finishes the flow: validates `state`, trades the code for tokens, and stores the encrypted refresh token. */
export async function completeConnection(input: {
  uid: string;
  idToken: string;
  code: string;
  state: string;
}): Promise<void> {
  let redirectUri: string;
  try {
    const { payload } = await jwtVerify(input.state, deriveKey('state'), {
      algorithms: ['HS256'],
      audience: STATE_AUDIENCE,
    });
    if (payload.uid !== input.uid || typeof payload.ru !== 'string') throw new Error('State does not match user.');
    redirectUri = payload.ru;
  } catch {
    throw new ApiError('This Google Drive connection request is invalid or expired. Please try again.', 400);
  }

  const { ok, data } = await tokenRequest({
    grant_type: 'authorization_code',
    code: input.code,
    redirect_uri: redirectUri,
  });
  if (!ok || !data.access_token) {
    console.error('[drive] Code exchange failed:', data.error, data.error_description);
    throw new ApiError(
      data.error === 'invalid_grant'
        ? 'This authorization link was already used or has expired. Please connect again.'
        : 'Google rejected the Drive authorization. Please try again.',
      400,
    );
  }
  if (!data.refresh_token) {
    throw new ApiError('Google did not return long-term access. Please connect again and accept all permissions.', 400);
  }
  if (!(data.scope ?? '').split(' ').includes(DRIVE_SCOPE)) {
    throw new ApiError('Google Drive permission was not granted. Please connect again and allow Drive access.', 400);
  }

  const existing = await getDoc(COLLECTION, input.uid, input.idToken);
  await commit(
    [
      {
        op: existing ? 'update' : 'create',
        collection: COLLECTION,
        id: input.uid,
        data: { userId: input.uid, refreshToken: encryptToken(data.refresh_token, input.uid), scope: DRIVE_SCOPE },
        mask: existing ? ['refreshToken', 'scope', 'updatedAt'] : undefined,
        timestamps: existing ? ['updatedAt'] : ['createdAt', 'updatedAt'],
      },
    ],
    input.idToken,
  );
  cacheAccessToken(input.uid, data.access_token, data.expires_in);
}

/** Revokes the grant at Google (best effort) and deletes the stored credential. */
export async function disconnectDrive(uid: string, idToken: string): Promise<void> {
  const credential = await getDoc(COLLECTION, uid, idToken);
  accessTokens.delete(uid);
  if (credential?.refreshToken) {
    try {
      await fetch(REVOKE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: decryptToken(String(credential.refreshToken), uid) }),
        cache: 'no-store',
      });
    } catch (error) {
      console.error('[drive] Token revocation failed (credential is still being deleted):', error);
    }
  }
  await commit([{ op: 'delete', collection: COLLECTION, id: uid }], idToken);
}
