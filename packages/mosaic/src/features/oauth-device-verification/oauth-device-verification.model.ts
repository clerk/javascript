import { warnings } from '@clerk/shared/internal/clerk-js/warnings';
import { logger } from '@clerk/shared/logger';
import { useClerk, useOAuthDeviceVerification, useSession } from '@clerk/shared/react';
import type { OAuthDeviceVerificationInfo } from '@clerk/shared/types';

import { applicationLogo } from '../../blocks/application-logo';
import { useMosaicEnvironment } from '../../hooks/use-mosaic-environment';
import { useMosaicRouter } from '../../hooks/use-mosaic-router';
import { USER_ORG_READ_SCOPE } from '../oauth-consent/oauth-consent.utils';
import type { OAuthDeviceRequest, OAuthDeviceVerificationModel } from './oauth-device-verification.types';

export function useOAuthDeviceVerificationModel(): OAuthDeviceVerificationModel {
  const clerk = useClerk();
  const { isLoaded, session } = useSession();
  const environment = useMosaicEnvironment();
  const router = useMosaicRouter();
  const verification = useOAuthDeviceVerification();

  if (!isLoaded || !environment) {
    return { status: 'loading' };
  }
  if (!session) {
    if (clerk.instanceType === 'development') {
      logger.warnOnce(warnings.cannotRenderOAuthDeviceVerificationComponentWhenUserDoesNotExist);
    }
    return { status: 'hidden' };
  }

  const { user } = session;
  const { displayConfig, organizationSettings } = environment;

  const toRequest = (info: OAuthDeviceVerificationInfo): OAuthDeviceRequest => {
    const scopes = info.scopes.map(({ scope, description }) => ({ scope, description }));
    const organizations =
      organizationSettings.enabled && scopes.some(item => item.scope === USER_ORG_READ_SCOPE)
        ? user.organizationMemberships.map(membership => ({
            value: membership.organization.id,
            label: membership.organization.name,
            imageUrl: membership.organization.imageUrl,
          }))
        : [];
    return {
      status: info.status,
      oauthApplicationName: info.oauthApplicationName,
      oauthApplicationLogoUrl: info.oauthApplicationLogoUrl || undefined,
      scopes,
      organizations,
      defaultOrganizationId:
        (
          organizations.find(organization => organization.value === session.lastActiveOrganizationId) ??
          organizations[0]
        )?.value ?? null,
    };
  };

  return {
    status: 'ready',
    initialUserCode: router.getSearchParams().get('user_code') ?? '',
    identifier: user.primaryEmailAddress?.emailAddress || user.primaryPhoneNumber?.phoneNumber || '',
    applicationName: displayConfig.applicationName,
    applicationLogo: applicationLogo(displayConfig),
    applicationLogomarkUrl: displayConfig.logomarkImageUrl || undefined,
    applicationLogoUrl: displayConfig.logoImageUrl || undefined,
    renderBranding: displayConfig.branded,
    lookup: userCode => verification.lookup({ userCode }).then(toRequest),
    approve: async (userCode, organizationId) => {
      await verification.approve({ userCode, organizationId: organizationId ?? undefined });
    },
    deny: async userCode => {
      await verification.deny({ userCode });
    },
  };
}
