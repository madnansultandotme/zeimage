import { afterEach, describe, expect, it, vi } from 'vitest';
import { getApiRateLimits, getConfigStatus } from '@/server/config';

const FIREBASE_VARS = [
  'NEXT_PUBLIC_FIREBASE_API_KEY',
  'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
  'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
  'NEXT_PUBLIC_FIREBASE_APP_ID',
  'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
  'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
];

function clearConfig() {
  for (const name of [
    ...FIREBASE_VARS,
    'GOOGLE_OAUTH_CLIENT_ID',
    'GOOGLE_OAUTH_CLIENT_SECRET',
    'DRIVE_TOKEN_ENCRYPTION_KEY',
    'FIREBASE_SERVICE_ACCOUNT',
  ]) {
    vi.stubEnv(name, '');
  }
}

afterEach(() => vi.unstubAllEnvs());

describe('getConfigStatus', () => {
  it('reports everything missing on an empty environment', () => {
    clearConfig();
    expect(getConfigStatus()).toEqual({ firebaseWebConfig: false, driveOAuth: false, serviceAccount: false });
  });

  it('needs all six Firebase web values', () => {
    clearConfig();
    for (const name of FIREBASE_VARS.slice(0, 5)) vi.stubEnv(name, 'x');
    expect(getConfigStatus().firebaseWebConfig).toBe(false);
    vi.stubEnv(FIREBASE_VARS[5], 'x');
    expect(getConfigStatus().firebaseWebConfig).toBe(true);
  });

  it('needs an encryption key of at least 32 characters for Drive OAuth', () => {
    clearConfig();
    vi.stubEnv('GOOGLE_OAUTH_CLIENT_ID', 'id');
    vi.stubEnv('GOOGLE_OAUTH_CLIENT_SECRET', 'secret');
    vi.stubEnv('DRIVE_TOKEN_ENCRYPTION_KEY', 'too-short');
    expect(getConfigStatus().driveOAuth).toBe(false);
    vi.stubEnv('DRIVE_TOKEN_ENCRYPTION_KEY', 'a'.repeat(32));
    expect(getConfigStatus().driveOAuth).toBe(true);
  });

  it('treats an unparseable service account as not configured', () => {
    clearConfig();
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT', 'not json');
    expect(getConfigStatus().serviceAccount).toBe(false);
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT', JSON.stringify({ client_email: 'a@b.c', private_key: 'k' }));
    expect(getConfigStatus().serviceAccount).toBe(true);
  });

  it('never includes a secret value in its result', () => {
    clearConfig();
    vi.stubEnv('GOOGLE_OAUTH_CLIENT_SECRET', 'super-secret-value');
    expect(JSON.stringify(getConfigStatus())).not.toContain('super-secret-value');
  });
});

describe('getApiRateLimits', () => {
  it('uses the documented defaults', () => {
    vi.stubEnv('API_RATE_LIMIT_WRITES_PER_MINUTE', '');
    vi.stubEnv('API_RATE_LIMIT_READS_PER_MINUTE', '');
    vi.stubEnv('API_RATE_LIMIT_FAILED_AUTH_PER_IP_PER_MINUTE', '');
    expect(getApiRateLimits()).toEqual({ writePerMinute: 60, readPerMinute: 600, failedAuthPerIpPerMinute: 20 });
  });

  it('accepts positive integers and ignores anything else', () => {
    vi.stubEnv('API_RATE_LIMIT_WRITES_PER_MINUTE', '10');
    vi.stubEnv('API_RATE_LIMIT_READS_PER_MINUTE', '-5');
    vi.stubEnv('API_RATE_LIMIT_FAILED_AUTH_PER_IP_PER_MINUTE', 'lots');
    expect(getApiRateLimits()).toEqual({ writePerMinute: 10, readPerMinute: 600, failedAuthPerIpPerMinute: 20 });
  });
});
