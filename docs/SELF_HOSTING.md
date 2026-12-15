# Self-hosting ZeImage

Run your own ZeImage with your own Firebase project and Google Cloud OAuth client. Nothing in the code is tied to the hosted instance at https://zeimage.vercel.app: every project-specific value comes from environment variables, and admins are Firestore documents.

The hosted instance is set up with exactly these steps, so this is also the operator checklist.

## What you need

- Node.js 20.9 or newer (22 recommended)
- A Google account
- A Firebase project (the free Spark plan is enough to start)
- Somewhere to run it: Vercel, any Node.js host, or Docker (see [DOCKER.md](DOCKER.md))

## 1. Create the Firebase project

1. Go to the [Firebase console](https://console.firebase.google.com) and create a project.
2. **Project settings > General > Your apps**: add a **Web** app. Copy its config values. They become the `NEXT_PUBLIC_FIREBASE_*` variables.
3. **Build > Authentication > Sign-in method**: enable **Google**.
4. **Authentication > Settings > Authorized domains**: add `localhost` for development and the domain you will deploy to (for example `images.example.com`).
5. **Build > Firestore Database**: create a database. If you use a named database instead of `(default)`, set `NEXT_PUBLIC_FIREBASE_DATABASE_ID` and see the note in step 3.

## 2. Create the service account key

API keys need server-side access to Firestore, because an API request has no signed-in user.

1. **Project settings > Service accounts > Generate new private key**. A JSON file downloads.
2. Put its contents in `FIREBASE_SERVICE_ACCOUNT`. Either paste the JSON, or base64-encode it, which avoids quoting problems in hosting dashboards:

   ```bash
   base64 -w0 service-account.json                                               # macOS/Linux: use `base64 -i service-account.json`
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("service-account.json"))    # PowerShell
   ```

3. Delete the downloaded file once the value is stored.

This key bypasses the Firestore security rules. Treat it like a database password: keep it in server environment variables only, never commit it, and never expose it to the browser. If it leaks, delete it in **Service accounts** (or in Google Cloud IAM) and generate a new one.

Without this variable the dashboard works, and the `/api/v1` endpoints answer `503 API_NOT_CONFIGURED`.

## 3. Deploy the Firestore rules and indexes

```bash
npm install -g firebase-tools
firebase login
firebase use --add            # pick your project
firebase deploy --only firestore
```

This publishes `firebase/firestore.rules` and `firebase/firestore.indexes.json` (see [`firebase.json`](../firebase.json)). Indexes take a few minutes to build. Until they finish, listing images fails with a "requires an index" error.

For a named database, change `firebase.json` to the array form and add `"database": "<name>"` to the entry. See the [Firebase CLI reference](https://firebase.google.com/docs/firestore/manage-databases).

## 4. Set up Google Drive access

Follow [GOOGLE_CLOUD_SETUP.md](GOOGLE_CLOUD_SETUP.md). You end with `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET`, an enabled Drive API, and a redirect URI of `<your address>/drive/callback`.

## 5. Generate the encryption key

`DRIVE_TOKEN_ENCRYPTION_KEY` encrypts each user's stored Google refresh token and signs the OAuth state.

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Keep it secret. If you change it, every user has to reconnect Google Drive.

## 6. Configure the environment

```bash
cp .env.example .env.local        # PowerShell: Copy-Item .env.example .env.local
```

Fill in `.env.local`. [`.env.example`](../.env.example) explains each variable. The required ones are:

| Variable | Where it comes from |
|----------|---------------------|
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `..._AUTH_DOMAIN`, `..._PROJECT_ID`, `..._APP_ID`, `..._STORAGE_BUCKET`, `..._MESSAGING_SENDER_ID` | Firebase web app config (step 1) |
| `FIREBASE_SERVICE_ACCOUNT` | Service account key (step 2) |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | OAuth client (step 4) |
| `DRIVE_TOKEN_ENCRYPTION_KEY` | Generated (step 5) |

`NEXT_PUBLIC_*` values are inlined into the browser bundle at build time. After changing one, rebuild.

Set `APP_URL` to your public address (for example `https://images.example.com`) if the app sits behind a proxy that does not forward the `Host` header.

## 7. Run it

Choose one.

**Vercel.** Import the repository, add the environment variables in the project settings, and deploy. Add your Vercel domain under Firebase authorized domains and as a Google redirect URI. Add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` so rate limits are shared across serverless instances. The full guide, with a deploy button, limits and plan notes, is [VERCEL.md](VERCEL.md).

**Node.js.**

```bash
npm ci
npm run build
npm run start       # listens on port 3000
```

**Docker.** See [DOCKER.md](DOCKER.md).

## 8. Check the configuration

Open `<your address>/api/health`. It reports whether each group of settings is present, and never returns a value:

```json
{
  "status": "ok",
  "config": { "firebaseWebConfig": true, "driveOAuth": true, "serviceAccount": true },
  "ready": true
}
```

If `ready` is `false`, the group that is `false` is missing or malformed.

## 9. Create the first admin

Admins can read every user's records in the dashboard. A fresh install has none, and nobody can become one from the browser.

1. Open your site and sign in with Google.
2. In the Firebase console, **Authentication > Users**, copy your **User UID**.
3. In **Firestore Database**, start a collection named `admins`. Use your UID as the **Document ID**, and add any field (for example `note: "first admin"`). Firestore requires at least one field.
4. Reload the dashboard. The sidebar shows **ADMIN** next to your email.

To remove an admin, delete their document. The change applies on their next request.

If you are upgrading from a version that used a hardcoded admin email, do this step right after deploying the new rules, or you lose admin access.

## 10. Try the API

Connect Google Drive in **Settings > Storage**, create a key in **Settings > API**, then follow [USING_THE_API.md](USING_THE_API.md) with your own address.

## Operating notes

- **Rate limits** are kept in memory per process unless you set the Upstash variables. That is fine for one Node.js process or container, and not shared across serverless instances.
- **Request size on Vercel.** The platform rejects request bodies above about 4.5 MB before ZeImage sees them, so API uploads above that fail there. Self-hosted Node.js and Docker do not have this limit.
- **Image delivery** (`/img/<id>`) streams from Google Drive through your server, so your hosting plan's bandwidth and function duration limits apply.
- **Updating.** Pull the new version, review [`.env.example`](../.env.example) for new variables, redeploy the rules (`firebase deploy --only firestore`), and rebuild.
- **Backups.** Image bytes live in each user's Google Drive. The catalog (image records, folders, settings) is in Firestore. Use Firestore's export or scheduled backups for the catalog.

## Troubleshooting

| Symptom | Likely cause |
|---------|--------------|
| Google sign-in fails with "unauthorized domain" | Add the domain under Firebase **Authentication > Settings > Authorized domains**. |
| Connecting Drive fails with `redirect_uri_mismatch` | The redirect URI in Google Cloud must be exactly `<your address>/drive/callback`, including `https` and no trailing slash. |
| Drive disconnects after about a week | The OAuth consent screen is still in **Testing**. Publish it. See [GOOGLE_CLOUD_SETUP.md](GOOGLE_CLOUD_SETUP.md). |
| Listing images fails with "requires an index" | The indexes from step 3 are not deployed yet, or are still building. |
| `/api/v1/*` returns `503 API_NOT_CONFIGURED` | `FIREBASE_SERVICE_ACCOUNT` is missing or invalid. Check `/api/health`. |
| Every user has to reconnect Drive after a redeploy | `DRIVE_TOKEN_ENCRYPTION_KEY` changed. Restore the old value. |
| Admin tools do not appear | The `admins/<uid>` document is missing, or the latest rules are not deployed. |
