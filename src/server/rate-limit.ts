import 'server-only';
import { ApiError } from './http';

/**
 * Fixed-window rate limiter.
 *
 * - If UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are set, counters live in
 *   Redis, which is required on Vercel because each serverless instance has its own memory.
 * - Otherwise counters live in process memory. That is correct for `next dev` and for a
 *   single self-hosted Node process, but not across multiple instances.
 */

const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

export interface RateLimitResult {
  limit: number;
  remaining: number;
  /** Seconds until the current window ends and the counter resets. */
  resetSeconds: number;
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || request.headers.get('x-real-ip') || 'unknown';
}

async function incrementRedis(key: string, windowSeconds: number): Promise<{ count: number; ttlMs: number }> {
  const url = process.env.UPSTASH_REDIS_REST_URL!;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN!;
  const res = await fetch(`${url.replace(/\/+$/, '')}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify([
      ['INCR', key],
      ['EXPIRE', key, String(windowSeconds), 'NX'],
      ['PTTL', key],
    ]),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Upstash request failed (${res.status})`);
  const results = (await res.json()) as Array<{ result?: number }>;
  const ttlMs = Number(results[2]?.result ?? windowSeconds * 1000);
  return { count: Number(results[0]?.result ?? 0), ttlMs: ttlMs > 0 ? ttlMs : windowSeconds * 1000 };
}

function incrementMemory(key: string, windowMs: number, now = Date.now()): { count: number; ttlMs: number } {
  const bucket = memoryBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
    // Opportunistic cleanup so the map cannot grow without bound.
    if (memoryBuckets.size > 5000) {
      for (const [k, v] of memoryBuckets) if (now > v.resetAt) memoryBuckets.delete(k);
    }
    return { count: 1, ttlMs: windowMs };
  }
  bucket.count += 1;
  return { count: bucket.count, ttlMs: bucket.resetAt - now };
}

/** Clears the in-memory counters. Only used by tests. */
export function resetMemoryRateLimits(): void {
  memoryBuckets.clear();
}

/**
 * Throws a 429 ApiError (with Retry-After) when the caller exceeds `limit` requests per `windowMs`.
 * Callers are identified by IP unless `identity` is given, for example an API key ID.
 * Returns the remaining allowance so routes can report it in `X-RateLimit-*` headers.
 */
export async function enforceRateLimit(
  request: Request,
  name: string,
  limit: number,
  windowMs = 60_000,
  identity?: string,
): Promise<RateLimitResult> {
  const key = `ze:rl:${name}:${identity ?? clientIp(request)}`;
  let state: { count: number; ttlMs: number };
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    try {
      state = await incrementRedis(key, Math.ceil(windowMs / 1000));
    } catch (error) {
      // Fail open: a Redis outage should not take the API down.
      console.error('[rate-limit] Redis unavailable, skipping check:', error);
      return { limit, remaining: limit, resetSeconds: Math.ceil(windowMs / 1000) };
    }
  } else {
    state = incrementMemory(key, windowMs);
  }

  const resetSeconds = Math.max(1, Math.ceil(state.ttlMs / 1000));
  if (state.count > limit) {
    throw new ApiError('Too many requests. Please wait a moment and try again.', 429, 'RATE_LIMITED', {
      'Retry-After': String(resetSeconds),
      'X-RateLimit-Limit': String(limit),
      'X-RateLimit-Remaining': '0',
      'X-RateLimit-Reset': String(resetSeconds),
    });
  }
  return { limit, remaining: Math.max(0, limit - state.count), resetSeconds };
}
