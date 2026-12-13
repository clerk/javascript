import { Select } from '@clerk/mosaic/components/select';
import type { OAuthDeviceVerificationOutcome } from '@clerk/mosaic/features/oauth-device-verification/oauth-device-verification.types';
import { OAuthDeviceVerificationView } from '@clerk/mosaic/features/oauth-device-verification/oauth-device-verification.view';
import { useState } from 'react';

import type { StoryMeta } from '@/lib/types';

import { useOAuthDeviceVerificationFixture, VALID_USER_CODE } from './fixtures/oauth-device-verification';

export { default as __source } from './oauth-device-verification.stories?raw';

export const meta: StoryMeta = {
  group: 'Misc',
  status: 'wip',
  title: 'OAuthDeviceVerification',
  label: 'OAuth device verification',
  source: 'packages/mosaic/src/features/oauth-device-verification/oauth-device-verification.tsx',
};

const outcomes: { value: OAuthDeviceVerificationOutcome; label: string }[] = [
  { value: 'approved', label: 'Approved' },
  { value: 'alreadyApproved', label: 'Already approved' },
  { value: 'denied', label: 'Denied' },
  { value: 'alreadyDenied', label: 'Already denied' },
  { value: 'consumed', label: 'Consumed' },
  { value: 'alreadyDecided', label: 'Decided elsewhere' },
  { value: 'expired', label: 'Expired' },
  { value: 'rateLimited', label: 'Rate limited' },
  { value: 'error', label: 'Error' },
];

export function Default(_args: Record<string, unknown>) {
  const props = useOAuthDeviceVerificationFixture();
  return <OAuthDeviceVerificationView {...props} />;
}

export function InvalidCode(_args: Record<string, unknown>) {
  const props = useOAuthDeviceVerificationFixture({ initialUserCode: 'BCD-123' });
  return <OAuthDeviceVerificationView {...props} />;
}

export function Confirmation(_args: Record<string, unknown>) {
  const props = useOAuthDeviceVerificationFixture({ initialUserCode: VALID_USER_CODE, lookupDelay: 0 });
  return <OAuthDeviceVerificationView {...props} />;
}

export function Outcomes(_args: Record<string, unknown>) {
  const [outcome, setOutcome] = useState<OAuthDeviceVerificationOutcome>('approved');
  const props = useOAuthDeviceVerificationFixture({ outcome });
  return (
    <div style={{ display: 'grid', gap: 16, justifyItems: 'center' }}>
      <Select.Root
        items={outcomes}
        value={outcome}
        onValueChange={setOutcome}
      >
        <Select.Trigger aria-label='Outcome' />
        <Select.Popup />
      </Select.Root>
      <OAuthDeviceVerificationView {...props} />
    </div>
  );
}
