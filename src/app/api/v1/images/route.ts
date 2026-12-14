import { requireApiKeySession } from '@/server/api-auth';
import { apiJson, parsePageSize, recordedToApiImage, toApiImage } from '@/server/api-v1';
import { getBaseUrl } from '@/server/config';
import { queryDocs } from '@/server/firestore';
import { ApiError, ID_PATTERN, route } from '@/server/http';
import { maxBytesFromMb } from '@/server/image-validation';
import { decodePageToken, encodePageToken } from '@/server/pagination';
import { handleUpload } from '@/server/upload-handler';

/** Room for multipart boundaries and the other form fields on top of the file itself. */
const FORM_OVERHEAD_BYTES = 64 * 1024;

/**
 * Uploads one image to the key owner's Google Drive.
 *
 * multipart/form-data fields: file (required), folderId, public ("true" or "false").
 * Size limit, allowed formats and the default visibility come from the owner's saved Settings.
 */
export const POST = route(async (request) => {
  const session = await requireApiKeySession(request, { drive: true, kind: 'write' });
  const maxBytes = maxBytesFromMb(session.settings.maxUploadSizeMb);

  // Refuse oversized bodies before buffering them.
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes + FORM_OVERHEAD_BYTES) {
    throw new ApiError(
      `File exceeds the maximum upload size of ${session.settings.maxUploadSizeMb} MB.`,
      413,
      'FILE_TOO_LARGE',
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new ApiError('Expected a multipart/form-data body with a "file" field.', 400, 'INVALID_BODY');
  }

  const file = form.get('file');
  if (!(file instanceof File)) throw new ApiError('No image file was provided in the "file" field.', 400, 'FILE_REQUIRED');

  const folderField = form.get('folderId');
  const folderId = typeof folderField === 'string' && folderField.trim() ? folderField.trim() : null;
  if (folderId !== null && !ID_PATTERN.test(folderId)) {
    throw new ApiError('Invalid folderId.', 400, 'INVALID_FOLDER_ID');
  }

  const publicField = form.get('public');
  const isPublic = publicField === 'true' ? true : publicField === 'false' ? false : session.settings.defaultPublic;

  const recorded = await handleUpload(request, session, {
    file,
    folderId,
    isPublic,
    maxBytes,
    allowedFormats: session.settings.allowedFormats,
  });
  return apiJson(session, recordedToApiImage(recorded), 201);
});

/**
 * Lists the key owner's images, newest first.
 *
 * Query: limit (1-100, default 20), pageToken (from a previous response), folderId.
 */
export const GET = route(async (request) => {
  const session = await requireApiKeySession(request, { kind: 'read' });
  const params = new URL(request.url).searchParams;

  const limit = parsePageSize(params.get('limit'));
  const pageToken = params.get('pageToken');
  const folderId = params.get('folderId');
  if (folderId !== null && !ID_PATTERN.test(folderId)) {
    throw new ApiError('Invalid folderId.', 400, 'INVALID_FOLDER_ID');
  }

  const cursor = pageToken ? decodePageToken(pageToken) : null;

  const rows = await queryDocs(
    {
      collection: 'images',
      where: [
        { field: 'userId', value: session.uid },
        ...(folderId ? [{ field: 'folderId', value: folderId }] : []),
      ],
      orderByDescending: 'createdAt',
      // One extra row tells us whether another page exists.
      limit: limit + 1,
      after: cursor ? { value: cursor.createdAt, id: cursor.id } : undefined,
    },
    session.idToken,
  );

  const hasMore = rows.length > limit;
  // The query already filters by owner; the extra check keeps a bad index or query change from leaking records.
  const slice = hasMore ? rows.slice(0, limit) : rows;
  const last = slice[slice.length - 1];
  const page = slice.filter((row) => row.userId === session.uid);
  const baseUrl = getBaseUrl(request);

  return apiJson(session, {
    data: page.map((row) => toApiImage(row, baseUrl)),
    nextPageToken:
      hasMore && last ? encodePageToken({ createdAt: String(last.createdAt), id: String(last.id) }) : null,
  });
});
