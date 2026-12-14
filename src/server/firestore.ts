import 'server-only';
import { getFirebaseConfig } from './config';
import { ApiError, ID_PATTERN } from './http';

/**
 * Minimal Firestore REST client.
 *
 * Reads and writes are made with the *caller's* Firebase ID token, so Firestore security
 * rules (firebase/firestore.rules) are the authority on what each user may touch. No
 * service account is required, which keeps Vercel and self-hosted setups identical.
 */

type FsValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { timestampValue: string }
  | { arrayValue: { values?: FsValue[] } };

type FsFields = Record<string, FsValue>;

function endpoints() {
  const { projectId, databaseId } = getFirebaseConfig();
  const dbPath = `projects/${projectId}/databases/${databaseId}/documents`;
  return {
    dbPath,
    documents: `https://firestore.googleapis.com/v1/${dbPath}`,
    commit: `https://firestore.googleapis.com/v1/${dbPath}:commit`,
  };
}

export function encodeFields(data: Record<string, unknown>): FsFields {
  const fields: FsFields = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    if (value === null) fields[key] = { nullValue: null };
    else if (typeof value === 'string') fields[key] = { stringValue: value };
    else if (typeof value === 'boolean') fields[key] = { booleanValue: value };
    else if (typeof value === 'number') {
      fields[key] = Number.isInteger(value)
        ? { integerValue: String(value) }
        : { doubleValue: value };
    } else if (Array.isArray(value)) {
      fields[key] = { arrayValue: { values: value.map((v) => ({ stringValue: String(v) })) } };
    }
  }
  return fields;
}

export function decodeFields(fields?: Record<string, Record<string, unknown>>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [key, raw] of Object.entries(fields)) {
    if ('stringValue' in raw) out[key] = raw.stringValue;
    else if ('integerValue' in raw) out[key] = Number(raw.integerValue);
    else if ('doubleValue' in raw) out[key] = Number(raw.doubleValue);
    else if ('booleanValue' in raw) out[key] = Boolean(raw.booleanValue);
    else if ('nullValue' in raw) out[key] = null;
    else if ('timestampValue' in raw) out[key] = String(raw.timestampValue);
    else if ('arrayValue' in raw) {
      const values = (raw.arrayValue as { values?: Array<Record<string, unknown>> }).values ?? [];
      out[key] = values.map((v) => v.stringValue ?? null);
    }
  }
  return out;
}

export type DocData = Record<string, unknown>;

/** Reads a document with the caller's identity. Returns null when it does not exist or is not readable. */
export async function getDoc(collection: string, id: string, idToken: string): Promise<DocData | null> {
  if (!ID_PATTERN.test(id)) return null;
  const res = await fetch(`${endpoints().documents}/${collection}/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${idToken}` },
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    console.error(`[firestore] read ${collection}/${id} failed (${res.status}):`, await res.text());
    throw new ApiError('Unable to read from the database.', res.status === 403 ? 403 : 502);
  }
  const doc = (await res.json()) as { fields?: Record<string, Record<string, unknown>> };
  return decodeFields(doc.fields);
}

export interface Write {
  op: 'create' | 'update' | 'delete';
  collection: string;
  id: string;
  data?: DocData;
  /** For updates: only these fields are written. */
  mask?: string[];
  /** Fields set to the server's request time. */
  timestamps?: string[];
}

/** Applies writes atomically (one Firestore commit) as the caller. */
export async function commit(writes: Write[], idToken: string): Promise<void> {
  const { dbPath, commit: commitUrl } = endpoints();
  const payload = writes.map((w) => {
    const name = `${dbPath}/${w.collection}/${w.id}`;
    if (w.op === 'delete') return { delete: name };

    const item: Record<string, unknown> = {
      update: { name, fields: encodeFields(w.data ?? {}) },
    };
    if (w.op === 'create') item.currentDocument = { exists: false };
    else if (w.mask?.length) item.updateMask = { fieldPaths: w.mask };
    if (w.timestamps?.length) {
      item.updateTransforms = w.timestamps.map((fieldPath) => ({
        fieldPath,
        setToServerValue: 'REQUEST_TIME',
      }));
    }
    return item;
  });

  const res = await fetch(commitUrl, {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: payload }),
    cache: 'no-store',
  });
  if (!res.ok) {
    console.error(`[firestore] commit failed (${res.status}):`, await res.text());
    throw new ApiError(
      res.status === 403 ? 'You do not have permission to change this data.' : 'Unable to save to the database.',
      res.status === 403 ? 403 : 502,
    );
  }
}

/** Commits in chunks to stay under Firestore's 500-writes-per-commit limit. */
export async function commitInBatches(writes: Write[], idToken: string, size = 400): Promise<void> {
  for (let i = 0; i < writes.length; i += size) {
    await commit(writes.slice(i, i + size), idToken);
  }
}

export interface CollectionQuery {
  collection: string;
  /** Equality filters, combined with AND. */
  where?: Array<{ field: string; value: string | number | boolean }>;
  /** Newest first. Ties are broken by document ID so pages are stable. */
  orderByDescending: string;
  limit: number;
  /** Resume after this document: its sort-field value (an ISO timestamp) and its document ID. */
  after?: { value: string; id: string };
}

/** Builds the Firestore REST `structuredQuery` body. Exported for unit tests. */
export function buildStructuredQuery(query: CollectionQuery): Record<string, unknown> {
  const { dbPath } = endpoints();
  const filters = (query.where ?? []).map(({ field, value }) => ({
    fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: encodeFields({ v: value }).v },
  }));

  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId: query.collection }],
    orderBy: [
      { field: { fieldPath: query.orderByDescending }, direction: 'DESCENDING' },
      { field: { fieldPath: '__name__' }, direction: 'DESCENDING' },
    ],
    limit: query.limit,
  };
  if (filters.length === 1) structuredQuery.where = filters[0];
  else if (filters.length > 1) structuredQuery.where = { compositeFilter: { op: 'AND', filters } };
  if (query.after) {
    structuredQuery.startAt = {
      values: [
        { timestampValue: query.after.value },
        { referenceValue: `${dbPath}/${query.collection}/${query.after.id}` },
      ],
      // `before: false` resumes strictly after the cursor document.
      before: false,
    };
  }
  return structuredQuery;
}

/**
 * Runs a query and returns the matching documents' fields.
 * Needs a composite index for the filter and sort fields (see firebase/firestore.indexes.json).
 */
export async function queryDocs(query: CollectionQuery, token: string): Promise<DocData[]> {
  const res = await fetch(`https://firestore.googleapis.com/v1/${endpoints().dbPath}:runQuery`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: buildStructuredQuery(query) }),
    cache: 'no-store',
  });
  if (!res.ok) {
    console.error(`[firestore] query ${query.collection} failed (${res.status}):`, await res.text());
    throw new ApiError(
      res.status === 403 ? 'You do not have permission to read this data.' : 'Unable to read from the database.',
      res.status === 403 ? 403 : 502,
    );
  }
  const rows = (await res.json()) as Array<{ document?: { fields?: Record<string, Record<string, unknown>> } }>;
  return rows.filter((row) => row.document).map((row) => decodeFields(row.document?.fields));
}

export interface PublicImageRef {
  id: string;
  driveFileId: string;
  mimeType: string;
  filename: string;
  size: number;
}

/** Looks up a public image without a user session. The security rules allow `get` on /publicImages. */
export async function getPublicImage(id: string): Promise<PublicImageRef | null> {
  if (!ID_PATTERN.test(id)) return null;
  const { apiKey } = getFirebaseConfig();
  const res = await fetch(
    `${endpoints().documents}/publicImages/${encodeURIComponent(id)}?key=${encodeURIComponent(apiKey)}`,
    { cache: 'no-store' },
  );
  if (!res.ok) return null;
  const doc = (await res.json()) as { fields?: Record<string, Record<string, unknown>> };
  const data = decodeFields(doc.fields);
  if (!data.driveFileId || !data.mimeType) return null;
  return {
    id: String(data.id || id),
    driveFileId: String(data.driveFileId),
    mimeType: String(data.mimeType),
    filename: String(data.filename || 'image'),
    size: Number(data.size || 0),
  };
}
