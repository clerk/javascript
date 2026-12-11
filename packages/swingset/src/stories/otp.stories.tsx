import { Otp } from '@clerk/mosaic/primitives/otp';

import type { StoryMeta } from '@/lib/types';

// Headless primitives ship no styles. This single demo renders the primitive raw, so it
// shows only what the primitive provides: one input over the drawn slots, and the `data-*`
// attributes each slot emits as you type, delete, paste or select. It is embedded once into
// the overview via `<Story>` in the MDX. There is no interactive knob canvas for headless
// primitives.

export const meta: StoryMeta = {
  group: 'Primitives',
  status: 'stable',
  title: 'OTP',
  source: 'packages/mosaic/src/primitives/otp/index.ts',
};

function Slots() {
  const { slots } = Otp.useOtp();
  return slots.map(slot => (
    <Otp.Slot
      key={slot.index}
      index={slot.index}
      style={{ width: 32, height: 40, display: 'grid', placeItems: 'center', border: '1px solid' }}
    />
  ));
}

export function Default() {
  return (
    <Otp.Root
      maxLength={6}
      style={{ display: 'flex', gap: 8 }}
    >
      <Otp.Input aria-label='Verification code' />
      <Slots />
    </Otp.Root>
  );
}
