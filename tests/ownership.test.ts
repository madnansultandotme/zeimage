import { describe, expect, it } from 'vitest';
import { ApiError } from '@/server/http';
import { assertOwnedBy } from '@/server/ownership';

describe('assertOwnedBy', () => {
  it('returns the record when the user owns it', () => {
    const doc = { id: 'img_1', userId: 'user-a' };
    expect(assertOwnedBy(doc, 'user-a', 'Image not found.')).toBe(doc);
  });

  it('reports a record owned by someone else as not found', () => {
    expect.assertions(3);
    try {
      assertOwnedBy({ id: 'img_1', userId: 'user-b' }, 'user-a', 'Image not found.');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(404);
      expect((error as ApiError).message).toBe('Image not found.');
    }
  });

  it('reports a missing record as not found', () => {
    expect(() => assertOwnedBy(null, 'user-a', 'Folder not found.')).toThrow('Folder not found.');
  });

  it('rejects a record without a string userId', () => {
    expect(() => assertOwnedBy({ id: 'x' }, 'user-a', 'Image not found.')).toThrow('Image not found.');
    expect(() => assertOwnedBy({ id: 'x', userId: 5 }, 'user-a', 'Image not found.')).toThrow('Image not found.');
  });
});
