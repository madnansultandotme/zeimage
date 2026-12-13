import 'server-only';
import { ApiError } from './http';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FILE_FIELDS = 'id,name,mimeType,size,parents,trashed,imageMediaMetadata';
export const FOLDER_MIME = 'application/vnd.google-apps.folder';

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  parents: string[];
  trashed: boolean;
}

interface RawDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  parents?: string[];
  trashed?: boolean;
  imageMediaMetadata?: { width?: number; height?: number };
}

function toDriveFile(raw: RawDriveFile): DriveFile {
  return {
    id: raw.id,
    name: raw.name,
    mimeType: raw.mimeType,
    size: raw.size ? Number(raw.size) : 0,
    width: raw.imageMediaMetadata?.width,
    height: raw.imageMediaMetadata?.height,
    parents: raw.parents ?? [],
    trashed: Boolean(raw.trashed),
  };
}

function auth(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}` };
}

/** Converts a failed Drive response into an ApiError the client can show. */
async function failure(res: Response, fallback: string): Promise<ApiError> {
  let message = fallback;
  let code = 'DRIVE_ERROR';
  try {
    const body = (await res.json()) as { error?: { message?: string; status?: string } };
    if (body.error?.message) message = body.error.message;
    if (body.error?.status) code = body.error.status;
  } catch {
    // Non-JSON error body: keep the fallback message.
  }
  if (res.status === 401) {
    return new ApiError('Google Drive authorization expired. Please reconnect Google Drive.', 401, 'UNAUTHORIZED');
  }
  if (res.status === 403) return new ApiError('Google Drive permission is required.', 403, code);
  if (res.status === 404) return new ApiError('Google Drive file or folder was not found.', 404, 'NOT_FOUND');
  return new ApiError(message, res.status >= 500 ? 502 : res.status, code);
}

async function json<T>(res: Response, fallback: string): Promise<T> {
  if (!res.ok) throw await failure(res, fallback);
  return (await res.json()) as T;
}

const escapeQuery = (value: string) => value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

export async function getFile(token: string, fileId: string): Promise<DriveFile | null> {
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}?fields=${FILE_FIELDS}`, {
    headers: auth(token),
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  return toDriveFile(await json<RawDriveFile>(res, 'Unable to read Google Drive file.'));
}

/** Lists non-folder files in a folder, following pagination. */
export async function listFiles(token: string, folderId: string): Promise<DriveFile[]> {
  const files: DriveFile[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q: `'${escapeQuery(folderId)}' in parents and trashed = false and mimeType != '${FOLDER_MIME}'`,
      pageSize: '1000',
      fields: `nextPageToken,files(${FILE_FIELDS})`,
    });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await fetch(`${API}/files?${params}`, { headers: auth(token), cache: 'no-store' });
    const data = await json<{ files?: RawDriveFile[]; nextPageToken?: string }>(
      res,
      'Unable to list files in Google Drive.',
    );
    files.push(...(data.files ?? []).map(toDriveFile));
    pageToken = data.nextPageToken;
  } while (pageToken);
  return files;
}

export async function listFolders(token: string): Promise<Array<{ id: string; name: string }>> {
  const params = new URLSearchParams({
    q: `trashed = false and mimeType = '${FOLDER_MIME}'`,
    pageSize: '100',
    fields: 'files(id,name)',
  });
  const res = await fetch(`${API}/files?${params}`, { headers: auth(token), cache: 'no-store' });
  const data = await json<{ files?: Array<{ id: string; name: string }> }>(
    res,
    'Unable to list folders in Google Drive.',
  );
  return data.files ?? [];
}

export async function createFolder(
  token: string,
  name: string,
  parentId?: string | null,
): Promise<{ id: string; name: string }> {
  const res = await fetch(`${API}/files?fields=id,name`, {
    method: 'POST',
    headers: { ...auth(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, ...(parentId ? { parents: [parentId] } : {}) }),
  });
  return json(res, 'Unable to create folder in Google Drive.');
}

/**
 * Returns a usable root folder: the configured one if valid, else an existing folder with
 * the preferred name, else a newly created one.
 */
export async function ensureRootFolder(
  token: string,
  preferredName = 'ImageVault',
  configuredId?: string,
): Promise<{ id: string; name: string }> {
  if (configuredId) {
    const file = await getFile(token, configuredId);
    if (file && !file.trashed && file.mimeType === FOLDER_MIME) return { id: file.id, name: file.name };
  }
  const existing = (await listFolders(token)).find((f) => f.name === preferredName);
  return existing ?? createFolder(token, preferredName, null);
}

export async function renameFile(token: string, fileId: string, name: string): Promise<void> {
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}?fields=id`, {
    method: 'PATCH',
    headers: { ...auth(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  await json(res, 'Unable to rename in Google Drive.');
}

export async function moveFile(token: string, fileId: string, newParentId: string): Promise<void> {
  const current = await getFile(token, fileId);
  const params = new URLSearchParams({ addParents: newParentId, fields: 'id' });
  if (current?.parents.length) params.set('removeParents', current.parents.join(','));
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}?${params}`, {
    method: 'PATCH',
    headers: auth(token),
  });
  await json(res, 'Unable to move file in Google Drive.');
}

/** Deletes a file or folder. A file that is already gone counts as success. */
export async function deleteFile(token: string, fileId: string): Promise<{ alreadyMissing: boolean }> {
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: auth(token),
  });
  if (res.status === 404) return { alreadyMissing: true };
  if (!res.ok) throw await failure(res, 'Unable to delete from Google Drive.');
  return { alreadyMissing: false };
}

export async function makePublic(token: string, fileId: string): Promise<void> {
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}/permissions`, {
    method: 'POST',
    headers: { ...auth(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'reader', type: 'anyone' }),
  });
  if (!res.ok) throw await failure(res, 'Unable to make the file public.');
}

export async function makePrivate(token: string, fileId: string): Promise<void> {
  const list = await fetch(
    `${API}/files/${encodeURIComponent(fileId)}/permissions?fields=permissions(id,type)`,
    { headers: auth(token), cache: 'no-store' },
  );
  if (list.status === 404) return;
  const { permissions = [] } = await json<{ permissions?: Array<{ id: string; type: string }> }>(
    list,
    'Unable to inspect Google Drive permissions.',
  );
  for (const permission of permissions.filter((p) => p.type === 'anyone')) {
    const res = await fetch(
      `${API}/files/${encodeURIComponent(fileId)}/permissions/${encodeURIComponent(permission.id)}`,
      { method: 'DELETE', headers: auth(token) },
    );
    if (!res.ok && res.status !== 404) throw await failure(res, 'Unable to revoke public access.');
  }
}

/** Uploads a small file in one request. Used for API/curl uploads that fit in a single request body. */
export async function uploadFile(
  token: string,
  input: { bytes: Uint8Array; name: string; mimeType: string; parentId?: string | null },
): Promise<DriveFile> {
  const boundary = `iv_${crypto.randomUUID()}`;
  const metadata = JSON.stringify({
    name: input.name,
    mimeType: input.mimeType,
    ...(input.parentId ? { parents: [input.parentId] } : {}),
  });
  const encoder = new TextEncoder();
  const head = encoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
      `--${boundary}\r\nContent-Type: ${input.mimeType}\r\n\r\n`,
  );
  const tail = encoder.encode(`\r\n--${boundary}--`);
  const body = new Uint8Array(head.length + input.bytes.length + tail.length);
  body.set(head, 0);
  body.set(input.bytes, head.length);
  body.set(tail, head.length + input.bytes.length);

  const res = await fetch(`${UPLOAD}/files?uploadType=multipart&fields=${FILE_FIELDS}`, {
    method: 'POST',
    headers: { ...auth(token), 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  return toDriveFile(await json<RawDriveFile>(res, 'Unable to upload to Google Drive.'));
}

/**
 * Starts a resumable upload and returns the session URL. The browser then PUTs the file
 * bytes straight to Google, so the file never passes through this server. That is what
 * lets uploads exceed Vercel's ~4.5 MB request body limit.
 *
 * `origin` must be the browser's origin so Google returns CORS headers for the session.
 */
export async function createResumableSession(
  token: string,
  input: { name: string; mimeType: string; size: number; parentId?: string | null; origin: string },
): Promise<string> {
  const res = await fetch(`${UPLOAD}/files?uploadType=resumable&fields=${FILE_FIELDS}`, {
    method: 'POST',
    headers: {
      ...auth(token),
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': input.mimeType,
      'X-Upload-Content-Length': String(input.size),
      Origin: input.origin,
    },
    body: JSON.stringify({
      name: input.name,
      mimeType: input.mimeType,
      ...(input.parentId ? { parents: [input.parentId] } : {}),
    }),
  });
  if (!res.ok) throw await failure(res, 'Unable to start the upload.');
  const location = res.headers.get('location');
  if (!location) throw new ApiError('Google Drive did not return an upload session.', 502);
  return location;
}

/** Reads the first `length` bytes of a file (used to verify uploads by magic bytes). */
export async function readFileHead(token: string, fileId: string, length: number): Promise<Uint8Array> {
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { ...auth(token), Range: `bytes=0-${Math.max(length - 1, 0)}` },
    cache: 'no-store',
  });
  if (!res.ok) throw await failure(res, 'Unable to read the uploaded file.');
  return new Uint8Array(await res.arrayBuffer());
}

/** Opens a file's bytes as a stream with the owner's token. */
export async function openFileStream(token: string, fileId: string): Promise<Response> {
  const res = await fetch(`${API}/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: auth(token),
    cache: 'no-store',
  });
  if (!res.ok) throw await failure(res, 'Unable to retrieve image from Google Drive.');
  return res;
}

/**
 * Opens a *publicly shared* file's bytes as a stream, with no credentials. The Drive file ID
 * stays server-side. Returns null when the file is missing or not public.
 */
export async function openPublicFileStream(fileId: string): Promise<Response | null> {
  const id = encodeURIComponent(fileId);
  const candidates = [
    `https://drive.google.com/uc?export=download&id=${id}`,
    `https://lh3.googleusercontent.com/d/${id}`,
  ];
  for (const url of candidates) {
    try {
      const res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'ImageVault/1.0' } });
      if (!res.ok || !res.body) continue;
      // Drive answers with an HTML interstitial when it cannot serve the raw file.
      if ((res.headers.get('content-type') || '').startsWith('text/html')) continue;
      return res;
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}
