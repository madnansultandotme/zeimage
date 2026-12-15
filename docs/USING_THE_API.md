# Using the ZeImage API

Upload images from your code to your own Google Drive, and serve them from stable URLs such as `https://zeimage.vercel.app/img/img_k9x4m2p8q1ab`. Storage is your Drive, so ZeImage does not bill per image or per GB of bandwidth.

This guide uses the hosted instance at https://zeimage.vercel.app. If you run your own copy (see [SELF_HOSTING.md](SELF_HOSTING.md)), replace the address with yours. A machine-readable spec is served at `/openapi.json`.

## Set up

1. **Sign in.** Open https://zeimage.vercel.app and choose **Get Started**. Signing in with Google creates your account.
2. **Connect Google Drive.** In **Settings > Storage**, connect your Drive. You do this once. ZeImage asks for the `drive.file` permission, which only covers files and folders ZeImage creates. It cannot see the rest of your Drive.
3. **Create an API key.** In **Settings > API**, enter a label and generate a key. Copy it right away. It is shown once, and only a hash is stored.
4. **Store the key on your server** as an environment variable, for example `ZEIMAGE_API_KEY`. Never put it in browser code or a public repository. Anyone with the key can upload to and delete from your ZeImage folder.

Keys look like `ze_live_key_<12 hex>_<64 hex>`. Keys that start with `iv_live_` come from an earlier version and no longer work. Create a new one.

## Upload an image

```bash
curl -X POST https://zeimage.vercel.app/api/v1/images \
  -H "Authorization: Bearer $ZEIMAGE_API_KEY" \
  -F "file=@photo.jpg"
```

Response, `201 Created`:

```json
{
  "id": "img_k9x4m2p8q1ab",
  "filename": "photo.jpg",
  "originalFilename": "photo.jpg",
  "mimeType": "image/jpeg",
  "size": 148290,
  "width": 1200,
  "height": 900,
  "extension": "jpg",
  "public": true,
  "folderId": null,
  "status": "active",
  "url": "https://zeimage.vercel.app/img/img_k9x4m2p8q1ab",
  "createdAt": "2026-12-14T09:30:00.000Z",
  "updatedAt": "2026-12-14T09:30:00.000Z"
}
```

Form fields:

| Field | Required | Description |
|-------|----------|-------------|
| `file` | Yes | A JPEG, PNG, WebP, GIF or SVG file. The format is detected from the bytes, not the file name or `Content-Type`. |
| `folderId` | No | Store the image in this folder. Copy a folder's ID from the **Folders** page in the dashboard. Default: your root folder. |
| `public` | No | `true` or `false`. Default: the setting in **Settings > Security**. |

Your Settings apply to API uploads: the maximum size and allowed formats (**Settings > General**) and the default visibility (**Settings > Security**). They cannot be raised above the server's own limit (15 MB unless the operator changed it, 50 MB at most).

## Other endpoints

```bash
# List your images, newest first
curl "https://zeimage.vercel.app/api/v1/images?limit=20" \
  -H "Authorization: Bearer $ZEIMAGE_API_KEY"

# Get one image
curl https://zeimage.vercel.app/api/v1/images/img_k9x4m2p8q1ab \
  -H "Authorization: Bearer $ZEIMAGE_API_KEY"

# Delete an image from your Drive and from ZeImage
curl -X DELETE https://zeimage.vercel.app/api/v1/images/img_k9x4m2p8q1ab \
  -H "Authorization: Bearer $ZEIMAGE_API_KEY"
```

`GET /api/v1/images` accepts `limit` (1 to 100, default 20), `pageToken` and `folderId`. The response is `{ "data": [...], "nextPageToken": "..." }`. Pass `nextPageToken` back as `pageToken` until it is `null`.

## Serve the image

`GET /img/<id>` needs no key. It returns the image with the right `Content-Type` and cache headers. A private or deleted image returns 404.

```html
<img src="https://zeimage.vercel.app/img/img_k9x4m2p8q1ab" alt="Product photo" width="1200" height="900" />
```

To use `next/image`, allow the host in `next.config.ts`:

```ts
const nextConfig = {
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'zeimage.vercel.app', pathname: '/img/**' }],
  },
};
export default nextConfig;
```

## Examples

### Node.js (no packages)

```js
import { readFile } from 'node:fs/promises';

const form = new FormData();
form.append('file', new Blob([await readFile('photo.jpg')]), 'photo.jpg');

const res = await fetch('https://zeimage.vercel.app/api/v1/images', {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.ZEIMAGE_API_KEY}` },
  body: form,
});
if (!res.ok) throw new Error((await res.json()).error);

const image = await res.json();
console.log(image.url);
```

### TypeScript client

The [zeimage](https://www.npmjs.com/package/zeimage) package has no dependencies, works on Node.js 18 or newer, and ships ESM, CommonJS and TypeScript types. Source: [sdk/](../sdk).

```bash
npm install zeimage
```

```ts
import { readFile } from 'node:fs/promises';
import { ZeImage, ZeImageError } from 'zeimage';

const zeimage = new ZeImage({
  apiKey: process.env.ZEIMAGE_API_KEY!,
  baseUrl: 'https://zeimage.vercel.app', // your own instance if you self-host
});

try {
  const image = await zeimage.upload(await readFile('photo.jpg'), { filename: 'photo.jpg' });
  console.log(image.url);

  for await (const item of zeimage.iterate({ limit: 50 })) {
    console.log(item.id, item.url);
  }

  await zeimage.delete(image.id);
} catch (error) {
  if (error instanceof ZeImageError && error.code === 'RATE_LIMITED') {
    console.log(`Retry in ${error.retryAfter} seconds`);
  } else {
    throw error;
  }
}
```

### Next.js route handler

A handler that receives a file from your own form and stores it in ZeImage:

```ts
// app/api/avatar/route.ts
import { ZeImage } from 'zeimage';

const zeimage = new ZeImage({
  apiKey: process.env.ZEIMAGE_API_KEY!,
  baseUrl: 'https://zeimage.vercel.app',
});

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return Response.json({ error: 'No file.' }, { status: 400 });

  const image = await zeimage.upload(file, { public: true });
  return Response.json({ url: image.url });
}
```

## Limits

| Limit | Value |
|-------|-------|
| Uploads and deletes | 60 per minute per key |
| Reads (list, get) | 600 per minute per key |
| File size | Your **Settings** value, at most the server's cap (default 15 MB, hard maximum 50 MB) |
| Request body on Vercel | About 4.5 MB. The platform rejects larger bodies before they reach ZeImage, with a `413` that has no ZeImage error code. Self-hosted Node.js and Docker instances do not have this limit. See [VERCEL.md](VERCEL.md#limits-that-matter). |
| Storage | Your Google Drive quota (15 GB on a free Google account) |

Every response includes `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset` (seconds until the window resets). A rejected request returns `429` with `Retry-After`. The operator of a self-hosted instance can change the rate limits with the `API_RATE_LIMIT_*` variables.

## Errors

Errors are JSON, `{ "error": "message", "code": "CODE" }`. Branch on `code`, not on the message.

| Status | Code | Meaning |
|--------|------|---------|
| 400 | `FILE_REQUIRED` | The request has no `file` field. |
| 400 | `UNSUPPORTED_IMAGE` | The file is not a JPEG, PNG, WebP, GIF or SVG. |
| 400 | `FORMAT_DISABLED` | That format is turned off in your Settings. |
| 400 | `UNSAFE_SVG` | The SVG contains scripts or event handlers. |
| 400 | `EMPTY_FILE` | The file has no content. |
| 400 | `INVALID_BODY`, `INVALID_FOLDER_ID`, `INVALID_LIMIT`, `INVALID_PAGE_TOKEN` | A form or query value is malformed. |
| 401 | `API_KEY_REQUIRED` | No `Authorization: Bearer <key>` header. |
| 401 | `INVALID_API_KEY` | The key does not exist, was revoked, or has a wrong secret. |
| 401 | `LEGACY_API_KEY` | The key uses the old `iv_live_` format. Create a new one. |
| 403 | `API_DISABLED` | API access is switched off in **Settings > Security**. |
| 404 | none | The image or folder does not exist, or belongs to someone else. |
| 409 | `DRIVE_NOT_CONNECTED` | Google Drive is not connected, or you revoked access. Reconnect it in the dashboard. |
| 413 | `FILE_TOO_LARGE` | The file is larger than your size limit. |
| 429 | `RATE_LIMITED` | Too many requests. Wait `Retry-After` seconds. |
| 503 | `API_NOT_CONFIGURED` | This server has no service account set up for the API. |

Repeated requests with an invalid key from one IP address are limited as well, and return `429`.

## Revoking access

- Delete a key in **Settings > API**. It stops working immediately.
- Disconnect Google Drive in **Settings > Storage**. ZeImage revokes its access at Google and deletes the stored credential. API uploads then return `409 DRIVE_NOT_CONNECTED`.
- Switch **API access** off in **Settings > Security** to disable all keys without deleting them.
- You can also remove ZeImage's access from your Google Account under **Security > Third-party access**.
