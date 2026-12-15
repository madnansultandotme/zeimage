# Architecture

How ZeImage is put together, for people who want to change it. For using the API see [USING_THE_API.md](USING_THE_API.md). For deployment see [SELF_HOSTING.md](SELF_HOSTING.md).

## The idea

Each user stores images in **their own Google Drive**. ZeImage keeps a catalog of those images in Firestore, and serves them from stable URLs (`/img/<id>`) that do not reveal the Drive file ID. Developers upload from their own code with an API key.

There is no database of image bytes and no storage bill: the bytes live in Drive, the metadata lives in Firestore, and the server only passes data through.

## Pieces

| Piece | Role |
|-------|------|
| Next.js app (App Router) | Dashboard UI, API route handlers, public image delivery |
| Firebase Authentication | Sign-in with Google. Proves who the user is. Gives the browser an ID token. |
| Firestore | The catalog (users, images, folders, settings, API key hashes, encrypted Drive tokens). Security rules in `firebase/firestore.rules`. |
| Google Drive | Stores the image files, in a folder ZeImage creates in the user's Drive. |
| Google OAuth client | Lets the server act on a user's Drive after they connect it once. |
| Service account | Lets the server read and write Firestore for API-key requests, where there is no signed-in user. |
| Upstash Redis (optional) | Shares rate-limit counters across serverless instances. |

## Two ways in

```mermaid
flowchart LR
  subgraph Browser path
    B[Dashboard in the browser] -->|Firebase ID token| R1[/api/images, /api/folders, ...]
  end
  subgraph API path
    D[Developer's server] -->|API key| R2[/api/v1/images]
  end
  R1 --> S1[requireSession]
  R2 --> S2[requireApiKeySession]
  S1 -->|ID token| FS[(Firestore)]
  S2 -->|service account token| FS
  S1 -->|Drive token from refresh token| G[Google Drive]
  S2 -->|Drive token from refresh token| G
```

Both paths produce the same `Session { uid, email, idToken, driveToken }`, so the shared code (`src/server/images.ts`, `uploads.ts`, `upload-handler.ts`, `workspace.ts`) does not care which path called it.

The one difference is what `idToken` is:

| Path | `idToken` is | Who enforces access to Firestore |
|------|--------------|----------------------------------|
| Browser (`requireSession`) | The user's Firebase ID token | The **security rules**, as that user |
| API key (`requireApiKeySession`) | A service account access token | **The server code.** The rules do not apply. |

This is the most important fact in the codebase. API-key code must check ownership itself. Use `assertOwnedBy` (`src/server/ownership.ts`) for single records and always filter list queries by `userId`.

## Authentication

### Browser requests

1. The user signs in with Google through Firebase Authentication (`src/lib/firebase.ts`).
2. The browser sends the Firebase ID token as `Authorization: Bearer <token>`.
3. `requireSession` (`src/server/auth.ts`) verifies the token's signature against Google's public keys with `jose`, and checks the issuer and audience for this Firebase project.
4. Routes that touch Drive ask for `{ drive: true }`, and get a Drive access token (see below).

### API-key requests

Keys look like `ze_live_key_<12 hex>_<64 hex>` (`src/lib/api-keys.ts`). The first part after the prefix is the Firestore document ID in `apiKeys`. Only a SHA-256 hash of the whole key is stored.

`requireApiKeySession` (`src/server/api-auth.ts`) does this, in order:

1. Reads the key from `Authorization: Bearer`.
2. Parses it. A malformed or old-format key is rejected, and the rejection is counted against the caller's IP (failed attempts only, so a guessing attack gets a 429).
3. Gets a service account token (`src/server/admin.ts`, cached until near expiry).
4. Loads `apiKeys/<keyId>` and compares the hash in constant time (`src/server/api-keys.ts`). An unknown key, a revoked key and a wrong secret all give the same `INVALID_API_KEY` answer.
5. Applies the per-key rate limit (`60` writes and `600` reads per minute by default).
6. Loads the owner's saved settings (`apiEnabled`, size limit, allowed formats, default visibility). The API takes limits from here, never from the request.
7. For routes that use Drive, gets a Drive token for the owner. A user who has not connected Drive gets `409 DRIVE_NOT_CONNECTED`.

## Google Drive access

Signing in does not give the server access to Drive. That is a separate, one-time step (`src/server/drive-connection.ts`):

1. The user clicks **Connect Google Drive**. `POST /api/drive/connect` returns Google's consent URL. Its `state` is a signed, 10-minute token that carries the user's ID and the redirect URI.
2. Google redirects to `/drive/callback`. That page sends the `code` and `state` to `POST /api/drive/callback`.
3. The server verifies `state` belongs to the signed-in user, exchanges the code for tokens, and checks that the `drive.file` scope was granted.
4. The **refresh token** is encrypted with AES-256-GCM and stored at `driveCredentials/{uid}`. The key is derived (HKDF) from `DRIVE_TOKEN_ENCRYPTION_KEY`, and the user's ID is bound into the ciphertext, so one user's stored value cannot be replayed for another.
5. On each request that needs Drive, the server exchanges the refresh token for a short-lived access token and caches it in memory. The browser never sees a Drive token.

The `drive.file` scope only covers files and folders ZeImage creates, not the rest of the user's Drive.

## Firestore data

| Collection | Document ID | Holds | Browser access (see the rules) |
|------------|-------------|-------|--------------------------------|
| `users` | uid | Profile: name, email, role | Own document |
| `images` | `img_...` | Catalog record: Drive file ID, name, size, dimensions, visibility, folder | Own records |
| `publicImages` | same as the image | Minimal record for `/img/<id>`: Drive file ID, MIME type, name, size | Anyone can `get` by ID. Owners can list. |
| `folders` | `fld_...` | Folder name, parent, Drive folder ID | Own records |
| `storageConnections` | uid | Root folder and sync state | Own record |
| `appSettings` | uid | Upload limits, allowed formats, default visibility, `apiEnabled` | Own record |
| `apiKeys` | `key_...` | Label, prefix, SHA-256 hash | Own records. Created in the browser, verified on the server. |
| `driveCredentials` | uid | Encrypted refresh token | Owner only, never listable |
| `admins` | uid | Marks an admin | A user can `get` their own document. No writes from the browser. |

`publicImages` exists so the public delivery route can look an image up without a user session and without exposing the rest of the record.

### Admins

An admin is a user who has a document in `admins/{uid}`. The rules' `isAdmin()` checks for it, and the dashboard reads the same document to decide what to show. Only the Firebase console or an Admin SDK script can create one. No email address appears in the code or rules.

**Never add a client write rule for `admins`.** It would let any user make themselves an admin.

## Uploading

```mermaid
sequenceDiagram
  participant C as Client (dashboard or API)
  participant S as ZeImage server
  participant G as Google Drive
  participant F as Firestore
  C->>S: POST file (multipart)
  S->>S: Detect format from bytes, check size and allowed formats, reject unsafe SVG
  S->>G: Upload to the user's folder (unique filename)
  S->>G: Share as "anyone can read" if public
  S->>F: Write images (and publicImages) records
  S-->>C: Image record with URL
```

If the Firestore write fails, the Drive file is deleted again so no orphaned (possibly public) file remains. The shared logic is in `src/server/upload-handler.ts` and `uploads.ts`.

The dashboard also has a direct path for large files (`/api/images/upload-session` and `/finalize`), where the browser sends the bytes straight to Google. The API does not use it.

## Delivery

`GET /img/<id>` (`src/app/img/[id]/route.ts`):

1. Rate limits by IP.
2. Looks the ID up in `publicImages` with the Firebase web API key, which the rules allow for single documents.
3. Streams the bytes from Google's anonymous download endpoint, so no token is needed.
4. Sends `Content-Type`, long `Cache-Control`, CORS and a restrictive `Content-Security-Policy` (so an SVG cannot run script).

A private or deleted image has no `publicImages` record, so it returns 404.

## Configuration and secrets

Everything project-specific comes from environment variables (`.env.example` lists them). Server code reads them lazily in `src/server/config.ts`, so `next build` works without a populated environment. `GET /api/health` reports which groups are present, as booleans only.

| Secret | Protects |
|--------|----------|
| `FIREBASE_SERVICE_ACCOUNT` | Full Firestore access, bypassing the rules |
| `GOOGLE_OAUTH_CLIENT_SECRET` | The server's identity at Google |
| `DRIVE_TOKEN_ENCRYPTION_KEY` | The stored refresh tokens, and the OAuth state signature |

`NEXT_PUBLIC_*` values are public by design and are inlined into the browser bundle at build time.

## Code map

```
src/server/
  auth.ts             Browser sessions (Firebase ID token)
  api-auth.ts         API-key sessions
  api-keys.ts         Constant-time key hash check
  admin.ts            Service account access token
  drive-connection.ts Drive OAuth, token encryption, refresh
  drive.ts            Google Drive REST calls
  firestore.ts        Firestore REST client (get, commit, query)
  ownership.ts        assertOwnedBy
  upload-handler.ts   Validate, store and record one upload
  uploads.ts          The final recording step
  images.ts           Delete, visibility
  workspace.ts        Folder resolution, owner settings, record builders
  image-validation.ts Format detection, SVG safety, filenames
  rate-limit.ts       Fixed-window limiter (memory or Upstash)
  pagination.ts       Page tokens for the list endpoint
  api-v1.ts           Public API response shapes
  config.ts           Environment access
src/lib/
  firebase.ts         Browser Firebase client and Firestore helpers
  api-keys.ts         Key format, shared by browser and server
  api-client.ts       Browser calls to the app's own API
src/app/api/v1/       The public API
sdk/                 The `zeimage` npm package (TypeScript client), built to ESM and CJS
```

## Testing

`npm test` runs Vitest unit tests in `tests/`. They cover pure logic and run without Firebase or Google accounts. `server-only` is replaced with an empty stub (see `vitest.config.mts`) so server modules can be imported. There are no route-level or emulator tests yet. See [KNOWN_ISSUES.md](KNOWN_ISSUES.md).
