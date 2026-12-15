<p align="center">
  <img src="public/logo.png" alt="ZeImage logo" width="96" height="96" />
</p>

# ZeImage

[![CI](https://github.com/madnansultandotme/zeimage/actions/workflows/ci.yml/badge.svg)](https://github.com/madnansultandotme/zeimage/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/github/license/madnansultandotme/zeimage)](LICENSE)

Image hosting on your own Google Drive, with an API for developers.

Upload images from your code, get a stable URL for each, and embed it anywhere. The files live in **your Google Drive**, so there is no per-image or per-GB bill from ZeImage, and 15 GB is free with a Google account. A small app can use it instead of a paid image hosting service.

Hosted instance: **https://zeimage.vercel.app**. The project is open source, so you can also run your own copy.

```bash
curl -X POST https://zeimage.vercel.app/api/v1/images \
  -H "Authorization: Bearer $ZEIMAGE_API_KEY" \
  -F "file=@photo.jpg"
```

```json
{
  "id": "img_k9x4m2p8q1ab",
  "mimeType": "image/jpeg",
  "width": 1200,
  "height": 900,
  "public": true,
  "url": "https://zeimage.vercel.app/img/img_k9x4m2p8q1ab"
}
```

```html
<img src="https://zeimage.vercel.app/img/img_k9x4m2p8q1ab" alt="Product photo" />
```

## Features

- **Developer API.** Upload, list, get and delete images with an API key. OpenAPI spec at [`/openapi.json`](public/openapi.json), a [TypeScript client on npm](https://www.npmjs.com/package/zeimage) (`npm install zeimage`, source in [`sdk/`](sdk)), and examples for curl, Node.js and Next.js.
- **Stable URLs.** `/img/<id>` serves the image with the right `Content-Type` and cache headers. The Drive file ID never appears in the URL, and you can switch an image to private at any time.
- **Your storage, your control.** ZeImage only gets the `drive.file` permission, which covers files and folders it creates. Disconnect or revoke access whenever you like.
- **Dashboard.** Upload, organise into folders, rename, move, and toggle public or private.
- **Safe uploads.** The format is detected from the file's bytes, SVGs with scripts are rejected, and size and format limits are yours to set.
- **Per-key rate limits** with standard `Retry-After` and `X-RateLimit-*` headers.
- **Self-hostable** on Vercel, Node.js or Docker, with your own Firebase project.

## Get started as a developer

1. Sign in at https://zeimage.vercel.app with Google.
2. Connect Google Drive in **Settings > Storage**.
3. Create an API key in **Settings > API**.
4. Upload with the command above.

The full guide, with Node.js, TypeScript and Next.js examples, limits and error codes, is in [docs/USING_THE_API.md](docs/USING_THE_API.md).

## Run your own

You need a Firebase project (Google sign-in and Firestore), a Google Cloud OAuth client for Drive access, and somewhere to run the app.

```bash
git clone https://github.com/madnansultandotme/zeimage.git
cd zeimage
npm install
cp .env.example .env.local      # PowerShell: Copy-Item .env.example .env.local
# fill in .env.local, deploy the Firestore rules, then:
npm run dev                     # http://localhost:3000
```

Step-by-step setup, including the first admin, is in [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md). To deploy on Vercel, see [docs/VERCEL.md](docs/VERCEL.md). To run in Docker, use `docker compose up --build` (see [docs/DOCKER.md](docs/DOCKER.md)). After starting, open `/api/health` to check that every required setting is present.

## How it works

```
Your app ──API key──> ZeImage ──> Google Drive   (image bytes, in the owner's Drive)
                         │
                         └──────> Firestore       (catalog: images, folders, keys, settings)

Visitors ──GET /img/<id>──> ZeImage ──streams──> Google Drive
```

Sign-in uses Firebase Authentication. Drive access is a separate one-time OAuth consent, after which the server keeps an encrypted refresh token, so uploads work without the user being online. API keys are verified against a stored hash. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the details.

## Documentation

| Document | What it covers |
|----------|----------------|
| [Using the API](docs/USING_THE_API.md) | Keys, endpoints, examples, limits, errors |
| [Self-hosting](docs/SELF_HOSTING.md) | Firebase, service account, rules, environment, first admin |
| [Google Cloud setup](docs/GOOGLE_CLOUD_SETUP.md) | OAuth client and consent screen for Drive access |
| [Vercel](docs/VERCEL.md) | Deploying on Vercel: variables, limits, rate limiting, plan |
| [Docker](docs/DOCKER.md) | Image, Compose, reverse proxy |
| [Architecture](docs/ARCHITECTURE.md) | How authentication, Drive access and Firestore fit together |
| [Publishing the SDK](docs/PUBLISHING_SDK.md) | For maintainers: releasing the `zeimage` npm package |
| [Known issues](docs/KNOWN_ISSUES.md) | Limitations and what has not been verified |
| [`public/openapi.json`](public/openapi.json) | OpenAPI 3 description of the API |

## Tech stack

Next.js 16 (App Router) and React 19, TypeScript, Tailwind CSS 4, Firebase Authentication and Firestore, the Google Drive API, Zod, Vitest.

## Development

```bash
npm run dev         # development server
npm run build       # production build
npm run start       # serve the production build
npm run lint        # ESLint
npm test            # unit tests
npx tsc --noEmit    # type check
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. To report a security problem, follow [SECURITY.md](SECURITY.md).

## License

[Apache License 2.0](LICENSE). See [NOTICE](NOTICE).
