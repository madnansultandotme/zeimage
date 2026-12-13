import { requireSession } from '@/server/auth';
import { openFileStream } from '@/server/drive';
import { getDoc } from '@/server/firestore';
import { assertValidId, jsonError, route } from '@/server/http';

/** Owner-only image bytes, for previewing private images in the dashboard. */
export const GET = route(async (request, ctx: RouteContext<'/api/images/[id]/content'>) => {
  const session = await requireSession(request, { drive: true });
  const { id } = await ctx.params;
  assertValidId(id, 'image');

  const image = await getDoc('images', id, session.idToken);
  if (!image) return jsonError('Image not found.', 404);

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
