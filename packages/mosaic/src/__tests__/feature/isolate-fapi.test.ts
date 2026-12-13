import { describe, expect, it, vi } from 'vitest';

import { deferred, tick } from '../async';
import { isolateFapiTraffic } from './isolate-fapi';

const domain = 'example.test';
const firstHost = `run1.${domain}`;
const secondHost = `run2.${domain}`;

describe('FAPI traffic isolation', () => {
  it('passes non-FAPI requests through unchanged', async () => {
    const response = Response.json({ ok: true });
    const transport = vi.fn<typeof fetch>().mockResolvedValue(response);
    const fetch = isolateFapiTraffic(transport, { domain, origin: 'http://localhost', currentHost: () => firstHost });
    const init = { method: 'POST' };

    expect(await fetch('/asset', init)).toBe(response);
    expect(transport).toHaveBeenCalledWith('/asset', init);
  });

  it('does not send a request belonging to an earlier run', async () => {
    const transport = vi.fn<typeof fetch>();
    const fetch = isolateFapiTraffic(transport, { domain, origin: 'http://localhost', currentHost: () => secondHost });
    const settled = vi.fn();

    void fetch(`https://${firstHost}/v1/client`).then(settled, settled);
    await tick();

    expect(transport).not.toHaveBeenCalled();
    expect(settled).not.toHaveBeenCalled();
  });

  it.each(['success', 'failure'] as const)('does not deliver a stale transport %s', async outcome => {
    let host = firstHost;
    const pending = deferred<Response>();
    const transport = vi.fn<typeof fetch>().mockReturnValue(pending.promise);
    const fetch = isolateFapiTraffic(transport, { domain, origin: 'http://localhost', currentHost: () => host });
    const settled = vi.fn();

    void fetch(`https://${firstHost}/v1/client`).then(settled, settled);
    expect(transport).toHaveBeenCalledTimes(1);
    host = secondHost;
    if (outcome === 'success') {
      pending.resolve(Response.json({ stale: true }));
    } else {
      pending.reject(new Error('stale failure'));
    }
    await tick();

    expect(settled).not.toHaveBeenCalled();
  });

  it.each(['json', 'text'] as const)('does not deliver a stale %s body', async method => {
    let host = firstHost;
    const response = Response.json({ stale: true });
    const body = deferred<string>();
    const read = vi.spyOn(response, method).mockReturnValue(body.promise);
    const transport = vi.fn<typeof fetch>().mockResolvedValue(response);
    const fetch = isolateFapiTraffic(transport, { domain, origin: 'http://localhost', currentHost: () => host });
    const result = await fetch(`https://${firstHost}/v1/client`);
    const settled = vi.fn();

    void result[method]().then(settled, settled);
    expect(read).toHaveBeenCalledTimes(1);
    host = secondHost;
    body.resolve('stale');
    await tick();

    expect(settled).not.toHaveBeenCalled();
  });

  it('does not deliver a stale body parsing error', async () => {
    let host = firstHost;
    const response = Response.json({ stale: true });
    const body = deferred<never>();
    vi.spyOn(response, 'json').mockReturnValue(body.promise);
    const fetch = isolateFapiTraffic(vi.fn<typeof fetch>().mockResolvedValue(response), {
      domain,
      origin: 'http://localhost',
      currentHost: () => host,
    });
    const result = await fetch(`https://${firstHost}/v1/client`);
    const settled = vi.fn();

    void result.json().then(settled, settled);
    host = secondHost;
    body.reject(new SyntaxError('stale body'));
    await tick();

    expect(settled).not.toHaveBeenCalled();
  });

  it('delivers responses and failures from the current run', async () => {
    const error = new Error('current failure');
    const transport = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ current: true }))
      .mockRejectedValueOnce(error);
    const fetch = isolateFapiTraffic(transport, { domain, origin: 'http://localhost', currentHost: () => firstHost });

    expect(await (await fetch(`https://${firstHost}/v1/client`)).json()).toEqual({ current: true });
    await expect(fetch(`https://${firstHost}/v1/client`)).rejects.toBe(error);
  });
});
