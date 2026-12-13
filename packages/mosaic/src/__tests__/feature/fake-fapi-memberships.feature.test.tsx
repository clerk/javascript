import { describe, expect, it } from 'vitest';

import { fapiUrl, serveFapi } from './fake-fapi';
import { fapiClient, fapiInvitation, fapiMembership, fapiOrganization, fapiSession, fapiUser } from './fapi';

const acme = fapiOrganization({ id: 'org_acme', name: 'Acme' });
const other = fapiOrganization({ id: 'org_other', name: 'Other' });

function seed() {
  return serveFapi({
    client: fapiClient([
      fapiSession({ id: 'sess_alice', user: fapiUser({ id: 'user_alice' }) }),
      fapiSession({ id: 'sess_bob', user: fapiUser({ id: 'user_bob' }) }),
    ]),
    memberships: {
      user_alice: [fapiMembership(acme, { id: 'mem_alice' })],
      user_bob: [fapiMembership(acme, { id: 'mem_bob' }), fapiMembership(other)],
    },
    invitations: [fapiInvitation('inv_other', other)],
  });
}

async function read(path: string, session = 'sess_alice') {
  const response = await fetch(`${fapiUrl(path)}?_clerk_session_id=${session}`);
  expect(response.status).toBe(200);
  return response.json();
}

describe('fake FAPI membership ownership', () => {
  it('projects each user’s memberships and retains the organization’s members', async () => {
    seed();
    expect(await read('/v1/me/organization_memberships')).toMatchObject({
      response: { data: [{ id: 'mem_alice' }], total_count: 1 },
    });
    expect(await read('/v1/me/organization_memberships', 'sess_bob')).toMatchObject({
      response: { data: [{ id: 'mem_bob' }, { organization: { id: other.id } }], total_count: 2 },
    });
    expect(await read('/v1/organizations/org_acme/memberships')).toMatchObject({
      response: { data: [{ id: 'mem_alice' }, { id: 'mem_bob' }], total_count: 2 },
    });
  });

  it('gives default memberships distinct identities for each owner', async () => {
    const fapi = serveFapi({
      client: fapiClient([
        fapiSession({ id: 'sess_alice', user: fapiUser({ id: 'user_alice' }) }),
        fapiSession({ id: 'sess_bob', user: fapiUser({ id: 'user_bob' }) }),
      ]),
      memberships: { user_alice: [fapiMembership(acme)], user_bob: [fapiMembership(acme)] },
    });
    expect(new Set(fapi.memberships.map(membership => membership.id)).size).toBe(2);
    expect(await read('/v1/me/organization_memberships', 'sess_bob')).toMatchObject({
      response: { data: [{ id: fapi.memberships[1]?.id, public_user_data: { user_id: 'user_bob' } }] },
    });
  });

  it('assigns a created organization to the requesting session’s user', async () => {
    const fapi = seed();
    const response = await fetch(`${fapiUrl('/v1/organizations')}?_clerk_session_id=sess_bob`, {
      method: 'POST',
      body: new URLSearchParams({ name: 'Bob’s organization' }),
    });
    expect(response.status).toBe(200);
    expect(fapi.client.last_active_session_id).toBe('sess_alice');
    expect(await read('/v1/me/organization_memberships')).toMatchObject({ response: { total_count: 1 } });
    expect(await read('/v1/me/organization_memberships', 'sess_bob')).toMatchObject({
      response: {
        total_count: 3,
        data: [
          { id: 'mem_bob' },
          { organization: { id: other.id } },
          { organization: { name: 'Bob’s organization' }, public_user_data: { user_id: 'user_bob' } },
        ],
      },
    });
  });

  it('rejects conflicting client membership assignments with a repair instruction', () => {
    const fapi = seed();
    expect(() => {
      fapi.client = fapiClient([fapiSession({ id: 'sess_alice', user: fapiUser({ id: 'user_alice' }) })]);
    }).toThrow('Edit fapi.memberships');
    expect(fapi.client.sessions).toHaveLength(2);
  });

  it('gives accepted invitations distinct membership identities', async () => {
    const fapi = seed();
    fapi.memberships = fapi.memberships.filter(membership => membership.organization.id === acme.id);
    fapi.invitations = [fapiInvitation('inv_alice', other), fapiInvitation('inv_bob', other)];
    for (const user of ['alice', 'bob']) {
      const response = await fetch(
        `${fapiUrl(`/v1/me/organization_invitations/inv_${user}/accept`)}?_clerk_session_id=sess_${user}`,
        { method: 'POST' },
      );
      expect(response.status).toBe(200);
    }
    const members = fapi.memberships.filter(membership => membership.organization.id === other.id);
    expect(members).toHaveLength(2);
    expect(new Set(members.map(membership => membership.id)).size).toBe(2);
  });

  it('projects accepted invitations into client, user and organization reads', async () => {
    seed();
    const accepted = await fetch(
      `${fapiUrl('/v1/me/organization_invitations/inv_other/accept')}?_clerk_session_id=sess_alice`,
      { method: 'POST' },
    );
    expect(accepted.status).toBe(200);
    expect(await read('/v1/me/organization_memberships')).toMatchObject({ response: { total_count: 2 } });
    expect(await read('/v1/me')).toMatchObject({
      response: { organization_memberships: [{ organization: { id: acme.id } }, { organization: { id: other.id } }] },
    });
    expect(await read('/v1/organizations/org_other/memberships')).toMatchObject({ response: { total_count: 2 } });
    expect(await read('/v1/client')).toMatchObject({
      response: {
        sessions: [
          {
            user: { organization_memberships: [{ organization: { id: acme.id } }, { organization: { id: other.id } }] },
          },
          { user: { organization_memberships: [{ id: 'mem_bob' }, { organization: { id: other.id } }] } },
        ],
      },
    });
  });

  it('leaves only the requesting user’s membership and updates subsequent client reads', async () => {
    seed();
    const response = await fetch(
      `${fapiUrl('/v1/me/organization_memberships/org_acme')}?_method=DELETE&_clerk_session_id=sess_bob`,
      { method: 'POST' },
    );
    expect(response.status).toBe(200);
    expect(await read('/v1/me/organization_memberships')).toMatchObject({
      response: { data: [{ id: 'mem_alice' }], total_count: 1 },
    });
    expect(await read('/v1/me/organization_memberships', 'sess_bob')).toMatchObject({
      response: { data: [{ organization: { id: other.id } }], total_count: 1 },
    });
    expect(await read('/v1/organizations/org_acme/memberships')).toMatchObject({
      response: { data: [{ id: 'mem_alice' }], total_count: 1 },
    });
  });
});
