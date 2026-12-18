import type { CreateOrganizationProps as ClerkCreateOrganizationProps } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { CardElevationProps } from '../../components/card';
import type { Landing } from '../../utils/redirect';

export interface CreateOrganizationValues {
  name: string;
  slug: string;
  logo: File | null;
}

export interface CreatedOrganization {
  organizationId: string;
  skipInvitations: boolean;
  /** Where activating the organization took the page, when the caller navigates on its own. */
  landing?: Landing;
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

export interface CreateOrganizationProps extends CardElevationProps {
  /**
   * Full URL or path to navigate to after the user creates an Organization and finishes inviting
   * members. Takes a path with `:param` placeholders filled from the new Organization, such as
   * `/orgs/:slug`, or a function that receives the Organization and returns a URL. Defaults to the
   * URL set in your app's settings in the Clerk Dashboard.
   */
  afterCreateOrganizationUrl?: ClerkCreateOrganizationProps['afterCreateOrganizationUrl'];
  /**
   * When set to `true`, skips the step that invites members after the user creates an Organization.
   * When unset, it skips the step only when the Organization can't have more than one member.
   */
  skipInvitationScreen?: ClerkCreateOrganizationProps['skipInvitationScreen'];
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk loads if nobody is signed in.
   */
  fallback?: ReactNode;
}
