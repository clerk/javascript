import { cleanup, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SignUp } from '../../features/sign-up/sign-up';
import { resetAuthSignals } from './auth-signals';
import { serveFapi, switchFapiHost, worker } from './fake-fapi';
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

  it('does not let any Clerk write session cookies', async () => {
    const user = fapiUser({ id: 'user_1' });
    serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user })]) });
    const { clerk } = await renderWithClerk(<div />);
    expect(await clerk.session?.getToken()).toEqual(expect.any(String));
    expect(document.cookie).not.toMatch(/(?:^|; )__session/);
  });

  it('clears authentication cookies when the test iframe leaves the page', async () => {
    const user = fapiUser({ id: 'user_1' });
    serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user })]) });
    await renderWithClerk(<div />, { loadOptions: { standardBrowser: true } });
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(document.cookie).toContain('__session='));

    window.dispatchEvent(new PageTransitionEvent('pagehide'));

    expect(document.cookie).toBe('');
  });
});
