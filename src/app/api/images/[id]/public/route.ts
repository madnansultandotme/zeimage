import { requireSession } from '@/server/auth';
import { assertValidId, route } from '@/server/http';
import { setImageVisibility } from '@/server/images';

export const POST = route(async (request, ctx: RouteContext<'/api/images/[id]/public'>) => {
  const session = await requireSession(request, { drive: true });
  const { id } = await ctx.params;
  assertValidId(id, 'image');
  await setImageVisibility(session, id, true);
  return Response.json({ id, public: true });
});
