import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeJwt, exportPKCS8, generateKeyPair } from 'jose';
import { getServiceAccount } from '@/server/config';

async function serviceAccountJson(): Promise<string> {
  const { privateKey } = await generateKeyPair('RS256', { extractable: true });
  return JSON.stringify({
    client_email: 'zeimage@demo-project.iam.gserviceaccount.com',
    private_key: await exportPKCS8(privateKey),
    token_uri: 'https://oauth2.googleapis.com/token',
  });
}

afterEach(() => vi.unstubAllEnvs());

describe('getServiceAccount', () => {
  it('returns null when nothing is configured', () => {
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT', '');
    expect(getServiceAccount()).toBeNull();
  });

  it('reads raw JSON and base64-encoded JSON alike', async () => {
    const json = await serviceAccountJson();
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT', json);
    const raw = getServiceAccount();
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT', Buffer.from(json).toString('base64'));
    const encoded = getServiceAccount();
    expect(raw?.clientEmail).toBe('zeimage@demo-project.iam.gserviceaccount.com');
    expect(encoded).toEqual(raw);
  });

  it('restores line breaks in a key stored with literal \\n sequences', () => {
    vi.stubEnv(
      'FIREBASE_SERVICE_ACCOUNT',
      JSON.stringify({ client_email: 'a@b.c', private_key: '-----BEGIN-----\\nabc\\n-----END-----' }),
    );
    expect(getServiceAccount()?.privateKey).toBe('-----BEGIN-----\nabc\n-----END-----');
  });

  it('reports a malformed value without echoing it', () => {
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT', 'super-secret-but-not-json');
    expect(() => getServiceAccount()).toThrow('FIREBASE_SERVICE_ACCOUNT is not valid JSON');
    try {
      getServiceAccount();
    } catch (error) {
      expect((error as Error).message).not.toContain('super-secret');
    }
  });

  it('requires client_email and private_key', () => {
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT', JSON.stringify({ client_email: 'a@b.c' }));
    expect(() => getServiceAccount()).toThrow('must contain "client_email" and "private_key"');
  });
});

describe('getAdminAccessToken', () => {
  const fetchSpy = vi.fn();

  beforeEach(async () => {
    vi.resetModules();
    fetchSpy.mockReset();
    vi.stubGlobal('fetch', fetchSpy);
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT', await serviceAccountJson());
  });
  afterEach(() => vi.unstubAllGlobals());

  it('signs a JWT-bearer assertion for the Firestore scope and caches the token', async () => {
    fetchSpy.mockResolvedValue(Response.json({ access_token: 'ya29.admin', expires_in: 3600 }));
    const { getAdminAccessToken } = await import('@/server/admin');

    expect(await getAdminAccessToken()).toBe('ya29.admin');
    expect(await getAdminAccessToken()).toBe('ya29.admin');
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const [url, init] = fetchSpy.mock.calls[0] as [string, { body: URLSearchParams }];
    expect(url).toBe('https://oauth2.googleapis.com/token');
    expect(init.body.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    const claims = decodeJwt(init.body.get('assertion')!);
    expect(claims).toMatchObject({
      iss: 'zeimage@demo-project.iam.gserviceaccount.com',
      aud: 'https://oauth2.googleapis.com/token',
      scope: 'https://www.googleapis.com/auth/datastore',
    });
  });

  it('shares one request between concurrent callers', async () => {
    fetchSpy.mockResolvedValue(Response.json({ access_token: 'ya29.admin', expires_in: 3600 }));
    const { getAdminAccessToken } = await import('@/server/admin');
    await Promise.all([getAdminAccessToken(), getAdminAccessToken(), getAdminAccessToken()]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('reports a 503 when the API is not configured', async () => {
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT', '');
    const { getAdminAccessToken } = await import('@/server/admin');
    await expect(getAdminAccessToken()).rejects.toMatchObject({ status: 503, code: 'API_NOT_CONFIGURED' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('reports a 503 without leaking Google details when the token request fails', async () => {
    fetchSpy.mockResolvedValue(Response.json({ error: 'invalid_grant', error_description: 'Bad key' }, { status: 400 }));
    const { getAdminAccessToken } = await import('@/server/admin');
    const error = await getAdminAccessToken().catch((e) => e);
    expect(error).toMatchObject({ status: 503, code: 'API_NOT_CONFIGURED' });
    expect(error.message).not.toContain('Bad key');
  });
});
