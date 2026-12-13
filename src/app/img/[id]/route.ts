import { openPublicFileStream } from '@/server/drive';
import { getPublicImage } from '@/server/firestore';
import { ID_PATTERN, jsonError, route } from '@/server/http';
import { enforceRateLimit } from '@/server/rate-limit';

/**
 * Public image delivery: GET /img/:id
 *
 * Streams the image bytes from Google Drive. The Drive file ID never appears in the URL or
 * in any response header, so consuming sites are decoupled from the storage provider.
 */
export const GET = route(async (request, ctx: RouteContext<'/img/[id]'>) => {
  await enforceRateLimit(request, 'img', 240);

  const { id } = await ctx.params;
  if (!ID_PATTERN.test(id)) return jsonError('Image not found.', 404);

  const image = await getPublicImage(id);
  if (!image) return jsonError('Image not found.', 404);

  const upstream = await openPublicFileStream(image.driveFileId);
  if (!upstream?.body) return jsonError('This image is no longer available.', 404);

  const filename = image.filename.replace(/["\r\n\\]/g, '');
  const headers = new Headers({
    'Content-Type': image.mimeType || upstream.headers.get('content-type') || 'application/octet-stream',
    'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': `inline; filename="${filename}"`,
    // SVGs are served as images only; this stops any script inside from running if opened directly.
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  });
  const length = upstream.headers.get('content-length');
  if (length) headers.set('Content-Length', length);

  return new Response(upstream.body, { status: 200, headers });
});
