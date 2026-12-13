import { requireSession } from '@/server/auth';
import { getDefaultRootFolderId } from '@/server/config';
import * as drive from '@/server/drive';
import { commit, getDoc } from '@/server/firestore';
import { ApiError, parseJson, route } from '@/server/http';
import { configureRootFolderSchema } from '@/server/schemas';

/** Chooses the Drive folder ImageVault manages: create one, pick an existing one, or use the default. */
export const POST = route(async (request) => {
  const session = await requireSession(request, { drive: true });
  const body = await parseJson(request, configureRootFolderSchema, 'Invalid root folder payload.');

  let root: { id: string; name: string };
  if (body.mode === 'create_new') {
    root = await drive.createFolder(session.driveToken, body.folderName || 'ImageVault', null);
  } else if (body.mode === 'select_existing') {
    if (!body.folderId) throw new ApiError('A folder must be selected.', 400);
    const file = await drive.getFile(session.driveToken, body.folderId);
    if (!file || file.trashed || file.mimeType !== drive.FOLDER_MIME) {
      throw new ApiError('Selected Google Drive folder was not found or is inaccessible.', 404);
    }
    root = { id: file.id, name: file.name };
  } else {
    root = await drive.ensureRootFolder(
      session.driveToken,
      body.folderName || 'ImageVault',
      getDefaultRootFolderId(),
    );
  }

  const existing = await getDoc('storageConnections', session.uid, session.idToken);
  await commit(
    [
      {
        op: existing ? 'update' : 'create',
        collection: 'storageConnections',
        id: session.uid,
        data: {
          id: session.uid,
          userId: session.uid,
          provider: 'google_drive',
          status: 'connected',
          accountEmail: session.email || 'user@example.com',
          rootFolderId: root.id,
          rootFolderName: root.name,
        },
        mask: existing
          ? ['status', 'accountEmail', 'rootFolderId', 'rootFolderName', 'updatedAt']
          : undefined,
        timestamps: existing ? ['updatedAt'] : ['createdAt', 'updatedAt'],
      },
    ],
    session.idToken,
  );

  return Response.json({ rootFolderId: root.id, rootFolderName: root.name, status: 'connected' });
});
