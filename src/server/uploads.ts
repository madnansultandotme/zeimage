import 'server-only';
import type { SupportedMimeType } from '@/types/domain';
import type { Session } from './auth';
import { getBaseUrl } from './config';
import * as drive from './drive';
import { commit } from './firestore';
import type { InspectedImage } from './image-validation';
import { imageCreateWrites, newImageId } from './workspace';

export interface RecordedImage {
  id: string;
  filename: string;
  originalFilename: string;
  mimeType: SupportedMimeType;
  size: number;
  width: number;
  height: number;
  extension: string;
  public: boolean;
  folderId: string | null;
  url: string;
  publicUrl: string;
}

/**
 * Final step shared by every upload path. The file is already in Drive under its final
 * name and has passed validation; this shares it if public and writes the catalog records.
 */
export async function recordUploadedImage(
  request: Request,
  session: Session & { driveToken: string },
  input: {
    file: drive.DriveFile;
    filename: string;
    originalFilename: string;
    inspected: InspectedImage;
    folderId: string | null;
    isPublic: boolean;
  },
): Promise<RecordedImage> {
  const { file, inspected } = input;

  if (input.isPublic) await drive.makePublic(session.driveToken, file.id);

  const id = newImageId();
  const width = inspected.width || file.width || 0;
  const height = inspected.height || file.height || 0;

  try {
    await commit(
      imageCreateWrites({
        id,
        userId: session.uid,
        folderId: input.folderId,
        driveFileId: file.id,
        filename: input.filename,
        originalFilename: input.originalFilename,
        mimeType: inspected.mimeType,
        size: file.size,
        width,
        height,
        extension: inspected.extension,
        isPublic: input.isPublic,
      }),
      session.idToken,
    );
  } catch (error) {
    // Do not leave an orphaned (possibly public) file behind if the catalog write fails.
    await drive.deleteFile(session.driveToken, file.id).catch(() => undefined);
    throw error;
  }

  return {
    id,
    filename: input.filename,
    originalFilename: input.originalFilename,
    mimeType: inspected.mimeType,
    size: file.size,
    width,
    height,
    extension: inspected.extension,
    public: input.isPublic,
    folderId: input.folderId,
    url: `/img/${id}`,
    publicUrl: `${getBaseUrl(request)}/img/${id}`,
  };
}
