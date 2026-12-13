import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { fapiUrl, holdRequests, serveFapi, takeUnhandledRequests, worker } from './fake-fapi';

describe('fake FAPI request coverage', () => {
  it('rejects and reports an endpoint without a handler', async () => {
    serveFapi();
    const url = fapiUrl('/v1/unimplemented');

    await expect(fetch(url)).rejects.toThrow();

    expect(takeUnhandledRequests()).toEqual([`GET ${url}`]);
  });

  it('rejects and reports a matched handler that declines the request', async () => {
    serveFapi();
    const url = fapiUrl('/v1/unsupported');
    worker.use(http.post(url, () => undefined));

    await expect(fetch(url, { method: 'POST' })).rejects.toThrow();

    expect(takeUnhandledRequests()).toEqual([`POST ${url}`]);
  });

  it('lets a released hold reach the endpoint without reporting it as missing', async () => {
    serveFapi();
    const held = holdRequests('get', '/v1/client');
    held.release();

    const response = await fetch(fapiUrl('/v1/client'));

    expect(response.ok).toBe(true);
    expect(held.requests).toHaveLength(1);
    expect(takeUnhandledRequests()).toEqual([]);
  });
});
