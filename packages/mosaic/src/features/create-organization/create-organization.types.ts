import type { CreateOrganizationProps as ClerkCreateOrganizationProps } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { CardElevationProps } from '../../components/card';

export interface CreateOrganizationValues {
  name: string;
  slug: string;
  logo: File | null;
}

export interface CreatedOrganization {
  organizationId: string;
  skipInvitations: boolean;
}

export interface CreateOrganizationInviteInput {
  emailAddresses: string[];
  role: string;
  onRejected: (emailAddresses: string[]) => void;
}

export type CreateOrganizationStep =
  | { step: 'create' }
  | { step: 'invite'; organizationId: string }
  | { step: 'sent'; organizationId: string };

/** Everything `<CreateOrganization />` takes: where to go once the organization exists, and whether to offer invitations first. */
export interface CreateOrganizationProps extends CardElevationProps {
  /**
   * Full URL or path to navigate to after the user creates an organization and finishes inviting
   * members. Takes a path with `:param` placeholders filled from the new organization, such as
   * `/orgs/:slug`, or a function that receives the organization and returns a URL. Falls back to the
   * URL set in your app's settings in the Clerk Dashboard.
   */
  afterCreateOrganizationUrl?: ClerkCreateOrganizationProps['afterCreateOrganizationUrl'];
  /**
   * When set to `true`, skips the step that invites members after an organization is created. When
   * unset, the step is skipped only when the organization can't have more than one member.
   */
  skipInvitationScreen?: ClerkCreateOrganizationProps['skipInvitationScreen'];
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in.
   */
  fallback?: ReactNode;
}
