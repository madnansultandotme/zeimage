import { requireApiKeySession } from '@/server/api-auth';
import { apiJson, toApiImage } from '@/server/api-v1';
import { getBaseUrl } from '@/server/config';
import { assertValidId, route } from '@/server/http';
import { deleteImage, requireImage } from '@/server/images';

/** Returns one of the key owner's images. */
export const GET = route(async (request, ctx: RouteContext<'/api/v1/images/[id]'>) => {
  const session = await requireApiKeySession(request, { kind: 'read' });
  const { id } = await ctx.params;
  assertValidId(id, 'image');
  const image = await requireImage(session, id);
  return apiJson(session, toApiImage(image, getBaseUrl(request)));
});

/** Deletes the image from the owner's Google Drive and from ZeImage. Its URL stops working. */
export const DELETE = route(async (request, ctx: RouteContext<'/api/v1/images/[id]'>) => {
  const session = await requireApiKeySession(request, { drive: true, kind: 'write' });
  const { id } = await ctx.params;
  assertValidId(id, 'image');
  await deleteImage(session, id);
  return apiJson(session, { deleted: true, id });
});
