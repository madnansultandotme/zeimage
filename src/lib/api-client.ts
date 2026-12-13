import { getDriveAccessToken, getFreshIdToken } from '@/lib/firebase';
import type { ImageRecord, SupportedMimeType, SyncSummary } from '@/types/domain';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

async function apiFetch<T>(url: string, init: RequestInit = {}, requireDrive = true): Promise<T> {
  const idToken = await getFreshIdToken();
  const driveToken = getDriveAccessToken();

  if (requireDrive && !driveToken) {
    throw new ApiClientError(
      'Google Drive session is not connected. Reconnect Google Drive to continue.',
      401,
      'DRIVE_TOKEN_MISSING',
    );
  }

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${idToken}`);
  if (driveToken) {
    headers.set('X-Drive-Token', driveToken);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    let code: string | undefined;
    try {
      const json = (await res.json()) as { error?: string; code?: string };
      if (json.error) errMsg = json.error;
      if (json.code) code = json.code;
    } catch {
      // Ignore parse error
    }
    throw new ApiClientError(errMsg, res.status, code);
  }

  return (await res.json()) as T;
}

export interface UploadProgressCallbacks {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export interface UploadOptions {
  folderId?: string | null;
  isPublic: boolean;
  maxUploadSizeMb: number;
  allowedFormats: SupportedMimeType[];
}

export interface UploadedImage {
  id: string;
  filename: string;
  originalFilename: string;
  mimeType: SupportedMimeType;
  size: number;
  width: number;
  height: number;
  url: string;
  publicUrl: string;
}

/**
 * Files up to this size are sent to our API in a single request. Larger files go straight
 * to Google Drive, because hosts such as Vercel reject request bodies above ~4.5 MB.
 */
const DIRECT_REQUEST_MAX_BYTES = 4 * 1024 * 1024;

/** Sends a request with XHR so upload progress is available, resolving with the parsed JSON body. */
function xhrJson<T>(
  method: 'POST' | 'PUT',
  url: string,
  headers: Record<string, string>,
  body: XMLHttpRequestBodyInit,
  progress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);

    if (signal) {
      if (signal.aborted) {
        reject(new Error('Upload cancelled'));
        return;
      }
      signal.addEventListener('abort', () => {
        xhr.abort();
        reject(new Error('Upload cancelled'));
      });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) progress(event.loaded / event.total);
    };
    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
      } catch {
        // Non-JSON body; handled by the status check below.
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as T);
      } else {
        const message =
          typeof data.error === 'string'
            ? data.error
            : typeof (data.error as { message?: unknown } | undefined)?.message === 'string'
              ? String((data.error as { message: string }).message)
              : 'Unable to upload the image. Please try again.';
        reject(new ApiClientError(message, xhr.status || 500, typeof data.code === 'string' ? data.code : undefined));
      }
    };
    xhr.onerror = () => reject(new ApiClientError('Network error while uploading image.', 500));
    xhr.send(body);
  });
}

export async function uploadImageFile(
  file: File,
  options: UploadOptions,
  callbacks: UploadProgressCallbacks = {},
): Promise<UploadedImage> {
  const driveToken = getDriveAccessToken();
  if (!driveToken) {
    throw new ApiClientError(
      'Google Drive is not connected. Please connect Google Drive before uploading.',
      401,
      'DRIVE_TOKEN_MISSING',
    );
  }
  const idToken = await getFreshIdToken();
  const authHeaders = { Authorization: `Bearer ${idToken}`, 'X-Drive-Token': driveToken };
  const report = (fraction: number) => callbacks.onProgress?.(Math.min(99, Math.round(fraction * 100)));

  if (file.size <= DIRECT_REQUEST_MAX_BYTES) {
    const form = new FormData();
    form.append('file', file);
    if (options.folderId) form.append('folderId', options.folderId);
    form.append('public', String(options.isPublic));
    form.append('maxUploadSizeMb', String(options.maxUploadSizeMb));
    form.append('allowedFormats', JSON.stringify(options.allowedFormats));

    const result = await xhrJson<UploadedImage>('POST', '/api/images/upload', authHeaders, form, report, callbacks.signal);
    callbacks.onProgress?.(100);
    return result;
  }

  // 1. Ask our API to open a Google Drive resumable upload session.
  const session = await apiFetch<{ uploadUrl: string; filename: string }>('/api/images/upload-session', {
    method: 'POST',
    body: JSON.stringify({
      filename: file.name,
      mimeType: file.type,
      size: file.size,
      folderId: options.folderId ?? null,
      maxUploadSizeMb: options.maxUploadSizeMb,
      allowedFormats: options.allowedFormats,
    }),
  });

  // 2. Send the bytes straight to Google Drive (reported as 0-95% of overall progress).
  const driveFile = await xhrJson<{ id: string }>(
    'PUT',
    session.uploadUrl,
    { 'Content-Type': file.type },
    file,
    (fraction) => report(fraction * 0.95),
    callbacks.signal,
  );

  // 3. Have our API verify the file and record it.
  const result = await apiFetch<UploadedImage>('/api/images/finalize', {
    method: 'POST',
    body: JSON.stringify({
      driveFileId: driveFile.id,
      originalFilename: file.name,
      folderId: options.folderId ?? null,
      public: options.isPublic,
      maxUploadSizeMb: options.maxUploadSizeMb,
      allowedFormats: options.allowedFormats,
    }),
  });
  callbacks.onProgress?.(100);
  return result;
}
export async function fetchPrivateImageBlobUrl(imageId: string): Promise<string> {
  const idToken = await getFreshIdToken();
  const driveToken = getDriveAccessToken();
  if (!driveToken) {
    throw new ApiClientError('Google Drive session is not connected.', 401, 'DRIVE_TOKEN_MISSING');
  }

  const res = await fetch(`/api/images/${encodeURIComponent(imageId)}/content`, {
    headers: {
      Authorization: `Bearer ${idToken}`,
      'X-Drive-Token': driveToken,
    },
  });
  if (!res.ok) {
    throw new ApiClientError('Unable to load private image.', res.status);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function updateImageRecord(
  imageId: string,
  payload: { filename?: string; folderId?: string | null; public?: boolean },
): Promise<{ id: string; filename: string; public: boolean }> {
  return apiFetch(`/api/images/${encodeURIComponent(imageId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteImageRecord(imageId: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/images/${encodeURIComponent(imageId)}`, {
    method: 'DELETE',
  });
}

export async function createFolderRecord(name: string, parentId?: string | null): Promise<{
  id: string;
  name: string;
  parentId: string | null;
  driveFolderId: string;
}> {
  return apiFetch('/api/folders', {
    method: 'POST',
    body: JSON.stringify({ name, parentId: parentId ?? null }),
  });
}

export async function renameFolderRecord(folderId: string, name: string): Promise<{ id: string; name: string }> {
  return apiFetch(`/api/folders/${encodeURIComponent(folderId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export async function deleteFolderRecord(folderId: string): Promise<{ deleted: boolean }> {
  return apiFetch(`/api/folders/${encodeURIComponent(folderId)}`, {
    method: 'DELETE',
  });
}

export async function checkDriveStatus(): Promise<{
  connected: boolean;
  reason?: string;
  rootFolderValid?: boolean;
  availableFolders: Array<{ id: string; name: string }>;
}> {
  return apiFetch('/api/drive/status', { method: 'GET' }, false);
}

export async function configureRootFolder(payload: {
  mode: 'ensure_default' | 'create_new' | 'select_existing';
  folderName?: string;
  folderId?: string;
}): Promise<{ rootFolderId: string; rootFolderName: string; status: 'connected' }> {
  return apiFetch('/api/drive/root-folder', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function syncWithGoogleDrive(payload: {
  rootFolderId: string;
  knownImages: Array<Pick<ImageRecord, 'id' | 'driveFileId' | 'filename' | 'size' | 'folderId' | 'status'>>;
  knownFolders: Array<{ id: string; driveFolderId: string; name: string }>;
}): Promise<SyncSummary> {
  return apiFetch('/api/drive/sync', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
}

export function buildPublicImageUrl(imageId: string, baseUrl?: string): string {
  const origin = (baseUrl && baseUrl.trim() ? baseUrl.trim() : window.location.origin).replace(/\/+$/, '');
  return `${origin}/img/${imageId}`;
}

export function buildHtmlEmbed(imageId: string, filename: string, baseUrl?: string): string {
  const url = buildPublicImageUrl(imageId, baseUrl);
  const safeAlt = filename.replace(/"/g, '&quot;');
  return `<img src="${url}" alt="${safeAlt}" />`;
}

export function buildMarkdownEmbed(imageId: string, filename: string, baseUrl?: string): string {
  const url = buildPublicImageUrl(imageId, baseUrl);
  const safeAlt = filename.replace(/[\[\]]/g, '');
  return `![${safeAlt}](${url})`;
}

export function getGoogleDriveViewUrl(driveFileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(driveFileId)}/view`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
