import 'server-only';
import type { SupportedMimeType } from '@/types/domain';
import type { Session } from './auth';
import * as drive from './drive';
import { ApiError } from './http';
import { assertSafeSvg, inspectImage, sanitizeFilename } from './image-validation';
import { recordUploadedImage, type RecordedImage } from './uploads';
import { availableFilename, resolveDriveFolder } from './workspace';

export interface UploadInput {
  file: File;
  folderId: string | null;
  isPublic: boolean;
  /** Largest accepted file, in bytes. */
  maxBytes: number;
  allowedFormats: SupportedMimeType[];
}

/**
 * Validates one uploaded file, stores it in the user's Drive folder and records it in the catalog.
 * Shared by the dashboard upload route and the API-key upload route, which differ only in who
 * supplies the limits (the browser form versus the owner's saved workspace settings).
 */
export async function handleUpload(
  request: Request,
  session: Session & { driveToken: string },
  input: UploadInput,
): Promise<RecordedImage> {
  const { file } = input;
  if (file.size > input.maxBytes) {
    throw new ApiError(
      `File exceeds the maximum upload size of ${Math.round(input.maxBytes / 1024 / 1024)} MB.`,
      413,
      'FILE_TOO_LARGE',
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const inspected = inspectImage(bytes, input.allowedFormats);
  if (inspected.mimeType === 'image/svg+xml') assertSafeSvg(bytes);

  const driveFolderId = await resolveDriveFolder(session, input.folderId);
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

  return recordUploadedImage(request, session, {
    file: uploaded,
    filename,
    originalFilename,
    inspected,
    folderId: input.folderId,
    isPublic: input.isPublic,
  });
}
