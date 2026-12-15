# Running ZeImage in Docker

The repository ships a [`Dockerfile`](../Dockerfile) and a [`docker-compose.yml`](../docker-compose.yml). The image uses Next.js standalone output: a small Node.js server on Alpine Linux that runs as a non-root user and answers health checks on `/api/health`.

Standalone output is opt-in. The Dockerfile sets `NEXT_OUTPUT=standalone` for the build, and `next.config.ts` only enables it when that variable is set. A plain `npm run build` (used by Vercel and `npm run start`) does not produce it.

Before you start, finish the Firebase and Google Cloud setup in [SELF_HOSTING.md](SELF_HOSTING.md) (steps 1 to 5).

## Quick start with Docker Compose

```bash
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
# fill in .env
docker compose up --build
```

Open http://localhost:3000. Check http://localhost:3000/api/health: `"ready": true` means every required setting is present.

Use the Google redirect URI `http://localhost:3000/drive/callback` for local runs, and add `localhost` to the Firebase authorized domains.

### Two kinds of variables

| Kind | Variables | When they apply |
|------|-----------|-----------------|
| Build-time | `NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_CONTACT_EMAIL`, `APP_URL` | Next.js copies the `NEXT_PUBLIC_*` values into the browser bundle while the image is built, and uses `APP_URL` for the address in link-preview image URLs. Compose passes them as build args. **Changing one needs a rebuild**: `docker compose up --build`. `APP_URL` is also read at run time. |
| Run-time | Everything else, including `FIREBASE_SERVICE_ACCOUNT`, `GOOGLE_OAUTH_CLIENT_SECRET`, `DRIVE_TOKEN_ENCRYPTION_KEY`, `UPSTASH_*`, `API_RATE_LIMIT_*` | Passed to the container when it starts. They are not stored in the image. |

Both come from the same `.env` file, so you edit one place.

### `.env` format

Docker's env-file format is line-based, so:

- Give `FIREBASE_SERVICE_ACCOUNT` as **base64**, not raw JSON. See [SELF_HOSTING.md](SELF_HOSTING.md#2-create-the-service-account-key).
- Do not wrap values in quotes unless you want the quotes included, and put no spaces around `=`.
- Leave optional variables empty or remove them.

## Building without Compose

```bash
docker build -t zeimage \
  --build-arg NEXT_PUBLIC_FIREBASE_API_KEY=... \
  --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=... \
  --build-arg NEXT_PUBLIC_FIREBASE_PROJECT_ID=... \
  --build-arg NEXT_PUBLIC_FIREBASE_APP_ID=... \
  --build-arg NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=... \
  --build-arg NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=... \
  .

docker run -d --name zeimage -p 3000:3000 --env-file .env --restart unless-stopped zeimage
```

## Production behind a reverse proxy

Run the container behind a proxy that terminates HTTPS, such as Caddy, nginx or Traefik, and publish only the proxy's ports.

1. Set `APP_URL` to the public address, for example `https://images.example.com`. It is used for image URLs and the Google OAuth redirect.
2. Forward `Host` and `X-Forwarded-Proto`. ZeImage reads them when `APP_URL` is empty.
3. Register `https://images.example.com/drive/callback` as a redirect URI and add the domain to the Firebase authorized domains.

A minimal Caddyfile:

```
images.example.com {
    reverse_proxy zeimage:3000
}
```

Put Caddy in the same Compose network, or replace `zeimage` with the address of the container.

## Operating notes

- **Rate limiting** is in memory per container. That is correct for one container. If you run several replicas, set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` so they share counters.
- **State.** The container keeps nothing on disk. Image files live in each user's Google Drive and the catalog lives in Firestore, so you can replace or scale the container freely.
- **Request size.** There is no platform body limit as on Vercel. The per-user upload limit from Settings (at most `MAX_UPLOAD_SIZE_MB`, 50 MB hard maximum) still applies.
- **Updating.** `git pull`, then `docker compose up --build -d`. Redeploy the Firestore rules if they changed: `firebase deploy --only firestore`.
- **Port.** To publish a different host port, change the left side in `docker-compose.yml`, for example `"8080:3000"`.
- **Health.** `docker ps` shows the container as `healthy` once `/api/health` answers. A missing setting does not make the container unhealthy. Read `ready` and `config` in the response.

## Troubleshooting

| Symptom | Likely cause |
|---------|--------------|
| `docker compose` stops with "Set NEXT_PUBLIC_... in .env" | A required Firebase web value is empty in `.env`. |
| The browser shows Firebase errors after you changed a `NEXT_PUBLIC_*` value | The image was not rebuilt. Run `docker compose up --build`. |
| `/api/health` shows `"serviceAccount": false` | `FIREBASE_SERVICE_ACCOUNT` is empty, or is not valid JSON or base64. |
| Redirect or image URLs use `http://localhost:3000` behind a proxy | Set `APP_URL`. |
