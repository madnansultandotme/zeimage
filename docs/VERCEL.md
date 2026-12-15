# Deploying ZeImage on Vercel

ZeImage needs no Vercel-specific code or `vercel.json`. Vercel detects Next.js and builds it. This guide covers what you set up around it, and the Vercel limits that affect how it behaves.

The hosted instance at https://zeimage.vercel.app runs this way.

## Before you deploy

Complete steps 1 to 5 of [SELF_HOSTING.md](SELF_HOSTING.md) and [GOOGLE_CLOUD_SETUP.md](GOOGLE_CLOUD_SETUP.md): a Firebase project with Google sign-in and Firestore, the Firestore rules and indexes deployed, a service account key, a Google OAuth client, and an encryption key. You need the values for the variables below.

## Deploy

**Deploy button.** After you fork or clone the repository to your own GitHub account, this opens Vercel's project creation flow with the variable names filled in:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fmadnansultandotme%2Fzeimage&project-name=zeimage&repository-name=zeimage&env=NEXT_PUBLIC_FIREBASE_API_KEY,NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,NEXT_PUBLIC_FIREBASE_PROJECT_ID,NEXT_PUBLIC_FIREBASE_APP_ID,NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,FIREBASE_SERVICE_ACCOUNT,GOOGLE_OAUTH_CLIENT_ID,GOOGLE_OAUTH_CLIENT_SECRET,DRIVE_TOKEN_ENCRYPTION_KEY&envDescription=Firebase%20web%20config%2C%20service%20account%2C%20Google%20OAuth%20client%20and%20encryption%20key&envLink=https%3A%2F%2Fgithub.com%2Fmadnansultandotme%2Fzeimage%2Fblob%2Fmain%2Fdocs%2FSELF_HOSTING.md)

The button only carries variable names. You type the values into Vercel yourself.

**Manual import.** In Vercel, choose **Add New > Project**, import the repository, keep the detected **Next.js** preset, add the variables below, and deploy. Or use the CLI: `npm i -g vercel`, then `vercel` in the project folder.

## Environment variables

Add these under **Project Settings > Environment Variables**. Use all environments you plan to run (Production, and Preview if you use it).

| Variable | Required | Notes |
|----------|----------|-------|
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `..._AUTH_DOMAIN`, `..._PROJECT_ID`, `..._APP_ID`, `..._STORAGE_BUCKET`, `..._MESSAGING_SENDER_ID` | Yes | Firebase web app config. Inlined into the browser bundle at build time, so **changing one needs a redeploy**. |
| `FIREBASE_SERVICE_ACCOUNT` | Yes, for the API | Paste the key as **base64** (see [SELF_HOSTING.md](SELF_HOSTING.md#2-create-the-service-account-key)). Mark it **Sensitive** so it cannot be read back. |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | Yes | The Drive OAuth client. Mark the secret **Sensitive**. |
| `DRIVE_TOKEN_ENCRYPTION_KEY` | Yes | Mark it **Sensitive**. If it changes, every user must reconnect Drive. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Strongly recommended | See [Rate limiting](#rate-limiting). |
| `APP_URL` | If you use a custom domain | For example `https://images.example.com`. Used for image URLs, the OAuth redirect, and the address in link-preview (Open Graph) images, which is fixed at build time, so set it before you deploy. Without it ZeImage uses the request's own address for URLs, and Vercel's production domain for link previews. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Before Google verification | Shown on `/privacy` and `/terms`. |

Optional tuning: `MAX_UPLOAD_SIZE_MB`, `API_RATE_LIMIT_*`. See [`.env.example`](../.env.example).

## After the first deploy

1. **Firebase authorized domain.** Add your Vercel domain (for example `zeimage.vercel.app` or your custom domain) under **Authentication > Settings > Authorized domains**.
2. **Google redirect URI.** Add `https://<your-domain>/drive/callback` to the OAuth client.
3. **Check the configuration.** Open `https://<your-domain>/api/health`. `"ready": true` means every required group is set.
4. **Create the first admin.** Sign in, then add the `admins/<your-uid>` document (see [SELF_HOSTING.md](SELF_HOSTING.md#9-create-the-first-admin)).

## Preview deployments

Each preview gets its own URL. Google OAuth redirect URIs and Firebase authorized domains must match exactly, and neither accepts a wildcard for these, so signing in and connecting Drive will fail on a preview URL unless you add that URL to both. Test on production, or register one stable preview domain once and use only that.

## Rate limiting

Set the two `UPSTASH_REDIS_*` variables. Create a free Redis database at [Upstash](https://upstash.com) (or through the Vercel Marketplace), and copy its REST URL and REST token into them.

Without Redis the counters live in each serverless instance's memory. Vercel runs many instances and starts new ones often, so a key's limit is not shared between them and the real limit is higher than configured. The limits still protect against bursts on a single instance, and the per-key limits are the main control on a public instance, so use Redis there.

## Region

Functions run in one Vercel region unless you choose another. Each API request makes several Firestore calls, so latency is lowest when the function region is close to your Firestore database. Set it in **Project Settings > Functions > Function Region**, or add `"regions": ["<id>"]` to a `vercel.json`. ZeImage does not ship one, because the right region depends on where your database is. See [Vercel's region list](https://vercel.com/docs/regions).

## Limits that matter

| Limit | What happens | What to do |
|-------|--------------|-----------|
| **Request body, 4.5 MB** | Vercel answers `413 FUNCTION_PAYLOAD_TOO_LARGE` before ZeImage runs. API uploads above about 4.5 MB fail. | The dashboard avoids it for large files (it uploads straight to Drive). For the API, keep files small, resize before upload, or self-host with Docker or Node.js. |
| **Request body, up to 20 MiB (public beta)** | Vercel lets Node.js functions accept larger bodies when you enable fluid compute, set function memory to **Performance (4 GB)** (Pro or Enterprise), and set `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1`, then redeploy. | Check [Vercel's current limits](https://vercel.com/docs/functions/limitations) before relying on it. It is a beta. |
| **Response body, 4.5 MB** | Does not apply to image delivery. `/img/<id>` sends the image as a stream, which Vercel exempts. | Nothing. |
| **Function duration** | Vercel's default maximum is 300 seconds, which is enough for image streaming. | Nothing. |

## Cost and plan

- **Image delivery** (`/img/<id>`) runs a function that streams the file from Google Drive, and counts toward Vercel's function and data transfer usage. ZeImage sends `Cache-Control: public, s-maxage=86400`, so Vercel's CDN can serve repeat views without running the function. A very popular image still costs bandwidth. For heavy traffic, put another CDN such as Cloudflare in front of the domain.
- **Hobby plan.** Vercel restricts the free Hobby plan to personal, non-commercial use, and can pause a project that exceeds its included usage. A public service for other developers, or anything that earns money, needs the Pro plan. Read [Vercel's fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines) before you launch.
- **Firestore and Google.** The Firebase free tier and Google Drive's API quotas apply separately from Vercel.

## What was checked

A copy of only the files git would commit (no `.env.local`, no `node_modules`) was installed with `npm ci` and built with `VERCEL=1` and placeholder `NEXT_PUBLIC_FIREBASE_*` values. The build passed, and produced no standalone output. All local imports resolve with the exact letter case on disk, which matters because Vercel builds on Linux, which is case-sensitive.

That is not a deployment. The first real deploy on your Vercel project is the test of your own environment variables, Firebase and Google settings.

## Node.js version

`package.json` allows Node.js 20.9 or newer. Pin the exact version you want in **Project Settings > Build and Deployment > Node.js Version**, so a new Vercel default does not change your runtime unexpectedly. Node.js 22 is what CI uses.

## Updating

Push to the connected branch and Vercel redeploys. If a release changes `firebase/firestore.rules` or the indexes, run `firebase deploy --only firestore` as well. If it adds an environment variable, add it in Vercel first, then redeploy.

## Troubleshooting

| Symptom | Likely cause |
|---------|--------------|
| Build fails, or the app shows Firebase errors | A `NEXT_PUBLIC_FIREBASE_*` value is missing or wrong for that environment. Fix it and redeploy. |
| `/api/health` shows `"serviceAccount": false` | `FIREBASE_SERVICE_ACCOUNT` is missing, or is not valid JSON or base64. |
| Google sign-in says "unauthorized domain" | Add the domain to the Firebase authorized domains. |
| Connecting Drive fails with `redirect_uri_mismatch` | The redirect URI in Google Cloud does not exactly match `https://<your-domain>/drive/callback`. |
| API upload returns `413` with no JSON body | The request is above Vercel's body limit. See [Limits that matter](#limits-that-matter). |
| Rate limits do not seem to apply | The Upstash variables are not set. |
| Listing images fails with "requires an index" | The indexes are still building, or were not deployed. |
