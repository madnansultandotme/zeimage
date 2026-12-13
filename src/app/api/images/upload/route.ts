import { requireSession } from '@/server/auth';
import { getDefaultMaxUploadMb } from '@/server/config';
import * as drive from '@/server/drive';
import { ApiError, route } from '@/server/http';
import {
  assertSafeSvg,
  inspectImage,
  maxBytesFromMb,
  sanitizeFilename,
} from '@/server/image-validation';
import { enforceRateLimit } from '@/server/rate-limit';
import { recordUploadedImage } from '@/server/uploads';
import { availableFilename, parseAllowedFormats, resolveDriveFolder } from '@/server/workspace';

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
  if (file.size > maxBytes) {
    throw new ApiError(`File exceeds the maximum upload size of ${Math.round(maxBytes / 1024 / 1024)} MB.`, 400);
  }

  let allowed = parseAllowedFormats(undefined);
  const allowedField = form.get('allowedFormats');
  if (typeof allowedField === 'string' && allowedField.trim()) {
    try {
      allowed = parseAllowedFormats(JSON.parse(allowedField));
    } catch {
      // Malformed list: keep the default of all supported formats.
    }
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const inspected = inspectImage(bytes, allowed);
  if (inspected.mimeType === 'image/svg+xml') assertSafeSvg(bytes);

  const driveFolderId = await resolveDriveFolder(session, folderId);
  const originalFilename = file.name || 'image';
  const filename = await availableFilename(
    session,
    driveFolderId,
    sanitizeFilename(originalFilename, inspected.extension),
  );

  const uploaded = await drive.uploadFile(session.driveToken, {
    bytes,
    name: filename,
    mimeType: inspected.mimeType,
    parentId: driveFolderId,
  });

  const recorded = await recordUploadedImage(request, session, {
    file: uploaded,
    filename,
    originalFilename,
    inspected,
    folderId,
    isPublic,
  });
  return Response.json(recorded, { status: 201 });
});
