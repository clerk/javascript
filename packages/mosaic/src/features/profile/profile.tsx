'use client';

import type { ReactNode } from 'react';

import { MosaicRoutingScope } from '../../routing/routing-scope';
import { mountPath } from '../../routing/slot';
import type { RoutingMode } from '../../routing/use-mosaic-location';
import type { APIKeysPageProps } from '../api-keys/api-keys.types';
import { organizationProfilePageIds } from '../organization-profile/organization-profile.layout';
import { useOrganizationProfileModel } from '../organization-profile/organization-profile.model';
import { OrganizationProfileProvider } from '../organization-profile/organization-profile.provider';
import type {
  OrganizationProfilePageId,
  OrganizationProfilePages,
  OrganizationProfileProps,
} from '../organization-profile/organization-profile.types';
import { OrganizationProfileView } from '../organization-profile/organization-profile.view';
import { OrganizationProfileApiKeysPanel } from '../organization-profile/organization-profile-api-keys-panel';
import { OrganizationProfileGeneralPanel } from '../organization-profile/organization-profile-general-panel';
import { OrganizationProfileMembersPanel } from '../organization-profile/organization-profile-members-panel/organization-profile-members-panel';
import { OrganizationProfileSecurityPanel } from '../organization-profile/organization-profile-security-panel/organization-profile-security-panel';
import { useProfilePagesController } from '../profile-pages/profile-pages.controller';
import { useMosaicProfile } from '../profile-pages/use-mosaic-profile';
import { useUserProfilePages } from '../switcher/switcher.pages';
import { ORGANIZATION_PAGE_PREFIX, userProfilePageIds } from '../user-profile/user-profile.layout';
import { UserProfileProvider } from '../user-profile/user-profile.provider';
import type { UserProfileProps } from '../user-profile/user-profile.types';
import type { UserProfileViewProps } from '../user-profile/user-profile.view';
import { UserProfileView } from '../user-profile/user-profile.view';
import { UserProfileApiKeysPanel } from '../user-profile/user-profile-api-keys-panel';
import { useUserProfileEmailLinkStatusController } from '../user-profile/user-profile-email-section/user-profile-email-link-status.controller';
import { UserProfileEmailLinkStatusView } from '../user-profile/user-profile-email-section/user-profile-email-link-status.view';
import { useUserProfileEmailLinkReturn } from '../user-profile/user-profile-email-section/user-profile-email-section.model';
import { UserProfileProfilePanel } from '../user-profile/user-profile-profile-panel';
import { UserProfileSecurityPanel } from '../user-profile/user-profile-security-panel';
import { useUserProfileUserModel } from '../user-profile/user-profile-user.model';
import type { CombinedProfileProps, ProfileProps } from './profile.types';

/**
 * The signed-in user's profile. `combined` lists the account's pages and then the active
 * Organization's, `user` the account's alone, and `organization` the active Organization's alone.
 * Without a `mode`, it follows `profile.combined` on `<UIProvider>`: `false` shows the account's
 * pages alone. It renders `fallback` until Clerk loads, and nothing at all when nobody is signed in
 * or, with `mode='organization'`, when there's no active Organization.
 *
 * @example
 * ```tsx
 * <Profile />
 * ```
 *
 * @example
 * `mode` narrows the profile. `<UserProfile />` and `<OrganizationProfile />` are the same as
 * `mode='user'` and `mode='organization'`.
 * ```tsx
 * <Profile mode='user' />
 * <Profile mode='organization' afterLeaveOrganizationUrl='/organizations' />
 * ```
 *
 * @example
 * `organizationProfileProps` adds your own pages to the Organization's group.
 * ```tsx
 * <Profile
 *   organizationProfileProps={{
 *     customPages: [{ path: 'audit', label: 'Audit log', icon: <ListIcon />, content: <AuditPage /> }],
 *   }}
 * />
 * ```
 */
export function Profile(props: ProfileProps): ReactNode {
  const provider = useMosaicProfile();

  if (props.mode === 'organization') {
    return (
      <OrganizationProfileSurface
        key={props.routing ?? provider.organizationProfileProps?.routing}
        {...withOrganizationDefaults(props, provider.organizationProfileProps)}
        path={props.path ?? provider.organizationProfileProps?.path}
        routing={props.routing ?? provider.organizationProfileProps?.routing}
        routingKey={props.routingKey ?? provider.organizationProfileProps?.routingKey}
      />
    );
  }

  const { mode = provider.combined === false ? 'user' : 'combined', ...ownProps } = props;
  const userProps = withUserDefaults(ownProps, provider.userProfileProps);

  if (mode === 'user') {
    return (
      <UserProfileSurface
        {...userProps}
        combined={false}
      />
    );
  }

  return (
    <UserProfileSurface
      {...userProps}
      organizationProfileProps={withOrganizationDefaults(
        ('organizationProfileProps' in ownProps ? ownProps.organizationProfileProps : undefined) ?? {},
        provider.organizationProfileProps,
      )}
      combined
    />
  );
}

function withUserDefaults(
  props: UserProfileProps,
  defaults: Pick<
    UserProfileProps,
    'customPages' | 'pageOrder' | 'additionalOAuthScopes' | 'apiKeysProps' | 'path' | 'routing' | 'routingKey'
  > = {},
): UserProfileProps {
  const {
    customPages = defaults.customPages,
    pageOrder = defaults.pageOrder,
    additionalOAuthScopes = defaults.additionalOAuthScopes,
    apiKeysProps = defaults.apiKeysProps,
    path = defaults.path,
    routing = defaults.routing,
    routingKey = defaults.routingKey,
    fallback,
  } = props;
  return { customPages, pageOrder, additionalOAuthScopes, apiKeysProps, path, routing, routingKey, fallback };
}

function withOrganizationDefaults<Props extends NonNullable<CombinedProfileProps['organizationProfileProps']>>(
  props: Props,
  defaults: NonNullable<CombinedProfileProps['organizationProfileProps']> = {},
): Props {
  const {
    customPages = defaults.customPages,
    pageOrder = defaults.pageOrder,
    apiKeysProps = defaults.apiKeysProps,
    afterLeaveOrganizationUrl = defaults.afterLeaveOrganizationUrl,
  } = props;
  return { ...props, customPages, pageOrder, apiKeysProps, afterLeaveOrganizationUrl };
}

export function UserProfileSurface({
  combined,
  organizationProfileProps,
  customPages,
  pageOrder,
  path,
  routing = 'virtual',
  routingKey,
  additionalOAuthScopes,
  fallback,
  apiKeysProps: { hide: hideAPIKeys = false, ...apiKeysProps } = {},
}: CombinedProfileProps & { combined: boolean }) {
  const model = useUserProfileUserModel();
  const builtInPages = useUserProfilePages();
  const emailLinkStatus = useUserProfileEmailLinkStatusController(useUserProfileEmailLinkReturn());

  if (emailLinkStatus) {
    return <UserProfileEmailLinkStatusView status={emailLinkStatus} />;
  }
  if (model.status === 'loading') {
    return fallback ?? null;
  }
  if (model.status === 'hidden') {
    return null;
  }

  const viewProps: AccountViewProps = {
    fallback,
    elevation: 'flush',
    path: mountPath(routing, path, '/user', combined ? 'Profile' : 'UserProfile'),
    routing,
    routingKey,
    name: combined ? 'Profile' : 'UserProfile',
    customPages,
    pageOrder,
    pages: {
      account: <UserProfileProfilePanel />,
      security: <UserProfileSecurityPanel />,
      apiKeys:
        builtInPages.includes('apiKeys') && !hideAPIKeys ? <UserProfileApiKeysPanel {...apiKeysProps} /> : undefined,
    },
  };

  return (
    <UserProfileProvider additionalOAuthScopes={additionalOAuthScopes}>
      {combined ? (
        <CombinedUserProfileView
          key={routing}
          {...viewProps}
          organizationProfileProps={organizationProfileProps}
        />
      ) : (
        <AccountUserProfileView
          key={routing}
          {...viewProps}
        />
      )}
    </UserProfileProvider>
  );
}

type AccountViewProps = Omit<UserProfileViewProps, 'activePage' | 'onPageChange' | 'organization'> & {
  path: string | undefined;
  routing: RoutingMode;
  routingKey: string | undefined;
  name: string;
  fallback: ReactNode;
};

function AccountUserProfileView({ path, routing, routingKey, name, fallback, ...viewProps }: AccountViewProps) {
  const { activePage, onPageChange, scope } = useProfilePagesController(userProfilePageIds(viewProps), {
    routing,
    path,
    routingKey,
    name,
  });

  if (activePage === undefined) {
    return fallback;
  }

  return (
    <MosaicRoutingScope scope={scope}>
      <UserProfileView
        {...viewProps}
        activePage={activePage}
        onPageChange={onPageChange}
      />
    </MosaicRoutingScope>
  );
}

function CombinedUserProfileView({
  path,
  routing,
  routingKey,
  name,
  fallback,
  organizationProfileProps: { customPages, pageOrder, apiKeysProps, afterLeaveOrganizationUrl } = {},
  ...viewProps
}: AccountViewProps & Pick<CombinedProfileProps, 'organizationProfileProps'>) {
  const model = useOrganizationProfileModel();
  const organization =
    model.status === 'ready'
      ? { pages: organizationProfilePanels(model.pages, apiKeysProps), customPages, pageOrder }
      : undefined;
  const pageIds = model.status === 'loading' ? undefined : userProfilePageIds({ ...viewProps, organization });
  const { activePage, onPageChange, scope } = useProfilePagesController(pageIds, {
    routing,
    path,
    routingKey,
    name,
    notFound: parts =>
      `${parts[0]}/` === ORGANIZATION_PAGE_PREFIX
        ? pageIds?.find(id => id.startsWith(ORGANIZATION_PAGE_PREFIX))
        : undefined,
  });

  if (activePage === undefined) {
    return fallback ?? null;
  }

  return (
    <OrganizationProfileProvider afterLeaveOrganizationUrl={afterLeaveOrganizationUrl}>
      <MosaicRoutingScope scope={scope}>
        <UserProfileView
          {...viewProps}
          activePage={activePage}
          onPageChange={onPageChange}
          organization={organization}
        />
      </MosaicRoutingScope>
    </OrganizationProfileProvider>
  );
}

export function OrganizationProfileSurface({
  customPages,
  pageOrder,
  path,
  routing = 'virtual',
  routingKey,
  afterLeaveOrganizationUrl,
  fallback,
  apiKeysProps,
}: OrganizationProfileProps) {
  const model = useOrganizationProfileModel();
  const pages = model.status === 'ready' ? organizationProfilePanels(model.pages, apiKeysProps) : undefined;
  const { activePage, onPageChange, scope } = useProfilePagesController(
    pages && organizationProfilePageIds({ pages, customPages, pageOrder }),
    {
      routing,
      path: mountPath(routing, path, '/organization', 'OrganizationProfile'),
      routingKey,
      name: 'OrganizationProfile',
    },
  );

  if (model.status === 'loading') {
    return fallback ?? null;
  }
  if (!pages) {
    return null;
  }
  if (activePage === undefined) {
    return fallback ?? null;
  }

  return (
    <OrganizationProfileProvider afterLeaveOrganizationUrl={afterLeaveOrganizationUrl}>
      <MosaicRoutingScope scope={scope}>
        <OrganizationProfileView
          elevation='flush'
          activePage={activePage}
          onPageChange={onPageChange}
          customPages={customPages}
          pageOrder={pageOrder}
          pages={pages}
        />
      </MosaicRoutingScope>
    </OrganizationProfileProvider>
  );
}

function organizationProfilePanels(
  available: readonly OrganizationProfilePageId[],
  { hide: hideAPIKeys = false, ...apiKeysProps }: APIKeysPageProps = {},
): OrganizationProfilePages {
  return {
    general: <OrganizationProfileGeneralPanel />,
    members: available.includes('members') ? <OrganizationProfileMembersPanel /> : undefined,
    security: available.includes('security') ? <OrganizationProfileSecurityPanel /> : undefined,
    apiKeys:
      available.includes('apiKeys') && !hideAPIKeys ? <OrganizationProfileApiKeysPanel {...apiKeysProps} /> : undefined,
  };
}
