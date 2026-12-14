import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { hashApiKey } from '@/lib/api-keys';

/** True when `rawKey` hashes to `storedHash`. The comparison does not leak where the hashes differ. */
export async function verifyApiKeyHash(rawKey: string, storedHash: unknown): Promise<boolean> {
  if (typeof storedHash !== 'string' || !/^[a-f0-9]{64}$/.test(storedHash)) return false;
  const actual = Buffer.from(await hashApiKey(rawKey), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
