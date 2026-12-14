/**
 * Code samples shown on the docs page and in Settings > API.
 * Built from line arrays so template-literal syntax inside the samples needs no escaping.
 */

const lines = (...rows: string[]) => rows.join('\n');

export function curlUpload(origin: string): string {
  return lines(
    `curl -X POST ${origin}/api/v1/images \\`,
    '  -H "Authorization: Bearer $ZEIMAGE_API_KEY" \\',
    '  -F "file=@photo.jpg"',
  );
}

export function curlList(origin: string): string {
  return lines(
    `curl "${origin}/api/v1/images?limit=20" \\`,
    '  -H "Authorization: Bearer $ZEIMAGE_API_KEY"',
  );
}

export function curlDelete(origin: string, id = 'img_k9x4m2p8q1ab'): string {
  return lines(
    `curl -X DELETE ${origin}/api/v1/images/${id} \\`,
    '  -H "Authorization: Bearer $ZEIMAGE_API_KEY"',
  );
}

export function uploadResponse(origin: string): string {
  return lines(
    '{',
    '  "id": "img_k9x4m2p8q1ab",',
    '  "filename": "photo.jpg",',
    '  "originalFilename": "photo.jpg",',
    '  "mimeType": "image/jpeg",',
    '  "size": 148290,',
    '  "width": 1200,',
    '  "height": 900,',
    '  "extension": "jpg",',
    '  "public": true,',
    '  "folderId": null,',
    '  "status": "active",',
    `  "url": "${origin}/img/img_k9x4m2p8q1ab",`,
    '  "createdAt": "2026-12-14T09:30:00.000Z",',
    '  "updatedAt": "2026-12-14T09:30:00.000Z"',
    '}',
  );
}

export function fetchUpload(origin: string): string {
  return lines(
    "import { readFile } from 'node:fs/promises';",
    '',
    'const form = new FormData();',
    "form.append('file', new Blob([await readFile('photo.jpg')]), 'photo.jpg');",
    '',
    `const res = await fetch('${origin}/api/v1/images', {`,
    "  method: 'POST',",
    '  headers: { Authorization: `Bearer ${process.env.ZEIMAGE_API_KEY}` },',
    '  body: form,',
    '});',
    'if (!res.ok) throw new Error((await res.json()).error);',
    '',
    'const image = await res.json();',
    'console.log(image.url);',
  );
}

export function sdkUsage(origin: string): string {
  return lines(
    "import { readFile } from 'node:fs/promises';",
    "import { ZeImage } from './zeimage';",
    '',
    'const zeimage = new ZeImage({',
    '  apiKey: process.env.ZEIMAGE_API_KEY!,',
    `  baseUrl: '${origin}',`,
    '});',
    '',
    "const image = await zeimage.upload(await readFile('photo.jpg'), { filename: 'photo.jpg' });",
    'console.log(image.url);',
    '',
    'for await (const item of zeimage.iterate({ limit: 50 })) {',
    '  console.log(item.id, item.url);',
    '}',
    '',
    'await zeimage.delete(image.id);',
  );
}

export function nextRouteHandler(origin: string): string {
  return lines(
    '// app/api/avatar/route.ts',
    "import { ZeImage } from '@/lib/zeimage';",
    '',
    'const zeimage = new ZeImage({',
    '  apiKey: process.env.ZEIMAGE_API_KEY!,',
    `  baseUrl: '${origin}',`,
    '});',
    '',
    'export async function POST(request: Request) {',
    '  const form = await request.formData();',
    "  const file = form.get('file');",
    "  if (!(file instanceof File)) return Response.json({ error: 'No file.' }, { status: 400 });",
    '',
    '  const image = await zeimage.upload(file, { public: true });',
    '  return Response.json({ url: image.url });',
    '}',
  );
}

export function nextImageConfig(origin: string): string {
  let hostname = 'zeimage.vercel.app';
  try {
    hostname = new URL(origin).hostname;
  } catch {
    // Keep the default when the origin is not a valid URL.
  }
  return lines(
    '// next.config.ts',
    'const nextConfig = {',
    '  images: {',
    `    remotePatterns: [{ protocol: 'https', hostname: '${hostname}', pathname: '/img/**' }],`,
    '  },',
    '};',
    'export default nextConfig;',
  );
}

export function htmlEmbed(origin: string): string {
  return `<img src="${origin}/img/img_k9x4m2p8q1ab" alt="Product photo" width="1200" height="900" />`;
}

export function envFile(): string {
  return 'ZEIMAGE_API_KEY=ze_live_key_xxxxxxxxxxxx_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
}
