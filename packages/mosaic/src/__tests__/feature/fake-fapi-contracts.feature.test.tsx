import { describe, expect, it } from 'vitest';

import { fapiUrl, serveFapi } from './fake-fapi';
import { fapiClient, fapiMembership, fapiOrganization, fapiSession, fapiUser } from './fapi';

function post(path: string, body: Record<string, string> = {}) {
  return fetch(fapiUrl(path), { method: 'POST', body: new URLSearchParams(body) });
}

function client({ passwordEnabled = false }: { passwordEnabled?: boolean } = {}) {
  const user = fapiUser({ id: 'user_alice', password_enabled: passwordEnabled });
  return fapiClient([
    fapiSession({ id: 'sess_alice', user }),
    fapiSession({ id: 'sess_other_alice', user }),
    fapiSession({ id: 'sess_bob', user: fapiUser({ id: 'user_bob', password_enabled: false }) }),
  ]);
}

describe('fake FAPI backend contracts', () => {
  it.each([
    [{}, 'form_param_missing'],
    [{ new_password: '' }, 'form_param_nil'],
  ])('rejects an absent new password without changing the user or sessions', async (body, code) => {
    const fapi = serveFapi({ client: client() });
    const before = structuredClone(fapi.client);
    const response = await post('/v1/me/change_password', body);
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ errors: [{ code, meta: { param_name: 'new_password' } }] });
    expect(fapi.client).toEqual(before);
  });

  it.each([false, true])('sets a password and honors sign_out_of_other_sessions=%s', async signOut => {
    const fapi = serveFapi({ client: client() });
    const response = await post('/v1/me/change_password?_clerk_session_id=sess_other_alice', {
      new_password: 'new-password-123',
      sign_out_of_other_sessions: String(signOut),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ response: { id: 'user_alice', password_enabled: true } });
    expect(fapi.client.sessions.map(session => session.id)).toEqual(
      signOut ? ['sess_other_alice', 'sess_bob'] : ['sess_alice', 'sess_other_alice', 'sess_bob'],
    );
    expect(fapi.client.last_active_session_id).toBe(signOut ? 'sess_other_alice' : 'sess_alice');
    expect(fapi.client.sessions.find(session => session.id === 'sess_bob')?.user.password_enabled).toBe(false);
    expect(
      fapi.client.sessions
        .filter(session => session.user.id === 'user_alice')
        .every(session => session.user.password_enabled),
    ).toBe(true);
  });

  it('returns the endpoint’s password verification error and leaves the challenge open', async () => {
    const fapi = serveFapi({
      client: client({ passwordEnabled: true }),
      verification: { secrets: { password: 'correct-password' } },
    });
    const started = await post('/v1/client/sessions/sess_alice/verify', { level: 'first_factor' });
    expect(started.status).toBe(200);
    expect(await started.json()).toMatchObject({
      response: {
        object: 'session_reverification',
        level: 'first_factor',
        status: 'needs_first_factor',
        session: { object: 'session', id: 'sess_alice', status: 'active' },
      },
    });
    const response = await post('/v1/client/sessions/sess_alice/verify/attempt_first_factor', {
      strategy: 'password',
      password: 'wrong-password',
    });
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ errors: [{ code: 'form_password_incorrect' }] });
    expect(fapi.verification.status).toBe('needs_first_factor');
  });

  it('updates and removes only the addressed member and rejects an unknown role', async () => {
    const organization = fapiOrganization({ id: 'org_acme', name: 'Acme' });
    const fapi = serveFapi({
      client: client(),
      memberships: {
        user_alice: [
          fapiMembership(organization, {
            role: 'org:admin',
            role_name: 'Admin',
            permissions: ['org:sys_memberships:manage', 'org:sys_memberships:read'],
          }),
        ],
        user_bob: [fapiMembership(organization)],
      },
      roles: [
        {
          object: 'role',
          id: 'role_admin',
          key: 'org:admin',
          name: 'Admin',
          description: '',
          permissions: [],
          created_at: 0,
          updated_at: 0,
        },
      ],
    });
    const path = '/v1/organizations/org_acme/memberships/user_bob';
    const rejected = await post(`${path}?_method=PATCH`, { role: 'unknown' });
    expect(rejected.status).toBe(404);
    expect(await rejected.json()).toMatchObject({
      errors: [{ code: 'resource_not_found', meta: { param_name: 'role' } }],
    });
    expect(fapi.memberships.map(item => item.role)).toEqual(['org:admin', 'org:member']);

    const updated = await post(`${path}?_method=PATCH`, { role: 'org:admin' });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({
      response: { object: 'organization_membership', role: 'org:admin', public_user_data: { user_id: 'user_bob' } },
    });
    expect(
      fapi.client.sessions.find(session => session.id === 'sess_bob')?.user.organization_memberships[0]?.role,
    ).toBe('org:admin');
    expect(fapi.client.sessions[0]?.user.organization_memberships[0]?.role).toBe('org:admin');

    const removed = await post(`${path}?_method=DELETE`);
    expect(removed.status).toBe(200);
    expect(await removed.json()).toMatchObject({
      response: { object: 'organization_membership', public_user_data: { user_id: 'user_bob' } },
    });
    expect(fapi.client.sessions.find(session => session.id === 'sess_bob')?.user.organization_memberships).toEqual([]);
    expect(fapi.client.sessions[0]?.user.organization_memberships).toHaveLength(1);
  });
});
