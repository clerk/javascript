import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { fapiUrl, holdRequests, serveFapi, takeUnhandledRequests, worker } from './fake-fapi';
import { fapiClient } from './fapi';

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
  it('observes the first matching request and its response across reseeding', async () => {
    serveFapi();
    const held = holdRequests('get', '/v1/client', { marker: 'held' }, { once: true });
    expect((await fetch(`${fapiUrl('/v1/client')}?marker=other`)).status).toBe(200);
    expect(held.requests).toHaveLength(0);
    const pending = fetch(`${fapiUrl('/v1/client')}?marker=held`);
    expect((await held.received).url).toContain('marker=held');
    held.release();
    expect(await (await held.responded).json()).toEqual(await (await pending).json());
    await fetch(`${fapiUrl('/v1/client')}?marker=held`);
    expect(held.requests).toHaveLength(1);
    serveFapi({ client: { ...fapiClient(), id: 'client_reseeded' } });
    expect(await (await fetch(fapiUrl('/v1/client'))).json()).toMatchObject({ response: { id: 'client_reseeded' } });
  });

  it('observes the failed response of the matching request', async () => {
    serveFapi();
    const held = holdRequests('get', '/v1/client');
    const pending = fetch(fapiUrl('/v1/client'));
    await held.received;
    held.fail('test_failure');
    expect((await held.responded).status).toBe(400);
    expect(await (await pending).json()).toMatchObject({ errors: [{ code: 'test_failure' }] });
  });
});
