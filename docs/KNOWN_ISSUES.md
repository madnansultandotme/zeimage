# Known issues

Gaps, unverified behaviour and trade-offs in the current code. For setup steps see [SELF_HOSTING.md](SELF_HOSTING.md).

## Verified, and not verified

Checked on every change: `tsc --noEmit`, ESLint (no errors), the Vitest unit tests and `next build`.

**Not run against real Firebase, Google Drive or a Docker daemon.** Unit tests cover the pure logic (key handling, encryption, OAuth state, rate limiting, ownership checks, query building, config parsing, the TypeScript client). These parts still need a real end-to-end check on your own deployment:

- **Service account access to Firestore.** The `/api/v1` routes mint a token from `FIREBASE_SERVICE_ACCOUNT` and call Firestore REST with it. Check that the account has permission to read and write Firestore. A key created from Firebase **Project settings > Service accounts** normally does.
- **Firestore indexes.** Listing images with `folderId`, and the dashboard queries, need the indexes in `firebase/firestore.indexes.json`. Until `firebase deploy --only firestore` finishes and the indexes build, those queries fail with a "requires an index" error.
- **Firestore rules.** `firebase/firestore.rules` was edited by hand (admins collection) and is not covered by the emulator tests. `@firebase/eslint-plugin-security-rules` is installed but not wired into `eslint.config.mjs`, so the rules file is not linted.
- **Google Drive connection** with a real OAuth client: consent, refresh token storage, token refresh, revoke.
- **Direct-to-Drive upload for files over 4 MB** in the dashboard (`/api/images/upload-session`, browser PUT to Google, then `/api/images/finalize`). It depends on Google returning CORS headers for the upload session when the `Origin` header is sent at creation. If browsers block the PUT, uploads over 4 MB fail while smaller uploads still work. The threshold is `DIRECT_REQUEST_MAX_BYTES` in `src/lib/api-client.ts`.
- **Public image delivery** (`src/app/img/[id]/route.ts`) relies on Google's anonymous download endpoints for shared files. Google can change how those behave (for example an HTML interstitial for some files). When that happens the route returns 404.
- **The Docker image.** The `Dockerfile` and `docker-compose.yml` were written and the Compose file validated, but the image was not built here. CI builds it on every push.

## API limitations

- **Upload size on Vercel.** `POST /api/v1/images` sends the whole file in one request. Vercel rejects request bodies above about 4.5 MB before ZeImage sees them. The dashboard avoids this with direct-to-Drive uploads, which the API does not offer yet. Self-hosted Node.js and Docker have no such limit. [VERCEL.md](VERCEL.md#limits-that-matter) describes Vercel's opt-in beta that raises it.
- **No folder endpoints.** The API can upload into a folder (`folderId`) and filter by it, but creating, renaming and listing folders is dashboard-only. Copy a folder's ID from the **Folders** page.
- **No update endpoint.** Renaming, moving and changing visibility of an existing image is dashboard-only. Delete and re-upload through the API instead.
- **Keys have no scopes or expiry.** Every key can upload, read and delete. There is no `lastUsedAt`. Revoke a key by deleting it.
- **Old keys do not work.** Keys that start with `iv_live_` come from before the rename. The dashboard marks them as legacy, and they must be recreated.
- **Rate limits are per process** unless Upstash is configured. On Vercel each serverless instance has its own memory, so the limits are not shared. If Redis is down, the limiter lets requests through.
- **One Drive connection per user.** All of a user's keys upload to the same Google Drive account.

## Behaviour to be aware of

- **Admins see every user's records in the dashboard.** An admin (a user with an `admins/{uid}` document) can read all users' images and folders, because the rules allow it and the dashboard queries without a `userId` filter. On a public hosted instance, create admin documents only for people who should have that access. Admins cannot read Drive refresh tokens.
- **The API bypasses Firestore security rules.** API-key requests use a service account, so ownership is enforced in code (`assertOwnedBy`, and `userId` filters). Any new API route that reads a user-owned record must do the same. See [ARCHITECTURE.md](ARCHITECTURE.md).
- **Drive access depends on a stored refresh token.** Google can invalidate it: the user revokes access, it goes unused for 6 months, or the OAuth consent screen is in Testing mode (7-day expiry). The app then asks the user to reconnect, and API calls return `409 DRIVE_NOT_CONNECTED`. Changing `DRIVE_TOKEN_ENCRYPTION_KEY` forces every user to reconnect.
- **`/img/:id` streams from Drive through the server.** Hosting limits on bandwidth and function duration apply, and very large images on slow connections can be cut off on serverless platforms.
- **Folder deletion removes the Drive folder and everything inside it**, but image records inside it stay in the catalog until the next Drive sync marks them missing.
- **Uploads over 4 MB in the dashboard are validated after upload.** The file lands in Drive first and is deleted if `finalize` rejects it, so a rejected file briefly exists in the user's Drive.
- **Landing page and thumbnails use `<img>`**, which triggers `@next/next/no-img-element` lint warnings. They are warnings, not errors.
- **`cacheComponents` is on.** The API routes are dynamic and the pages are client-rendered shells, so it has no visible effect today. The `runtime`, `dynamic` and `revalidate` route exports are not allowed while it is on.
- **`next.config.ts` has a Turbopack rule for `@tailwindcss/turbopack`** generated by the scaffold. It was left as generated.

## Ideas not done yet

- Direct-to-Drive uploads and image updates in the API.
- Per-key scopes, expiry and usage statistics.
- Image resizing and format conversion through URL parameters.
- Folder endpoints in the API.
- Emulator tests for `firestore.rules`.
