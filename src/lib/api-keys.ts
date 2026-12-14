/**
 * API key format shared by the browser (which creates keys) and the server (which verifies them).
 *
 *   ze_live_key_<12 hex>_<64 hex>
 *           |__________| |______|
 *            key ID       secret (256 random bits)
 *
 * The key ID is the Firestore document ID in `apiKeys`, so the server can load the record directly.
 * Only a SHA-256 hash of the whole key is stored. The secret has 256 bits of entropy, so a plain
 * fast hash is enough: there is nothing to brute-force.
 */

export const API_KEY_PREFIX = 'ze_live_';
/** Keys created before the rename (`iv_live_...`) cannot be verified and must be regenerated. */
export const LEGACY_API_KEY_PREFIX = 'iv_';

const API_KEY_PATTERN = /^ze_live_(key_[a-f0-9]{12})_([a-f0-9]{64})$/;

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export interface GeneratedApiKey {
  id: string;
  /** The full key. Shown to the user once and never stored. */
  rawKey: string;
  /** Non-secret leading part (prefix plus key ID) shown in key lists. At most 24 characters. */
  prefix: string;
}

export function generateApiKey(): GeneratedApiKey {
  const idBytes = crypto.getRandomValues(new Uint8Array(6));
  const secretBytes = crypto.getRandomValues(new Uint8Array(32));
  const id = `key_${toHex(idBytes)}`;
  const rawKey = `${API_KEY_PREFIX}${id}_${toHex(secretBytes)}`;
  return { id, rawKey, prefix: `${API_KEY_PREFIX}${id}` };
}

/** Splits a key into its record ID and secret, or returns null when it is not a current-format key. */
export function parseApiKey(raw: string): { keyId: string; secret: string } | null {
  const match = API_KEY_PATTERN.exec(raw);
  return match ? { keyId: match[1], secret: match[2] } : null;
}

export function isLegacyApiKeyPrefix(prefix: string): boolean {
  return prefix.startsWith(LEGACY_API_KEY_PREFIX);
}

/** Lowercase hex SHA-256 of the full key. */
export async function hashApiKey(rawKey: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawKey));
  return toHex(new Uint8Array(digest));
}
