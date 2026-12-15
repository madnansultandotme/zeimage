# zeimage

TypeScript client for the [ZeImage](https://zeimage.vercel.app) API. Upload images to your own Google Drive and serve them from stable URLs.

- No dependencies. Uses the built-in `fetch`, `FormData` and `Blob`.
- Works on Node.js 18 or newer, Bun, Deno, edge runtimes and browsers. Ships ESM, CommonJS and type definitions.
- Typed errors with stable codes, and `Retry-After` on rate limits.

**Keep your API key on your server.** Anyone who has it can upload to and delete from your ZeImage folder. Do not put it in browser code or a public repository.

## Install

```bash
npm install zeimage
```

## Set up your account

1. Sign in at https://zeimage.vercel.app with Google.
2. Connect Google Drive in **Settings > Storage**.
3. Create an API key in **Settings > API**, and store it in an environment variable such as `ZEIMAGE_API_KEY`.

## Use it

```ts
import { readFile } from 'node:fs/promises';
import { ZeImage, ZeImageError } from 'zeimage';

const zeimage = new ZeImage({ apiKey: process.env.ZEIMAGE_API_KEY! });

try {
  // Upload
  const image = await zeimage.upload(await readFile('photo.jpg'), { filename: 'photo.jpg' });
  console.log(image.url); // https://zeimage.vercel.app/img/img_k9x4m2p8q1ab

  // List, newest first. iterate() follows the pages for you.
  for await (const item of zeimage.iterate({ limit: 50 })) {
    console.log(item.id, item.url);
  }

  // Get one, delete one
  const same = await zeimage.get(image.id);
  await zeimage.delete(same.id);
} catch (error) {
  if (error instanceof ZeImageError && error.code === 'RATE_LIMITED') {
    console.log(`Retry in ${error.retryAfter} seconds`);
  } else {
    throw error;
  }
}
```

CommonJS works too: `const { ZeImage } = require('zeimage');`

## API

### `new ZeImage(options)`

| Option | Description |
|--------|-------------|
| `apiKey` | Required. An API key from **Settings > API**. |
| `baseUrl` | Your ZeImage address. Defaults to `https://zeimage.vercel.app`. Set it if you self-host. |
| `fetch` | A custom `fetch`, for tests or runtimes without a global one. |

### Methods

| Method | Description |
|--------|-------------|
| `upload(source, options?)` | Upload one image. `source` is a `Blob`, `File`, `ArrayBuffer` or `Uint8Array` (such as a Node.js `Buffer`). Options: `filename`, `folderId`, `public`. Returns the image, including its `url`. |
| `list({ limit?, pageToken?, folderId? })` | One page of images, `{ data, nextPageToken }`. `limit` is 1 to 100. |
| `iterate({ limit?, folderId? })` | An async generator over every image. |
| `get(id)` | One image. |
| `delete(id)` | Delete an image from your Drive and from ZeImage. Its URL stops working. |

### Errors

Every non-2xx response throws a `ZeImageError` with:

- `status`: the HTTP status, or `0` if the request never reached the server (`code` is then `NETWORK_ERROR`).
- `code`: a stable string such as `INVALID_API_KEY`, `RATE_LIMITED`, `FILE_TOO_LARGE`, `DRIVE_NOT_CONNECTED`. Branch on this, not on the message.
- `retryAfter`: seconds to wait, set on rate-limit errors.

The full list of codes is in the [API guide](https://github.com/madnansultandotme/zeimage/blob/main/docs/USING_THE_API.md#errors).

## Limits

- 60 uploads and deletes and 600 reads per minute per key on the hosted instance.
- File size and allowed formats come from your ZeImage Settings, up to a server cap.
- On Vercel, request bodies above about 4.5 MB are rejected by the platform. Self-hosted instances do not have this limit.

## More

- [API guide](https://github.com/madnansultandotme/zeimage/blob/main/docs/USING_THE_API.md)
- [OpenAPI spec](https://zeimage.vercel.app/openapi.json)
- [Source and issues](https://github.com/madnansultandotme/zeimage)

## License

[Apache-2.0](LICENSE)
