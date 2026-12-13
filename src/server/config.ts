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

export function getDefaultRootFolderId(): string | undefined {
  return process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID?.trim() || undefined;
}
