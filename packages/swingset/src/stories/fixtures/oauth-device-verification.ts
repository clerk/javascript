import { applicationLogo } from '@clerk/mosaic/blocks/application-logo';
import { useOAuthDeviceVerificationController } from '@clerk/mosaic/features/oauth-device-verification/oauth-device-verification.controller';
import type {
  OAuthDeviceRequest,
  OAuthDeviceVerificationOutcome,
  OAuthDeviceVerificationReadyModel,
  OAuthDeviceVerificationViewProps,
} from '@clerk/mosaic/features/oauth-device-verification/oauth-device-verification.types';
import { useMessages } from '@clerk/mosaic/localization';
import { useState } from 'react';

const svgDataUrl = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;

const APPLICATION_LOGO_URL = svgDataUrl(
  "<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'><rect width='64' height='64' rx='14' fill='#6c47ff'/><path d='M20 46 32 18l12 28M24 37h16' fill='none' stroke='#fff' stroke-width='6' stroke-linecap='round' stroke-linejoin='round'/></svg>",
);

const DEVICE_APPLICATION_LOGO_URL = svgDataUrl(
  "<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'><rect width='64' height='64' rx='14' fill='#0f172a'/><path d='m18 24 10 8-10 8M34 42h12' fill='none' stroke='#22d3ee' stroke-width='5' stroke-linecap='round' stroke-linejoin='round'/></svg>",
);

const organizationImageUrl = (fill: string) =>
  svgDataUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'><rect width='64' height='64' fill='${fill}'/></svg>`,
  );

export const VALID_USER_CODE = 'BCDF-GHJK';

const settleAfter = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

const pendingRequest: OAuthDeviceRequest = {
  status: 'pending',
  oauthApplicationName: 'Example CLI',
  oauthApplicationLogoUrl: DEVICE_APPLICATION_LOGO_URL,
  scopes: [
    { scope: 'profile', description: 'Read your name and profile image' },
    { scope: 'email', description: 'Read your email address' },
    { scope: 'user:org:read', description: 'Read your organizations' },
    { scope: 'offline_access', description: null },
  ],
  organizations: [
    { value: 'org_1', label: 'Acme Inc', imageUrl: organizationImageUrl('#f59e0b') },
    { value: 'org_2', label: 'Globex', imageUrl: organizationImageUrl('#10b981') },
  ],
  defaultOrganizationId: 'org_1',
};

export interface OAuthDeviceVerificationFixtureOptions {
  initialUserCode?: string;
  lookupDelay?: number;
  outcome?: OAuthDeviceVerificationOutcome;
}

function fakeModel({
  initialUserCode = '',
  lookupDelay = 800,
}: OAuthDeviceVerificationFixtureOptions): OAuthDeviceVerificationReadyModel {
  return {
    status: 'ready',
    initialUserCode,
    identifier: 'cameron@example.com',
    applicationName: 'Acme Co',
    applicationLogo: applicationLogo({
      logoImageUrl: APPLICATION_LOGO_URL,
      applicationName: 'Acme Co',
      homeUrl: 'https://example.com',
    }),
    applicationLogoUrl: APPLICATION_LOGO_URL,
    renderBranding: true,
    lookup: async () => {
      await settleAfter(lookupDelay);
      return pendingRequest;
    },
    approve: () => settleAfter(800),
    deny: () => settleAfter(800),
  };
}

export function useOAuthDeviceVerificationFixture(
  options: OAuthDeviceVerificationFixtureOptions = {},
): OAuthDeviceVerificationViewProps {
  const [model] = useState(() => fakeModel(options));
  const messages = useMessages('oauthDeviceVerification');
  const props = useOAuthDeviceVerificationController(model, messages);
  if (!options.outcome) {
    return props;
  }
  return { ...props, step: options.outcome, onReset: options.outcome === 'error' ? () => {} : undefined };
}
