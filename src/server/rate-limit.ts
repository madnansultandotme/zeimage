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

function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || request.headers.get('x-real-ip') || 'unknown';
}

async function incrementRedis(key: string, windowSeconds: number): Promise<number> {
  const url = process.env.UPSTASH_REDIS_REST_URL!;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN!;
  const res = await fetch(`${url.replace(/\/+$/, '')}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify([
      ['INCR', key],
      ['EXPIRE', key, String(windowSeconds), 'NX'],
    ]),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Upstash request failed (${res.status})`);
  const results = (await res.json()) as Array<{ result?: number }>;
  return Number(results[0]?.result ?? 0);
}

function incrementMemory(key: string, windowMs: number): number {
  const now = Date.now();
  const bucket = memoryBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
    // Opportunistic cleanup so the map cannot grow without bound.
    if (memoryBuckets.size > 5000) {
      for (const [k, v] of memoryBuckets) if (now > v.resetAt) memoryBuckets.delete(k);
    }
    return 1;
  }
  bucket.count += 1;
  return bucket.count;
}

/** Throws a 429 ApiError when the caller exceeds `limit` requests per `windowMs`. */
export async function enforceRateLimit(
  request: Request,
  name: string,
  limit: number,
  windowMs = 60_000,
): Promise<void> {
  const key = `iv:rl:${name}:${clientIp(request)}`;
  let count: number;
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    try {
      count = await incrementRedis(key, Math.ceil(windowMs / 1000));
    } catch (error) {
      // Fail open: a Redis outage should not take the API down.
      console.error('[rate-limit] Redis unavailable, skipping check:', error);
      return;
    }
  } else {
    count = incrementMemory(key, windowMs);
  }

  if (count > limit) {
    throw new ApiError('Too many requests. Please wait a moment and try again.', 429);
  }
}
