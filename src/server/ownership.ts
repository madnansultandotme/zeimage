import 'server-only';
import type { DocData } from './firestore';
import { ApiError } from './http';

/**
 * Returns `doc` only when it belongs to `uid`; otherwise throws a 404.
 *
 * Browser requests are already limited by Firestore security rules, but API-key requests read
 * Firestore with a service-account token that bypasses the rules. Every lookup of a user-owned
 * record therefore checks ownership here, and a record owned by someone else is reported as
 * "not found" so its existence is not revealed.
 */
export function assertOwnedBy(doc: DocData | null, uid: string, notFoundMessage: string): DocData {
  if (!doc || typeof doc.userId !== 'string' || doc.userId !== uid) {
    throw new ApiError(notFoundMessage, 404);
  }
  return doc;
}
