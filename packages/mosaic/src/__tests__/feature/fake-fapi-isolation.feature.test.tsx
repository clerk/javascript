import type { SignUpResource } from '@clerk/shared/types';
import { screen } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { SignUp } from '../../features/sign-up/sign-up';
import { fapiUrl, holdRequests, serveFapi, worker } from './fake-fapi';
import { envelope } from './fake-fapi/shared';
import { fapiClient, fapiEnvironment, fapiSession, fapiSignUp, fapiUser } from './fapi';
import { renderWithClerk } from './render';

describe('fake FAPI isolation between tests', () => {
  // eslint-disable-next-line vitest/expect-expect -- Leaves work running for the next test, which asserts it is isolated.
  it('leaves a request in flight when the test ends', async () => {
    const user = fapiUser({ id: 'user_1' });
    serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user })]) });
    const { clerk } = await renderWithClerk(<div />);
    void clerk.user?.getOrganizationMemberships().catch(() => undefined);
  });

  it('does not hand the previous test’s request to this test’s handlers', async () => {
    serveFapi();
    const memberships = holdRequests('get', '/v1/me/organization_memberships');
    await new Promise(resolve => setTimeout(resolve, 200));
    expect(memberships.requests).toHaveLength(0);
    memberships.release();
  });

  // eslint-disable-next-line vitest/expect-expect -- Leaves work running for the next test, which asserts it is isolated.
  it('starts a request after the test ends', async () => {
    const user = fapiUser({ id: 'user_1' });
    serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user })]) });
    const { clerk } = await renderWithClerk(<div />);
    setTimeout(() => void clerk.user?.getOrganizationMemberships().catch(() => undefined), 50);
  });

  it('does not let the previous test’s Clerk reach this test’s handlers', async () => {
    serveFapi();
    const memberships = holdRequests('get', '/v1/me/organization_memberships');
    await new Promise(resolve => setTimeout(resolve, 200));
    expect(memberships.requests).toHaveLength(0);
    memberships.release();
  });

  let previousClient: unknown;

  it('leaves a Client holding a session when the test ends', async () => {
    const user = fapiUser({ id: 'user_1' });
    serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user })]) });
    const { clerk } = await renderWithClerk(<div />);
    previousClient = clerk.client;
    expect(clerk.client?.sessions).toHaveLength(1);
  });

  it('does not hand the previous test’s Client to this test’s Clerk', async () => {
    serveFapi();
    const { clerk } = await renderWithClerk(<div />);
    expect(clerk.client).not.toBe(previousClient);
    expect(clerk.client?.sessions).toHaveLength(0);
  });

  let answerPreviousSignUp = () => {};

  // eslint-disable-next-line vitest/expect-expect -- Leaves work running for the next test, which asserts it is isolated.
  it('leaves a sign-up request unanswered when the test ends', async () => {
    const signUp = fapiSignUp({ id: 'sua_previous', email_address: 'previous@example.com' });
    const client = { ...fapiClient(), sign_up: signUp };
    serveFapi({ client });
    const answered = new Promise<void>(resolve => {
      answerPreviousSignUp = resolve;
    });
    let arrive = () => {};
    const arrived = new Promise<void>(resolve => {
      arrive = resolve;
    });
    worker.use(
      http.get(fapiUrl('/v1/client/sign_ups/sua_previous'), async () => {
        arrive();
        await answered;
        return envelope(signUp, client);
      }),
    );
    const { clerk } = await renderWithClerk(<div />);
    void clerk.client?.signUp.reload().catch(() => undefined);
    await arrived;
  });

  it('does not let the previous test’s sign-up response fill this test’s sign-up form', async () => {
    serveFapi({
      environment: fapiEnvironment({ attributes: { email_address: { required: true }, password: { required: true } } }),
    });
    answerPreviousSignUp();
    await new Promise(resolve => setTimeout(resolve, 200));
    await renderWithClerk(<SignUp />);
    expect(await screen.findByRole('textbox', { name: 'Email address' })).toHaveValue('');
  });

  let previousSignUp: SignUpResource | undefined;

  it('keeps a sign-up for the next test', async () => {
    const signUp = fapiSignUp({ id: 'sua_previous', email_address: 'previous@example.com' });
    serveFapi({ client: { ...fapiClient(), sign_up: signUp } });
    const { clerk } = await renderWithClerk(<div />);
    previousSignUp = clerk.client?.signUp;
    expect(previousSignUp?.emailAddress).toBe('previous@example.com');
  });

  it('does not let the previous test’s failed sign-up update fill this test’s sign-up form', async () => {
    serveFapi({
      environment: fapiEnvironment({ attributes: { email_address: { required: true }, password: { required: true } } }),
    });
    const update = previousSignUp?.update({}).catch(() => undefined);
    await Promise.race([update, new Promise(resolve => setTimeout(resolve, 200))]);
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
    await renderWithClerk(<div />, { standardBrowser: true });
    window.dispatchEvent(new Event('focus'));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(document.cookie).toContain('__session=');

    window.dispatchEvent(new PageTransitionEvent('pagehide'));

    expect(document.cookie).toBe('');
  });
});
