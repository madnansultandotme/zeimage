import { requireSession } from '@/server/auth';
import { completeConnection } from '@/server/drive-connection';
import { parseJson, route } from '@/server/http';
import { enforceRateLimit } from '@/server/rate-limit';
import { driveCallbackSchema } from '@/server/schemas';

/**
 * Completes the Google consent flow. The /drive/callback page posts the `code` and `state` Google
 * redirected back with, together with the signed-in user's Firebase ID token.
 */
export const POST = route(async (request) => {
  await enforceRateLimit(request, 'drive-callback', 20);
  const session = await requireSession(request);
  const { code, state } = await parseJson(request, driveCallbackSchema, 'Invalid authorization response.');
  await completeConnection({ uid: session.uid, idToken: session.idToken, code, state });
  return Response.json({ connected: true });
});
