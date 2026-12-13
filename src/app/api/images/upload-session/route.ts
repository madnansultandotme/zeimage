import { requireSession } from '@/server/auth';
import { getBaseUrl, getDefaultMaxUploadMb } from '@/server/config';
import * as drive from '@/server/drive';
import { ApiError, parseJson, route } from '@/server/http';
import { maxBytesFromMb, MIME_TO_EXTENSION, sanitizeFilename } from '@/server/image-validation';
import { enforceRateLimit } from '@/server/rate-limit';
import { uploadSessionSchema } from '@/server/schemas';
import { availableFilename, parseAllowedFormats, resolveDriveFolder } from '@/server/workspace';

/**
 * Step 1 of a direct-to-Drive upload.
 *
 * Creates a Google Drive resumable-upload session and returns its URL. The browser sends the
 * file bytes straight to that URL (no Vercel body limit), then calls /api/images/finalize.
 */
export const POST = route(async (request) => {
  await enforceRateLimit(request, 'upload-session', 60);
  const session = await requireSession(request, { drive: true });
  const body = await parseJson(request, uploadSessionSchema);

  const allowed = parseAllowedFormats(body.allowedFormats);
  if (!allowed.includes(body.mimeType)) {
    throw new ApiError(`${body.mimeType} uploads are disabled in your workspace settings.`, 400);
  }

  const maxBytes = maxBytesFromMb(body.maxUploadSizeMb ?? getDefaultMaxUploadMb());
  if (body.size > maxBytes) {
    throw new ApiError(`File exceeds the maximum upload size of ${Math.round(maxBytes / 1024 / 1024)} MB.`, 400);
  }

  const driveFolderId = await resolveDriveFolder(session, body.folderId);
  const filename = await availableFilename(
    session,
    driveFolderId,
    sanitizeFilename(body.filename, MIME_TO_EXTENSION[body.mimeType]),
  );

  const uploadUrl = await drive.createResumableSession(session.driveToken, {
    name: filename,
    mimeType: body.mimeType,
    size: body.size,
    parentId: driveFolderId,
    origin: request.headers.get('origin') ?? getBaseUrl(request),
  });

  return Response.json({ uploadUrl, filename });
});
