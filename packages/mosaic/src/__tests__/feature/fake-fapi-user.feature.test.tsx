import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { fapiUrl, serveFapi, verifyEmailOutOfBand } from './fake-fapi';
import { fapiClient, fapiEmailAddress, fapiSession, fapiUser, fapiVerification, fapiWeb3Wallet } from './fapi';

describe('fake FAPI user updates', () => {
  it('updates profile fields without clearing omitted identification fields', async () => {
    const user = fapiUser({
      id: 'user_1',
      first_name: 'Austin',
      last_name: 'Original',
      username: 'austin',
      primary_web3_wallet_id: 'wallet_1',
      web3_wallets: [fapiWeb3Wallet({ id: 'wallet_1', web3_wallet: '0x1234' })],
    });
    const fapi = serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user })]) });

    const response = await fetch(`${fapiUrl('/v1/me')}?_method=PATCH`, {
      method: 'POST',
      body: new URLSearchParams({ first_name: 'Updated', last_name: 'Name', username: 'updated' }),
    });

    expect(response.ok).toBe(true);
    expect(fapi.client.sessions[0]?.user).toMatchObject({
      first_name: 'Updated',
      last_name: 'Name',
      username: 'updated',
      primary_web3_wallet_id: 'wallet_1',
      web3_wallets: user.web3_wallets,
    });
  });

  it.each([
    ['/v1/client/sessions/sess_1/touch', { active_organization_id: '' }],
    ['/v1/me/web3_wallets', { web3_wallet: '0x1234' }],
  ])('keeps a user change made while %s reads its body', async (path, body) => {
    const user = fapiUser({
      id: 'user_1',
      email_addresses: [fapiEmailAddress({ id: 'idn_1', verification: fapiVerification('email_link') })],
    });
    const fapi = serveFapi({ client: fapiClient([fapiSession({ id: 'sess_1', user })]) });
    const readBody = Request.prototype.text;
    const text = vi.spyOn(Request.prototype, 'text').mockImplementation(function (this: Request) {
      verifyEmailOutOfBand(fapi, 'idn_1');
      return readBody.call(this);
    });
    onTestFinished(() => text.mockRestore());

    const response = await fetch(fapiUrl(path), {
      method: 'POST',
      body: new URLSearchParams(body),
    });

    expect(response.ok).toBe(true);
    expect(fapi.client.sessions[0]?.user.email_addresses[0]?.verification?.status).toBe('verified');
  });

  it('completes the reset-password task and keeps the tasks after it when the password changes', async () => {
    const user = fapiUser({ id: 'user_1' });
    const fapi = serveFapi({
      client: fapiClient([
        fapiSession({
          id: 'sess_1',
          user,
          status: 'pending',
          tasks: [{ key: 'reset-password' }, { key: 'setup-mfa' }],
        }),
      ]),
    });
    const changePassword = () =>
      fetch(fapiUrl('/v1/me/change_password'), {
        method: 'POST',
        body: new URLSearchParams({ new_password: 'new-password-123', sign_out_of_other_sessions: 'true' }),
      });

    expect((await changePassword()).ok).toBe(true);
    expect(fapi.client.sessions[0]).toMatchObject({ status: 'pending', tasks: [{ key: 'setup-mfa' }] });

    fapi.client = {
      ...fapi.client,
      sessions: [fapiSession({ id: 'sess_1', user, status: 'pending', tasks: [{ key: 'reset-password' }] })],
    };
    expect((await changePassword()).ok).toBe(true);
    expect(fapi.client.sessions[0]).toMatchObject({ status: 'active', tasks: null });
  });
});
