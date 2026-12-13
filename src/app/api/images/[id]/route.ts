import type { SupportedExtension } from '@/types/domain';
import { requireSession } from '@/server/auth';
import * as drive from '@/server/drive';
import { commit, getDoc, type Write } from '@/server/firestore';
import { ApiError, assertValidId, parseJson, route } from '@/server/http';
import { requireImage } from '@/server/images';
import { sanitizeFilename } from '@/server/image-validation';
import { updateImageSchema } from '@/server/schemas';
import { publicImageData } from '@/server/workspace';

/** Rename an image, move it to another folder, and/or change its visibility. */
export const PATCH = route(async (request, ctx: RouteContext<'/api/images/[id]'>) => {
  const session = await requireSession(request, { drive: true });
  const { id } = await ctx.params;
  assertValidId(id, 'image');
  const changes = await parseJson(request, updateImageSchema, 'Invalid update payload.');

  const image = await requireImage(session, id);
  const driveFileId = String(image.driveFileId);
  const updates: Record<string, unknown> = {};
  const mask = ['updatedAt'];
  let filename = String(image.filename);

  if (changes.filename && changes.filename !== image.filename) {
    filename = sanitizeFilename(changes.filename, String(image.extension) as SupportedExtension);
    await drive.renameFile(session.driveToken, driveFileId, filename);
    updates.filename = filename;
    mask.push('filename');
  }

  if (changes.folderId !== undefined && changes.folderId !== image.folderId) {
    let targetDriveFolderId: string;
    if (changes.folderId) {
      const folder = await getDoc('folders', changes.folderId, session.idToken);
      if (!folder) throw new ApiError('Destination folder not found.', 404);
      targetDriveFolderId = String(folder.driveFolderId);
    } else {
      const connection = await getDoc('storageConnections', session.uid, session.idToken);
      if (!connection?.rootFolderId) throw new ApiError('Root folder is not configured.', 400);
      targetDriveFolderId = String(connection.rootFolderId);
    }
    await drive.moveFile(session.driveToken, driveFileId, targetDriveFolderId);
    updates.folderId = changes.folderId;
    mask.push('folderId');
  }

  const isPublic = changes.public ?? Boolean(image.public);
  if (changes.public !== undefined && changes.public !== image.public) {
    if (changes.public) await drive.makePublic(session.driveToken, driveFileId);
    else await drive.makePrivate(session.driveToken, driveFileId);
    updates.public = changes.public;
    mask.push('public');
  }

  const writes: Write[] = [
    {
      op: 'update',
      collection: 'images',
      id,
      data: { ...image, ...updates },
      mask,
      timestamps: ['updatedAt'],
    },
    isPublic
      ? {
          op: 'update',
          collection: 'publicImages',
          id,
          data: publicImageData(image, filename),
          timestamps: ['createdAt'],
        }
      : { op: 'delete', collection: 'publicImages', id },
  ];
  await commit(writes, session.idToken);

  return Response.json({ id, ...updates, public: isPublic, filename });
});

/** Deletes the file from Google Drive and removes its catalog and public-lookup records. */
export const DELETE = route(async (request, ctx: RouteContext<'/api/images/[id]'>) => {
  const session = await requireSession(request, { drive: true });
  const { id } = await ctx.params;
  assertValidId(id, 'image');

  const image = await requireImage(session, id);
  const result = await drive.deleteFile(session.driveToken, String(image.driveFileId));
  await commit(
    [
      { op: 'delete', collection: 'images', id },
      { op: 'delete', collection: 'publicImages', id },
    ],
    session.idToken,
  );
  return Response.json({ deleted: true, id, driveAlreadyMissing: result.alreadyMissing });
});
