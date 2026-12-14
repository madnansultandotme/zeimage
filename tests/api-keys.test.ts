import { describe, expect, it } from 'vitest';
import {
  API_KEY_PREFIX,
  generateApiKey,
  hashApiKey,
  isLegacyApiKeyPrefix,
  parseApiKey,
} from '@/lib/api-keys';
import { verifyApiKeyHash } from '@/server/api-keys';

describe('generateApiKey', () => {
  it('creates a key that parses back to its own ID and secret', () => {
    const { id, rawKey, prefix } = generateApiKey();
    expect(rawKey.startsWith(API_KEY_PREFIX)).toBe(true);
    expect(parseApiKey(rawKey)?.keyId).toBe(id);
    expect(parseApiKey(rawKey)?.secret).toHaveLength(64);
    expect(rawKey.startsWith(prefix)).toBe(true);
  });

  it('keeps the stored prefix within the 24 characters the security rules allow', () => {
    expect(generateApiKey().prefix.length).toBeLessThanOrEqual(24);
  });

  it('does not repeat', () => {
    expect(generateApiKey().rawKey).not.toBe(generateApiKey().rawKey);
  });
});

describe('parseApiKey', () => {
  it('rejects malformed and legacy keys', () => {
    expect(parseApiKey('')).toBeNull();
    expect(parseApiKey('ze_live_nope')).toBeNull();
    expect(parseApiKey(`iv_live_${'a'.repeat(40)}`)).toBeNull();
    expect(parseApiKey(`ze_live_key_${'a'.repeat(12)}_${'b'.repeat(63)}`)).toBeNull();
    expect(parseApiKey(`ze_live_key_${'A'.repeat(12)}_${'b'.repeat(64)}`)).toBeNull();
    expect(parseApiKey(`ze_live_key_${'a'.repeat(12)}_${'b'.repeat(64)}x`)).toBeNull();
  });

  it('flags the old key prefix so the UI can ask for a new key', () => {
    expect(isLegacyApiKeyPrefix('iv_live_abcdef')).toBe(true);
    expect(isLegacyApiKeyPrefix('ze_live_key_abcdef012345')).toBe(false);
  });
});

describe('hashApiKey / verifyApiKeyHash', () => {
  it('produces a 64-character lowercase hex SHA-256', async () => {
    expect(await hashApiKey('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('accepts the matching key and nothing else', async () => {
    const { rawKey } = generateApiKey();
    const stored = await hashApiKey(rawKey);
    expect(await verifyApiKeyHash(rawKey, stored)).toBe(true);
    expect(await verifyApiKeyHash(`${rawKey}0`, stored)).toBe(false);
    expect(await verifyApiKeyHash(generateApiKey().rawKey, stored)).toBe(false);
  });

  it('rejects a stored value that is missing or not a SHA-256 hex digest', async () => {
    const { rawKey } = generateApiKey();
    expect(await verifyApiKeyHash(rawKey, undefined)).toBe(false);
    expect(await verifyApiKeyHash(rawKey, 'abc')).toBe(false);
    expect(await verifyApiKeyHash(rawKey, 'Z'.repeat(64))).toBe(false);
  });
});
