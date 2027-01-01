import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import jwksJson from '../../fixtures/jwks.json';
import userJson from '../../fixtures/user.json';
import { server, validateHeaders } from '../../mock-server';
import { createBackendApiClient } from '../factory';

describe('api.client', () => {
  const apiClient = createBackendApiClient({
    apiUrl: 'https://api.clerk.test',
    secretKey: 'deadbeef',
  });

  it('executes a successful backend API request for a single resource and parses the response', async () => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users/user_deadbeef`,
        validateHeaders(() => {
          return HttpResponse.json(userJson);
        }),
      ),
    );

    const response = await apiClient.users.getUser('user_deadbeef');

    expect(response.firstName).toBe('John');
    expect(response.lastName).toBe('Doe');
    expect(response.emailAddresses[0].emailAddress).toBe('john.doe@clerk.test');
    expect(response.phoneNumbers[0].phoneNumber).toBe('+311-555-2368');
    expect(response.externalAccounts[0].emailAddress).toBe('john.doe@clerk.test');
    // Google/Facebook: `id` is the `idn_` identification id and `externalAccountId` carries the `eac_` id.
    expect(response.externalAccounts[0].id).toBe('idn_2abcGoogleIdentification00000');
    expect(response.externalAccounts[0].externalAccountId).toBe('eac_2abcGoogleExternalAccount0000');
    // Other providers: `id` is already the `eac_` id and `externalAccountId` is absent.
    expect(response.externalAccounts[1].id).toBe('eac_2defGithubExternalAccount0000');
    expect(response.externalAccounts[1].externalAccountId).toBeUndefined();
    expect(response.enterpriseAccounts[0].emailAddress).toBe('john.doe@clerk.test');
    expect(response.enterpriseAccounts[0].provider).toBe('saml_okta');
    expect(response.enterpriseAccounts[0].enterpriseConnection?.name).toBe('Okta SSO');
    expect(response.publicMetadata.zodiac_sign).toBe('leo');
  });

  it('parses the deprovisioned flag on a user, defaulting to false when absent', async () => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users/user_deprovisioned`,
        validateHeaders(() => {
          return HttpResponse.json({ ...userJson, deprovisioned: true });
        }),
      ),
      http.get(
        `https://api.clerk.test/v1/users/user_deadbeef`,
        validateHeaders(() => {
          return HttpResponse.json(userJson);
        }),
      ),
    );

    const deprovisionedUser = await apiClient.users.getUser('user_deprovisioned');
    const user = await apiClient.users.getUser('user_deadbeef');

    expect(deprovisionedUser.deprovisioned).toBe(true);
    expect(deprovisionedUser.banned).toBe(false);
    expect(user.deprovisioned).toBe(false);
  });

  it('executes 2 backend API request for users.getUserList()', async () => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users`,
        validateHeaders(() => {
          return HttpResponse.json([userJson]);
        }),
      ),
      http.get(
        `https://api.clerk.test/v1/users/count`,
        validateHeaders(() => {
          return HttpResponse.json({ object: 'total_count', total_count: 7 });
        }),
      ),
    );
    const { data, totalCount } = await apiClient.users.getUserList({
      offset: 2,
      limit: 1,
      userId: ['user_cafebabe'],
    });

    expect(data[0].firstName).toBe('John');
    expect(data[0].id).toBe('user_cafebabe');
    expect(data.length).toBe(1);
    expect(totalCount).toBe(7);
  });

  // The list endpoint answers with `usersToReturn` users and the count endpoint
  // answers 99, so a totalCount of 99 means the count was used and any other
  // value means the page gave the total.
  it.each([
    { name: 'a page shorter than its limit', params: { limit: 5 }, usersToReturn: 2, totalCount: 2 },
    { name: 'a short page at an offset', params: { limit: 5, offset: 10 }, usersToReturn: 2, totalCount: 12 },
    { name: 'no users at offset 0, without a limit', params: {}, usersToReturn: 0, totalCount: 0 },
    { name: 'no users at offset 0, with a limit', params: { limit: 5 }, usersToReturn: 0, totalCount: 0 },
    { name: 'a full page', params: { limit: 2 }, usersToReturn: 2, totalCount: 99 },
    { name: 'no users past offset 0', params: { limit: 5, offset: 10 }, usersToReturn: 0, totalCount: 99 },
    { name: 'users without a limit', params: {}, usersToReturn: 2, totalCount: 99 },
    { name: 'a limit the API replaces with its default', params: { limit: 501 }, usersToReturn: 2, totalCount: 99 },
    {
      name: 'a page after a cursor',
      params: { limit: 5, startingAfter: 'user_previous' },
      usersToReturn: 2,
      totalCount: 99,
    },
  ])('users.getUserList() returns totalCount $totalCount for $name', async ({ params, usersToReturn, totalCount }) => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users`,
        validateHeaders(() => {
          return HttpResponse.json(Array.from({ length: usersToReturn }, () => userJson));
        }),
      ),
      http.get(
        `https://api.clerk.test/v1/users/count`,
        validateHeaders(() => {
          return HttpResponse.json({ object: 'total_count', total_count: 99 });
        }),
      ),
    );

    const response = await apiClient.users.getUserList({ ...params, query: 'john' });

    expect(response.data.length).toBe(usersToReturn);
    expect(response.totalCount).toBe(totalCount);
  });

  it('users.getUserList() does not wait for the count when the page gives the total', async () => {
    let releaseCount = () => {};
    const countHeld = new Promise<void>(resolve => {
      releaseCount = resolve;
    });
    server.use(
      http.get(
        `https://api.clerk.test/v1/users`,
        validateHeaders(() => {
          return HttpResponse.json([userJson]);
        }),
      ),
      http.get(`https://api.clerk.test/v1/users/count`, async () => {
        await countHeld;
        return HttpResponse.json({ object: 'total_count', total_count: 99 });
      }),
    );

    const response = await apiClient.users.getUserList({ query: 'john', limit: 5 });
    releaseCount();

    expect(response.totalCount).toBe(1);
  });

  it('users.getUserList() succeeds when the count fails and the page gives the total', async () => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users`,
        validateHeaders(() => {
          return HttpResponse.json([userJson]);
        }),
      ),
      http.get(`https://api.clerk.test/v1/users/count`, () => {
        return HttpResponse.json({ errors: [{ code: 'internal_clerk_error', message: 'boom' }] }, { status: 500 });
      }),
    );

    const response = await apiClient.users.getUserList({ query: 'john', limit: 5 });

    expect(response.data.length).toBe(1);
    expect(response.totalCount).toBe(1);
  });

  it('users.getUserList() fails when the count fails and the page is full', async () => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users`,
        validateHeaders(() => {
          return HttpResponse.json([userJson]);
        }),
      ),
      http.get(`https://api.clerk.test/v1/users/count`, () => {
        return HttpResponse.json({ errors: [{ code: 'internal_clerk_error', message: 'boom' }] }, { status: 500 });
      }),
    );

    await expect(apiClient.users.getUserList({ query: 'john', limit: 1 })).rejects.toMatchObject({ status: 500 });
  });

  it('executes 1 backend API request for users.getUserListWithoutCount()', async () => {
    let countRequests = 0;
    server.use(
      http.get(
        `https://api.clerk.test/v1/users`,
        validateHeaders(({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.get('query')).toBe('john');
          expect(url.searchParams.get('limit')).toBe('1');
          expect(url.searchParams.get('offset')).toBe('2');
          return HttpResponse.json([userJson]);
        }),
      ),
      http.get(`https://api.clerk.test/v1/users/count`, () => {
        countRequests++;
        return HttpResponse.json({ object: 'total_count', total_count: 2 });
      }),
    );

    // The page is full, so getUserList() would have to wait for the count here.
    const response = await apiClient.users.getUserListWithoutCount({
      query: 'john',
      offset: 2,
      limit: 1,
    });

    expect(response).toEqual({ data: [expect.objectContaining({ id: 'user_cafebabe', firstName: 'John' })] });
    expect(countRequests).toBe(0);
  });

  it('sends startingAfter only to the users list request', async () => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users`,
        validateHeaders(({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.get('starting_after')).toBe('user_previous');
          expect(url.searchParams.has('startingAfter')).toBe(false);
          return HttpResponse.json([userJson]);
        }),
      ),
      http.get(
        `https://api.clerk.test/v1/users/count`,
        validateHeaders(({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.has('starting_after')).toBe(false);
          expect(url.searchParams.has('startingAfter')).toBe(false);
          return HttpResponse.json({ object: 'total_count', total_count: 2 });
        }),
      ),
    );

    const { data, totalCount } = await apiClient.users.getUserList({
      startingAfter: 'user_previous',
      orderBy: '-created_at',
    });

    expect(data[0].id).toBe('user_cafebabe');
    expect(totalCount).toBe(2);
  });

  it('executes 1 backend API request for users.searchUsers()', async () => {
    const countHandler = vi.fn(() => HttpResponse.json({ object: 'total_count', total_count: 2 }));
    server.use(
      http.get(
        `https://api.clerk.test/v1/users`,
        validateHeaders(({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.get('pagination')).toBe('cursor');
          expect(url.searchParams.get('starting_after')).toBe('cursor_previous');
          expect(url.searchParams.get('remaining_count')).toBe('1000');
          expect(url.searchParams.get('order_by')).toBe('first_name');
          expect(url.searchParams.getAll('metadata').map(filter => JSON.parse(filter))).toEqual([
            { scope: 'public', key: 'plan', match: 'equals', value: 'pro' },
            { scope: 'private', key: 'trial', match: 'exists', negate: true },
          ]);
          return HttpResponse.json({
            data: [userJson],
            cursor: {
              starting_after: 'cursor_next',
              ending_before: 'cursor_before',
              has_next_page: true,
              remaining_count_at_least: 1000,
            },
          });
        }),
      ),
      http.get(`https://api.clerk.test/v1/users/count`, validateHeaders(countHandler)),
    );

    const { data, cursor } = await apiClient.users.searchUsers({
      startingAfter: 'cursor_previous',
      remainingCount: 1000,
      orderBy: 'first_name',
      metadata: [
        { scope: 'public', key: 'plan', match: 'equals', value: 'pro' },
        { scope: 'private', key: 'trial', match: 'exists', negate: true },
      ],
    });

    expect(data.length).toBe(1);
    expect(data[0].id).toBe('user_cafebabe');
    expect(data[0].firstName).toBe('John');
    expect(cursor).toEqual({
      startingAfter: 'cursor_next',
      endingBefore: 'cursor_before',
      hasNextPage: true,
      remainingCountAtLeast: 1000,
    });
    expect(countHandler).not.toHaveBeenCalled();
  });

  it('sends endingBefore as ending_before for users.searchUsers()', async () => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users`,
        validateHeaders(({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.get('pagination')).toBe('cursor');
          expect(url.searchParams.get('ending_before')).toBe('cursor_before');
          expect(url.searchParams.has('starting_after')).toBe(false);
          return HttpResponse.json({
            data: [userJson],
            cursor: { starting_after: 'cursor_next', ending_before: null, has_next_page: true },
          });
        }),
      ),
    );

    const { cursor } = await apiClient.users.searchUsers({ endingBefore: 'cursor_before' });

    expect(cursor.endingBefore).toBeNull();
    expect(cursor.hasNextPage).toBe(true);
  });

  it('returns the exact remaining count and a null cursor on the last page of users.searchUsers()', async () => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users`,
        validateHeaders(({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.get('pagination')).toBe('cursor');
          expect(url.searchParams.get('remaining_count')).toBe('exact');
          return HttpResponse.json({
            data: [userJson],
            cursor: { starting_after: null, ending_before: null, has_next_page: false, remaining_count_exact: 1 },
          });
        }),
      ),
    );

    const { data, cursor } = await apiClient.users.searchUsers({ remainingCount: 'exact' });

    expect(data.length).toBe(1);
    expect(cursor).toEqual({ startingAfter: null, endingBefore: null, hasNextPage: false, remainingCountExact: 1 });
  });

  it('sends the filters only users.searchUsers() takes as snake_case query params', async () => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users`,
        validateHeaders(({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.get('pagination')).toBe('cursor');
          expect(url.searchParams.get('provider')).toBe('oauth_google');
          expect(url.searchParams.getAll('provider_user_id')).toEqual(['123', '456']);
          expect(url.searchParams.get('email_address_query')).toBe('ello');
          expect(url.searchParams.get('phone_number_query')).toBe('555');
          expect(url.searchParams.get('username_query')).toBe('cool');
          expect(url.searchParams.get('name_query')).toBe('john');
          expect(url.searchParams.get('banned')).toBe('false');
          expect(url.searchParams.get('deprovisioned')).toBe('true');
          return HttpResponse.json({
            data: [userJson],
            cursor: { starting_after: null, ending_before: null, has_next_page: false },
          });
        }),
      ),
    );

    const { data } = await apiClient.users.searchUsers({
      provider: 'oauth_google',
      providerUserId: ['123', '456'],
      emailAddressQuery: 'ello',
      phoneNumberQuery: '555',
      usernameQuery: 'cool',
      nameQuery: 'john',
      banned: false,
      deprovisioned: true,
    });

    expect(data.length).toBe(1);
  });

  it('sends pagination=cursor for users.searchUsers() called without params', async () => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users`,
        validateHeaders(({ request }) => {
          expect([...new URL(request.url).searchParams.entries()]).toEqual([['pagination', 'cursor']]);
          return HttpResponse.json({
            data: [],
            cursor: { starting_after: null, ending_before: null, has_next_page: false },
          });
        }),
      ),
    );

    const { data, cursor } = await apiClient.users.searchUsers();

    expect(data).toEqual([]);
    expect(cursor.hasNextPage).toBe(false);
  });

  it('executes users.getUserList() with last_sign_in_at filters', async () => {
    const afterTimestamp = 1640000000;
    const beforeTimestamp = 1700000000;

    server.use(
      http.get(
        `https://api.clerk.test/v1/users`,
        validateHeaders(({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.get('last_sign_in_at_after')).toBe(afterTimestamp.toString());
          expect(url.searchParams.get('last_sign_in_at_before')).toBe(beforeTimestamp.toString());
          return HttpResponse.json([userJson]);
        }),
      ),
      http.get(
        `https://api.clerk.test/v1/users/count`,
        validateHeaders(({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.get('last_sign_in_at_after')).toBe(afterTimestamp.toString());
          expect(url.searchParams.get('last_sign_in_at_before')).toBe(beforeTimestamp.toString());
          return HttpResponse.json({ object: 'total_count', total_count: 1 });
        }),
      ),
    );

    const { data, totalCount } = await apiClient.users.getUserList({
      lastSignInAtAfter: afterTimestamp,
      lastSignInAtBefore: beforeTimestamp,
    });

    expect(data.length).toBe(1);
    expect(totalCount).toBe(1);
  });

  it('executes a successful backend API request for a paginated response', async () => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users/user_123/organization_memberships`,
        validateHeaders(() => {
          return HttpResponse.json({
            data: [{ id: '1' }],
            total_count: 3,
          });
        }),
      ),
    );

    const { data: response, totalCount } = await apiClient.users.getOrganizationMembershipList({
      offset: 2,
      limit: 5,
      userId: 'user_123',
    });

    expect(response[0].id).toBe('1');
    expect(totalCount).toBe(3);
    expect(response.length).toBe(1);
  });

  it('executes a successful backend API request to create a new resource', async () => {
    server.use(
      http.post(
        `https://api.clerk.test/v1/users`,
        validateHeaders(() => {
          return HttpResponse.json(userJson);
        }),
      ),
    );

    const response = await apiClient.users.createUser({
      firstName: 'John',
      lastName: 'Doe',
      publicMetadata: {
        star_sign: 'Leon',
      },
    });

    expect(response.firstName).toBe('John');
    expect(response.lastName).toBe('Doe');
    expect(response.publicMetadata.zodiac_sign).toBe('leo');
  });

  it('executes a failed backend API request and parses the error response', async () => {
    const mockErrorPayload = {
      code: 'whatever_error',
      message: 'whatever error',
      long_message: 'some long message',
      meta: { param_name: 'some param' },
    };
    const traceId = 'trace_id_123';

    server.use(
      http.get(
        `https://api.clerk.test/v1/users/user_deadbeef`,
        validateHeaders(() => {
          return HttpResponse.json(
            { errors: [mockErrorPayload], clerk_trace_id: traceId },
            { status: 422, headers: { 'cf-ray': traceId } },
          );
        }),
      ),
    );

    const errResponse = await apiClient.users.getUser('user_deadbeef').catch(err => err);

    expect(errResponse.clerkTraceId).toBe(traceId);
    expect(errResponse.status).toBe(422);
    expect(errResponse.errors[0].code).toBe('whatever_error');
    expect(errResponse.errors[0].message).toBe('whatever error');
    expect(errResponse.errors[0].longMessage).toBe('some long message');
    expect(errResponse.errors[0].meta.paramName).toBe('some param');
  });

  it('executes a failed backend API request and include cf ray id when trace not present', async () => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users/user_deadbeef`,
        validateHeaders(() => {
          return HttpResponse.json({ errors: [] }, { status: 500, headers: { 'cf-ray': 'mock_cf_ray' } });
        }),
      ),
    );

    const errResponse = await apiClient.users.getUser('user_deadbeef').catch(err => err);

    expect(errResponse.status).toBe(500);
    expect(errResponse.clerkTraceId).toBe('mock_cf_ray');
  });

  it('executes a failed backend API request and includes Retry-After header', async () => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users/user_deadbeef`,
        validateHeaders(() => {
          return HttpResponse.json({ errors: [] }, { status: 429, headers: { 'retry-after': '123' } });
        }),
      ),
    );

    const errResponse = await apiClient.users.getUser('user_deadbeef').catch(err => err);

    expect(errResponse.status).toBe(429);
    expect(errResponse.retryAfter).toBe(123);
  });

  it('executes a failed backend API request and ignores invalid Retry-After header', async () => {
    server.use(
      http.get(
        `https://api.clerk.test/v1/users/user_deadbeef`,
        validateHeaders(() => {
          return HttpResponse.json({ errors: [] }, { status: 429, headers: { 'retry-after': 'abc' } });
        }),
      ),
    );

    const errResponse = await apiClient.users.getUser('user_deadbeef').catch(err => err);

    expect(errResponse.status).toBe(429);
    expect(errResponse.retryAfter).toBe(undefined);
  });

  it('executes a successful backend API request to delete a domain', async () => {
    const DOMAIN_ID = 'dmn_123';
    server.use(
      http.delete(
        `https://api.clerk.test/v1/domains/${DOMAIN_ID}`,
        validateHeaders(() => {
          return HttpResponse.json({
            object: 'domain',
            id: DOMAIN_ID,
            deleted: true,
          });
        }),
      ),
    );

    const result = await apiClient.domains.deleteDomain(DOMAIN_ID);
    expect(result).toMatchObject({ object: 'domain', id: DOMAIN_ID, deleted: true });
  });

  it('successfully retrieves user access tokens from backend API for a specific provider (with prefix)', async () => {
    server.use(
      http.get(
        'https://api.clerk.test/v1/users/user_deadbeef/oauth_access_tokens/oauth_google',
        validateHeaders(({ request }): any => {
          const paginated = new URL(request.url).searchParams.get('paginated');

          if (!paginated) {
            return new HttpResponse(null, { status: 404 });
          }

          return HttpResponse.json({
            data: [
              {
                external_account_id: 'eac_2dYS7stz9bgxQsSRvNqEAHhuxvW',
                object: 'oauth_access_token',
                token: '<token>',
                provider: 'oauth_google',
                public_metadata: {},
                label: null,
                scopes: ['email', 'profile'],
              },
            ],
            total_count: 1,
          });
        }),
      ),
    );

    const { data } = await apiClient.users.getUserOauthAccessToken('user_deadbeef', 'oauth_google');

    expect(data[0].externalAccountId).toBe('eac_2dYS7stz9bgxQsSRvNqEAHhuxvW');
    expect(data[0].provider).toBe('oauth_google');
    expect(data[0].token).toBe('<token>');
    expect(data[0].scopes).toEqual(['email', 'profile']);
  });

  it('successfully retrieves user access tokens from backend API for a specific provider', async () => {
    server.use(
      http.get(
        'https://api.clerk.test/v1/users/user_deadbeef/oauth_access_tokens/oauth_google',
        validateHeaders(({ request }): any => {
          const paginated = new URL(request.url).searchParams.get('paginated');

          if (!paginated) {
            return new HttpResponse(null, { status: 404 });
          }

          return HttpResponse.json({
            data: [
              {
                external_account_id: 'eac_2dYS7stz9bgxQsSRvNqEAHhuxvW',
                object: 'oauth_access_token',
                token: '<token>',
                provider: 'oauth_google',
                public_metadata: {},
                label: null,
                scopes: ['email', 'profile'],
              },
            ],
            total_count: 1,
          });
        }),
      ),
    );

    const { data } = await apiClient.users.getUserOauthAccessToken('user_deadbeef', 'google');

    expect(data[0].externalAccountId).toBe('eac_2dYS7stz9bgxQsSRvNqEAHhuxvW');
    expect(data[0].provider).toBe('oauth_google');
    expect(data[0].token).toBe('<token>');
    expect(data[0].scopes).toEqual(['email', 'profile']);
  });

  describe('JWKS', () => {
    it('executes a successful backend API request for a single resource and returns the raw response', async () => {
      server.use(
        http.get(
          `https://api.clerk.test/v1/jwks`,
          validateHeaders(() => {
            return HttpResponse.json(jwksJson);
          }),
        ),
      );

      const response = await apiClient.jwks.getJwks();
      const key = response.keys?.[0];

      expect(key).toBeDefined();
      expect(key?.kid).toBe('ins_1234');
      expect(key?.alg).toBe('RS256');
      expect(key?.kty).toBe('RSA');
      expect(key?.use).toBe('sig');
      expect(key?.e).toBe('BQGF');
      expect(key?.n).toBe(
        'xV3jihnMy4sr5jJ4S66YTc6FxnFsVy3weiyJFYOAdo515AZMrpMMdraAiVmnXZfolZpv7CcnsnG290cg-XfGRNk-Jil_tJt2SLGtiT9LtWT_iev4zN8veRGzTaOb6C-Qb6T_8xsjP_sp0a92zyNgyc4UxR-acMmOqxjkHmx1q0U1fCom83WI59Yu5VmvLM4MA-1sLkmAE1bTzp4ie-_xu9anwsS3H97MONGtildB4nAG0L-lj7tReNHoYLkciEKCqqUMoK-o6JN29OKozpqiI4dVv0oityWw2ygf6eR5qrKZZjrjbAMt_emXBFGQ5Y1QSsriJoRoykGcdbXaU7S_QV',
      );
    });
  });

  describe('Authorization header', () => {
    it('preserves existing Authorization header when provided in headerParams', async () => {
      const apiClient = createBackendApiClient({
        apiUrl: 'https://api.clerk.test',
        secretKey: 'sk_test_xxx',
        machineSecretKey: 'ak_test_xxx',
        useMachineSecretKey: true,
      });

      server.use(
        http.post(
          'https://api.clerk.test/m2m_tokens/verify',
          validateHeaders(({ request }) => {
            expect(request.headers.get('Authorization')).toBe('Bearer ak_test_in_header_params');
            return HttpResponse.json({
              object: 'machine_to_machine_token',
              id: 'mt_test',
            });
          }),
        ),
      );

      const response = await apiClient.m2m.verify({
        machineSecretKey: 'ak_test_in_header_params', // this will be added to headerParams.Authorization
        token: 'mt_secret_test',
      });
      expect(response.id).toBe('mt_test');
    });

    it('uses machine secret key when useMachineSecretKey is true and no existing Authorization header', async () => {
      const apiClient = createBackendApiClient({
        apiUrl: 'https://api.clerk.test',
        secretKey: 'sk_test_123',
        machineSecretKey: 'ak_test_xxx',
        useMachineSecretKey: true,
      });

      server.use(
        http.post(
          'https://api.clerk.test/m2m_tokens/verify',
          validateHeaders(({ request }) => {
            expect(request.headers.get('Authorization')).toBe('Bearer ak_test_xxx');
            return HttpResponse.json({
              object: 'machine_to_machine_token',
              id: 'mt_test',
            });
          }),
        ),
      );

      const response = await apiClient.m2m.verify({
        token: 'mt_secret_test',
      });
      expect(response.id).toBe('mt_test');
    });

    it('falls back to secret key when useMachineSecretKey is false (default)', async () => {
      const apiClient = createBackendApiClient({
        apiUrl: 'https://api.clerk.test',
        secretKey: 'sk_test_xxx',
        machineSecretKey: 'ak_test_xxx',
        // useMachineSecretKey: false, this is default
      });

      server.use(
        http.get(
          `https://api.clerk.test/v1/users/user_deadbeef`,
          validateHeaders(({ request }) => {
            expect(request.headers.get('Authorization')).toBe('Bearer sk_test_xxx');
            return HttpResponse.json(userJson);
          }),
        ),
      );

      const response = await apiClient.users.getUser('user_deadbeef');

      expect(response.id).toBe('user_cafebabe');
    });

    it('falls back to secret key when machineSecretKey is not provided', async () => {
      const apiClient = createBackendApiClient({
        apiUrl: 'https://api.clerk.test',
        secretKey: 'sk_test_xxx',
        useMachineSecretKey: true,
      });

      server.use(
        http.get(
          `https://api.clerk.test/v1/users/user_deadbeef`,
          validateHeaders(({ request }) => {
            expect(request.headers.get('Authorization')).toBe('Bearer sk_test_xxx');
            return HttpResponse.json(userJson);
          }),
        ),
      );

      const response = await apiClient.users.getUser('user_deadbeef');

      expect(response.id).toBe('user_cafebabe');
    });

    it('prioritizes machine secret key over instance secret key when both are provided and useMachineSecretKey is true', async () => {
      const apiClient = createBackendApiClient({
        apiUrl: 'https://api.clerk.test',
        secretKey: 'sk_test_xxx',
        machineSecretKey: 'ak_test_xxx',
        useMachineSecretKey: true,
      });

      server.use(
        http.post(
          'https://api.clerk.test/m2m_tokens/verify',
          validateHeaders(({ request }) => {
            expect(request.headers.get('Authorization')).toBe('Bearer ak_test_xxx');
            return HttpResponse.json({
              object: 'machine_to_machine_token',
              id: 'mt_test',
            });
          }),
        ),
      );

      const response = await apiClient.m2m.verify({
        token: 'mt_secret_test',
      });
      expect(response.id).toBe('mt_test');
    });
  });

  describe('WaitlistEntry', () => {
    it('executes a successful backend API request to bulk create waitlist entries', async () => {
      const emailAddresses = ['foo@bar.com', 'bar@foo.com'];
      const ids = ['wle_123', 'wle_456'];
      const createdAt = 1700000000;
      const updatedAt = 1700000100;

      server.use(
        http.post(
          `https://api.clerk.test/v1/waitlist_entries/bulk`,
          validateHeaders(async ({ request }) => {
            const body = await request.json();
            expect(body).toEqual([
              { email_address: emailAddresses[0] },
              { email_address: emailAddresses[1], notify: true },
            ]);

            return HttpResponse.json([
              {
                object: 'waitlist_entry',
                id: ids[0],
                email_address: emailAddresses[0],
                status: 'pending',
                is_locked: false,
                created_at: createdAt,
                updated_at: updatedAt,
                invitation: null,
              },
              {
                object: 'waitlist_entry',
                id: ids[1],
                email_address: emailAddresses[1],
                status: 'pending',
                is_locked: false,
                created_at: createdAt,
                updated_at: updatedAt,
                invitation: null,
              },
            ]);
          }),
        ),
      );

      const response = await apiClient.waitlistEntries.createBulk([
        { emailAddress: emailAddresses[0] },
        { emailAddress: emailAddresses[1], notify: true },
      ]);

      expect(response).toHaveLength(2);
      expect(response[0].id).toBe(ids[0]);
      expect(response[0].emailAddress).toBe(emailAddresses[0]);
      expect(response[0].status).toBe('pending');
      expect(response[0].isLocked).toBe(false);
      expect(response[0].createdAt).toBe(createdAt);
      expect(response[0].updatedAt).toBe(updatedAt);
      expect(response[0].invitation).toBe(null);

      expect(response[1].id).toBe(ids[1]);
      expect(response[1].emailAddress).toBe(emailAddresses[1]);
      expect(response[1].status).toBe('pending');
      expect(response[1].isLocked).toBe(false);
      expect(response[1].createdAt).toBe(createdAt);
      expect(response[1].updatedAt).toBe(updatedAt);
      expect(response[1].invitation).toBe(null);
    });
  });
});
