import { requireSession } from '@/server/auth';
import { getDefaultMaxUploadMb } from '@/server/config';
import { ApiError, route } from '@/server/http';
import { maxBytesFromMb } from '@/server/image-validation';
import { enforceRateLimit } from '@/server/rate-limit';
import { handleUpload } from '@/server/upload-handler';
import { parseAllowedFormats } from '@/server/workspace';

/**
 * Single-request upload: POST /api/images/upload (multipart/form-data).
 *
 * Fields: file, folderId?, public? ("false" to keep private), maxUploadSizeMb?, allowedFormats? (JSON array).
 *
 * The whole file travels in this request, so on Vercel it is limited by the platform's
 * request body cap (about 4.5 MB). Larger files use /api/images/upload-session instead.
 */
export const POST = route(async (request) => {
  await enforceRateLimit(request, 'upload', 60);
  const session = await requireSession(request, { drive: true });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new ApiError('Expected a multipart/form-data body with a "file" field.', 400);
  }

  const file = form.get('file');
  if (!(file instanceof File)) throw new ApiError('No image file was provided.', 400);

  const folderField = form.get('folderId');
  const folderId = typeof folderField === 'string' && folderField.trim() ? folderField.trim() : null;
  const isPublic = form.get('public') !== 'false';

  const requestedMb = Number(form.get('maxUploadSizeMb') || getDefaultMaxUploadMb());
  const maxBytes = maxBytesFromMb(Number.isFinite(requestedMb) ? requestedMb : getDefaultMaxUploadMb());

  let allowedFormats = parseAllowedFormats(undefined);
  const allowedField = form.get('allowedFormats');
  if (typeof allowedField === 'string' && allowedField.trim()) {
    try {
      allowedFormats = parseAllowedFormats(JSON.parse(allowedField));
    } catch {
      // Malformed list: keep the default of all supported formats.
    }
  }

  const recorded = await handleUpload(request, session, { file, folderId, isPublic, maxBytes, allowedFormats });
  return Response.json(recorded, { status: 201 });
});
