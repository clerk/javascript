import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { fapiUrl, holdRequests, reseedFapi, serveFapi, takeUnhandledRequests, worker } from './fake-fapi';
import { fapiClient, fapiSession, fapiUser } from './fapi';
import { renderWithClerk } from './render';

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

  it('reports thrown handler errors even when MSW turns them into API responses', async () => {
    serveFapi();
    const url = fapiUrl('/v1/unsupported-scenario');
    worker.use(
      http.post(url, () => {
        throw new Error('Unsupported fixture scenario');
      }),
    );

    const response = await fetch(url, { method: 'POST' });

    expect(response.status).toBe(500);
    expect(takeUnhandledRequests()).toEqual([`POST ${url}: Unsupported fixture scenario`]);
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
    reseedFapi({ client: { ...fapiClient(), id: 'client_reseeded' } });
    expect(await (await fetch(fapiUrl('/v1/client'))).json()).toMatchObject({ response: { id: 'client_reseeded' } });
  });

  it('observes the failed response of the matching request', async () => {
    serveFapi();
    const held = holdRequests('get', '/v1/client');
    const pending = fetch(fapiUrl('/v1/client'));
    await held.received;
    held.fail({ status: 400, code: 'test_failure' });
    expect((await held.responded).status).toBe(400);
    expect(await (await pending).json()).toMatchObject({ errors: [{ code: 'test_failure' }] });
  });

  it('requires explicit reseeding and rejects reseeding before setup', () => {
    expect(() => reseedFapi()).toThrow('Call serveFapi');
    serveFapi();
    expect(() => serveFapi()).toThrow('already called');
    expect(() => reseedFapi()).not.toThrow();
  });

  it.each([401, 422, 429])('passes structured %s errors through Clerk without retrying the mutation', async status => {
    serveFapi({ client: fapiClient([fapiSession({ id: 'sess_alice', user: fapiUser({ id: 'user_alice' }) })]) });
    const { clerk } = await renderWithClerk(<div />);
    const held = holdRequests('post', '/v1/me', { _method: 'PATCH' });
    const operation = clerk.user?.update({ firstName: 'Changed' });
    const rejected = expect(operation).rejects.toMatchObject({
      status,
      errors: [{ code: 'test_failure', longMessage: 'Try again', meta: { paramName: 'first_name' } }],
      ...(status === 429 ? { retryAfter: 7 } : {}),
    });
    await held.received;
    held.fail({
      status,
      code: 'test_failure',
      longMessage: 'Try again',
      meta: { param_name: 'first_name' },
      headers: { 'Retry-After': '7' },
    });
    expect((await held.responded).headers.get('Retry-After')).toBe('7');
    await rejected;
    expect(held.requests).toHaveLength(1);
    expect(clerk.user?.firstName).not.toBe('Changed');
  });
});
