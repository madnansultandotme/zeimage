import { requireSession } from '@/server/auth';
import * as drive from '@/server/drive';
import { getDriveAccessToken } from '@/server/drive-connection';
import { getDoc } from '@/server/firestore';
import { ApiError, route } from '@/server/http';

/** Reports whether the stored Drive authorization works and whether the saved root folder is still valid. */
export const GET = route(async (request) => {
  const session = await requireSession(request);
  try {
    const driveToken = await getDriveAccessToken(session.uid, session.idToken);
    const [folders, connection] = await Promise.all([
      drive.listFolders(driveToken),
      getDoc('storageConnections', session.uid, session.idToken),
    ]);
    let rootFolderValid = false;
    if (connection?.rootFolderId) {
      const root = await drive.getFile(driveToken, String(connection.rootFolderId));
      rootFolderValid = Boolean(root && !root.trashed);
    }
    return Response.json({ connected: true, rootFolderValid, availableFolders: folders });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return Response.json({ connected: false, reason: error.message, availableFolders: [] });
    }
    throw error;
  }
});
