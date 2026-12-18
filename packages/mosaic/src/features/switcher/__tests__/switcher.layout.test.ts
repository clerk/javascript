import { describe, expect, it } from 'vitest';

import { leadBadge, leadOrganization, leadSelection, leadUser, resolveSwitcherLayout } from '../switcher.layout';
import type { SwitcherData, SwitcherMode, SwitcherModePriority } from '../switcher.types';

const alice = { sessionId: 'sess_1', userId: 'user_1', name: 'Alice Smith', identifier: 'alice@example.com' };
const bob = { sessionId: 'sess_2', userId: 'user_2', name: 'Bob Jones', identifier: 'bob@example.com' };
const foundry = { kind: 'membership', organizationId: 'org_1', name: 'Foundry' } as const;

function resolve(
  mode: SwitcherMode,
  data: Partial<SwitcherData> = {},
  modePriority: SwitcherModePriority = 'organization',
) {
  return resolveSwitcherLayout(mode, modePriority, {
    activeSession: alice,
    activeOrganization: foundry,
    hasOrganizations: true,
    memberships: [foundry],
    suggestions: [],
    invitations: [],
    additionalSessions: [bob],
    ...data,
  });
}

describe('resolveSwitcherLayout, where each action lands', () => {
  it('spreads them across the three slots below the header in combined mode', () => {
    expect(resolve('combined').actions).toEqual({
      organizationsFooter: ['createOrganization'],
      manage: ['settings', 'inviteMembers'],
      footer: ['switchAccount', 'signOut'],
    });
  });

  it('carries no account actions at all in organization mode', () => {
    expect(resolve('organization').actions).toEqual({
      organizationsFooter: ['createOrganization'],
      manage: ['settings', 'inviteMembers'],
      footer: [],
    });
  });

  it('takes the account actions into the manage group and the foot in user mode', () => {
    expect(resolve('user').actions).toEqual({
      organizationsFooter: [],
      manage: ['settings'],
      footer: ['switchAccount', 'signOut'],
    });
  });
});

describe('resolveSwitcherLayout, what the data settles', () => {
  it('leads with the active organization alone in organization mode', () => {
    const layout = resolve('organization');

    expect(layout.lead).toBe('organization');
    expect(layout.userBadge).toBe(false);
  });

  it('leads with the account where no organization is active', () => {
    const layout = resolve('combined', { activeOrganization: null });

    expect(layout.lead).toBe('user');
    expect(layout.actions.manage).toEqual(['settings']);
  });

  it('leads with no selection where no organization is active and personal is hidden', () => {
    const layout = resolve('organization', { activeOrganization: null, hidePersonal: true });

    expect(layout.lead).toBe('none');
    expect(layout.actions.manage).toEqual([]);
  });

  it('leads with the personal account, managing nothing, where no organization is active in organization mode', () => {
    const layout = resolve('organization', { activeOrganization: null });

    expect(layout.lead).toBe('personal');
    expect(layout.actions.manage).toEqual([]);
  });

  // With no second account the flyout would open onto one row, so the foot offers that row instead.
  it.each(['combined', 'user'] as const)(
    'collapses the foot to "Add account" in %s mode where there is one account',
    mode => {
      expect(resolve(mode, { additionalSessions: [] }).actions.footer).toEqual(['addAccount', 'signOut']);
    },
  );
});

describe('resolveSwitcherLayout, a combined surface', () => {
  it('leads with its active organization, badged with the user, inviting to that organization', () => {
    const layout = resolve('combined');

    expect(layout.lead).toBe('organization');
    expect(layout.userBadge).toBe(true);
    expect(layout.actions.manage).toEqual(['settings', 'inviteMembers']);
  });

  it('leads with the account alone where no organization is active, even with personal hidden', () => {
    const layout = resolve('combined', { activeOrganization: null, hidePersonal: true });

    expect(layout.lead).toBe('user');
    expect(layout.actions.manage).toEqual(['settings']);
  });
});

describe('resolveSwitcherLayout, a combined surface led by the account', () => {
  it('leads with the account inside its active organization, inviting to that organization', () => {
    const layout = resolve('combined', {}, 'user');

    expect(layout.lead).toBe('member');
    expect(layout.userBadge).toBe(false);
    expect(layout.actions.manage).toEqual(['settings', 'inviteMembers']);
  });

  it('leads with the account alone where no organization is active', () => {
    const layout = resolve('combined', { activeOrganization: null }, 'user');

    expect(layout.lead).toBe('user');
    expect(layout.actions.manage).toEqual(['settings']);
  });

  it('is ignored by the single-purpose modes', () => {
    expect(resolve('organization', {}, 'user').lead).toBe('organization');
    expect(resolve('user', {}, 'user').lead).toBe('user');
  });
});

describe('resolveSwitcherLayout, which sections render', () => {
  it('counts an invitation or a suggestion as something to list', () => {
    const invitation = {
      kind: 'invitation',
      id: 'inv_1',
      organizationId: 'org_2',
      organizationName: 'Other Co',
      status: 'pending',
    } as const;
    const data = { hasOrganizations: false, memberships: [], activeOrganization: null };

    expect(resolve('combined', data).showOrganizations).toBe(false);
    expect(resolve('combined', { ...data, invitations: [invitation] }).showOrganizations).toBe(true);
  });

  it('carries no organizations in user mode', () => {
    expect(resolve('user').showOrganizations).toBe(false);
  });
});

describe('leadSelection, what the trigger names and the header leads with', () => {
  const messages = { organizations: { notSelected: 'No organization selected' } };

  function select(mode: SwitcherMode, data: Partial<SwitcherData> = {}, modePriority?: SwitcherModePriority) {
    const session = { activeSession: alice, activeOrganization: foundry, ...data };
    return leadSelection({ ...session, layout: resolve(mode, data, modePriority) }, messages);
  }

  it('leads with the organization, carrying the account, on a combined surface', () => {
    const lead = select('combined');

    expect(lead).toMatchObject({ kind: 'organization', name: 'Foundry', shape: 'square' });
    expect(leadOrganization(lead)).toBe(foundry);
    expect(leadUser(lead)).toBe(alice);
    expect(leadBadge(lead)).toBeUndefined();
  });

  it('leads with the account, carrying its organization, where the account has priority', () => {
    const lead = select('combined', {}, 'user');

    expect(lead).toMatchObject({ kind: 'user', name: 'Alice Smith', shape: 'circle' });
    expect(leadOrganization(lead)).toBe(foundry);
    expect(leadBadge(lead)).toBe(foundry);
    expect(leadUser(lead)).toBeUndefined();
  });

  it('carries no account behind the organization in organization mode', () => {
    expect(leadUser(select('organization'))).toBeUndefined();
  });

  it('shows no organization where the account leads alone', () => {
    const lead = select('user');

    expect(lead).toMatchObject({ kind: 'user', name: 'Alice Smith' });
    expect(leadOrganization(lead)).toBeUndefined();
  });

  it('names no selection where no organization is active and personal is hidden', () => {
    expect(select('organization', { activeOrganization: null, hidePersonal: true })).toEqual({
      kind: 'none',
      name: 'No organization selected',
      shape: 'square',
    });
  });
});
