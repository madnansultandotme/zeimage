import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSiteUrl } from '@/server/config';

afterEach(() => vi.unstubAllEnvs());

describe('getSiteUrl', () => {
  it('uses APP_URL first, reduced to its origin', () => {
    vi.stubEnv('APP_URL', 'https://images.example.com/some/path/');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'zeimage.vercel.app');
    expect(getSiteUrl().href).toBe('https://images.example.com/');
  });

  it('falls back to the Vercel production domain, adding https', () => {
    vi.stubEnv('APP_URL', '');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'zeimage.vercel.app');
    expect(getSiteUrl().href).toBe('https://zeimage.vercel.app/');
  });

  it('ignores an invalid APP_URL', () => {
    vi.stubEnv('APP_URL', 'not a url');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'zeimage.vercel.app');
    expect(getSiteUrl().href).toBe('https://zeimage.vercel.app/');
  });

  it('ignores a non-http scheme', () => {
    vi.stubEnv('APP_URL', 'javascript:alert(1)');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', '');
    expect(getSiteUrl().href).toBe('http://localhost:3000/');
  });

  it('uses localhost when nothing is set', () => {
    vi.stubEnv('APP_URL', '');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', '');
    expect(getSiteUrl().href).toBe('http://localhost:3000/');
  });
});
