import { applicationLogo } from '@clerk/mosaic/blocks/application-logo';
import { useOAuthDeviceVerificationController } from '@clerk/mosaic/features/oauth-device-verification/oauth-device-verification.controller';
import type {
  OAuthDeviceRequest,
  OAuthDeviceVerificationOutcome,
  OAuthDeviceVerificationReadyModel,
} from '@clerk/mosaic/features/oauth-device-verification/oauth-device-verification.types';
import { OAuthDeviceVerificationView } from '@clerk/mosaic/features/oauth-device-verification/oauth-device-verification.view';
import { useMessages } from '@clerk/mosaic/localization';
import { useState } from 'react';

import type { StoryMeta } from '@/lib/types';

export { default as __source } from './oauth-device-verification.stories?raw';

export const meta: StoryMeta = {
  group: 'Misc',
  status: 'wip',
  title: 'OAuthDeviceVerification',
  label: 'OAuth device verification',
  source: 'packages/mosaic/src/features/oauth-device-verification/oauth-device-verification.tsx',
};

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

const VALID_USER_CODE = 'BCDF-GHJK';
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

interface HarnessProps {
  initialUserCode?: string;
  lookupDelay?: number;
  outcome?: OAuthDeviceVerificationOutcome;
}

function fakeModel({ initialUserCode = '', lookupDelay = 800 }: HarnessProps): OAuthDeviceVerificationReadyModel {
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

function Harness(props: HarnessProps) {
  const [model] = useState(() => fakeModel(props));
  const messages = useMessages('oauthDeviceVerification');
  const viewProps = useOAuthDeviceVerificationController(model, messages);
  return (
    <OAuthDeviceVerificationView
      {...viewProps}
      step={props.outcome ?? viewProps.step}
    />
  );
}

export function Default(_args: Record<string, unknown>) {
  return <Harness />;
}

export function InvalidCode(_args: Record<string, unknown>) {
  return <Harness initialUserCode='BCD-123' />;
}

export function Confirmation(_args: Record<string, unknown>) {
  return (
    <Harness
      initialUserCode={VALID_USER_CODE}
      lookupDelay={0}
    />
  );
}

export function Approved(_args: Record<string, unknown>) {
  return <Harness outcome='approved' />;
}

export function Denied(_args: Record<string, unknown>) {
  return <Harness outcome='denied' />;
}

export function Expired(_args: Record<string, unknown>) {
  return <Harness outcome='expired' />;
}
