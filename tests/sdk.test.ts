import { describe, expect, it, vi } from 'vitest';
import { ZeImage, ZeImageError, type ZeImageImage } from '../sdk/src/index';

const image = (id: string): ZeImageImage => ({
  id,
  filename: `${id}.png`,
  originalFilename: `${id}.png`,
  mimeType: 'image/png',
  size: 10,
  width: 1,
  height: 1,
  extension: 'png',
  public: true,
  folderId: null,
  status: 'active',
  url: `https://zeimage.vercel.app/img/${id}`,
  createdAt: '2026-12-14T00:00:00Z',
  updatedAt: '2026-12-14T00:00:00Z',
});

function client(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) =>
    handler(String(url), init ?? {}),
  );
  return { zeimage: new ZeImage({ apiKey: 'ze_live_test', fetch: fetchMock as unknown as typeof fetch }), fetchMock };
}

describe('ZeImage SDK', () => {
  it('requires an API key', () => {
    expect(() => new ZeImage({ apiKey: '' })).toThrow('apiKey is required');
  });

  it('uploads multipart data with the bearer key', async () => {
    const { zeimage, fetchMock } = client(() => Response.json(image('img_1'), { status: 201 }));
    const result = await zeimage.upload(new Uint8Array([1, 2, 3]), {
      filename: 'photo.png',
      folderId: 'fld_1',
      public: false,
    });

    expect(result.id).toBe('img_1');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://zeimage.vercel.app/api/v1/images');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer ze_live_test');
    const form = init.body as FormData;
    expect((form.get('file') as File).name).toBe('photo.png');
    expect(form.get('folderId')).toBe('fld_1');
    expect(form.get('public')).toBe('false');
  });

  it('uses the base URL you give it, without a trailing slash', async () => {
    const fetchMock = vi.fn(async () => Response.json({ data: [], nextPageToken: null }));
    const zeimage = new ZeImage({
      apiKey: 'k',
      baseUrl: 'https://img.example.com/',
      fetch: fetchMock as unknown as typeof fetch,
    });
    await zeimage.list({ limit: 5, folderId: 'fld_1' });
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(
      'https://img.example.com/api/v1/images?limit=5&folderId=fld_1',
    );
  });

  it('walks every page with iterate()', async () => {
    const { zeimage, fetchMock } = client((url) =>
      url.includes('pageToken=p2')
        ? Response.json({ data: [image('img_3')], nextPageToken: null })
        : Response.json({ data: [image('img_1'), image('img_2')], nextPageToken: 'p2' }),
    );
    const ids: string[] = [];
    for await (const item of zeimage.iterate({ limit: 2 })) ids.push(item.id);
    expect(ids).toEqual(['img_1', 'img_2', 'img_3']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('encodes the image ID and deletes it', async () => {
    const { zeimage, fetchMock } = client(() => Response.json({ deleted: true, id: 'img_1' }));
    await zeimage.delete('img_1');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://zeimage.vercel.app/api/v1/images/img_1');
    expect(init.method).toBe('DELETE');
  });

  it('throws a typed error with the code and Retry-After on a rejected request', async () => {
    const { zeimage } = client(() =>
      Response.json(
        { error: 'Too many requests.', code: 'RATE_LIMITED' },
        { status: 429, headers: { 'Retry-After': '17' } },
      ),
    );
    const error = await zeimage.get('img_1').catch((e) => e);
    expect(error).toBeInstanceOf(ZeImageError);
    expect(error).toMatchObject({ status: 429, code: 'RATE_LIMITED', retryAfter: 17, message: 'Too many requests.' });
  });

  it('copes with a non-JSON error body', async () => {
    const { zeimage } = client(() => new Response('<html>Bad gateway</html>', { status: 502 }));
    await expect(zeimage.get('img_1')).rejects.toMatchObject({
      status: 502,
      message: 'Request failed with status 502.',
    });
  });

  it('reports a network failure as status 0', async () => {
    const zeimage = new ZeImage({
      apiKey: 'k',
      fetch: (async () => {
        throw new Error('connect ECONNREFUSED');
      }) as unknown as typeof fetch,
    });
    await expect(zeimage.list()).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});
