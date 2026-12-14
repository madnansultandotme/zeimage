/**
 * ZeImage API client. One file, no dependencies. Copy it into your project.
 *
 * Works anywhere `fetch`, `FormData` and `Blob` exist: Node 20+, Bun, Deno, edge runtimes and browsers.
 * Do not ship your API key to a browser. Call ZeImage from your server.
 *
 *   import { ZeImage } from './zeimage';
 *
 *   const zeimage = new ZeImage({ apiKey: process.env.ZEIMAGE_API_KEY! });
 *   const image = await zeimage.upload(await readFile('photo.jpg'), { filename: 'photo.jpg' });
 *   console.log(image.url);
 *
 * Full API reference: /openapi.json on your ZeImage instance, or docs/USING_THE_API.md.
 */

export interface ZeImageOptions {
  /** An API key from Settings > API. */
  apiKey: string;
  /** Your ZeImage instance. Defaults to the hosted instance. */
  baseUrl?: string;
  /** Custom fetch, for tests or runtimes without a global one. */
  fetch?: typeof fetch;
}

export interface ZeImageImage {
  id: string;
  filename: string;
  originalFilename: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' | 'image/svg+xml';
  size: number;
  width: number;
  height: number;
  extension: string;
  public: boolean;
  folderId: string | null;
  status: 'active' | 'missing';
  /** Stable delivery URL. It only resolves while the image is public. */
  url: string;
  createdAt: string;
  updatedAt: string;
}

export interface ZeImageList {
  data: ZeImageImage[];
  /** Pass as `pageToken` to get the next page. `null` on the last page. */
  nextPageToken: string | null;
}

export interface UploadOptions {
  /** File name to store. Taken from the file itself when you pass a `File`. */
  filename?: string;
  folderId?: string;
  /** Overrides the default visibility from your Settings. */
  public?: boolean;
}

export interface ListOptions {
  /** 1 to 100. Defaults to 20. */
  limit?: number;
  pageToken?: string;
  folderId?: string;
}

/** Binary image data: a `Blob` or `File`, or raw bytes such as a Node `Buffer`. */
export type ImageSource = Blob | ArrayBuffer | Uint8Array;

/** Thrown for every non-2xx response. Branch on `code`, not on the message. */
export class ZeImageError extends Error {
  constructor(
    message: string,
    /** HTTP status. 0 when the request never reached the server. */
    readonly status: number,
    /** Stable error code such as `INVALID_API_KEY` or `RATE_LIMITED`. */
    readonly code?: string,
    /** Seconds to wait before retrying, set on rate-limit errors. */
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'ZeImageError';
  }
}

const DEFAULT_BASE_URL = 'https://zeimage.vercel.app';

export class ZeImage {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: ZeImageOptions) {
    if (!options.apiKey) throw new Error('ZeImage: apiKey is required.');
    this.apiKey = options.apiKey;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  /** Uploads one image to your Google Drive and returns its record, including the delivery URL. */
  async upload(source: ImageSource, options: UploadOptions = {}): Promise<ZeImageImage> {
    const blob = source instanceof Blob ? source : new Blob([source as BlobPart]);
    const filename = options.filename ?? ('name' in blob && typeof blob.name === 'string' ? blob.name : 'image');

    const form = new FormData();
    form.append('file', blob, filename);
    if (options.folderId) form.append('folderId', options.folderId);
    if (options.public !== undefined) form.append('public', String(options.public));

    return this.request<ZeImageImage>('POST', '/api/v1/images', form);
  }

  /** Lists your images, newest first. */
  async list(options: ListOptions = {}): Promise<ZeImageList> {
    const params = new URLSearchParams();
    if (options.limit !== undefined) params.set('limit', String(options.limit));
    if (options.pageToken) params.set('pageToken', options.pageToken);
    if (options.folderId) params.set('folderId', options.folderId);
    const query = params.size ? `?${params}` : '';
    return this.request<ZeImageList>('GET', `/api/v1/images${query}`);
  }

  /** Walks every page and yields images one by one. */
  async *iterate(options: Omit<ListOptions, 'pageToken'> = {}): AsyncGenerator<ZeImageImage> {
    let pageToken: string | undefined;
    do {
      const page = await this.list({ ...options, pageToken });
      yield* page.data;
      pageToken = page.nextPageToken ?? undefined;
    } while (pageToken);
  }

  /** Returns one image. */
  async get(id: string): Promise<ZeImageImage> {
    return this.request<ZeImageImage>('GET', `/api/v1/images/${encodeURIComponent(id)}`);
  }

  /** Deletes the image from your Google Drive. Its URL stops working. */
  async delete(id: string): Promise<void> {
    await this.request<{ deleted: true; id: string }>('DELETE', `/api/v1/images/${encodeURIComponent(id)}`);
  }

  private async request<T>(method: string, path: string, body?: FormData): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.apiKey}` },
        body,
      });
    } catch (error) {
      throw new ZeImageError(error instanceof Error ? error.message : 'Network error.', 0, 'NETWORK_ERROR');
    }

    const payload: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const failure = (payload ?? {}) as { error?: string; code?: string };
      const retryAfter = Number(res.headers.get('retry-after'));
      throw new ZeImageError(
        failure.error ?? `Request failed with status ${res.status}.`,
        res.status,
        failure.code,
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
      );
    }
    return payload as T;
  }
}
