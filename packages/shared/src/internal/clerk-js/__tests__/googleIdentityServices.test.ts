import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadScript } from '@/loadScript';

import { loadGIS } from '../googleIdentityServices';

vi.mock('@/loadScript');

const fakeGoogle = { accounts: { id: { initialize: vi.fn(), prompt: vi.fn(), cancel: vi.fn() } } };

describe('loadGIS', () => {
  afterEach(() => {
    vi.mocked(loadScript).mockReset();
    delete (window as any).google;
  });

  it('returns the existing window.google without loading the script again', async () => {
    (window as any).google = fakeGoogle;

    await expect(loadGIS()).resolves.toBe(fakeGoogle);
    expect(loadScript).not.toHaveBeenCalled();
  });

  it('loads the Google Identity Services script and returns the window.google it installs', async () => {
    vi.mocked(loadScript).mockImplementation(() => {
      (window as any).google = fakeGoogle;
      return Promise.resolve(document.createElement('script'));
    });

    await expect(loadGIS()).resolves.toBe(fakeGoogle);
    expect(loadScript).toHaveBeenCalledWith('https://accounts.google.com/gsi/client', { defer: true });
  });

  it('rejects with a third-party script error when the script fails to load', async () => {
    vi.mocked(loadScript).mockRejectedValue(new Error('network'));

    await expect(loadGIS()).rejects.toThrow('Unable to retrieve a third party script Google Identity Services.');
  });
});
