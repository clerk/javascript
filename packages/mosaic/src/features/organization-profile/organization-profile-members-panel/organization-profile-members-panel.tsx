import type { ReactNode } from 'react';

import { useInvitationsTableController } from './invitations-table-tab.controller';
import { useInvitationsTableModel } from './invitations-table-tab.model';
import { useMembersTableController, useMembersTableSearchController } from './members-table-tab.controller';
import { useMembersTableModel } from './members-table-tab.model';
import type { MembersRolesState } from './members-table-tab.types';
import { useInviteMembersController } from './organization-profile-invite-members.controller';
import { useMembersPanelAccessModel, useMembersPanelRolesModel } from './organization-profile-members-panel.model';
import type { OrganizationProfileMembersPanelViewProps } from './organization-profile-members-panel.view';
import { OrganizationProfileMembersPanelView } from './organization-profile-members-panel.view';
import { useRequestsTableController } from './requests-table-tab.controller';
import { useRequestsTableModel } from './requests-table-tab.model';

/** Everything `<OrganizationProfileMembersPanel />` takes. */
export interface OrganizationProfileMembersPanelProps {
  /** Rendered while Clerk loads. Nothing renders once Clerk answers that there is no active organization, or that the user may neither read nor manage its members. */
  fallback?: ReactNode;
}

/**
 * The Members page of `<OrganizationProfile />` on its own: the active organization's members, invitations and
 * membership requests, with ways to invite, change roles and remove members. It reads the organization and the
 * user's permissions from Clerk, so it takes no data, and shows only the tabs those permissions allow. It renders
 * `fallback` until Clerk answers, and nothing at all when no organization is active or the user can neither read
 * members nor manage invitations.
 *
 * @example
 * ```tsx
 * <OrganizationProfileMembersPanel />
 * ```
 */
export function OrganizationProfileMembersPanel({ fallback }: OrganizationProfileMembersPanelProps = {}) {
  const access = useMembersPanelAccessModel();
  if (access.status === 'loading') {
    return fallback ?? null;
  }
  if (access.status === 'hidden') {
    return null;
  }
  return (
    <ConnectedMembersPanel
      key={`${access.organizationId}:${access.sessionId}:${access.canReadMembers}:${access.canManageInvitations}:${access.canManageRequests}`}
      canReadMembers={access.canReadMembers}
      canManageInvitations={access.canManageInvitations}
      canManageRequests={access.canManageRequests}
    />
  );
}

function ConnectedMembersPanel({
  canReadMembers,
  canManageInvitations,
  canManageRequests,
}: {
  canReadMembers: boolean;
  canManageInvitations: boolean;
  canManageRequests: boolean;
}) {
  const roles = useMembersPanelRolesModel(canReadMembers || canManageInvitations);
  const model = useInvitationsTableModel();
  const invitations = useInvitationsTableController(model);
  const invite = useInviteMembersController({
    roles: roles.roles,
    defaultRole: roles.defaultRole,
    invite: model.invite,
  });
  const requestsModel = useRequestsTableModel(canManageRequests);
  const requests = useRequestsTableController(requestsModel);
  const panel = {
    invitations: canManageInvitations ? invitations : undefined,
    requests: canManageRequests ? requests : undefined,
    ...invite,
  };
  if (canReadMembers) {
    return (
      <ConnectedReadableMembersPanel
        roles={roles}
        {...panel}
      />
    );
  }
  return <OrganizationProfileMembersPanelView {...panel} />;
}

function ConnectedReadableMembersPanel({
  roles,
  ...panel
}: Omit<OrganizationProfileMembersPanelViewProps, 'members'> & { roles: MembersRolesState }) {
  const search = useMembersTableSearchController();
  const model = useMembersTableModel(search.query);
  const members = useMembersTableController(model, roles);
  return (
    <OrganizationProfileMembersPanelView
      members={{ ...members, ...search }}
      {...panel}
    />
  );
}
