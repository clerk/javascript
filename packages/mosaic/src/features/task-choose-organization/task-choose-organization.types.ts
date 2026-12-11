import type { TaskChooseOrganizationProps as ClerkTaskChooseOrganizationProps } from '@clerk/shared/types';
import type { ReactNode } from 'react';

import type { CardElevationProps } from '../../components/card';

import type { ApplicationLogoProps } from '../../blocks/application-logo';
import type { OrganizationListData } from '../organization-list/organization-list.types';

export interface TaskChooseOrganizationAdvisory {
  organizationName: string;
  organizationDomain: string;
}

export interface TaskChooseOrganizationData extends Pick<
  OrganizationListData,
  'renderBranding' | 'organizationsLoading' | 'memberships' | 'invitations' | 'suggestions' | 'paging'
> {
  applicationLogo?: ApplicationLogoProps;
  identifier?: string;
  exclusiveOrganizationId: string | null;
  creationDefaults?: { name: string; slug: string };
  advisory?: TaskChooseOrganizationAdvisory;
}

export type TaskChooseOrganizationStep = 'choose' | 'create' | 'unavailable';

/** Everything `<TaskChooseOrganization />` takes: where to go once the session has no tasks left. */
export interface TaskChooseOrganizationProps extends CardElevationProps {
  /**
   * Full URL or path to send the user to once their session has no tasks left. If another task is
   * still waiting, the user goes to that task first.
   */
  redirectUrlComplete: ClerkTaskChooseOrganizationProps['redirectUrlComplete'];
  /**
   * Rendered while Clerk loads. Nothing renders once Clerk answers that nobody is signed in.
   */
  fallback?: ReactNode;
}
