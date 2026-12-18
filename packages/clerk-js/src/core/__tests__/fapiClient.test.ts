import type { InstanceType } from '@clerk/shared/types';
import { afterAll, beforeAll, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

import { SUPPORTED_FAPI_VERSION } from '../constants';
import { createFapiClient } from '../fapiClient';

const baseFapiClientOptions = {
  frontendApi: 'clerk.example.com',
  getSessionId() {
    return 'sess_1qq9oy5GiNHxdR2XWU6gG6mIcBX';
  },
  instanceType: 'production' as InstanceType,
};

const fapiClient = createFapiClient(baseFapiClientOptions);

const proxyUrl = 'https://clerk.com/api/__clerk';

const fapiClientWithProxy = createFapiClient({
  ...baseFapiClientOptions,
  proxyUrl,
});

const proxyUrlWithTrailingSlash = 'https://clerk.com/api/__clerk/';

const fapiClientWithProxyTrailingSlash = createFapiClient({
  ...baseFapiClientOptions,
  proxyUrl: proxyUrlWithTrailingSlash,
});

type RecursivePartial<T> = {
  [P in keyof T]?: RecursivePartial<T[P]>;
};

const originalFetch = global.fetch;

// @ts-ignore -- We don't need to fully satisfy the fetch types for the sake of this mock
global.fetch = vi.fn(() =>
  Promise.resolve<RecursivePartial<Response>>({
    headers: {
      get: vi.fn(() => 'sess_43'),
    },
    json: () => Promise.resolve({ foo: 42 }),
  }),
);

const oldWindowLocation = window.location;

beforeAll(() => {
  // @ts-expect-error -- "The operand of a delete operator must be optional"
  delete window?.location;

  window.location = Object.defineProperties(
    {},
    {
      ...Object.getOwnPropertyDescriptors(oldWindowLocation),
      href: {
        configurable: true,
        writable: true,
        value: 'http://test.host',
      },
    },
  ) as any;
});

beforeEach(() => {
  (global.fetch as Mock).mockClear();
});

afterAll(() => {
  window.location = oldWindowLocation as any;
  delete window.Clerk;
  global.fetch = originalFetch;
});

describe('buildUrl(options)', () => {
  it('returns the full frontend API URL', () => {
    expect(fapiClient.buildUrl({ path: '/foo' }).href).toBe(
      `https://clerk.example.com/v1/foo?__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test`,
    );
  });

  it('returns the full frontend API URL using proxy url', () => {
    expect(fapiClientWithProxy.buildUrl({ path: '/foo' }).href).toBe(
      `${proxyUrl}/v1/foo?__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test`,
    );
  });

  it('returns the correct URL when proxy URL has a trailing slash', () => {
    // The expected URL should NOT have double slashes after __clerk
    expect(fapiClientWithProxyTrailingSlash.buildUrl({ path: '/foo' }).href).toBe(
      `https://clerk.com/api/__clerk/v1/foo?__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test`,
    );
  });

  it('handles complex paths correctly with proxy URL with trailing slash', () => {
    const path = '/client/sign_ins/sia_123/prepare_first_factor';
    expect(fapiClientWithProxyTrailingSlash.buildUrl({ path }).href).toBe(
      `https://clerk.com/api/__clerk/v1${path}?__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test`,
    );
  });

  it('uses domain from options if production', () => {
    expect(
      createFapiClient({ ...baseFapiClientOptions, domain: 'clerk.other.com', instanceType: 'production' }).buildUrl({
        path: '/foo',
      }).href,
    ).toBe(`https://clerk.other.com/v1/foo?__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test`);
  });

  it('adds _clerk_session_id as a query parameter if provided and path does not start with client or waitlist', () => {
    expect(fapiClient.buildUrl({ path: '/foo', sessionId: 'sess_42' }).href).toBe(
      `https://clerk.example.com/v1/foo?__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test&_clerk_session_id=sess_42`,
    );
    expect(fapiClient.buildUrl({ path: '/client/foo', sessionId: 'sess_42' }).href).toBe(
      `https://clerk.example.com/v1/client/foo?__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test`,
    );
    expect(fapiClient.buildUrl({ path: '/waitlist', sessionId: 'sess_42' }).href).toBe(
      `https://clerk.example.com/v1/waitlist?__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test`,
    );
  });

  it('parses search params is an object with string values', () => {
    expect(fapiClient.buildUrl({ path: '/foo', search: { test: '1' } }).href).toBe(
      `https://clerk.example.com/v1/foo?test=1&__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test`,
    );
  });

  it('parses string search params ', () => {
    expect(fapiClient.buildUrl({ path: '/foo', search: 'test=2' }).href).toBe(
      `https://clerk.example.com/v1/foo?test=2&__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test`,
    );
  });

  it('parses search params when value contains invalid url symbols', () => {
    expect(fapiClient.buildUrl({ path: '/foo', search: { bar: 'test=2' } }).href).toBe(
      `https://clerk.example.com/v1/foo?bar=test%3D2&__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test`,
    );
  });

  it('parses search params when value is an array', () => {
    expect(
      fapiClient.buildUrl({
        path: '/foo',
        search: {
          array: ['item1', 'item2'],
        } as any,
      }).href,
    ).toBe(
      `https://clerk.example.com/v1/foo?array=item1&array=item2&__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test`,
    );
  });

  // The return value isn't as expected.
  // The buildUrl function converts an undefined value to the string 'undefined'
  // and includes it in the search parameters.
  it.skip('parses search params when value is undefined', () => {
    expect(
      fapiClient.buildUrl({
        path: '/foo',
        search: {
          array: ['item1', 'item2'],
          test: undefined,
        } as any,
      }).href,
    ).toBe(
      `https://clerk.example.com/v1/foo?array=item1&array=item2&__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test`,
    );
  });

  const cases = [
    ['PUT', '_method=PUT'],
    ['PATCH', '_method=PATCH'],
    ['DELETE', '_method=DELETE'],
  ];

  it.each(cases)('adds _method as a query parameter when request method is %p', (method, result) => {
    expect(fapiClient.buildUrl({ path: '/foo', method }).href).toMatch(result);
  });
});

describe('request', () => {
  it('invokes global.fetch', async () => {
    await fapiClient.request({
      path: '/foo',
    });

    const fetchCall = (fetch as Mock).mock.calls[0];
    expect(fetchCall[0].toString()).toBe(
      `https://clerk.example.com/v1/foo?__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test&_clerk_session_id=sess_1qq9oy5GiNHxdR2XWU6gG6mIcBX`,
    );
    expect(fetchCall[1]).toMatchObject({
      credentials: 'include',
      method: 'GET',
    });
  });

  it('invokes global.fetch with proxy', async () => {
    await fapiClientWithProxy.request({
      path: '/foo',
    });

    const fetchCall = (fetch as Mock).mock.calls[0];
    expect(fetchCall[0].toString()).toBe(
      `${proxyUrl}/v1/foo?__clerk_api_version=${SUPPORTED_FAPI_VERSION}&_clerk_js_version=test&_clerk_session_id=sess_1qq9oy5GiNHxdR2XWU6gG6mIcBX`,
    );
    expect(fetchCall[1]).toMatchObject({
      credentials: 'include',
      method: 'GET',
    });
  });

  it('returns array response as array', async () => {
    (global.fetch as Mock).mockResolvedValueOnce(
      Promise.resolve<RecursivePartial<Response>>({
        headers: {
          get: vi.fn(() => 'sess_43'),
        },
        json: () => Promise.resolve([{ foo: 42 }]),
      }),
    );

    const resp = await fapiClientWithProxy.request({
      path: '/foo',
    });

    expect(Array.isArray(resp.payload)).toEqual(true);
  });

  it('handles the empty body on 204 response, returning null', async () => {
    (global.fetch as Mock).mockResolvedValueOnce(
      Promise.resolve<RecursivePartial<Response>>({
        status: 204,
        json: () => {
          throw new Error('json should not be called on 204 response');
        },
      }),
    );

    const resp = await fapiClient.request({
      path: '/foo',
    });

    expect(resp.payload).toEqual(null);
  });

  it('returns a null payload and runs the after response callbacks on an empty successful body it allows', async () => {
    const client = createFapiClient(baseFapiClientOptions);
    const afterResponse = vi.fn();
    client.onAfterResponse(afterResponse);
    (global.fetch as Mock).mockResolvedValueOnce(
      Promise.resolve<RecursivePartial<Response>>({
        status: 200,
        ok: true,
        headers: { get: () => null },
        text: () => Promise.resolve(''),
        json: () => Promise.reject(new SyntaxError('Unexpected end of JSON input')),
      }),
    );

    const resp = await client.request({ path: '/' }, { allowEmptyBody: true });

    expect(resp.status).toBe(200);
    expect(resp.payload).toEqual(null);
    expect(afterResponse).toHaveBeenCalledTimes(1);
  });

  it('parses a non-empty body when it allows an empty one', async () => {
    const client = createFapiClient(baseFapiClientOptions);
    (global.fetch as Mock).mockResolvedValueOnce(
      Promise.resolve<RecursivePartial<Response>>({
        status: 200,
        ok: true,
        headers: { get: () => null },
        text: () => Promise.resolve('{"response":{"foo":42}}'),
      }),
    );

    const resp = await client.request({ path: '/' }, { allowEmptyBody: true });

    expect(resp.payload).toEqual({ response: { foo: 42 } });
  });

  it('rejects a malformed non-empty body when it allows an empty one', async () => {
    const client = createFapiClient(baseFapiClientOptions);
    (global.fetch as Mock).mockResolvedValueOnce(
      Promise.resolve<RecursivePartial<Response>>({
        status: 200,
        ok: true,
        headers: { get: () => null },
        text: () => Promise.resolve('<html>'),
      }),
    );

    await expect(client.request({ path: '/' }, { allowEmptyBody: true })).rejects.toBeInstanceOf(SyntaxError);
  });

  it('rejects an empty successful body unless the request allows it', async () => {
    const client = createFapiClient(baseFapiClientOptions);
    (global.fetch as Mock).mockResolvedValueOnce(
      Promise.resolve<RecursivePartial<Response>>({
        status: 200,
        ok: true,
        headers: { get: (name: string) => (name.toLowerCase() === 'content-length' ? '0' : null) },
        json: () => Promise.reject(new SyntaxError('Unexpected end of JSON input')),
      }),
    );

    await expect(client.request({ path: '/client' })).rejects.toBeInstanceOf(SyntaxError);
  });

  it('returns a null payload and skips the after response callbacks on a non-JSON 5xx response', async () => {
    const client = createFapiClient(baseFapiClientOptions);
    const afterResponse = vi.fn();
    client.onAfterResponse(afterResponse);
    (global.fetch as Mock).mockResolvedValueOnce(
      Promise.resolve<RecursivePartial<Response>>({
        status: 502,
        ok: false,
        json: () => Promise.reject(new SyntaxError('Unexpected token < in JSON')),
      }),
    );

    const resp = await client.request({ path: '/foo' });

    expect(resp.status).toBe(502);
    expect(resp.payload).toEqual(null);
    expect(afterResponse).not.toHaveBeenCalled();
  });

  it('runs the after response callbacks on a JSON 5xx response', async () => {
    const client = createFapiClient(baseFapiClientOptions);
    const afterResponse = vi.fn();
    client.onAfterResponse(afterResponse);
    (global.fetch as Mock).mockResolvedValueOnce(
      Promise.resolve<RecursivePartial<Response>>({
        status: 503,
        ok: false,
        json: () => Promise.resolve({ errors: [{ code: 'service_unavailable' }] }),
      }),
    );

    await client.request({ path: '/foo' });

    expect(afterResponse).toHaveBeenCalledTimes(1);
  });

  describe('for production instances', () => {
    it.todo('does not append the __clerk_db_jwt cookie value to the query string');
    it.todo('does not set the __clerk_db_jwt cookie from the response Clerk-Cookie header');
  });

  describe('for staging or development instances', () => {
    it.todo('appends the __clerk_db_jwt cookie value to the query string');
    it.todo('sets the __clerk_db_jwt cookie from the response Clerk-Cookie header');
  });

  describe('request body filtering', () => {
    it('filters out undefined values from request body objects', async () => {
      const requestBody = {
        definedValue: 'test',
        undefinedValue: undefined,
        nullValue: null,
        falseValue: false,
        zeroValue: 0,
        emptyString: '',
      } as any;

      await fapiClient.request({
        path: '/foo',
        method: 'POST',
        body: requestBody,
      });

      expect(fetch).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          body: 'defined_value=test&null_value=&false_value=false&zero_value=0&empty_string=',
        }),
      );
    });

    it('preserves FormData objects without filtering', async () => {
      const formData = new FormData();
      formData.append('key', 'value');
      formData.append('undefinedKey', 'undefined'); // FormData doesn't have undefined values

      await fapiClient.request({
        path: '/foo',
        method: 'POST',
        body: formData,
      });

      expect(fetch).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          body: formData,
        }),
      );
    });

    it('preserves non-object bodies without filtering', async () => {
      const stringBody = 'raw string body';

      await fapiClient.request({
        path: '/foo',
        method: 'POST',
        body: stringBody,
        headers: {
          'content-type': 'text/plain',
        },
      });

      expect(fetch).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          body: stringBody,
        }),
      );
    });

    it('handles empty objects', async () => {
      await fapiClient.request({
        path: '/foo',
        method: 'POST',
        body: {} as any,
      });

      expect(fetch).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          body: '',
        }),
      );
    });

    it('handles objects with only undefined values', async () => {
      const requestBody = {
        undefinedValue1: undefined,
        undefinedValue2: undefined,
      } as any;

      await fapiClient.request({
        path: '/foo',
        method: 'POST',
        body: requestBody,
      });

      expect(fetch).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          body: '',
        }),
      );
    });

    it('does not perform deep filtering - preserves nested undefined values', async () => {
      const requestBody = {
        topLevel: 'value',
        topLevelUndefined: undefined,
        nested: {
          nestedDefined: 'nested value',
          nestedUndefined: undefined,
        },
      } as any;

      await fapiClient.request({
        path: '/foo',
        method: 'POST',
        body: requestBody,
      });

      // The nested object should be JSON stringified with undefined values preserved
      // Note: JSON.stringify removes undefined values, so we expect only the defined nested value
      const expectedNestedJson = JSON.stringify({
        nestedDefined: 'nested value',
      } as any);

      expect(fetch).toHaveBeenCalledWith(
        expect.any(URL),
        expect.objectContaining({
          body: `top_level=value&nested=${encodeURIComponent(expectedNestedJson).replace(/%20/g, '+')}`,
        }),
      );
    });
  });

  describe('Protect params', () => {
    // Two independent features feed this one hook — an application-supplied assertion and the
    // server-configured session token — so the fixture carries params from both.
    const protectParams = {
      __clerk_protect_assertion: 'token-abc',
      __clerk_protect_token: 'v1.payload.mac',
      __clerk_protect_status: 'ok',
      __clerk_protect_cid: `1-${'a'.repeat(26)}-${'b'.repeat(26)}`,
    };
    const expectedProtectQuery =
      '__clerk_protect_assertion=token-abc&__clerk_protect_token=v1.payload.mac&__clerk_protect_status=ok' +
      `&__clerk_protect_cid=${protectParams.__clerk_protect_cid}`;

    let getProtectParams: Mock;
    let clientWithProtect: ReturnType<typeof createFapiClient>;

    beforeEach(() => {
      getProtectParams = vi.fn().mockResolvedValue(protectParams);
      clientWithProtect = createFapiClient({ ...baseFapiClientOptions, getProtectParams });
    });

    const bodyOf = () => (fetch as Mock).mock.calls[0][1].body as string;

    it.each([
      '/client/sign_ins',
      '/client/sign_ups',
      '/client/sign_ins/sia_123/attempt_first_factor',
      '/client/sign_ups/sua_123/attempt_verification',
    ])('merges them into the form-encoded body of %s', async path => {
      await clientWithProtect.request({ path, method: 'POST', body: { identifier: 'nick@clerk.dev' } as any });

      expect(bodyOf()).toBe(`identifier=nick%40clerk.dev&${expectedProtectQuery}`);
      // A signed credential must never land in the URL, which is logged all along the path.
      expect((fetch as Mock).mock.calls[0][0].toString()).not.toContain('__clerk_protect');
    });

    it('adds no request headers', async () => {
      await clientWithProtect.request({ path: '/client/sign_ins', method: 'POST', body: {} as any });

      const headers = (fetch as Mock).mock.calls[0][1].headers as Headers;
      expect([...headers.keys()]).toEqual(['content-type']);
    });

    // Also pins the param names against the camel-to-snake body key encoder: they are all
    // lower-case, so it has nothing to rewrite.
    it('populates the body even when the request had none', async () => {
      await clientWithProtect.request({ path: '/client/sign_ups', method: 'POST' });

      expect(bodyOf()).toBe(expectedProtectQuery);
    });

    it.each(['/client', '/client/sessions', '/environment', '/client/sign_insomething', '/client/sign_ins_other'])(
      'leaves %s alone',
      async path => {
        await clientWithProtect.request({ path, method: 'POST', body: { foo: 'bar' } as any });

        expect(bodyOf()).toBe('foo=bar');
        expect(getProtectParams).not.toHaveBeenCalled();
      },
    );

    it('leaves GET requests alone', async () => {
      await clientWithProtect.request({ path: '/client/sign_ins', method: 'GET' });

      expect(getProtectParams).not.toHaveBeenCalled();
    });

    // Spreading a FormData would discard the caller's payload, so non-plain bodies are left alone.
    it('leaves a FormData body alone', async () => {
      const formData = new FormData();
      formData.append('identifier', 'nick@clerk.dev');

      await clientWithProtect.request({ path: '/client/sign_ins', method: 'POST', body: formData });

      expect((fetch as Mock).mock.calls[0][1].body).toBe(formData);
      expect(getProtectParams).not.toHaveBeenCalled();
    });

    it('leaves a string body alone', async () => {
      // text/plain keeps the form-urlencoded encoder out of it.
      await clientWithProtect.request({
        path: '/client/sign_ins',
        method: 'POST',
        body: 'raw string body',
        headers: { 'content-type': 'text/plain' },
      });

      expect(bodyOf()).toBe('raw string body');
      expect(getProtectParams).not.toHaveBeenCalled();
    });

    // Merging into any of these would spread away the caller's payload rather than add to it.
    it.each([
      ['a Blob', () => new Blob(['payload'])],
      ['an array', () => [1, 2, 3]],
      ['a URLSearchParams', () => new URLSearchParams({ identifier: 'nick@clerk.dev' })],
    ])('leaves %s body alone', async (_label, makeBody) => {
      await clientWithProtect.request({ path: '/client/sign_ins', method: 'POST', body: makeBody() as any });

      expect(getProtectParams).not.toHaveBeenCalled();
      expect(String((fetch as Mock).mock.calls[0][1].body)).not.toContain('__clerk_protect');
    });

    it('sends nothing extra when the instance contributes no params', async () => {
      getProtectParams.mockResolvedValue(undefined);

      await clientWithProtect.request({ path: '/client/sign_ins', method: 'POST', body: { foo: 'bar' } as any });

      expect(bodyOf()).toBe('foo=bar');
    });

    it('still sends the request when resolving the params rejects', async () => {
      getProtectParams.mockRejectedValue(new DOMException('storage is blocked', 'SecurityError'));

      // Protect can degrade a sign-in but must never fail one before it is even sent.
      await expect(
        clientWithProtect.request({ path: '/client/sign_ins', method: 'POST', body: { foo: 'bar' } as any }),
      ).resolves.toBeDefined();
      expect(bodyOf()).toBe('foo=bar');
    });

    it('is inert when no hook is configured', async () => {
      await fapiClient.request({ path: '/client/sign_ins', method: 'POST', body: { identifier: 'a' } as any });

      expect(bodyOf()).toBe('identifier=a');
    });
  });

  describe('retry logic', () => {
    it('does not send retry query parameter on initial request', async () => {
      await fapiClient.request({
        path: '/foo',
      });

      expect(fetch).toHaveBeenCalledWith(expect.not.stringMatching(/_clerk_retry_attempt=/), expect.any(Object));
    });

    it('sends retry query parameter on retry attempts', async () => {
      let callCount = 0;
      (global.fetch as Mock).mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return Promise.reject(new Error('Network error'));
        }
        return Promise.resolve<RecursivePartial<Response>>({
          headers: {
            get: vi.fn(() => 'sess_43'),
          },
          json: () => Promise.resolve({ foo: 42 }),
        });
      });

      await fapiClient.request({
        path: '/foo',
        method: 'GET',
      });

      const secondCall = (fetch as Mock).mock.calls[1];
      expect(secondCall[0].toString()).toMatch(/_clerk_retry_attempt=1/);
    });

    it('increments retry query parameter on multiple retry attempts', async () => {
      let callCount = 0;
      (global.fetch as Mock).mockImplementation(() => {
        callCount++;
        if (callCount <= 2) {
          return Promise.reject(new Error('Network error'));
        }
        return Promise.resolve<RecursivePartial<Response>>({
          headers: {
            get: vi.fn(() => 'sess_43'),
          },
          json: () => Promise.resolve({ foo: 42 }),
        });
      });

      await fapiClient.request({
        path: '/foo',
        method: 'GET',
      });

      const secondCall = (fetch as Mock).mock.calls[1];
      expect(secondCall[0].toString()).toMatch(/_clerk_retry_attempt=2/);

      const thirdCall = (fetch as Mock).mock.calls[2];
      expect(thirdCall[0].toString()).toMatch(/_clerk_retry_attempt=2/);
    });
  });

  describe('fetch attempt hooks', () => {
    const okResponse = () =>
      Promise.resolve<RecursivePartial<Response>>({
        ok: true,
        status: 200,
        headers: { get: vi.fn(() => null) },
        json: () => Promise.resolve({ foo: 42 }),
      });

    const failFirstFetches = (failures: number) => {
      let calls = 0;
      (global.fetch as Mock).mockImplementation(() =>
        ++calls <= failures ? Promise.reject(new Error('Network error')) : okResponse(),
      );
    };

    const headersOfFetch = (index: number) => (fetch as Mock).mock.calls[index][1].headers as Headers;

    beforeEach(() => {
      (global.fetch as Mock).mockImplementation(okResponse);
    });

    it('runs the hook once per attempt, with the URL and wire method of that attempt', async () => {
      failFirstFetches(2);
      const client = createFapiClient(baseFapiClientOptions);
      const seen: Array<{ url: string; method: string; attempt: number }> = [];
      client.onBeforeFetch(({ url, method, attempt }) => {
        seen.push({ url: url.toString(), method, attempt });
      });

      await client.request({ path: '/foo', method: 'GET' });

      expect(fetch).toHaveBeenCalledTimes(3);
      expect(seen.map(s => s.attempt)).toEqual([0, 1, 2]);
      expect(seen[0].url).not.toMatch(/_clerk_retry_attempt=/);
      expect(seen[1].url).toMatch(/_clerk_retry_attempt=1/);
      expect(seen[2].url).toMatch(/_clerk_retry_attempt=2/);
      expect(seen.every(s => s.method === 'GET')).toBe(true);
    });

    it('reports POST as the wire method of a method-overridden request', async () => {
      const client = createFapiClient(baseFapiClientOptions);
      const seen: Array<{ url: URL; method: string }> = [];
      client.onBeforeFetch(({ url, method }) => {
        seen.push({ url, method });
      });

      await client.request({ path: '/foo', method: 'PATCH' });

      expect(seen[0].method).toBe('POST');
      expect(seen[0].url.searchParams.get('_method')).toBe('PATCH');
      expect((fetch as Mock).mock.calls[0][1].method).toBe('POST');
    });

    it('sends a header set by the hook on that attempt alone', async () => {
      failFirstFetches(1);
      const client = createFapiClient(baseFapiClientOptions);
      client.onBeforeRequest(request => {
        request.headers?.set('authorization', 'token');
      });
      client.onBeforeFetch(({ headers, attempt }) => {
        expect(headers.get('dpop')).toBeNull();
        headers.set('dpop', `proof-${attempt}`);
      });

      await client.request({ path: '/foo', method: 'GET' });

      expect(headersOfFetch(0).get('dpop')).toBe('proof-0');
      expect(headersOfFetch(1).get('dpop')).toBe('proof-1');
      expect(headersOfFetch(1).get('authorization')).toBe('token');
    });

    it('passes the request that the before request callbacks saw', async () => {
      const client = createFapiClient(baseFapiClientOptions);
      let beforeRequest: unknown;
      let beforeFetch: unknown;
      client.onBeforeRequest(request => {
        beforeRequest = request;
      });
      client.onBeforeFetch((_, request) => {
        beforeFetch = request;
      });

      await client.request({ path: '/foo' });

      expect(beforeFetch).toBe(beforeRequest);
    });

    it('fails the request as a network error when the hook rejects', async () => {
      const client = createFapiClient(baseFapiClientOptions);
      client.onBeforeFetch(() => Promise.reject(new Error('no proof')));

      await expect(client.request({ path: '/foo', method: 'POST' })).rejects.toThrow(/Network error.*no proof/);
      expect(fetch).not.toHaveBeenCalled();
    });

    it('fetches once more, with a fresh attempt, when a response callback asks for it', async () => {
      const client = createFapiClient(baseFapiClientOptions);
      client.onBeforeFetch(({ headers, attempt }) => {
        headers.set('dpop', `proof-${attempt}`);
      });
      const responses: number[] = [];
      client.onFetchResponse(({ attempt }) => {
        responses.push(attempt);
        return true;
      });

      await client.request({ path: '/foo', method: 'POST' });

      expect(fetch).toHaveBeenCalledTimes(2);
      expect(responses).toEqual([0]);
      expect(headersOfFetch(1).get('dpop')).toBe('proof-1');
    });

    it('returns the first response when no response callback asks for another fetch', async () => {
      const client = createFapiClient(baseFapiClientOptions);
      client.onFetchResponse(() => false);

      const response = await client.request({ path: '/foo', method: 'POST' });

      expect(fetch).toHaveBeenCalledTimes(1);
      expect(response.payload).toEqual({ foo: 42 });
    });

    it('fetches the URL when a hook mutates its query parameters', async () => {
      const client = createFapiClient(baseFapiClientOptions);
      client.onBeforeFetch(({ url }) => {
        url.searchParams.set('proof', 'sig-0');
      });

      await client.request({ path: '/foo', method: 'GET' });

      const fetchedUrl = (fetch as Mock).mock.calls[0][0] as URL;
      expect(fetchedUrl.searchParams.get('proof')).toBe('sig-0');
      expect(fetchedUrl.pathname).toBe('/v1/foo');
    });

    it('fetches the URL when a hook replaces attempt.url', async () => {
      const client = createFapiClient(baseFapiClientOptions);
      client.onBeforeFetch(attempt => {
        const nextUrl = new URL(attempt.url);
        nextUrl.searchParams.set('proof', 'replaced');
        attempt.url = nextUrl;
      });

      await client.request({ path: '/foo', method: 'GET' });

      const fetchedUrl = (fetch as Mock).mock.calls[0][0] as URL;
      expect(fetchedUrl.searchParams.get('proof')).toBe('replaced');
    });

    it('fetches the original URL when a hook leaves it unchanged', async () => {
      const client = createFapiClient(baseFapiClientOptions);
      const expectedUrl = client.buildUrl({
        path: '/foo',
        method: 'GET',
        sessionId: baseFapiClientOptions.getSessionId(),
      });
      const seenUrls: string[] = [];
      client.onBeforeFetch(({ url }) => {
        seenUrls.push(url.toString());
      });

      await client.request({ path: '/foo', method: 'GET' });

      const fetchedUrl = (fetch as Mock).mock.calls[0][0] as URL;
      expect(fetchedUrl.toString()).toBe(expectedUrl.toString());
      expect(seenUrls).toEqual([expectedUrl.toString()]);
    });

    it('gives each retried attempt a fresh URL without carrying over changes from earlier attempts', async () => {
      failFirstFetches(1);
      const client = createFapiClient(baseFapiClientOptions);
      client.onBeforeFetch(({ url, attempt }) => {
        expect(url.searchParams.get('proof')).toBeNull();
        url.searchParams.set('proof', `sig-${attempt}`);
      });

      await client.request({ path: '/foo', method: 'GET' });

      expect(fetch).toHaveBeenCalledTimes(2);
      const firstUrl = (fetch as Mock).mock.calls[0][0] as URL;
      const secondUrl = (fetch as Mock).mock.calls[1][0] as URL;
      expect(firstUrl.searchParams.get('proof')).toBe('sig-0');
      expect(firstUrl.searchParams.get('_clerk_retry_attempt')).toBeNull();
      expect(secondUrl.searchParams.get('proof')).toBe('sig-1');
      expect(secondUrl.searchParams.get('_clerk_retry_attempt')).toBe('1');
    });

    it('gives a refetched attempt a fresh URL when a response callback asks for another fetch', async () => {
      const client = createFapiClient(baseFapiClientOptions);
      const responseUrls: string[] = [];
      client.onBeforeFetch(({ url, attempt }) => {
        expect(url.searchParams.get('proof')).toBeNull();
        url.searchParams.set('proof', `sig-${attempt}`);
      });
      client.onFetchResponse(({ url }) => {
        responseUrls.push(url.searchParams.get('proof') ?? '');
        return true;
      });

      await client.request({ path: '/foo', method: 'POST' });

      expect(fetch).toHaveBeenCalledTimes(2);
      expect(responseUrls).toEqual(['sig-0']);
      expect(((fetch as Mock).mock.calls[0][0] as URL).searchParams.get('proof')).toBe('sig-0');
      expect(((fetch as Mock).mock.calls[1][0] as URL).searchParams.get('proof')).toBe('sig-1');
    });

    it('preserves method, body, headers, and credentials mode when a hook changes the URL', async () => {
      const client = createFapiClient(baseFapiClientOptions);
      client.onBeforeFetch(({ url }) => {
        url.searchParams.set('proof', 'sig-0');
      });

      await client.request({
        path: '/foo',
        method: 'PATCH',
        body: { firstName: 'Ada' } as any,
        headers: { 'x-existing': 'value' },
        credentials: 'same-origin',
      });

      const [fetchedUrl, fetchInit] = (fetch as Mock).mock.calls[0];
      expect((fetchedUrl as URL).searchParams.get('proof')).toBe('sig-0');
      expect((fetchedUrl as URL).searchParams.get('_method')).toBe('PATCH');
      expect(fetchInit.method).toBe('POST');
      expect(fetchInit.body).toBe('first_name=Ada');
      expect(fetchInit.credentials).toBe('same-origin');
      const sentHeaders = fetchInit.headers as Headers;
      expect(sentHeaders.get('x-existing')).toBe('value');
      expect(sentHeaders.get('content-type')).toBe('application/x-www-form-urlencoded');
      expect([...sentHeaders.keys()].sort()).toEqual(['content-type', 'x-existing']);
    });

    it('redacts secret device-binding form fields without corrupting slashes from return_path', async () => {
      const client = createFapiClient(baseFapiClientOptions);
      client.onBeforeFetch(() => {});

      const secretState = 'state_secret_token_123';
      const secretTicket = 'ticket_secret_value_456';
      const secretCode = 'code_secret_value_789';
      const secretHandoff = 'oauth_handoff_secret_101';
      const secretHandoffCode = 'handoff_code_secret_202';

      (global.fetch as Mock).mockRejectedValueOnce(
        new Error(
          `Network error for https://clerk.example.com/v1/client/device_binding/discover?next=%2F with ${secretState} ${secretTicket} ${secretCode} ${secretHandoff} ${secretHandoffCode}`,
        ),
      );

      let caught: Error | undefined;
      try {
        await client.request(
          {
            path: '/client/device_binding/discover',
            method: 'POST',
            body: {
              __clerk_key_state: secretState,
              return_path: '/',
              requesting_origin: 'https://app.example.com',
              ticket: secretTicket,
              code: secretCode,
              oauth_handoff: secretHandoff,
              handoff_code: secretHandoffCode,
            } as any,
          },
          { fetchMaxTries: 1 },
        );
      } catch (err) {
        caught = err as Error;
      }

      expect(caught).toBeDefined();
      expect(caught!.message).toContain('https://clerk.example.com/v1/client/device_binding/discover');
      expect(caught!.message).toContain('next=%2F');
      expect(caught!.message).not.toContain('https:[REDACTED]');
      expect(caught!.message).not.toContain(secretState);
      expect(caught!.message).not.toContain(secretTicket);
      expect(caught!.message).not.toContain(secretCode);
      expect(caught!.message).not.toContain(secretHandoff);
      expect(caught!.message).not.toContain(secretHandoffCode);
    });

    it.each([
      ['with fetch hooks', true],
      ['without fetch hooks', false],
    ])('redacts form-encoded device-binding secrets containing ~ (%7E) %s', async (_label, registerHook) => {
      const client = createFapiClient(baseFapiClientOptions);
      if (registerHook) {
        client.onBeforeFetch(() => {});
      }

      (global.fetch as Mock).mockRejectedValueOnce(
        new Error(
          'Network error posting https://clerk.example.com/v1/client/device_binding/discover body ticket=ticket%7Eexample&return_path=%2F',
        ),
      );

      let caught: Error | undefined;
      try {
        await client.request(
          {
            path: '/client/device_binding/discover',
            method: 'POST',
            body: {
              ticket: 'ticket~example',
              return_path: '/',
            } as any,
          },
          { fetchMaxTries: 1 },
        );
      } catch (err) {
        caught = err as Error;
      }

      expect(caught).toBeDefined();
      expect(caught!.message).toContain('https://clerk.example.com/v1/client/device_binding/discover');
      expect(caught!.message).toContain('return_path=%2F');
      expect(caught!.message).not.toContain('ticket%7Eexample');
      expect(caught!.message).not.toContain('ticket~example');
      expect(caught!.message).toContain('ticket=[REDACTED]');
    });
  });
});
