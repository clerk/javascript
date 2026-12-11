import type { OrganizationListProps as ClerkOrganizationListProps } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { CardElevationProps } from '../../components/card';

export interface OrganizationListMembership {
  kind: 'membership';
  organizationId: string;
  name: string;
  imageUrl?: string;
}

export interface OrganizationListInvitation {
  kind: 'invitation';
  id: string;
  organizationId: string;
  name: string;
  imageUrl?: string;
  status: 'pending' | 'accepted';
}

export interface OrganizationListSuggestion {
  kind: 'suggestion';
  id: string;
  organizationId: string;
  name: string;
  imageUrl?: string;
  status: 'pending' | 'accepted';
}

export interface OrganizationListPaging {
  ref: (element: HTMLElement | null) => void;
  hasMore: boolean;
}

export interface OrganizationListData {
  applicationName: string;
  renderBranding: boolean;
  hidePersonal: boolean;
  personalImageUrl?: string;
  organizationsLoading: boolean;
  memberships: OrganizationListMembership[];
  invitations: OrganizationListInvitation[];
  suggestions: OrganizationListSuggestion[];
  paging: OrganizationListPaging;
}

export const organizationListBusyKeys = {
  selectOrganization: (organizationId: string | null) => `select-org:${organizationId ?? 'personal'}`,
  acceptInvitation: (invitationId: string) => `accept-invitation:${invitationId}`,
  acceptSuggestion: (suggestionId: string) => `accept-suggestion:${suggestionId}`,
} as const;

/** Everything `<OrganizationList />` takes: where selecting or creating an organization lands, whether to list the personal account, and whether creating offers invitations. */
export interface OrganizationListProps extends CardElevationProps {
  /**
   * Full URL or path to navigate to after the user creates an organization and finishes inviting
   * members. Takes a path with `:param` placeholders filled from the new organization, such as
   * `/orgs/:slug`, or a function that receives the organization and returns a URL. Falls back to the
   * URL set in your app's settings in the Clerk Dashboard.
   */
  afterCreateOrganizationUrl?: ClerkOrganizationListProps['afterCreateOrganizationUrl'];
  /**
   * When set to `true`, skips the step that invites members after an organization is created. When
   * unset, the step is skipped only when the organization can't have more than one member.
   */
  skipInvitationScreen?: ClerkOrganizationListProps['skipInvitationScreen'];
  /**
   * Full URL or path to navigate to after the user picks an organization. Takes a path with `:param`
   * placeholders filled from the organization, such as `/orgs/:slug`, or a function that receives the
   * organization and returns a URL. When unset, the page stays where it is.
   */
  afterSelectOrganizationUrl?: ClerkOrganizationListProps['afterSelectOrganizationUrl'];
  /**
   * Full URL or path to navigate to after the user picks their personal account. Takes a path with
   * `:param` placeholders filled from the user, such as `/users/:id`, or a function that receives the
   * user and returns a URL. When unset, the page stays where it is.
   */
  afterSelectPersonalUrl?: ClerkOrganizationListProps['afterSelectPersonalUrl'];
  /**
   * When set to `true`, leaves the personal account out of the list, so only organizations can be
   * picked. The personal account is always hidden when your app requires every user to be in an
   * organization.
   *
   * @default false
   */
  hidePersonal?: ClerkOrganizationListProps['hidePersonal'];
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in.
   */
  fallback?: ReactNode;
}
