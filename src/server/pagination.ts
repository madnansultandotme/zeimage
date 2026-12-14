import 'server-only';
import { ApiError, ID_PATTERN } from './http';

export interface PageCursor {
  /** ISO timestamp of the last item on the previous page. */
  createdAt: string;
  /** Document ID of the last item on the previous page. */
  id: string;
}

/** Opaque cursor handed to API clients as `nextPageToken`. */
export function encodePageToken(cursor: PageCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

/** Parses a client-supplied `pageToken`. Anything malformed is a 400, never passed to Firestore. */
export function decodePageToken(token: string): PageCursor {
  const invalid = () => new ApiError('Invalid pageToken.', 400, 'INVALID_PAGE_TOKEN');
  if (token.length > 512) throw invalid();
  try {
    const parsed = JSON.parse(Buffer.from(token, 'base64url').toString('utf8')) as Partial<PageCursor>;
    if (
      typeof parsed.createdAt !== 'string' ||
      Number.isNaN(Date.parse(parsed.createdAt)) ||
      typeof parsed.id !== 'string' ||
      !ID_PATTERN.test(parsed.id)
    ) {
      throw invalid();
    }
    return { createdAt: parsed.createdAt, id: parsed.id };
  } catch (error) {
    throw error instanceof ApiError ? error : invalid();
  }
}
