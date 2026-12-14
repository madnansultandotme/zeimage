import 'server-only';
import { importPKCS8, SignJWT } from 'jose';
import { getServiceAccount } from './config';
import { ApiError } from './http';

/**
 * Service-account access for API-key requests.
 *
 * Browser requests carry the signed-in user's Firebase ID token, so Firestore security rules decide
 * what they may touch. An API key has no ID token, so the server authenticates to Firestore as the
 * service account instead. That token BYPASSES the security rules: every lookup made with it must
 * check ownership itself (see ownership.ts).
 *
 * The token is minted with the OAuth 2.0 JWT-bearer grant, so no extra SDK is needed.
 */

const FIRESTORE_SCOPE = 'https://www.googleapis.com/auth/datastore';
const EXPIRY_MARGIN_MS = 120_000;

let cached: { token: string; expiresAt: number } | null = null;
let inFlight: Promise<string> | null = null;

export const API_NOT_CONFIGURED_CODE = 'API_NOT_CONFIGURED';

async function mintAccessToken(): Promise<string> {
  const account = getServiceAccount();
  if (!account) {
    throw new ApiError('The API is not enabled on this server.', 503, API_NOT_CONFIGURED_CODE);
  }

  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: FIRESTORE_SCOPE })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(account.clientEmail)
    .setSubject(account.clientEmail)
    .setAudience(account.tokenUri)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(await importPKCS8(account.privateKey, 'RS256'));

  const res = await fetch(account.tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    // Log the Google error code, never the key material.
    console.error('[admin] Service account token request failed:', data.error, data.error_description);
    throw new ApiError('The API is temporarily unavailable.', 503, API_NOT_CONFIGURED_CODE);
  }
  cached = { token: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return data.access_token;
}

/** Returns a Firestore access token for the service account, cached until shortly before it expires. */
export async function getAdminAccessToken(): Promise<string> {
  if (cached && cached.expiresAt - EXPIRY_MARGIN_MS > Date.now()) return cached.token;
  inFlight ??= mintAccessToken().finally(() => {
    inFlight = null;
  });
  return inFlight;
}
