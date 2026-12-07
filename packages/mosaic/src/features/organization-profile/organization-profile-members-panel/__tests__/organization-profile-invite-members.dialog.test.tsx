import { describe, expect, it, vi } from 'vitest';

import { click, query, render, type } from '../../../../__tests__/testing';
import { MosaicProvider } from '../../../../mosaic-provider';
import { useInviteMembersForm } from '../organization-profile-invite-members.controller';
import { OrganizationProfileInviteMembersDialog } from '../organization-profile-invite-members.dialog';
import type { InviteMembersInput } from '../organization-profile-invite-members.model';

function Harness({ send }: { send: (input: InviteMembersInput) => Promise<void> }) {
  const { invite } = useInviteMembersForm({
    roles: {
      roles: [
        { key: 'org:member', name: 'Member' },
        { key: 'org:admin', name: 'Admin' },
      ],
      hasRoleSetMigration: false,
    },
    defaultRole: 'org:member',
    errorFallback: 'Something went wrong.',
    send,
    onSent: vi.fn(),
  });
  return (
    <OrganizationProfileInviteMembersDialog
      open
      onOpenChange={vi.fn()}
      invite={invite}
    />
  );
}

describe('OrganizationProfileInviteMembersDialog', () => {
  it('blocks submitting until malformed emails are removed', async () => {
    const send = vi.fn(() => Promise.resolve());
    await render(
      <MosaicProvider>
        <Harness send={send} />
      </MosaicProvider>,
    );

    await type('preston@clerk.dev,nate,', query.textbox('Email'));
    expect(query.text('Remove invalid email addresses to continue')).toBeInTheDocument();
    await click(query.button('Send invites'));
    expect(send).not.toHaveBeenCalled();

    await click(query.button('Remove nate'));
    await click(query.button('Send invites'));
    expect(send).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ emailAddresses: ['preston@clerk.dev'], role: 'org:member' }),
    );
  });
});
