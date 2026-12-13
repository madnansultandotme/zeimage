import { requireSession } from '@/server/auth';
import * as drive from '@/server/drive';
import { commit } from '@/server/firestore';
import { parseJson, route } from '@/server/http';
import { createFolderSchema } from '@/server/schemas';
import { newFolderId, resolveDriveFolder } from '@/server/workspace';

/** Creates a folder in Drive (under the parent folder or the root) and records it. */
export const POST = route(async (request) => {
  const session = await requireSession(request, { drive: true });
  const { name, parentId = null } = await parseJson(request, createFolderSchema, 'Invalid folder request.');

  const parentDriveFolderId = await resolveDriveFolder(session, parentId);
  const created = await drive.createFolder(session.driveToken, name, parentDriveFolderId);

  const id = newFolderId();
  try {
    await commit(
      [
        {
          op: 'create',
          collection: 'folders',
          id,
          data: { id, userId: session.uid, name, parentId, driveFolderId: created.id },
          timestamps: ['createdAt', 'updatedAt'],
        },
      ],
      session.idToken,
    );
  } catch (error) {
    await drive.deleteFile(session.driveToken, created.id).catch(() => undefined);
    throw error;
  }

  return Response.json({ id, name, parentId, driveFolderId: created.id }, { status: 201 });
});
