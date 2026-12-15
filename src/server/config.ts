import 'server-only';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Copy .env.example to .env.local and fill it in.`,
    );
  }
  return value;
}

/** Firebase project settings. Read lazily so `next build` works without a populated .env. */
export function getFirebaseConfig() {
  return {
    projectId: required('NEXT_PUBLIC_FIREBASE_PROJECT_ID'),
    apiKey: required('NEXT_PUBLIC_FIREBASE_API_KEY'),
    databaseId: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID?.trim() || '(default)',
  };
}

/**
 * Google OAuth web client used for the server-side Drive authorization-code flow.
 * `encryptionSecret` protects stored refresh tokens and signs the OAuth `state`.
 */
export function getDriveOAuthConfig() {
  const encryptionSecret = required('DRIVE_TOKEN_ENCRYPTION_KEY');
  if (encryptionSecret.length < 32) {
    throw new Error('DRIVE_TOKEN_ENCRYPTION_KEY must be at least 32 characters (use 32 random bytes, base64-encoded).');
  }
  return {
    clientId: required('GOOGLE_OAUTH_CLIENT_ID'),
    clientSecret: required('GOOGLE_OAUTH_CLIENT_SECRET'),
    encryptionSecret,
  };
}
export interface ServiceAccount {
  clientEmail: string;
  privateKey: string;
  tokenUri: string;
}

/**
 * Parses FIREBASE_SERVICE_ACCOUNT: the service account key JSON, either as-is or base64-encoded
 * (base64 avoids quoting problems in hosting dashboards). Returns null when it is not set.
 * Throws when it is set but unusable, so a typo is reported instead of silently disabling the API.
 */
export function getServiceAccount(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON or base64-encoded JSON.');
  }

  const key = parsed as { client_email?: unknown; private_key?: unknown; token_uri?: unknown };
  if (typeof key.client_email !== 'string' || typeof key.private_key !== 'string') {
    throw new Error('FIREBASE_SERVICE_ACCOUNT must contain "client_email" and "private_key".');
  }
  return {
    clientEmail: key.client_email,
    // Some dashboards store the key with literal "\n" sequences instead of line breaks.
    privateKey: key.private_key.replace(/\\n/g, '\n'),
    tokenUri: typeof key.token_uri === 'string' ? key.token_uri : 'https://oauth2.googleapis.com/token',
  };
}

export interface ConfigStatus {
  /** The six NEXT_PUBLIC_FIREBASE_* values the app needs to start. */
  firebaseWebConfig: boolean;
  /** GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET and DRIVE_TOKEN_ENCRYPTION_KEY: needed to connect Google Drive. */
  driveOAuth: boolean;
  /** FIREBASE_SERVICE_ACCOUNT: needed for API-key requests. */
  serviceAccount: boolean;
}

/** Reports which groups of required settings are present. It never returns a value. */
export function getConfigStatus(): ConfigStatus {
  const has = (name: string) => Boolean(process.env[name]?.trim());

  let serviceAccount = false;
  try {
    serviceAccount = getServiceAccount() !== null;
  } catch {
    serviceAccount = false;
  }

  return {
    firebaseWebConfig: [
      'NEXT_PUBLIC_FIREBASE_API_KEY',
      'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
      'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
      'NEXT_PUBLIC_FIREBASE_APP_ID',
      'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
      'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
    ].every(has),
    driveOAuth:
      has('GOOGLE_OAUTH_CLIENT_ID') &&
      has('GOOGLE_OAUTH_CLIENT_SECRET') &&
      (process.env.DRIVE_TOKEN_ENCRYPTION_KEY?.trim().length ?? 0) >= 32,
    serviceAccount,
  };
}

function positiveInt(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/** Per-API-key request limits per minute. Writes are uploads and deletes; reads are everything else. */
export function getApiRateLimits() {
  return {
    writePerMinute: positiveInt('API_RATE_LIMIT_WRITES_PER_MINUTE', 60),
    readPerMinute: positiveInt('API_RATE_LIMIT_READS_PER_MINUTE', 600),
    /**
     * Failed key attempts allowed per IP per minute, to slow down key guessing. Only failures are
     * counted: serverless platforms share outbound IPs between customers, so capping all traffic
     * per IP would throttle legitimate callers.
     */
    failedAuthPerIpPerMinute: positiveInt('API_RATE_LIMIT_FAILED_AUTH_PER_IP_PER_MINUTE', 20),
  };
}

export const MAX_UPLOAD_HARD_LIMIT_MB = 50;

/** Default per-upload size cap in MB, clamped to 1..50. */
export function getDefaultMaxUploadMb(): number {
  const parsed = Number(process.env.MAX_UPLOAD_SIZE_MB || 15);
  const safe = Number.isFinite(parsed) ? parsed : 15;
  return Math.min(Math.max(safe, 1), MAX_UPLOAD_HARD_LIMIT_MB);
}

/**
 * Public base URL used when building image URLs. Falls back to the request origin
 * so local dev, preview deployments and self-hosting all work without configuration.
 */
export function getBaseUrl(request: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === 'https:' || url.protocol === 'http:') return url.origin;
    } catch {
      // Fall through to the request's own origin.
    }
    console.warn(
      `[config] APP_URL is set to "${configured}", which is not a valid http(s) URL (for example https://zeimage.vercel.app). Ignoring it.`,
    );
  }

  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (host) return `${proto || 'http'}://${host}`;
  return new URL(request.url).origin;
}

/**
 * Public address of the site, used to turn the share-image paths in page metadata into absolute URLs.
 * Order: APP_URL, then Vercel's production domain, then localhost.
 *
 * Page metadata is generated when the app is built, so APP_URL must be present at BUILD time for
 * link previews (on Vercel it is, as a normal environment variable; for Docker it is a build arg).
 */
export function getSiteUrl(): URL {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === 'https:' || url.protocol === 'http:') return new URL(url.origin);
    } catch {
      // Fall through to the next option.
    }
  }
  // Vercel sets this to the production domain without a scheme, for example "zeimage.vercel.app".
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelHost) {
    try {
      return new URL(`https://${vercelHost}`);
    } catch {
      // Fall through to localhost.
    }
  }
  return new URL('http://localhost:3000');
}

export function getDefaultRootFolderId(): string | undefined {
  return process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID?.trim() || undefined;
}
