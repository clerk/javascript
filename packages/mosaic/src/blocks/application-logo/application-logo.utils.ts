import type { DisplayConfigResource } from '@clerk/shared/types';

import type { ApplicationLogoProps } from './application-logo';

export type ApplicationLogoDisplayConfig = Pick<
  DisplayConfigResource,
  'logoImageUrl' | 'applicationName' | 'homeUrl'
> & {
  logoImageWidth?: number | null;
  logoImageHeight?: number | null;
};

export function applicationLogo(displayConfig: ApplicationLogoDisplayConfig): ApplicationLogoProps | undefined {
  const { logoImageUrl, applicationName, homeUrl, logoImageWidth, logoImageHeight } = displayConfig;
  if (!logoImageUrl) {
    return undefined;
  }
  return {
    src: logoImageUrl,
    alt: applicationName,
    ...(homeUrl ? { href: homeUrl } : {}),
    ...(logoImageWidth && logoImageHeight ? { width: logoImageWidth, height: logoImageHeight } : {}),
  };
}
