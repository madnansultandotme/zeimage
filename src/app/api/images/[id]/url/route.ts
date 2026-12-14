import { requireSession } from '@/server/auth';
import { getBaseUrl } from '@/server/config';
import { getDoc } from '@/server/firestore';
import { assertValidId, route } from '@/server/http';
import { assertOwnedBy } from '@/server/ownership';

/** Returns the stable public URL plus ready-to-paste HTML and Markdown embeds. */
export const GET = route(async (request, ctx: RouteContext<'/api/images/[id]/url'>) => {
  const session = await requireSession(request);
  const { id } = await ctx.params;
  assertValidId(id, 'image');

  const image = assertOwnedBy(await getDoc('images', id, session.idToken), session.uid, 'Image not found.');

  const url = `${getBaseUrl(request)}/img/${id}`;
  const filename = String(image.filename || 'image');
  return Response.json({
    id,
    public: Boolean(image.public),
    url,
    html: `<img src="${url}" alt="${filename.replace(/"/g, '&quot;')}" />`,
    markdown: `![${filename.replace(/[[\]]/g, '')}](${url})`,
  });
});
