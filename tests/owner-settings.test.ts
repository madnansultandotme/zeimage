import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getDoc = vi.fn();
vi.mock('@/server/firestore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/server/firestore')>()),
  getDoc: (...args: unknown[]) => getDoc(...args),
}));

import { loadOwnerSettings } from '@/server/workspace';

describe('loadOwnerSettings', () => {
  beforeEach(() => {
    getDoc.mockReset();
    vi.stubEnv('MAX_UPLOAD_SIZE_MB', '15');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('uses defaults for a user who has never saved settings', async () => {
    getDoc.mockResolvedValue(null);
    const settings = await loadOwnerSettings('user-a', 'token');
    expect(settings).toMatchObject({ apiEnabled: true, defaultPublic: true, maxUploadSizeMb: 15 });
    expect(settings.allowedFormats).toHaveLength(5);
    expect(getDoc).toHaveBeenCalledWith('appSettings', 'user-a', 'token');
  });

  it('lets the owner lower the size cap', async () => {
    getDoc.mockResolvedValue({ maxUploadSizeMb: 4 });
    expect((await loadOwnerSettings('user-a', 'token')).maxUploadSizeMb).toBe(4);
  });

  it('never exceeds the server-wide cap, even if the stored value is higher', async () => {
    getDoc.mockResolvedValue({ maxUploadSizeMb: 50 });
    expect((await loadOwnerSettings('user-a', 'token')).maxUploadSizeMb).toBe(15);
  });

  it('honours the stored format list, visibility default and API switch', async () => {
    getDoc.mockResolvedValue({
      allowedFormats: ['image/png', 'image/webp'],
      defaultPublic: false,
      apiEnabled: false,
    });
    expect(await loadOwnerSettings('user-a', 'token')).toMatchObject({
      allowedFormats: ['image/png', 'image/webp'],
      defaultPublic: false,
      apiEnabled: false,
    });
  });

  it('falls back to every format when the stored list is empty or invalid', async () => {
    getDoc.mockResolvedValue({ allowedFormats: ['image/bmp'] });
    expect((await loadOwnerSettings('user-a', 'token')).allowedFormats).toHaveLength(5);
  });
});
