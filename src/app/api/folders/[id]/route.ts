import { requireSession } from '@/server/auth';
import * as drive from '@/server/drive';
import { commit, getDoc } from '@/server/firestore';
import { assertValidId, parseJson, route } from '@/server/http';
import { assertOwnedBy } from '@/server/ownership';
import { updateFolderSchema } from '@/server/schemas';

export const PATCH = route(async (request, ctx: RouteContext<'/api/folders/[id]'>) => {
  const session = await requireSession(request, { drive: true });
  const { id } = await ctx.params;
  assertValidId(id, 'folder');
  const { name } = await parseJson(request, updateFolderSchema, 'Invalid folder name.');

  const folder = assertOwnedBy(await getDoc('folders', id, session.idToken), session.uid, 'Folder not found.');

  await drive.renameFile(session.driveToken, String(folder.driveFolderId), name);
  await commit(
    [
      {
        op: 'update',
        collection: 'folders',
        id,
        data: { ...folder, name },
        mask: ['name', 'updatedAt'],
        timestamps: ['updatedAt'],
      },
    ],
    session.idToken,
  );
  return Response.json({ id, name });
});

/** Deletes the folder in Drive (including its contents) and its catalog record. */
export const DELETE = route(async (request, ctx: RouteContext<'/api/folders/[id]'>) => {
  const session = await requireSession(request, { drive: true });
  const { id } = await ctx.params;
  assertValidId(id, 'folder');

  const folder = assertOwnedBy(await getDoc('folders', id, session.idToken), session.uid, 'Folder not found.');

  await drive.deleteFile(session.driveToken, String(folder.driveFolderId));
  await commit([{ op: 'delete', collection: 'folders', id }], session.idToken);
  return Response.json({ deleted: true, id });
});
