import 'server-only';
import { unstable_rethrow } from 'next/navigation';
import type { NextRequest } from 'next/server';

/** An error that maps directly to an HTTP response. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number = 500,
    readonly code?: string,
    /** Extra response headers, for example Retry-After on a 429. */
    readonly headers?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function jsonError(
  message: string,
  status: number,
  code?: string,
  headers?: Record<string, string>,
): Response {
  return Response.json(code ? { error: message, code } : { error: message }, { status, headers });
}

/**
 * Wraps a Route Handler so thrown ApiErrors become JSON responses and anything
 * unexpected is logged and returned as a generic 500.
 */
export function route<Ctx>(
  handler: (request: NextRequest, ctx: Ctx) => Promise<Response> | Response,
): (request: NextRequest, ctx: Ctx) => Promise<Response> {
  return async (request, ctx) => {
    try {
      return await handler(request, ctx);
    } catch (error) {
      // Let Next.js handle its own control-flow errors (e.g. prerender interruption).
      unstable_rethrow(error);
      if (error instanceof ApiError) {
        return jsonError(error.message, error.status, error.code, error.headers);
      }
      console.error(`[api] ${request.method} ${request.nextUrl.pathname} failed:`, error);
      return jsonError('Something went wrong. Please try again.', 500);
    }
  };
}

type SafeParse<T> = {
  safeParse: (
    value: unknown,
  ) => { success: true; data: T } | { success: false; error: { issues: Array<{ message: string }> } };
};

/** Parses and validates a JSON body with a zod schema. */
export async function parseJson<T>(
  request: Request,
  schema: SafeParse<T>,
  fallbackMessage = 'Invalid request body.',
): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError('Request body must be valid JSON.', 400);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(parsed.error.issues[0]?.message || fallbackMessage, 400);
  }
  return parsed.data;
}

export const ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export function assertValidId(id: string, what = 'resource'): void {
  if (!ID_PATTERN.test(id)) {
    throw new ApiError(`Invalid ${what} ID.`, 404);
  }
}
