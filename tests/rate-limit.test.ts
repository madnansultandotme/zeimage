import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/server/http';
import { enforceRateLimit, resetMemoryRateLimits } from '@/server/rate-limit';

const request = new Request('https://example.test/api', { headers: { 'x-forwarded-for': '203.0.113.7' } });

describe('enforceRateLimit (in-memory)', () => {
  beforeEach(() => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T00:00:00Z'));
    resetMemoryRateLimits();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('reports the remaining allowance', async () => {
    const first = await enforceRateLimit(request, 'test', 3, 60_000, 'key-a');
    const second = await enforceRateLimit(request, 'test', 3, 60_000, 'key-a');
    expect(first).toMatchObject({ limit: 3, remaining: 2 });
    expect(second.remaining).toBe(1);
  });

  it('rejects the request after the limit with a 429 and a Retry-After header', async () => {
    for (let i = 0; i < 3; i++) await enforceRateLimit(request, 'test', 3, 60_000, 'key-a');
    vi.advanceTimersByTime(20_000);

    expect.assertions(4);
    try {
      await enforceRateLimit(request, 'test', 3, 60_000, 'key-a');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(429);
      expect((error as ApiError).code).toBe('RATE_LIMITED');
      expect((error as ApiError).headers?.['Retry-After']).toBe('40');
    }
  });

  it('counts each identity separately', async () => {
    for (let i = 0; i < 3; i++) await enforceRateLimit(request, 'test', 3, 60_000, 'key-a');
    await expect(enforceRateLimit(request, 'test', 3, 60_000, 'key-b')).resolves.toMatchObject({ remaining: 2 });
  });

  it('counts each limiter name separately', async () => {
    for (let i = 0; i < 3; i++) await enforceRateLimit(request, 'reads', 3, 60_000, 'key-a');
    await expect(enforceRateLimit(request, 'writes', 3, 60_000, 'key-a')).resolves.toMatchObject({ remaining: 2 });
  });

  it('allows requests again once the window has passed', async () => {
    for (let i = 0; i < 3; i++) await enforceRateLimit(request, 'test', 3, 60_000, 'key-a');
    await expect(enforceRateLimit(request, 'test', 3, 60_000, 'key-a')).rejects.toBeInstanceOf(ApiError);
    vi.advanceTimersByTime(60_001);
    await expect(enforceRateLimit(request, 'test', 3, 60_000, 'key-a')).resolves.toMatchObject({ remaining: 2 });
  });

  it('falls back to the caller IP when no identity is given', async () => {
    const other = new Request('https://example.test/api', { headers: { 'x-forwarded-for': '198.51.100.9' } });
    for (let i = 0; i < 2; i++) await enforceRateLimit(request, 'ip', 2);
    await expect(enforceRateLimit(request, 'ip', 2)).rejects.toBeInstanceOf(ApiError);
    await expect(enforceRateLimit(other, 'ip', 2)).resolves.toMatchObject({ remaining: 1 });
  });
});
