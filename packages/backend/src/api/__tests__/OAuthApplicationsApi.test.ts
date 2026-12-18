import { ClerkError } from '@clerk/shared/error';
import { buildPublishableKey } from '@clerk/shared/keys';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { OAuthTokenExchangeError } from '../../errors';
import { server, validateHeaders } from '../../mock-server';
import type { ExchangeOAuthApplicationTokenParams } from '../endpoints';
import { createBackendApiClient } from '../factory';

describe('OAuthApplications', () => {
  const oauthApplicationId = 'oauthapp_xxxxx';

  describe('list', () => {
    it('forwards the name filter alongside pagination', async () => {
      const apiClient = createBackendApiClient({
        apiUrl: 'https://api.clerk.test',
        secretKey: 'sk_xxxxx',
      });

      server.use(
        http.get(
          'https://api.clerk.test/v1/oauth_applications',
          validateHeaders(({ request }) => {
            expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({
              name_query: 'run-example',
              limit: '100',
              offset: '100',
            });
            return HttpResponse.json({ data: [], total_count: 100 });
          }),
        ),
      );

      const response = await apiClient.oauthApplications.list({ nameQuery: 'run-example', limit: 100, offset: 100 });

      expect(response).toEqual({ data: [], totalCount: 100 });
    });
  });

  describe('revokeToken', () => {
    it('revokes an OAuth application token', async () => {
      const apiClient = createBackendApiClient({
        apiUrl: 'https://api.clerk.test',
        secretKey: 'sk_xxxxx',
      });

      server.use(
        http.post(
          `https://api.clerk.test/v1/oauth_applications/${oauthApplicationId}/revoke_token`,
          validateHeaders(async ({ request }) => {
            expect(request.headers.get('Authorization')).toBe('Bearer sk_xxxxx');
            const body = (await request.json()) as Record<string, unknown>;
            expect(body.token).toBe('oat_xxxxx');
            return new HttpResponse(null, { status: 204 });
          }),
        ),
      );

      const response = await apiClient.oauthApplications.revokeToken({
        oauthApplicationId,
        token: 'oat_xxxxx',
      });

      expect(response).toBeUndefined();
    });

    it('throws error when OAuth application ID is missing', async () => {
      const apiClient = createBackendApiClient({
        apiUrl: 'https://api.clerk.test',
        secretKey: 'sk_xxxxx',
      });

      await expect(
        apiClient.oauthApplications.revokeToken({
          oauthApplicationId: '',
          token: 'oat_xxxxx',
        }),
      ).rejects.toThrow('A valid resource ID is required.');
    });
  });

  describe('__experimental_exchangeToken', () => {
    const tokenFetchUrl = 'https://clerk.example.test/oauth/token';
    const clientId = 'client id:with+reserved';
    const clientSecret = 'secret value:+/=';

    const publishableKey = buildPublishableKey('clerk.example.test');

    const createClient = () => createBackendApiClient({ apiUrl: 'https://api.clerk.test' });

    const tokenResponse = () =>
      HttpResponse.json({
        access_token: 'exchanged_token',
        issued_token_type: 'urn:ietf:params:oauth:token-type:access_token',
        token_type: 'Bearer',
      });

    const exchange = (overrides: Partial<ExchangeOAuthApplicationTokenParams> = {}) =>
      createClient().oauthApplications.__experimental_exchangeToken({
        publishableKey,
        clientId,
        clientSecret,
        subjectToken: 'subject_token',
        resource: 'https://r.example.test',
        ...overrides,
      });

    const recordRequests = () => {
      const requested: string[] = [];
      server.use(
        http.all('*', ({ request }) => {
          requested.push(`${request.method} ${request.url}`);
          return tokenResponse();
        }),
      );
      return requested;
    };

    it('exchanges a subject token at the application token endpoint', async () => {
      let captured: { headers: Headers; body: URLSearchParams } | undefined;
      server.use(
        http.post(tokenFetchUrl, async ({ request }) => {
          captured = { headers: request.headers, body: new URLSearchParams(await request.text()) };
          return HttpResponse.json({
            access_token: 'exchanged_token',
            issued_token_type: 'urn:ietf:params:oauth:token-type:access_token',
            token_type: 'Bearer',
            expires_in: 3600,
            scope: 'invoices:read invoices:write',
          });
        }),
      );

      const result = await createClient().oauthApplications.__experimental_exchangeToken({
        publishableKey,
        clientId,
        clientSecret,
        subjectToken: 'subject_token',
        resource: 'https://r.example.test',
        scope: ['invoices:read', 'invoices:write'],
      });

      expect(result).toEqual({
        accessToken: 'exchanged_token',
        issuedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
        tokenType: 'Bearer',
        expiresIn: 3600,
        scope: ['invoices:read', 'invoices:write'],
        refreshToken: undefined,
      });

      expect(captured?.headers.get('Content-Type')).toBe('application/x-www-form-urlencoded');
      expect(captured?.headers.get('Accept')).toBe('application/json');

      const body = captured?.body;
      expect(body?.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:token-exchange');
      expect(body?.get('subject_token')).toBe('subject_token');
      expect(body?.get('subject_token_type')).toBe('urn:ietf:params:oauth:token-type:access_token');
      expect(body?.getAll('resource')).toEqual(['https://r.example.test']);
      expect(body?.get('scope')).toBe('invoices:read invoices:write');
      expect(body?.has('client_id')).toBe(false);
    });

    it('authenticates with form-urlencoded client credentials over HTTP Basic', async () => {
      let authorization: string | null = null;
      server.use(
        http.post(tokenFetchUrl, ({ request }) => {
          authorization = request.headers.get('Authorization');
          return tokenResponse();
        }),
      );

      await createClient().oauthApplications.__experimental_exchangeToken({
        publishableKey,
        clientId,
        clientSecret,
        subjectToken: 'subject_token',
        resource: 'https://r.example.test',
      });

      expect(authorization).toBe(`Basic ${btoa('client+id%3Awith%2Breserved:secret+value%3A%2B%2F%3D')}`);
    });

    it('omits optional parameters that are not provided', async () => {
      let body: URLSearchParams | undefined;
      server.use(
        http.post(tokenFetchUrl, async ({ request }) => {
          body = new URLSearchParams(await request.text());
          return HttpResponse.json({
            access_token: 'exchanged_token',
            issued_token_type: 'urn:ietf:params:oauth:token-type:access_token',
            token_type: 'N_A',
            refresh_token: 'refresh',
          });
        }),
      );

      const result = await createClient().oauthApplications.__experimental_exchangeToken({
        publishableKey,
        clientId,
        clientSecret,
        subjectToken: 'subject_token',
        resource: 'https://r.example.test',
      });

      expect([...(body?.keys() ?? [])]).toEqual(['grant_type', 'subject_token', 'subject_token_type', 'resource']);
      expect(result.scope).toBeUndefined();
      expect(result.refreshToken).toBe('refresh');
    });

    it('sends the organization ID when provided', async () => {
      let body: URLSearchParams | undefined;
      server.use(
        http.post(tokenFetchUrl, async ({ request }) => {
          body = new URLSearchParams(await request.text());
          return tokenResponse();
        }),
      );

      await exchange({ organizationId: 'org_123' });

      expect(body?.getAll('organization_id')).toEqual(['org_123']);
    });

    it('omits an empty organization ID', async () => {
      let body: URLSearchParams | undefined;
      server.use(
        http.post(tokenFetchUrl, async ({ request }) => {
          body = new URLSearchParams(await request.text());
          return tokenResponse();
        }),
      );

      await exchange({ organizationId: '' });

      expect(body?.has('organization_id')).toBe(false);
    });

    it('ignores empty entries in a returned scope', async () => {
      server.use(
        http.post(tokenFetchUrl, () =>
          HttpResponse.json({
            access_token: 'exchanged_token',
            issued_token_type: 'urn:ietf:params:oauth:token-type:access_token',
            token_type: 'Bearer',
            scope: ' invoices:read  invoices:write ',
          }),
        ),
      );

      const result = await createClient().oauthApplications.__experimental_exchangeToken({
        publishableKey,
        clientId,
        clientSecret,
        subjectToken: 'subject_token',
        resource: 'https://r.example.test',
      });

      expect(result.scope).toEqual(['invoices:read', 'invoices:write']);
    });

    it.each([
      ['unsupported_grant_type', 'The authorization grant type is not supported.'],
      ['invalid_grant', undefined],
      ['invalid_target', 'Unknown audience.'],
    ])('throws OAuthTokenExchangeError for a %s error response', async (error, errorDescription) => {
      server.use(
        http.post(tokenFetchUrl, () =>
          HttpResponse.json(
            { error, ...(errorDescription && { error_description: errorDescription }) },
            { status: 400 },
          ),
        ),
      );

      const promise = createClient().oauthApplications.__experimental_exchangeToken({
        publishableKey,
        clientId,
        clientSecret,
        subjectToken: 'subject_token',
        resource: 'https://r.example.test',
      });

      await expect(promise).rejects.toBeInstanceOf(OAuthTokenExchangeError);
      await expect(promise).rejects.toBeInstanceOf(ClerkError);
      await expect(promise).rejects.toMatchObject({
        code: error,
        error,
        errorDescription,
        status: 400,
        clerkError: true,
        name: 'OAuthTokenExchangeError',
        message: errorDescription ? `${error}: ${errorDescription}` : error,
      });
    });

    it('throws an invalid_response error when the error body is not JSON', async () => {
      server.use(http.post(tokenFetchUrl, () => new HttpResponse('Bad Gateway', { status: 502 })));

      await expect(
        createClient().oauthApplications.__experimental_exchangeToken({
          publishableKey,
          clientId,
          clientSecret,
          subjectToken: 'subject_token',
          resource: 'https://r.example.test',
        }),
      ).rejects.toMatchObject({ error: 'invalid_response', errorDescription: undefined, status: 502 });
    });

    it('throws an invalid_response error when a successful response is malformed', async () => {
      server.use(http.post(tokenFetchUrl, () => HttpResponse.json({ token_type: 'Bearer' })));

      await expect(
        createClient().oauthApplications.__experimental_exchangeToken({
          publishableKey,
          clientId,
          clientSecret,
          subjectToken: 'subject_token',
          resource: 'https://r.example.test',
        }),
      ).rejects.toMatchObject({ error: 'invalid_response', status: 200 });
    });

    it.each([201, 202, 204])('throws an invalid_response error for a %i response', async status => {
      server.use(
        http.post(tokenFetchUrl, () =>
          status === 204
            ? new HttpResponse(null, { status })
            : HttpResponse.json(
                {
                  access_token: 'exchanged_token',
                  issued_token_type: 'urn:ietf:params:oauth:token-type:access_token',
                  token_type: 'Bearer',
                },
                { status },
              ),
        ),
      );

      const promise = exchange();

      await expect(promise).rejects.toBeInstanceOf(OAuthTokenExchangeError);
      await expect(promise).rejects.toMatchObject({ error: 'invalid_response', status });
    });

    it.each([
      ['an empty access_token', { access_token: '' }],
      ['a numeric scope', { scope: 42 }],
      ['a null scope', { scope: null }],
      ['a string expires_in', { expires_in: '3600' }],
      ['a negative expires_in', { expires_in: -1 }],
      ['a fractional expires_in', { expires_in: 1.5 }],
      ['a null expires_in', { expires_in: null }],
      ['a numeric refresh_token', { refresh_token: 7 }],
      ['a null refresh_token', { refresh_token: null }],
    ])('throws an invalid_response error for a successful response with %s', async (_, member) => {
      server.use(
        http.post(tokenFetchUrl, () =>
          HttpResponse.json({
            access_token: 'exchanged_token',
            issued_token_type: 'urn:ietf:params:oauth:token-type:access_token',
            token_type: 'Bearer',
            ...member,
          }),
        ),
      );

      const promise = exchange();

      await expect(promise).rejects.toBeInstanceOf(OAuthTokenExchangeError);
      await expect(promise).rejects.toMatchObject({ error: 'invalid_response', status: 200 });
    });

    it('ignores unrecognized members in a successful response', async () => {
      server.use(
        http.post(tokenFetchUrl, () =>
          HttpResponse.json({
            access_token: 'exchanged_token',
            issued_token_type: 'urn:ietf:params:oauth:token-type:access_token',
            token_type: 'Bearer',
            expires_in: 0,
            refresh_token: 'refresh',
            custom_member: { nested: true },
          }),
        ),
      );

      const result = await exchange();

      expect(result).toEqual({
        accessToken: 'exchanged_token',
        issuedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
        tokenType: 'Bearer',
        expiresIn: 0,
        scope: undefined,
        refreshToken: 'refresh',
      });
    });

    it('sends the exchange to the proxy URL when one is configured', async () => {
      let requested = false;
      server.use(
        http.post('https://example.test/__clerk/oauth/token', () => {
          requested = true;
          return tokenResponse();
        }),
      );

      await createClient().oauthApplications.__experimental_exchangeToken({
        publishableKey,
        proxyUrl: 'https://example.test/__clerk/',
        clientId,
        clientSecret,
        subjectToken: 'subject_token',
        resource: 'https://r.example.test',
      });

      expect(requested).toBe(true);
    });

    it.each([301, 302, 303, 307, 308])('does not follow a %i redirect to an HTTP endpoint', async status => {
      const redirectedUrl = 'http://proxy.example.test/oauth/token';
      const requested: string[] = [];
      let redirect: RequestRedirect | undefined;
      server.use(
        http.post(tokenFetchUrl, ({ request }) => {
          requested.push(request.url);
          redirect = request.redirect;
          return HttpResponse.redirect(redirectedUrl, status);
        }),
        http.all(redirectedUrl, ({ request }) => {
          requested.push(request.url);
          return tokenResponse();
        }),
      );

      await expect(exchange()).rejects.toMatchObject({ error: 'invalid_response', status });
      expect(redirect).toBe('manual');
      expect(requested).toEqual([tokenFetchUrl]);
    });

    it('throws an invalid_response error for a redirect with an OAuth error body', async () => {
      server.use(
        http.post(tokenFetchUrl, () =>
          HttpResponse.json({ error: 'invalid_request' }, { status: 307, headers: { Location: tokenFetchUrl } }),
        ),
      );

      await expect(exchange()).rejects.toMatchObject({ error: 'invalid_response', status: 307 });
    });

    it('does not follow redirects from an HTTPS proxy, even to another HTTPS endpoint', async () => {
      const proxyUrl = 'https://proxy.example.test/__clerk';
      const proxyTokenEndpoint = `${proxyUrl}/oauth/token`;
      const requested: string[] = [];
      let redirect: RequestRedirect | undefined;
      server.use(
        http.post(proxyTokenEndpoint, ({ request }) => {
          requested.push(request.url);
          redirect = request.redirect;
          return HttpResponse.redirect(tokenFetchUrl, 307);
        }),
        http.post(tokenFetchUrl, ({ request }) => {
          requested.push(request.url);
          return tokenResponse();
        }),
      );

      await expect(exchange({ proxyUrl })).rejects.toMatchObject({ error: 'invalid_response', status: 307 });
      expect(redirect).toBe('manual');
      expect(requested).toEqual([proxyTokenEndpoint]);
    });

    it.each([
      ['the publishable key is missing', { publishableKey: '' }, 'Publishable key is missing.'],
      ['the publishable key is invalid', { publishableKey: 'pk_invalid' }, 'Publishable key not valid'],
      [
        'the proxy URL is relative',
        { publishableKey, proxyUrl: '/__clerk' },
        '`proxyUrl` must be an absolute HTTPS URL',
      ],
      [
        'the proxy URL has no host',
        { publishableKey, proxyUrl: 'https://' },
        '`proxyUrl` must be an absolute HTTPS URL',
      ],
      [
        'the proxy URL uses a non-HTTP scheme',
        { publishableKey, proxyUrl: 'ftp://proxy.example.test' },
        '`proxyUrl` must be an absolute HTTPS URL',
      ],
      [
        'the proxy URL uses plain HTTP',
        { publishableKey, proxyUrl: 'http://proxy.example.test' },
        '`proxyUrl` must be an absolute HTTPS URL',
      ],
      [
        'the proxy URL uses plain HTTP on localhost',
        { publishableKey, proxyUrl: 'http://localhost:8080/__clerk' },
        '`proxyUrl` must be an absolute HTTPS URL',
      ],
      [
        'the proxy URL uses plain HTTP on IPv4 loopback',
        { publishableKey, proxyUrl: 'http://127.0.0.1:8080/__clerk' },
        '`proxyUrl` must be an absolute HTTPS URL',
      ],
      [
        'the proxy URL uses plain HTTP on IPv6 loopback',
        { publishableKey, proxyUrl: 'http://[::1]:8080/__clerk' },
        '`proxyUrl` must be an absolute HTTPS URL',
      ],
      [
        'the proxy URL has a query',
        { publishableKey, proxyUrl: 'https://proxy.example.test/__clerk?tenant=a' },
        '`proxyUrl` must not contain a query or fragment',
      ],
      [
        'the proxy URL has a fragment',
        { publishableKey, proxyUrl: 'https://proxy.example.test/__clerk#a' },
        '`proxyUrl` must not contain a query or fragment',
      ],
    ])('throws before making any request when %s', async (_, endpointParams, message) => {
      let requested = false;
      server.use(
        http.all('*', () => {
          requested = true;
          return tokenResponse();
        }),
      );

      await expect(
        createClient().oauthApplications.__experimental_exchangeToken({
          ...endpointParams,
          clientId,
          clientSecret,
          subjectToken: 'subject_token',
          resource: 'https://r.example.test',
        }),
      ).rejects.toThrow(message);
      expect(requested).toBe(false);
    });

    it.each([
      ['has a fragment', 'https://r.example.test/api#section'],
      ['has a bare trailing fragment delimiter', 'https://r.example.test/api#'],
      ['is relative', '/api'],
      ['is unparsable', 'https://'],
      ['is empty', ''],
      ['uses plain http for a non-loopback host', 'http://r.example.test/api'],
      ['uses plain http for a loopback-looking host name', 'http://localhost.example.test'],
      ['uses a non-http scheme', 'urn:example:resource'],
      ['uses a websocket scheme', 'wss://r.example.test/api'],
      ['has surrounding spaces', ' https://a.example '],
      ['has a tab', 'https://a.ex\tample/'],
      ['uses backslashes', 'https:\\\\a.example\\p'],
      ['has a space', 'https://a.example/a b'],
      ['has a non-ASCII character', 'https://a.example/é'],
      ['has a newline', 'https://a.example/a\nb'],
      ['has an invalid percent-encoding', 'https://a.example/%zz'],
      ['has an opening bracket in its path', 'https://a.example/['],
      ['has a closing bracket in its path', 'https://a.example/]'],
      ['has a bracket in its query', 'https://a.example/?value=['],
      ['has a bracket in its userinfo', 'https://user[name@a.example/'],
      ['has multiple userinfo delimiters', 'https://user@@a.example/'],
      ['has a trailing newline', 'https://a.example/\n'],
      ['has a leading control character', '\u0000https://a.example'],
      ['has no authority', 'https:a.example'],
      ['has an empty host', 'https:///a.example/api'],
      ['hides a host behind a backslash', 'http://localhost\\@evil.example/'],
      ['uses plain http for a decimal loopback address', 'http://2130706433/'],
      ['uses plain http for a shorthand hex loopback address', 'http://0x7f.1/'],
      ['uses plain http for a percent-encoded localhost', 'http://%6c%6fcalhost/'],
    ])('rejects a resource that %s before making any request', async (_, resource) => {
      const requested = recordRequests();

      const promise = exchange({ resource });

      await expect(promise).rejects.toBeInstanceOf(OAuthTokenExchangeError);
      await expect(promise).rejects.toMatchObject({
        code: 'invalid_request',
        error: 'invalid_request',
        errorDescription: expect.stringContaining('resource'),
        status: undefined,
      });
      expect(requested).toEqual([]);
    });

    it.each([
      ['an https resource with a query', 'https://r.example.test/api?tenant=a&b=1'],
      ['an https resource as written, without normalization', 'HTTPS://R.Example.test'],
      ['an http resource on localhost', 'http://localhost:3000'],
      ['an http resource on 127.0.0.1', 'http://127.0.0.1:8080/api'],
      ['an http resource on [::1]', 'http://[::1]:8080'],
      ['an http resource on an uppercase localhost', 'HTTP://LOCALHOST:3000/api'],
      ['an http resource on localhost with userinfo', 'http://user:pass@localhost/api?next=/a'],
      ['an https resource on an IPv6 host', 'https://[2001:db8::1]:443/api?tenant=a'],
      ['an https resource with encoded brackets', 'https://a.example/%5B%5D?value=%5b%5d'],
      ['an https resource with path and query delimiters', 'https://a.example/a:b@c?value=/a?b'],
      ['an https resource with userinfo', 'https://user:pass@a.example/api'],
    ])('sends %s', async (_, resource) => {
      let sent: string[] | undefined;
      server.use(
        http.post(tokenFetchUrl, async ({ request }) => {
          sent = new URLSearchParams(await request.text()).getAll('resource');
          return tokenResponse();
        }),
      );

      await exchange({ resource });

      expect(sent).toEqual([resource]);
    });

    it.each([
      ['an empty element', ['read', '']],
      ['an element with a space', ['a b']],
      ['an element with a double quote', ['a"b']],
      ['an element with a backslash', ['a\\b']],
      ['an element with a non-ASCII character', ['café']],
      ['an element with a control character', ['a\tb']],
      ['an element with DEL', ['a\u007fb']],
      ['a trailing hole', Object.assign(new Array<string>(2), { 0: 'read' })],
      ['a leading hole', Object.assign(new Array<string>(2), { 1: 'read' })],
      ['an interior hole', Object.assign(new Array<string>(3), { 0: 'read', 2: 'write' })],
      ['only holes', new Array<string>(2)],
      ['an undefined element', ['read', undefined] as unknown as string[]],
      ['a non-string element', ['read', 42] as unknown as string[]],
      ['a Set instead of an array', new Set(['read']) as unknown as string[]],
      ['a string instead of an array', 'read' as unknown as string[]],
    ])('rejects a scope with %s before making any request', async (_, scope) => {
      const requested = recordRequests();

      const promise = exchange({ scope });

      await expect(promise).rejects.toBeInstanceOf(OAuthTokenExchangeError);
      await expect(promise).rejects.toMatchObject({
        code: 'invalid_request',
        error: 'invalid_request',
        errorDescription: expect.stringContaining('scope'),
        status: undefined,
      });
      expect(requested).toEqual([]);
    });

    it.each([
      ['no scope parameter for an empty scope list', [], null],
      ['scope tokens at the edges of the allowed character ranges', ['!', '#', '[', ']', '~'], '! # [ ] ~'],
      ['scope tokens that resemble non-string values', ['undefined', 'null', '42'], 'undefined null 42'],
    ])('sends %s', async (_, scope, expected) => {
      let body: URLSearchParams | undefined;
      server.use(
        http.post(tokenFetchUrl, async ({ request }) => {
          body = new URLSearchParams(await request.text());
          return tokenResponse();
        }),
      );

      await exchange({ scope });

      expect(body?.get('scope')).toBe(expected);
    });

    it('throws when the client ID is missing', async () => {
      await expect(
        createClient().oauthApplications.__experimental_exchangeToken({
          publishableKey,
          clientId: '',
          clientSecret,
          subjectToken: 'subject_token',
          resource: 'https://r.example.test',
        }),
      ).rejects.toThrow('A valid client ID is required.');
    });
  });
});
