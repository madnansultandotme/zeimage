import { requireSession } from '@/server/auth';
import { getDefaultMaxUploadMb } from '@/server/config';
import * as drive from '@/server/drive';
import { ApiError, parseJson, route } from '@/server/http';
import {
  assertSafeSvg,
  HEAD_BYTES,
  inspectImage,
  MAX_SVG_BYTES,
  maxBytesFromMb,
  sanitizeFilename,
  uniqueFilename,
} from '@/server/image-validation';
import { enforceRateLimit } from '@/server/rate-limit';
import { finalizeUploadSchema } from '@/server/schemas';
import { recordUploadedImage } from '@/server/uploads';
import { parseAllowedFormats, resolveDriveFolder } from '@/server/workspace';

/**
 * Step 3 of a direct-to-Drive upload.
 *
 * The browser has already sent the bytes to Drive. Because the server never saw them, it
 * re-reads the file from Drive and applies the same checks as a normal upload (size, magic
 * bytes, SVG safety). A file that fails any check is deleted from Drive.
 */
export const POST = route(async (request) => {
  await enforceRateLimit(request, 'finalize', 60);
  const session = await requireSession(request, { drive: true });
  const body = await parseJson(request, finalizeUploadSchema);

  const file = await drive.getFile(session.driveToken, body.driveFileId);
  if (!file || file.trashed) throw new ApiError('Uploaded file was not found in Google Drive.', 404);

  const driveFolderId = await resolveDriveFolder(session, body.folderId);
  // Only register files that were uploaded into the folder this request targets.
  if (!file.parents.includes(driveFolderId)) {
    throw new ApiError('Uploaded file is not in the expected Google Drive folder.', 400);
  }

  const reject = async (error: ApiError): Promise<never> => {
    await drive.deleteFile(session.driveToken, file.id).catch(() => undefined);
    throw error;
  };

  const maxBytes = maxBytesFromMb(body.maxUploadSizeMb ?? getDefaultMaxUploadMb());
  if (file.size > maxBytes) {
    return reject(new ApiError(`File exceeds the maximum upload size of ${Math.round(maxBytes / 1024 / 1024)} MB.`, 400));
  }

  let inspected;
  try {
    const head = await drive.readFileHead(session.driveToken, file.id, HEAD_BYTES);
    inspected = inspectImage(head, parseAllowedFormats(body.allowedFormats));
    if (inspected.mimeType === 'image/svg+xml') {
      if (file.size > MAX_SVG_BYTES) throw new ApiError('SVG files larger than 2 MB are not supported.', 400);
      assertSafeSvg(await drive.readFileHead(session.driveToken, file.id, file.size));
    }
  } catch (error) {
    return reject(error instanceof ApiError ? error : new ApiError('Unable to verify the uploaded file.', 502));
  }

  // The extension chosen when the session was created came from the browser-declared type.
  // Align the stored name with what the bytes actually are, avoiding collisions.
  const siblings = (await drive.listFiles(session.driveToken, driveFolderId)).filter((f) => f.id !== file.id);
  const filename = uniqueFilename(
    sanitizeFilename(body.originalFilename, inspected.extension),
    siblings.map((f) => f.name),
  );
  if (filename !== file.name) await drive.renameFile(session.driveToken, file.id, filename);

  const recorded = await recordUploadedImage(request, session, {
    file: { ...file, name: filename },
    filename,
    originalFilename: body.originalFilename,
    inspected,
    folderId: body.folderId ?? null,
    isPublic: body.public,
  });
  return Response.json(recorded, { status: 201 });
});
