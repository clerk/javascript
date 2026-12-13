import { describe, expect, it, vi } from 'vitest';

import { getPoppyResponse } from '../getPoppyResponse';

const poppyUrl = 'https://example.com/.well-known/poppy.json';
const resourceUrl = 'https://example.com/.well-known/oauth-protected-resource';
const metadata = {
  organization: { domain: 'app.example.com', name: 'Example' },
  auth: { issuer: 'https://issuer.example.com', scopes: { profile: {}, email: {} } },
  apis: [{ type: 'mcp', url: 'https://upstream.example.com', description: 'Upstream' }],
  other: { field: 'preserved' },
};
const api = { type: 'mcp', url: 'https://example.com/mcp', description: 'Local' };

describe('getPoppyResponse', () => {
  it.each([true, {}, { apis: [] }] as const)('preserves the artifact for %j', async poppy => {
    const response = await getPoppyResponse(new Request(poppyUrl), poppy, () => Promise.resolve(metadata));
    expect(await response?.json()).toEqual(metadata);
  });

  it('replaces upstream APIs and keeps the last entry per exact URL in first-seen order', async () => {
    const other = { ...api, url: api.url + '/' };
    const updated = { ...api, description: 'Updated' };
    const response = await getPoppyResponse(new Request(poppyUrl), { apis: [api, other, updated] }, () =>
      Promise.resolve(metadata),
    );
    expect(await response?.json()).toEqual({ ...metadata, apis: [updated, other] });
  });

  it.each(['Example', '   ', undefined])('derives protected resource metadata with name %j', async name => {
    const response = await getPoppyResponse(new Request(resourceUrl), { apis: [api] }, () =>
      Promise.resolve({
        ...metadata,
        organization: { ...metadata.organization, name },
      }),
    );

    expect(await response?.json()).toStrictEqual({
      resource: 'https://app.example.com',
      ...(name === 'Example' && { resource_name: name }),
      authorization_servers: ['https://issuer.example.com'],
      scopes_supported: ['profile', 'email'],
      bearer_methods_supported: ['header'],
    });
  });

  describe.each([poppyUrl, resourceUrl])('%s', url => {
    it('serves one uncached JSON response even with a query string', async () => {
      const getPoppyJson = vi.fn().mockResolvedValue(metadata);
      const response = await getPoppyResponse(new Request(url + '?q=1'), true, getPoppyJson);
      expect(getPoppyJson).toHaveBeenCalledTimes(1);
      expect(response?.status).toBe(200);
      expect(response?.headers.get('Cache-Control')).toBe('no-store');
      expect(response?.headers.get('Content-Type')).toContain('application/json');
    });

    it.each(['HEAD', 'POST'])('rejects %s without fetching the artifact', async method => {
      const getPoppyJson = vi.fn();
      const response = await getPoppyResponse(new Request(url, { method }), true, getPoppyJson);
      expect(response?.status).toBe(405);
      expect(response?.headers.get('Allow')).toBe('GET');
      expect(getPoppyJson).not.toHaveBeenCalled();
    });

    it('ignores disabled discovery and paths with a trailing slash', async () => {
      const getPoppyJson = vi.fn();
      expect(await getPoppyResponse(new Request(url), false, getPoppyJson)).toBeUndefined();
      expect(await getPoppyResponse(new Request(url + '/'), true, getPoppyJson)).toBeUndefined();
      expect(getPoppyJson).not.toHaveBeenCalled();
    });

    it('propagates artifact errors', async () => {
      const error = new Error('Artifact unavailable');
      await expect(getPoppyResponse(new Request(url), true, vi.fn().mockRejectedValue(error))).rejects.toBe(error);
    });
  });
});
