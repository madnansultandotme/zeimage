# Known issues and setup checklist

State of the Next.js migration of ZeImage. Everything below is either something you must configure before the app can run, or a known gap compared with the original Vite/Express project.

Verified so far: `tsc --noEmit`, `eslint` (no errors) and `next build` all pass. **Nothing has been run against real Firebase or Google Drive**, so sign-in, Drive calls and uploads are untested.

## 1. Required configuration (the app will not start without these)

| # | What | Where |
|---|------|-------|
| 1 | Create `.env.local` from `.env.example` and fill in the `NEXT_PUBLIC_FIREBASE_*` values | project root |
| 2 | Use your own Firebase project. The original config belonged to an AI Studio-owned project, so Google sign-in will probably fail on `localhost` | Firebase console |
| 3 | Enable **Google** as a sign-in provider and add `localhost` and your production domains under Authentication → Settings → Authorized domains | Firebase console |
| 4 | Enable the **Google Drive API** and configure the OAuth consent screen with the `drive.file` scope | Google Cloud console |
| 5 | Create the Firestore database. If it is not the default one, set `NEXT_PUBLIC_FIREBASE_DATABASE_ID` | Firebase console |
| 6 | Deploy `firebase/firestore.rules` to that database (there is no `firebase.json` yet, so paste it in the console or add the file and use the Firebase CLI) | Firebase console |

Note: `NEXT_PUBLIC_*` values are inlined at build time. After changing them, restart `npm run dev` or rebuild.

## 2. Hardcoded values to change

- **Bootstrap admin email.** `ats7531331@gmail.com` is hardcoded in two places, and both must change together:
  - `src/lib/firebase.ts` (`ADMIN_BOOTSTRAPPED_EMAIL`, around line 245)
  - `firebase/firestore.rules` (`isBootstrappedAdmin()`, around line 31)

  The client check only decides the role written to a new user profile. The rules are what actually grant admin access.

## 3. Not verified at runtime

- **Direct-to-Drive upload for files over 4 MB** (`/api/images/upload-session`, browser PUT to Google, then `/api/images/finalize`). It depends on Google returning CORS headers for the upload session when the `Origin` header is sent at creation. If browsers block the PUT, uploads over 4 MB fail while smaller uploads still work. The threshold is `DIRECT_REQUEST_MAX_BYTES` in `src/lib/api-client.ts`.
- **Google sign-in popup and Drive token handling** in `src/lib/firebase.ts`.
- **Firestore REST calls made with the user's ID token** (`src/server/firestore.ts`). They rely on the rules accepting the writes exactly as the server builds them, including the `updateMask` plus `updatedAt` transform combination copied from the original.
- **Public image delivery** (`src/app/img/[id]/route.ts`) relies on Google's anonymous download endpoints for shared files. Google can change how those behave (for example an HTML interstitial for some files). When that happens the route returns 404.

## 4. Missing compared with the original project

- `POST /api/v1/images` (the API-key upload endpoint). The original was only a stub returning 401 or 501, and it was not ported. Keys created in Settings → API are stored but nothing accepts them yet.
- Tests. `tests/image-storage.test.ts` from the original was not ported, and there are no route tests.
- Docs from the original: `README.md` (the current one is the `create-next-app` default), `docs/GOOGLE_CLOUD_SETUP.md`, `security_spec.md`.
- `@firebase/eslint-plugin-security-rules` is installed but not wired into `eslint.config.mjs`, so the rules file is not linted.
- No `firebase.json`, so rules cannot be deployed with the Firebase CLI yet.
- No deployment files: `Dockerfile`, `docker-compose.yml`, `vercel.json`, and `output: 'standalone'` in `next.config.ts` for self-hosting.
- No CI workflow.

## 5. Behaviour to be aware of

- **Drive access depends on a stored refresh token.** Users authorize Drive once and the server keeps an encrypted refresh token (`driveCredentials/{uid}`). Google can still invalidate it: the user revokes access, it goes unused for 6 months, or the OAuth consent screen is in Testing mode (7-day expiry). The app then asks the user to reconnect. Changing `DRIVE_TOKEN_ENCRYPTION_KEY` also forces every user to reconnect.
- **Rate limiting is per process unless Upstash is configured.** On Vercel each serverless instance has its own memory, so the limits are not shared. Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for shared limits. If Redis is down, the limiter lets requests through.
- **Requests up to ~4.5 MB on Vercel.** The single-request upload route (`/api/images/upload`) is subject to Vercel's request body limit. The web UI avoids this by switching to the direct-to-Drive path above 4 MB, but external callers using `curl` against that route are capped on Vercel.
- **`/img/:id` streams from Drive.** Vercel Functions have a maximum duration, so very large images on slow connections can be cut off.
- **Folder deletion removes the Drive folder and everything inside it**, but image records inside it stay in the catalog until the next Drive sync marks them missing.
- **Uploads over 4 MB are validated after upload.** The file lands in Drive first and is deleted if `finalize` rejects it, so a rejected file briefly exists in the user's Drive.
- **Landing page images use `<img>`**, which triggers four `@next/next/no-img-element` lint warnings. They are warnings, not errors.
- **`cacheComponents` is on** (the `create-next-app` default for this Next.js version). The API routes are dynamic, and the pages are client-rendered shells, so it has no visible effect today. The `runtime`, `dynamic` and `revalidate` route exports are not allowed while it is on.
- **`next.config.ts` has a Turbopack rule for `@tailwindcss/turbopack`** generated by the scaffold. It was left as generated.

## 6. Optional configuration

| Variable | Purpose |
|----------|---------|
| `APP_URL` | Base URL used in generated image URLs. If empty, the request origin is used. |
| `GOOGLE_DRIVE_ROOT_FOLDER_ID` | Pre-select the Drive folder used as the library root. |
| `MAX_UPLOAD_SIZE_MB` | Default upload cap, 1 to 50. Each workspace can lower it in Settings. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Shared rate limiting across serverless instances. |

## 7. Commands

```bash
npm run dev      # development server on http://localhost:3000
npm run build    # production build (needs the NEXT_PUBLIC_FIREBASE_* values)
npm run lint     # eslint
npx tsc --noEmit # type check
```
