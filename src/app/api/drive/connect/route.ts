import { requireSession } from '@/server/auth';
import { getBaseUrl } from '@/server/config';
import { buildConnectUrl, disconnectDrive } from '@/server/drive-connection';
import { route } from '@/server/http';
import { enforceRateLimit } from '@/server/rate-limit';

/** Returns the Google consent URL that starts the one-time, long-lived Drive authorization. */
export const POST = route(async (request) => {
  await enforceRateLimit(request, 'drive-connect', 20);
  const session = await requireSession(request);
  const url = await buildConnectUrl({
    uid: session.uid,
    email: session.email,
    baseUrl: getBaseUrl(request),
  });
  return Response.json({ url });
});

/** Revokes the Drive grant at Google and deletes the stored refresh token. */
export const DELETE = route(async (request) => {
  const session = await requireSession(request);
  await disconnectDrive(session.uid, session.idToken);
  return Response.json({ disconnected: true });
});
