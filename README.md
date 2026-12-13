# ZeImage

ZeImage is a media storage and delivery platform backed by Google Drive. Users sign in with Google, upload images into a Drive folder the app manages, and get a stable URL (`/img/img_xxxxx`) that other websites can embed. The server resolves the ID and streams the image bytes from Drive with the correct `Content-Type` and caching headers, so links keep working when files are moved or renamed inside the library.

## Features

- Google sign-in through Firebase Authentication, with Drive access limited to the `drive.file` scope (files and folders the app creates or opens).
- Upload, rename, move, delete and organise images in nested folders.
- Public or private visibility per image, with a stable delivery URL for public images.
- Direct-to-Drive upload for files over 4 MB, so large files bypass the serverless request body limit.
- Drive sync that marks images missing from Drive.
- Per-workspace settings, including a lower upload size cap and Drive root folder selection.
- Rate limiting, in memory by default or shared through Upstash Redis.
- Built-in developer documentation at `/docs`.

## Tech stack

- Next.js 16 (App Router, Turbopack, Cache Components) and React 19
- Firebase Authentication and Firestore (rules in `firebase/firestore.rules`)
- Google Drive API
- Tailwind CSS 4
- Zod for request validation
- TypeScript

## Getting started

### Prerequisites

- Node.js 20 or newer
- A Firebase project with Google sign-in and a Firestore database
- A Google Cloud project with the Google Drive API enabled and the OAuth consent screen configured with the `drive.file` scope

### Install and configure

```bash
npm install
cp .env.example .env.local   # on Windows PowerShell: Copy-Item .env.example .env.local
```

Fill in `.env.local`. The six `NEXT_PUBLIC_FIREBASE_*` values come from Firebase console > Project settings > General > Your apps.

In the Firebase console:

1. Enable **Google** as a sign-in provider.
2. Add `localhost` and your production domains under Authentication > Settings > Authorized domains.
3. Create the Firestore database. If it is not the `(default)` database, set `NEXT_PUBLIC_FIREBASE_DATABASE_ID`.
4. Deploy `firebase/firestore.rules` to that database.

Before first use, change the hardcoded bootstrap admin email in both `src/lib/firebase.ts` (`ADMIN_BOOTSTRAPPED_EMAIL`) and `firebase/firestore.rules` (`isBootstrappedAdmin()`). The two must match. See [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) for details.

### Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

`NEXT_PUBLIC_*` values are inlined at build time. Restart the dev server or rebuild after changing them.

## Environment variables

| Variable | Required | Purpose |
|----------|----------|---------|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Yes | Firebase web config |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Yes | Firebase web config |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Yes | Firebase web config |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Yes | Firebase web config |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Yes | Firebase web config |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Yes | Firebase web config |
| `NEXT_PUBLIC_FIREBASE_DATABASE_ID` | No | Firestore database ID. Empty uses `(default)`. |
| `APP_URL` | No | Base URL for generated image URLs. Empty uses the request origin. |
| `GOOGLE_DRIVE_ROOT_FOLDER_ID` | No | Pre-select the Drive folder used as the library root. |
| `MAX_UPLOAD_SIZE_MB` | No | Default upload cap, 1 to 50 (default 15). |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | No | Shared rate limiting across serverless instances. |

The Firebase web config values are public by design. Access is enforced by `firebase/firestore.rules` and Google sign-in.

## Scripts

```bash
npm run dev       # development server
npm run build     # production build
npm run start     # serve the production build
npm run lint      # eslint
npx tsc --noEmit  # type check
```

## Project structure

```
src/app/            Pages and API routes (dashboard, docs, /img/[id], /api/*)
src/components/     UI components (landing, dashboard, settings, providers)
src/lib/            Client helpers (Firebase, API client)
src/server/         Server code (Drive, Firestore REST, auth, uploads, rate limiting)
src/types/          Shared domain types
firebase/           Firestore security rules and data blueprint
docs/               Additional documentation
```

## Delivery URLs

Public images are served from `/img/<id>`. Embed them anywhere:

```html
<img src="https://your-domain.com/img/img_xxxxx" alt="..." />
```

The route reads the file through Google's anonymous download endpoints, so the file must be shared publicly in Drive, which ZeImage does when you mark an image public.

## Deployment

The app deploys to Vercel without extra configuration. Set the environment variables in the project settings, and set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` so rate limits are shared across instances. Add your production domain to the Firebase authorized domains.

On Vercel, the single-request upload route (`/api/images/upload`) is limited to about 4.5 MB by the platform body limit. The web UI avoids this by uploading larger files directly to Drive.

## Known issues

Setup gaps, unverified behaviour and missing pieces are tracked in [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md). Notably, the API-key upload endpoint (`POST /api/v1/images`) is not implemented, and there are no automated tests yet.
