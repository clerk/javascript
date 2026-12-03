import { describe, expect, it } from 'vitest';

import { holdRequests, serveFapi } from './fake-fapi';
import { fapiClient, fapiSession, fapiUser } from './fapi';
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
