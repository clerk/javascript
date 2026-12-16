import { act, cleanup, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { SignUp } from '../../features/sign-up/sign-up';
import { deferred, tick } from '../async';
import { resetAuthSignals } from './auth-signals';
import { fapiUrl, serveFapi, switchFapiHost, worker } from './fake-fapi';
import { fapiClient, fapiEnvironment, fapiSession, fapiSignUp, fapiUser } from './fapi';
import { renderWithClerk } from './render';

describe('fake FAPI isolation between runs', () => {
  it('starts the next Clerk without the previous client or session', async () => {
    const user = fapiUser({ id: 'user_1' });
    serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user })]) });
    const first = await renderWithClerk(<div />);
    expect(first.clerk.client?.sessions).toHaveLength(1);

    cleanup();
    worker.resetHandlers();
    switchFapiHost();
    resetAuthSignals();
    serveFapi();
    const second = await renderWithClerk(<div />);

    expect(second.clerk.client).not.toBe(first.clerk.client);
    expect(second.clerk.client?.sessions).toHaveLength(0);
  });

  it('starts the next sign-up form without the previous sign-up', async () => {
    const signUp = fapiSignUp({ id: 'sua_previous', email_address: 'previous@example.com' });
    serveFapi({ client: { ...fapiClient(), sign_up: signUp } });
    const first = await renderWithClerk(<div />);
    expect(first.clerk.client?.signUp.emailAddress).toBe('previous@example.com');

    cleanup();
    worker.resetHandlers();
    switchFapiHost();
    resetAuthSignals();
    serveFapi({
      environment: fapiEnvironment({ attributes: { email_address: { required: true }, password: { required: true } } }),
    });
    await renderWithClerk(<SignUp />);

    expect(await screen.findByRole('textbox', { name: 'Email address' })).toHaveValue('');
  });

  it.each(['success', 'failure'] as const)('quarantines an old Clerk reload body after %s', async outcome => {
    const signUp = fapiSignUp({ id: 'sua_previous', email_address: 'previous@example.com' });
    serveFapi({ client: { ...fapiClient(), sign_up: signUp } });
    const first = await renderWithClerk(<div />);
    const path = `/v1/client/sign_ups/${signUp.id}`;
    const url = fapiUrl(path);
    if (outcome === 'failure') {
      worker.use(
        http.get(
          fapiUrl(path),
          () =>
            HttpResponse.json(
              { errors: [{ code: 'bad_request', message: 'bad_request', long_message: 'bad_request' }] },
              { status: 400 },
            ),
          { once: true },
        ),
      );
    }
    const reading = deferred<void>();
    const release = deferred<void>();
    const consumed = deferred<void>();
    const json = Response.prototype.json;
    vi.spyOn(Response.prototype, 'json').mockImplementation(async function (this: Response) {
      const value = await json.call(this);
      if (this.url.startsWith(url)) {
        reading.resolve();
        await release.promise;
        consumed.resolve();
      }
      return value;
    });
    const settled = vi.fn();
    void first.clerk.client?.signUp.reload().then(settled, settled);
    await reading.promise;
    try {
      cleanup();
      worker.resetHandlers();
      switchFapiHost();
      resetAuthSignals();
      serveFapi({
        environment: fapiEnvironment({
          attributes: { email_address: { required: true }, password: { required: true } },
        }),
      });
      const second = await renderWithClerk(<SignUp />);
      await act(async () => {
        release.resolve();
        await consumed.promise;
        await tick();
      });
      expect(settled).not.toHaveBeenCalled();
      expect(second.clerk.client?.signUp.emailAddress).toBeNull();
      expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveValue('');
    } finally {
      release.resolve();
    }
  });

  it('does not let any Clerk write session cookies', async () => {
    const user = fapiUser({ id: 'user_1' });
    serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user })]) });
    const { clerk } = await renderWithClerk(<div />);
    expect(await clerk.session?.getToken()).toEqual(expect.any(String));
    expect(document.cookie).not.toMatch(/(?:^|; )__session/);
  });
});
