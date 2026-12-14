import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildConnectUrl, completeConnection, decryptToken, encryptToken } from '@/server/drive-connection';

const KEY = Buffer.alloc(32, 7).toString('base64');

beforeEach(() => {
  vi.stubEnv('DRIVE_TOKEN_ENCRYPTION_KEY', KEY);
  vi.stubEnv('GOOGLE_OAUTH_CLIENT_ID', 'client-id.apps.googleusercontent.com');
  vi.stubEnv('GOOGLE_OAUTH_CLIENT_SECRET', 'client-secret');
});
afterEach(() => vi.unstubAllEnvs());

describe('refresh token encryption', () => {
  it('round-trips a token', () => {
    const stored = encryptToken('1//refresh-token', 'user-a');
    expect(stored).not.toContain('refresh-token');
    expect(decryptToken(stored, 'user-a')).toBe('1//refresh-token');
  });

  it('uses a fresh IV, so the same token encrypts differently each time', () => {
    expect(encryptToken('1//same', 'user-a')).not.toBe(encryptToken('1//same', 'user-a'));
  });

  it('cannot be replayed for another user', () => {
    const stored = encryptToken('1//refresh-token', 'user-a');
    expect(() => decryptToken(stored, 'user-b')).toThrow();
  });

  it('detects a modified ciphertext', () => {
    const [version, iv, data, tag] = encryptToken('1//refresh-token', 'user-a').split('.');
    const flipped = Buffer.from(data, 'base64url');
    flipped[0] ^= 0xff;
    expect(() => decryptToken([version, iv, flipped.toString('base64url'), tag].join('.'), 'user-a')).toThrow();
  });

  it('cannot be read with a different server key', () => {
    const stored = encryptToken('1//refresh-token', 'user-a');
    vi.stubEnv('DRIVE_TOKEN_ENCRYPTION_KEY', Buffer.alloc(32, 9).toString('base64'));
    expect(() => decryptToken(stored, 'user-a')).toThrow();
  });

  it('rejects an unknown format', () => {
    expect(() => decryptToken('v2.a.b.c', 'user-a')).toThrow('Unsupported credential format.');
    expect(() => decryptToken('garbage', 'user-a')).toThrow('Unsupported credential format.');
  });
});

describe('Drive connect state', () => {
  const fetchSpy = vi.fn();
  beforeEach(() => {
    fetchSpy.mockReset();
    vi.stubGlobal('fetch', fetchSpy);
  });
  afterEach(() => vi.unstubAllGlobals());

  async function stateFor(uid: string): Promise<string> {
    const url = await buildConnectUrl({ uid, email: 'dev@example.com', baseUrl: 'https://zeimage.vercel.app' });
    return new URL(url).searchParams.get('state')!;
  }

  it('asks for offline Drive access and redirects back to the app', async () => {
    const url = new URL(
      await buildConnectUrl({ uid: 'user-a', email: 'dev@example.com', baseUrl: 'https://zeimage.vercel.app' }),
    );
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('prompt')).toBe('consent');
    expect(url.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/drive.file');
    expect(url.searchParams.get('redirect_uri')).toBe('https://zeimage.vercel.app/drive/callback');
  });

  it('refuses a state issued to a different user, without calling Google', async () => {
    const state = await stateFor('user-a');
    await expect(
      completeConnection({ uid: 'user-b', idToken: 't', code: 'code', state }),
    ).rejects.toMatchObject({ status: 400 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refuses a forged or garbage state, without calling Google', async () => {
    await expect(
      completeConnection({ uid: 'user-a', idToken: 't', code: 'code', state: 'not-a-jwt' }),
    ).rejects.toMatchObject({ status: 400 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refuses a state that has expired', async () => {
    vi.useFakeTimers();
    try {
      const state = await stateFor('user-a');
      vi.advanceTimersByTime(11 * 60_000);
      await expect(
        completeConnection({ uid: 'user-a', idToken: 't', code: 'code', state }),
      ).rejects.toMatchObject({ status: 400 });
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
