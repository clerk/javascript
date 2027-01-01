import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { server, validateHeaders } from '../../mock-server';
import type { CreateEmailParams } from '../endpoints';
import { createBackendApiClient } from '../factory';
import type { UserJSON } from '../resources/JSON';
import { User } from '../resources/User';

describe('UserAPI', () => {
  const apiClient = createBackendApiClient({
    apiUrl: 'https://api.clerk.test',
    secretKey: 'deadbeef',
  });

  const mockUserResponse = {
    object: 'user',
    id: 'user_123',
    public_metadata: {},
    private_metadata: {},
    unsafe_metadata: {},
  };

  describe('updateUser', () => {
    it('calls PATCH /users/{id} when no metadata fields are provided', async () => {
      const patchHandler = vi.fn(async ({ request }: { request: Request }) => {
        const body = await request.json();
        expect(body).toEqual({ first_name: 'Jane' });
        return HttpResponse.json(mockUserResponse);
      });

      server.use(http.patch('https://api.clerk.test/v1/users/user_123', validateHeaders(patchHandler)));

      const response = await apiClient.users.updateUser('user_123', { firstName: 'Jane' });

      expect(patchHandler).toHaveBeenCalledTimes(1);
      expect(response.id).toBe('user_123');
    });

    it('routes metadata to PUT /users/{id}/metadata when only metadata is provided', async () => {
      const patchHandler = vi.fn(() => HttpResponse.json(mockUserResponse));
      const putHandler = vi.fn(async ({ request }: { request: Request }) => {
        const body = await request.json();
        expect(body).toEqual({
          public_metadata: { foo: 'bar' },
        });
        return HttpResponse.json({
          ...mockUserResponse,
          public_metadata: { foo: 'bar' },
        });
      });

      server.use(
        http.patch('https://api.clerk.test/v1/users/user_123', validateHeaders(patchHandler)),
        http.put('https://api.clerk.test/v1/users/user_123/metadata', validateHeaders(putHandler)),
      );

      const response = await apiClient.users.updateUser('user_123', {
        publicMetadata: { foo: 'bar' },
      });

      expect(patchHandler).not.toHaveBeenCalled();
      expect(putHandler).toHaveBeenCalledTimes(1);
      expect(response.publicMetadata).toEqual({ foo: 'bar' });
    });

    it('splits mixed calls: PATCH for non-metadata, then PUT for metadata', async () => {
      const calls: string[] = [];

      const patchHandler = vi.fn(async ({ request }: { request: Request }) => {
        calls.push('patch');
        const body = await request.json();
        expect(body).toEqual({ first_name: 'Jane' });
        return HttpResponse.json(mockUserResponse);
      });

      const putHandler = vi.fn(async ({ request }: { request: Request }) => {
        calls.push('put');
        const body = await request.json();
        expect(body).toEqual({
          public_metadata: { plan: 'pro' },
          private_metadata: { invoice: 'inv_1' },
        });
        return HttpResponse.json({
          ...mockUserResponse,
          first_name: 'Jane',
          public_metadata: { plan: 'pro' },
          private_metadata: { invoice: 'inv_1' },
        });
      });

      server.use(
        http.patch('https://api.clerk.test/v1/users/user_123', validateHeaders(patchHandler)),
        http.put('https://api.clerk.test/v1/users/user_123/metadata', validateHeaders(putHandler)),
      );

      const response = await apiClient.users.updateUser('user_123', {
        firstName: 'Jane',
        publicMetadata: { plan: 'pro' },
        privateMetadata: { invoice: 'inv_1' },
      });

      expect(patchHandler).toHaveBeenCalledTimes(1);
      expect(putHandler).toHaveBeenCalledTimes(1);
      // PATCH must run before PUT so the user state from PUT is the latest.
      expect(calls).toEqual(['patch', 'put']);
      expect(response.firstName).toBe('Jane');
      expect(response.publicMetadata).toEqual({ plan: 'pro' });
    });

    it('passes only metadata fields that were explicitly provided to PUT', async () => {
      const putHandler = vi.fn(async ({ request }: { request: Request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        // Only unsafe_metadata was provided. The other two should be undefined,
        // which serializes to "field omitted" on the wire — leaving those
        // columns untouched server-side.
        expect(body.unsafe_metadata).toEqual({ device: 'mobile' });
        expect(body).not.toHaveProperty('public_metadata');
        expect(body).not.toHaveProperty('private_metadata');
        return HttpResponse.json({
          ...mockUserResponse,
          unsafe_metadata: { device: 'mobile' },
        });
      });

      server.use(http.put('https://api.clerk.test/v1/users/user_123/metadata', validateHeaders(putHandler)));

      await apiClient.users.updateUser('user_123', {
        unsafeMetadata: { device: 'mobile' },
      });

      expect(putHandler).toHaveBeenCalledTimes(1);
    });

    it('sends reset_device_trust alongside the password and sign out fields', async () => {
      const patchHandler = vi.fn(async ({ request }: { request: Request }) => {
        expect(await request.json()).toEqual({
          password: 'x',
          sign_out_of_other_sessions: true,
          reset_device_trust: true,
        });
        return HttpResponse.json(mockUserResponse);
      });

      server.use(http.patch('https://api.clerk.test/v1/users/user_123', validateHeaders(patchHandler)));

      await apiClient.users.updateUser('user_123', {
        password: 'x',
        signOutOfOtherSessions: true,
        resetDeviceTrust: true,
      });

      expect(patchHandler).toHaveBeenCalledTimes(1);
    });
  });

  describe('updateUserMetadata', () => {
    it('still hits PATCH /users/{id}/metadata (unchanged)', async () => {
      const patchHandler = vi.fn(async ({ request }: { request: Request }) => {
        const body = await request.json();
        expect(body).toEqual({
          public_metadata: { merge: true },
        });
        return HttpResponse.json({
          ...mockUserResponse,
          public_metadata: { merge: true },
        });
      });

      server.use(http.patch('https://api.clerk.test/v1/users/user_123/metadata', validateHeaders(patchHandler)));

      await apiClient.users.updateUserMetadata('user_123', {
        publicMetadata: { merge: true },
      });

      expect(patchHandler).toHaveBeenCalledTimes(1);
    });
  });

  describe('replaceUserMetadata', () => {
    it('hits PUT /users/{id}/metadata', async () => {
      const putHandler = vi.fn(async ({ request }: { request: Request }) => {
        const body = await request.json();
        expect(body).toEqual({
          public_metadata: { replaced: true },
        });
        return HttpResponse.json({
          ...mockUserResponse,
          public_metadata: { replaced: true },
        });
      });

      server.use(http.put('https://api.clerk.test/v1/users/user_123/metadata', validateHeaders(putHandler)));

      const response = await apiClient.users.replaceUserMetadata('user_123', {
        publicMetadata: { replaced: true },
      });

      expect(putHandler).toHaveBeenCalledTimes(1);
      expect(response.publicMetadata).toEqual({ replaced: true });
    });
  });

  describe('removePassword', () => {
    it('calls POST /users/{id}/remove_password without a request body by default', async () => {
      const postHandler = vi.fn(async ({ request }: { request: Request }) => {
        expect(await request.text()).toBe('');
        return HttpResponse.json(mockUserResponse);
      });

      server.use(http.post('https://api.clerk.test/v1/users/user_123/remove_password', validateHeaders(postHandler)));

      const response = await apiClient.users.removePassword('user_123');

      expect(postHandler).toHaveBeenCalledTimes(1);
      expect(response.id).toBe('user_123');
    });

    it('passes signOutOfOtherSessions in the request body', async () => {
      const postHandler = vi.fn(async ({ request }: { request: Request }) => {
        expect(await request.json()).toEqual({ sign_out_of_other_sessions: true });
        return HttpResponse.json(mockUserResponse);
      });

      server.use(http.post('https://api.clerk.test/v1/users/user_123/remove_password', validateHeaders(postHandler)));

      await apiClient.users.removePassword('user_123', { signOutOfOtherSessions: true });

      expect(postHandler).toHaveBeenCalledTimes(1);
    });

    it('requires a user ID', async () => {
      await expect(apiClient.users.removePassword('')).rejects.toThrow('A valid resource ID is required.');
    });
  });

  describe('mergeUser', () => {
    it('calls POST /users/{id}/merge and returns both users', async () => {
      const postHandler = vi.fn(async ({ request }: { request: Request }) => {
        expect(await request.json()).toEqual({ from_user_id: 'user_456', dry_run: true });
        return HttpResponse.json({
          user: { ...mockUserResponse, first_name: 'Remaining' },
          deleted_user: { ...mockUserResponse, id: 'user_456', first_name: 'Deleted' },
        });
      });

      server.use(http.post('https://api.clerk.test/v1/users/user_123/merge', validateHeaders(postHandler)));

      const response = await apiClient.users.mergeUser('user_123', { fromUserId: 'user_456', dryRun: true });

      expect(postHandler).toHaveBeenCalledTimes(1);
      expect(response.user.id).toBe('user_123');
      expect(response.user.firstName).toBe('Remaining');
      expect(response.deletedUser.id).toBe('user_456');
      expect(response.deletedUser.firstName).toBe('Deleted');
    });

    it('requires a user ID', async () => {
      await expect(apiClient.users.mergeUser('', { fromUserId: 'user_456' })).rejects.toThrow(
        'A valid resource ID is required.',
      );
    });
  });

  describe('getUserOauthAccessToken', () => {
    it('exposes the provider error from a failed token retrieval', async () => {
      server.use(
        http.get(
          'https://api.clerk.test/v1/users/user_123/oauth_access_tokens/oauth_apple',
          validateHeaders(() =>
            HttpResponse.json(
              {
                errors: [
                  {
                    code: 'oauth_token_retrieval_error',
                    message: 'Token retrieval failed',
                    long_message: 'Failed to retrieve a new access token from the OAuth provider',
                    meta: { provider_error: 'Apple Key ID is missing from the Apple OAuth settings' },
                  },
                ],
              },
              { status: 400 },
            ),
          ),
        ),
      );

      const errResponse = await apiClient.users.getUserOauthAccessToken('user_123', 'apple').catch(err => err);

      expect(errResponse.status).toBe(400);
      expect(errResponse.errors[0].code).toBe('oauth_token_retrieval_error');
      expect(errResponse.errors[0].meta.providerError).toBe('Apple Key ID is missing from the Apple OAuth settings');
    });
  });

  describe('sendEmail', () => {
    const mockEmail = {
      object: 'email',
      id: 'ema_123',
      slug: null,
      from_email_name: 'billing',
      reply_to_email_name: null,
      to_email_address: 'jane@acme.com',
      email_address_id: 'idn_123',
      user_id: 'user_123',
      subject: 'Your receipt',
      body: '<p>Thanks</p>',
      body_plain: 'Thanks',
      status: 'queued',
      data: null,
      delivered_by_clerk: true,
      suppression_reason: null,
    };

    it('posts to /email with the user ID as the recipient', async () => {
      server.use(
        http.post(
          'https://api.clerk.test/v1/email',
          validateHeaders(async ({ request }) => {
            expect(request.headers.get('Idempotency-Key')).toBe('order_123_receipt');
            expect(await request.json()).toEqual({
              to: { user_id: 'user_123' },
              from: { address: 'billing@acme.com', name: 'Acme' },
              reply_to: { address: 'support@acme.com' },
              subject: 'Your receipt',
              html: '<p>Thanks</p>',
              text: 'Thanks',
            });
            return HttpResponse.json(mockEmail);
          }),
        ),
      );

      const email = await apiClient.users.sendEmail(
        'user_123',
        {
          from: { address: 'billing@acme.com', name: 'Acme' },
          replyTo: { address: 'support@acme.com' },
          subject: 'Your receipt',
          html: '<p>Thanks</p>',
          text: 'Thanks',
        },
        { idempotencyKey: 'order_123_receipt' },
      );

      expect(email.id).toBe('ema_123');
      expect(email.userId).toBe('user_123');
    });

    it('sends no Idempotency-Key header without a key', async () => {
      server.use(
        http.post('https://api.clerk.test/v1/email', ({ request }) => {
          expect(request.headers.has('Idempotency-Key')).toBe(false);
          return HttpResponse.json(mockEmail);
        }),
      );

      await apiClient.users.sendEmail('user_123', {
        from: { address: 'billing@acme.com' },
        subject: 'Your receipt',
        text: 'Thanks',
      });
    });

    it('rejects a message that already has a recipient before sending a request', async () => {
      const handler = vi.fn(() => HttpResponse.json(mockEmail));
      server.use(http.post('https://api.clerk.test/v1/email', handler));
      const addressed: CreateEmailParams = {
        to: { address: 'someone-else@acme.com' },
        from: { address: 'billing@acme.com' },
        subject: 'Hi',
        text: 'Hi',
      };

      // @ts-expect-error A message with its own `to` would otherwise be redirected to the user.
      await expect(apiClient.users.sendEmail('user_123', addressed)).rejects.toThrow('remove `to` from the message');
      expect(handler).not.toHaveBeenCalled();
    });

    it('accepts a message with an undefined `to`', async () => {
      server.use(
        http.post('https://api.clerk.test/v1/email', async ({ request }) => {
          expect(await request.json()).toMatchObject({ to: { user_id: 'user_123' } });
          return HttpResponse.json(mockEmail);
        }),
      );

      await apiClient.users.sendEmail('user_123', {
        to: undefined,
        from: { address: 'billing@acme.com' },
        subject: 'Hi',
        text: 'Hi',
      });
    });

    it('lets a fetched user send itself an email', async () => {
      server.use(
        http.get('https://api.clerk.test/v1/users/user_123', () => HttpResponse.json(mockUserResponse)),
        http.post('https://api.clerk.test/v1/email', async ({ request }) => {
          expect(request.headers.get('Idempotency-Key')).toBe('welcome_user_123');
          expect(await request.json()).toEqual({
            to: { user_id: 'user_123' },
            from: { address: 'hello@acme.com' },
            subject: 'Welcome',
            text: 'Hi',
          });
          return HttpResponse.json(mockEmail);
        }),
      );

      const user = await apiClient.users.getUser('user_123');
      const email = await user.sendEmail(
        { from: { address: 'hello@acme.com' }, subject: 'Welcome', text: 'Hi' },
        { idempotencyKey: 'welcome_user_123' },
      );

      expect(email.id).toBe('ema_123');
    });

    const emailFor = async (request: Request) => {
      const { to } = (await request.json()) as { to: { user_id: string } };
      return HttpResponse.json({ ...mockEmail, id: `ema_${to.user_id}`, user_id: to.user_id });
    };
    const message = { from: { address: 'hello@acme.com' }, subject: 'Hi', text: 'Hi' };

    it('lets each user in a list send itself an email', async () => {
      server.use(
        http.get('https://api.clerk.test/v1/users', () =>
          HttpResponse.json([mockUserResponse, { ...mockUserResponse, id: 'user_456' }]),
        ),
        http.get('https://api.clerk.test/v1/users/count', () =>
          HttpResponse.json({ object: 'total_count', total_count: 2 }),
        ),
        http.post('https://api.clerk.test/v1/email', ({ request }) => emailFor(request)),
      );

      const { data: users } = await apiClient.users.getUserList();
      const emails = [];
      for (const user of users) {
        emails.push(await user.sendEmail(message));
      }

      expect(emails.map(email => email.userId)).toEqual(['user_123', 'user_456']);
    });

    it('lets users from searchUsers and mergeUser send themselves an email', async () => {
      server.use(
        http.get('https://api.clerk.test/v1/users', () =>
          HttpResponse.json({
            data: [{ ...mockUserResponse, id: 'user_search' }],
            cursor: { starting_after: null, ending_before: null, has_next_page: false },
          }),
        ),
        http.post('https://api.clerk.test/v1/users/user_123/merge', () =>
          HttpResponse.json({
            user: mockUserResponse,
            deleted_user: { ...mockUserResponse, id: 'user_merged' },
          }),
        ),
        http.post('https://api.clerk.test/v1/email', ({ request }) => emailFor(request)),
      );

      const { data } = await apiClient.users.searchUsers();
      const { user, deletedUser } = await apiClient.users.mergeUser('user_123', {
        fromUserId: 'user_merged',
        dryRun: true,
      });

      expect((await data[0].sendEmail(message)).userId).toBe('user_search');
      expect((await user.sendEmail(message)).userId).toBe('user_123');
      expect((await deletedUser.sendEmail(message)).userId).toBe('user_merged');
    });

    it('sends through the client that fetched the user, to the ID it was fetched with', async () => {
      const otherClient = createBackendApiClient({ apiUrl: 'https://api.clerk.test', secretKey: 'otherkey' });
      const authorizations: (string | null)[] = [];
      server.use(
        http.get('https://api.clerk.test/v1/users/user_123', () => HttpResponse.json(mockUserResponse)),
        http.post('https://api.clerk.test/v1/email', ({ request }) => {
          authorizations.push(request.headers.get('Authorization'));
          return emailFor(request);
        }),
      );

      const user = await apiClient.users.getUser('user_123');
      const otherUser = await otherClient.users.getUser('user_123');
      Object.assign(user, { id: 'user_other' });

      expect((await user.sendEmail(message)).userId).toBe('user_123');
      await otherUser.sendEmail(message);
      expect(authorizations).toEqual(['Bearer deadbeef', 'Bearer otherkey']);
    });

    it('rejects user.sendEmail on a user that did not come from the API client', async () => {
      const handler = vi.fn(() => HttpResponse.json(mockEmail));
      server.use(http.post('https://api.clerk.test/v1/email', handler));
      const user = User.fromJSON(mockUserResponse as unknown as UserJSON);

      await expect(user.sendEmail({ from: { address: 'hello@acme.com' }, subject: 'Hi', text: 'Hi' })).rejects.toThrow(
        'clerkClient.users.sendEmail(user.id, ...)',
      );
      expect(handler).not.toHaveBeenCalled();
    });

    it('rejects an empty user ID before sending a request', async () => {
      const handler = vi.fn(() => HttpResponse.json(mockEmail));
      server.use(http.post('https://api.clerk.test/v1/email', handler));

      await expect(
        apiClient.users.sendEmail('', { from: { address: 'billing@acme.com' }, subject: 'Hi', text: 'Hi' }),
      ).rejects.toThrow('A valid resource ID is required.');
      expect(handler).not.toHaveBeenCalled();
    });

    it('rejects an invalid idempotency key before sending a request', async () => {
      const handler = vi.fn(() => HttpResponse.json(mockEmail));
      server.use(http.post('https://api.clerk.test/v1/email', handler));

      await expect(
        apiClient.users.sendEmail(
          'user_123',
          { from: { address: 'billing@acme.com' }, subject: 'Hi', text: 'Hi' },
          { idempotencyKey: 'order:123' },
        ),
      ).rejects.toThrow('Idempotency key must contain');
      expect(handler).not.toHaveBeenCalled();
    });
  });
});
