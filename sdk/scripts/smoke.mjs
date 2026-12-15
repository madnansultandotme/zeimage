// Loads the BUILT package the way a user would (import and require) and exercises it with a fake fetch.
// Run after `npm run build`. It touches no network.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const esm = await import('../dist/esm/index.js');
const cjs = createRequire(import.meta.url)('../dist/cjs/index.js');

for (const [label, mod] of [
  ['ESM', esm],
  ['CJS', cjs],
]) {
  assert.equal(typeof mod.ZeImage, 'function', `${label}: ZeImage is exported`);
  assert.equal(typeof mod.ZeImageError, 'function', `${label}: ZeImageError is exported`);

  const calls = [];
  const client = new mod.ZeImage({
    apiKey: 'ze_live_test',
    baseUrl: 'https://example.test/',
    fetch: async (url, init) => {
      calls.push({ url: String(url), init });
      return Response.json({ data: [], nextPageToken: null });
    },
  });

  assert.deepEqual(await client.list({ limit: 5 }), { data: [], nextPageToken: null }, `${label}: list result`);
  assert.equal(calls[0].url, 'https://example.test/api/v1/images?limit=5', `${label}: request URL`);
  assert.equal(calls[0].init.headers.Authorization, 'Bearer ze_live_test', `${label}: bearer header`);

  const failing = new mod.ZeImage({
    apiKey: 'ze_live_test',
    fetch: async () => Response.json({ error: 'Too many requests.', code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': '9' } }),
  });
  const error = await failing.get('img_1').catch((e) => e);
  assert.ok(error instanceof mod.ZeImageError, `${label}: errors are ZeImageError`);
  assert.ok(error instanceof Error, `${label}: errors extend Error`);
  assert.equal(error.code, 'RATE_LIMITED');
  assert.equal(error.retryAfter, 9);

  assert.throws(() => new mod.ZeImage({ apiKey: '' }), /apiKey is required/, `${label}: requires an API key`);
}

console.log('SDK smoke test passed for ESM and CJS.');
