import { requireSession } from '@/server/auth';
import * as drive from '@/server/drive';
import { commit, getDoc } from '@/server/firestore';
import { ApiError, assertValidId, parseJson, route } from '@/server/http';
import { updateFolderSchema } from '@/server/schemas';

export const PATCH = route(async (request, ctx: RouteContext<'/api/folders/[id]'>) => {
  const session = await requireSession(request, { drive: true });
  const { id } = await ctx.params;
  assertValidId(id, 'folder');
  const { name } = await parseJson(request, updateFolderSchema, 'Invalid folder name.');

  const folder = await getDoc('folders', id, session.idToken);
  if (!folder) throw new ApiError('Folder not found.', 404);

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

  const folder = await getDoc('folders', id, session.idToken);
  if (!folder) throw new ApiError('Folder not found.', 404);

  await drive.deleteFile(session.driveToken, String(folder.driveFolderId));
  await commit([{ op: 'delete', collection: 'folders', id }], session.idToken);
  return Response.json({ deleted: true, id });
});
