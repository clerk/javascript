import type { DisplayConfigResource } from '@clerk/shared/types';

import type { ApplicationLogoProps } from './application-logo';

export function applicationLogo(
  displayConfig: Pick<DisplayConfigResource, 'logoImageUrl' | 'applicationName' | 'homeUrl'>,
): ApplicationLogoProps | undefined {
  const { logoImageUrl, applicationName, homeUrl } = displayConfig;
  if (!logoImageUrl) {
    return undefined;
  }
  return homeUrl
    ? { src: logoImageUrl, alt: applicationName, href: homeUrl }
    : { src: logoImageUrl, alt: applicationName };
}
