import { requireSession } from '@/server/auth';
import { openFileStream } from '@/server/drive';
import { getDoc } from '@/server/firestore';
import { assertValidId, route } from '@/server/http';
import { assertOwnedBy } from '@/server/ownership';

/** Owner-only image bytes, for previewing private images in the dashboard. */
export const GET = route(async (request, ctx: RouteContext<'/api/images/[id]/content'>) => {
  const session = await requireSession(request, { drive: true });
  const { id } = await ctx.params;
  assertValidId(id, 'image');

  const image = assertOwnedBy(await getDoc('images', id, session.idToken), session.uid, 'Image not found.');

  const upstream = await openFileStream(session.driveToken, String(image.driveFileId));
  const headers = new Headers({
    'Content-Type': String(image.mimeType || upstream.headers.get('content-type') || 'application/octet-stream'),
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  });
  const length = upstream.headers.get('content-length');
  if (length) headers.set('Content-Length', length);
  return new Response(upstream.body, { status: 200, headers });
});
