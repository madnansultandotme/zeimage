import 'server-only';
import type { DocData } from './firestore';
import { ApiError } from './http';
import type { RateLimitResult } from './rate-limit';
import type { RecordedImage } from './uploads';

/** An image as returned by the public `/api/v1` endpoints. */
export interface ApiImage {
  id: string;
  filename: string;
  originalFilename: string;
  mimeType: string;
  size: number;
  width: number;
  height: number;
  extension: string;
  public: boolean;
  folderId: string | null;
  status: 'active' | 'missing';
  /** Absolute, stable delivery URL. It only resolves while the image is public. */
  url: string;
  createdAt: string;
  updatedAt: string;
}

/** Maps a stored image record to the public API shape. Internal fields (userId, driveFileId) are not exposed. */
export function toApiImage(doc: DocData, baseUrl: string): ApiImage {
  const id = String(doc.id);
  return {
    id,
    filename: String(doc.filename),
    originalFilename: String(doc.originalFilename ?? doc.filename),
    mimeType: String(doc.mimeType),
    size: Number(doc.size ?? 0),
    width: Number(doc.width ?? 0),
    height: Number(doc.height ?? 0),
    extension: String(doc.extension ?? ''),
    public: Boolean(doc.public),
    folderId: doc.folderId ? String(doc.folderId) : null,
    status: doc.status === 'missing' ? 'missing' : 'active',
    url: `${baseUrl}/img/${id}`,
    createdAt: String(doc.createdAt ?? ''),
    updatedAt: String(doc.updatedAt ?? ''),
  };
}

/** Maps the result of a fresh upload to the public API shape. */
export function recordedToApiImage(recorded: RecordedImage): ApiImage {
  const now = new Date().toISOString();
  return {
    id: recorded.id,
    filename: recorded.filename,
    originalFilename: recorded.originalFilename,
    mimeType: recorded.mimeType,
    size: recorded.size,
    width: recorded.width,
    height: recorded.height,
    extension: recorded.extension,
    public: recorded.public,
    folderId: recorded.folderId,
    status: 'active',
    url: recorded.publicUrl,
    createdAt: now,
    updatedAt: now,
  };
}

/** JSON response that also reports the key's remaining rate-limit allowance. */
export function apiJson(session: { rateLimit: RateLimitResult }, body: unknown, status = 200): Response {
  const { limit, remaining, resetSeconds } = session.rateLimit;
  return Response.json(body, {
    status,
    headers: {
      'X-RateLimit-Limit': String(limit),
      'X-RateLimit-Remaining': String(remaining),
      'X-RateLimit-Reset': String(resetSeconds),
    },
  });
}

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/** Parses the `limit` query parameter (1 to 100, default 20). */
export function parsePageSize(raw: string | null): number {
  if (raw === null || raw === '') return DEFAULT_PAGE_SIZE;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > MAX_PAGE_SIZE) {
    throw new ApiError(`"limit" must be a whole number from 1 to ${MAX_PAGE_SIZE}.`, 400, 'INVALID_LIMIT');
  }
  return value;
}
