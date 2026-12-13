import type { SupportedExtension, SupportedMimeType } from '@/types/domain';
import { requireSession } from '@/server/auth';
import * as drive from '@/server/drive';
import { commitInBatches, getDoc, type Write } from '@/server/firestore';
import { ApiError, parseJson, route } from '@/server/http';
import { isSupportedMime, MIME_TO_EXTENSION } from '@/server/image-validation';
import { syncDriveSchema } from '@/server/schemas';
import { newImageId } from '@/server/workspace';

/**
 * Reconciles the catalog with Google Drive:
 * - images deleted in Drive are marked "missing" and unpublished,
 * - renamed or resized files are refreshed,
 * - image files found in the managed folders but not yet catalogued are imported (private).
 */
export const POST = route(async (request) => {
  const session = await requireSession(request, { drive: true });
  const { rootFolderId, knownImages, knownFolders } = await parseJson(
    request,
    syncDriveSchema,
    'Invalid sync payload.',
  );

  const foldersToScan = new Set<string>([rootFolderId]);
  for (const folder of knownFolders) if (folder.driveFolderId) foldersToScan.add(folder.driveFolderId);

  const inDrive = new Map<string, drive.DriveFile & { folderDriveId: string }>();
  for (const folderDriveId of foldersToScan) {
    try {
      for (const file of await drive.listFiles(session.driveToken, folderDriveId)) {
        if (!file.trashed && isSupportedMime(file.mimeType)) inDrive.set(file.id, { ...file, folderDriveId });
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) continue; // folder deleted in Drive
      throw error;
    }
  }

  const writes: Write[] = [];
  const missingIds: string[] = [];
  const updatedRecords: Array<{ id: string; filename: string; size: number }> = [];
  let activeCount = 0;

  for (const known of knownImages) {
    const file = inDrive.get(known.driveFileId);

    if (!file) {
      if (known.status === 'missing') continue;
      const full = await getDoc('images', known.id, session.idToken);
      if (!full) continue;
      missingIds.push(known.id);
      writes.push(
        {
          op: 'update',
          collection: 'images',
          id: known.id,
          data: { ...full, status: 'missing', public: false },
          mask: ['status', 'public', 'updatedAt'],
          timestamps: ['updatedAt'],
        },
        { op: 'delete', collection: 'publicImages', id: known.id },
      );
      continue;
    }

    activeCount++;
    inDrive.delete(known.driveFileId); // whatever remains afterwards is unmanaged and gets imported

    const changed = file.name !== known.filename || file.size !== known.size || known.status === 'missing';
    if (!changed) continue;
    const full = await getDoc('images', known.id, session.idToken);
    if (!full) continue;
    updatedRecords.push({ id: known.id, filename: file.name, size: file.size });
    writes.push({
      op: 'update',
      collection: 'images',
      id: known.id,
      data: {
        ...full,
        filename: file.name,
        size: file.size,
        width: file.width || Number(full.width) || 0,
        height: file.height || Number(full.height) || 0,
        status: 'active',
      },
      mask: ['filename', 'size', 'width', 'height', 'status', 'updatedAt'],
      timestamps: ['updatedAt'],
    });
  }

  const localFolderByDriveId = new Map(knownFolders.map((f) => [f.driveFolderId, f.id]));
  const importedFiles: Array<{
    driveFileId: string;
    filename: string;
    mimeType: SupportedMimeType;
    size: number;
    width: number;
    height: number;
    extension: SupportedExtension;
    folderDriveId: string | null;
  }> = [];

  for (const file of inDrive.values()) {
    const mimeType = file.mimeType as SupportedMimeType;
    const extension = MIME_TO_EXTENSION[mimeType];
    const id = newImageId();
    const folderId =
      file.folderDriveId === rootFolderId ? null : (localFolderByDriveId.get(file.folderDriveId) ?? null);

    writes.push({
      op: 'create',
      collection: 'images',
      id,
      data: {
        id,
        userId: session.uid,
        folderId,
        driveFileId: file.id,
        filename: file.name.slice(0, 255),
        originalFilename: file.name.slice(0, 255),
        mimeType,
        size: file.size,
        width: file.width || 0,
        height: file.height || 0,
        extension,
        public: false,
        status: 'active',
      },
      timestamps: ['createdAt', 'updatedAt'],
    });
    importedFiles.push({
      driveFileId: file.id,
      filename: file.name,
      mimeType,
      size: file.size,
      width: file.width || 0,
      height: file.height || 0,
      extension,
      folderDriveId: file.folderDriveId,
    });
  }

  const connection = await getDoc('storageConnections', session.uid, session.idToken);
  if (connection) {
    writes.push({
      op: 'update',
      collection: 'storageConnections',
      id: session.uid,
      data: { ...connection },
      mask: ['lastSyncedAt', 'updatedAt'],
      timestamps: ['lastSyncedAt', 'updatedAt'],
    });
  }

  await commitInBatches(writes, session.idToken);

  return Response.json({
    checkedCount: knownImages.length,
    activeCount,
    missingCount: missingIds.length,
    updatedCount: updatedRecords.length,
    importedCount: importedFiles.length,
    missingIds,
    updatedRecords,
    importedFiles,
  });
});
