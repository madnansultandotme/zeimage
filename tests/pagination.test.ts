import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parsePageSize } from '@/server/api-v1';
import { buildStructuredQuery } from '@/server/firestore';
import { decodePageToken, encodePageToken } from '@/server/pagination';

describe('page tokens', () => {
  it('round-trips a cursor', () => {
    const cursor = { createdAt: '2026-12-14T06:30:00.123456Z', id: 'img_abc123' };
    expect(decodePageToken(encodePageToken(cursor))).toEqual(cursor);
  });

  it('rejects garbage, oversized and tampered tokens with a 400', () => {
    const badToken = (value: string) => Buffer.from(value).toString('base64url');
    expect(() => decodePageToken('not-a-token')).toThrow('Invalid pageToken.');
    expect(() => decodePageToken('x'.repeat(600))).toThrow('Invalid pageToken.');
    expect(() => decodePageToken(badToken('{"createdAt":"yesterday","id":"img_1"}'))).toThrow('Invalid pageToken.');
    expect(() => decodePageToken(badToken('{"createdAt":"2026-12-14T06:30:00Z","id":"../users/x"}'))).toThrow(
      'Invalid pageToken.',
    );
  });
});

describe('parsePageSize', () => {
  it('defaults to 20 and accepts 1 to 100', () => {
    expect(parsePageSize(null)).toBe(20);
    expect(parsePageSize('1')).toBe(1);
    expect(parsePageSize('100')).toBe(100);
  });

  it('rejects out-of-range and non-integer values', () => {
    for (const bad of ['0', '101', '-5', '2.5', 'abc']) {
      expect(() => parsePageSize(bad)).toThrow('"limit" must be a whole number');
    }
  });
});

describe('buildStructuredQuery', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'demo-project');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'test-key');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_DATABASE_ID', '');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('filters by one field with a plain field filter', () => {
    const q = buildStructuredQuery({
      collection: 'images',
      where: [{ field: 'userId', value: 'user-a' }],
      orderByDescending: 'createdAt',
      limit: 21,
    });
    expect(q.where).toEqual({
      fieldFilter: { field: { fieldPath: 'userId' }, op: 'EQUAL', value: { stringValue: 'user-a' } },
    });
    expect(q.limit).toBe(21);
    expect(q.startAt).toBeUndefined();
  });

  it('combines several filters with AND', () => {
    const q = buildStructuredQuery({
      collection: 'images',
      where: [
        { field: 'userId', value: 'user-a' },
        { field: 'folderId', value: 'fld_1' },
      ],
      orderByDescending: 'createdAt',
      limit: 5,
    });
    expect((q.where as { compositeFilter: { op: string; filters: unknown[] } }).compositeFilter.op).toBe('AND');
    expect((q.where as { compositeFilter: { filters: unknown[] } }).compositeFilter.filters).toHaveLength(2);
  });

  it('resumes strictly after the cursor document', () => {
    const q = buildStructuredQuery({
      collection: 'images',
      where: [{ field: 'userId', value: 'user-a' }],
      orderByDescending: 'createdAt',
      limit: 5,
      after: { value: '2026-12-14T06:30:00Z', id: 'img_x' },
    });
    expect(q.startAt).toEqual({
      values: [
        { timestampValue: '2026-12-14T06:30:00Z' },
        { referenceValue: 'projects/demo-project/databases/(default)/documents/images/img_x' },
      ],
      before: false,
    });
  });
});
