import 'server-only';
import { isLegacyApiKeyPrefix, parseApiKey } from '@/lib/api-keys';
import { getAdminAccessToken } from './admin';
import { verifyApiKeyHash } from './api-keys';
import type { Session } from './auth';
import { getApiRateLimits } from './config';
import { DRIVE_NOT_CONNECTED_CODE, getDriveAccessToken } from './drive-connection';
import { getDoc } from './firestore';
import { ApiError } from './http';
import { enforceRateLimit, type RateLimitResult } from './rate-limit';
import { loadOwnerSettings, type OwnerSettings } from './workspace';

/**
 * A request authenticated with an API key.
 *
 * `idToken` holds the service-account access token, so the shared Firestore helpers work unchanged.
 * That token bypasses Firestore security rules: callers must only touch records owned by `uid`.
 */
export interface ApiKeySession extends Session {
  keyId: string;
  settings: OwnerSettings;
  /** The key's remaining allowance, reported to the caller in `X-RateLimit-*` headers. */
  rateLimit: RateLimitResult;
}

const INVALID_KEY = () => new ApiError('Invalid API key.', 401, 'INVALID_API_KEY');

/** Pulls the key out of `Authorization: Bearer <key>`. */
function readBearer(request: Request): string {
  const header = request.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) {
    throw new ApiError('Missing API key. Send it as "Authorization: Bearer <key>".', 401, 'API_KEY_REQUIRED');
  }
  const key = header.slice('Bearer '.length).trim();
  if (!key) throw new ApiError('Missing API key. Send it as "Authorization: Bearer <key>".', 401, 'API_KEY_REQUIRED');
  return key;
}

/**
 * Authenticates an API-key request and resolves the owner's workspace settings.
 * Pass `{ drive: true }` for routes that read or write the owner's Google Drive.
 */
export interface ApiKeyOptions {
  /** Pass true for routes that read or write the owner's Google Drive. */
  drive?: boolean;
  /** Which per-key limit applies: uploads and deletes are writes, everything else is a read. */
  kind: 'read' | 'write';
}

/** Counts a rejected key against the caller's IP, so guessing keys gets cut off with a 429. */
async function rejectKey(request: Request, error: ApiError): Promise<never> {
  await enforceRateLimit(request, 'v1-auth-fail', getApiRateLimits().failedAuthPerIpPerMinute);
  throw error;
}

/**
 * Authenticates an API-key request, applies the key's rate limit and resolves the owner's
 * workspace settings. Pass `drive: true` for routes that use the owner's Google Drive.
 */
export async function requireApiKeySession(
  request: Request,
  options: ApiKeyOptions & { drive: true },
): Promise<ApiKeySession & { driveToken: string }>;
export async function requireApiKeySession(
  request: Request,
  options: ApiKeyOptions,
): Promise<ApiKeySession>;
export async function requireApiKeySession(
  request: Request,
  options: ApiKeyOptions,
): Promise<ApiKeySession> {
  const rawKey = readBearer(request);

  const parsed = parseApiKey(rawKey);
  if (!parsed) {
    if (isLegacyApiKeyPrefix(rawKey)) {
      return rejectKey(
        request,
        new ApiError(
          'This API key uses an old format and no longer works. Create a new key in Settings > API.',
          401,
          'LEGACY_API_KEY',
        ),
      );
    }
    return rejectKey(request, INVALID_KEY());
  }

  const adminToken = await getAdminAccessToken();
  const record = await getDoc('apiKeys', parsed.keyId, adminToken);
  // Unknown, revoked and wrong-secret keys all look the same to the caller.
  if (!record || typeof record.userId !== 'string' || !(await verifyApiKeyHash(rawKey, record.keyHash))) {
    return rejectKey(request, INVALID_KEY());
  }
  const uid = record.userId;

  const limits = getApiRateLimits();
  const rateLimit = await enforceRateLimit(
    request,
    options.kind === 'write' ? 'v1-write' : 'v1-read',
    options.kind === 'write' ? limits.writePerMinute : limits.readPerMinute,
    60_000,
    parsed.keyId,
  );

  const settings = await loadOwnerSettings(uid, adminToken);
  if (!settings.apiEnabled) {
    throw new ApiError('API access is turned off for this account. Enable it in Settings > API.', 403, 'API_DISABLED');
  }

  let driveToken: string | null = null;
  if (options.drive) {
    try {
      driveToken = await getDriveAccessToken(uid, adminToken);
    } catch (error) {
      // A 401 here would read as "bad API key", so report the account state as a conflict instead.
      if (error instanceof ApiError && error.code === DRIVE_NOT_CONNECTED_CODE) {
        throw new ApiError(error.message, 409, 'DRIVE_NOT_CONNECTED');
      }
      throw error;
    }
  }

  return { uid, email: null, idToken: adminToken, driveToken, keyId: parsed.keyId, settings, rateLimit };
}
