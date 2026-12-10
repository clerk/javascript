import type { CheckboxProps } from '@clerk/mosaic/components/checkbox';
import { Checkbox } from '@clerk/mosaic/components/checkbox';
import { Field } from '@clerk/mosaic/components/field';
import { Input } from '@clerk/mosaic/components/input';

import type { StoryMeta } from '@/lib/types';

// Exposes this file's own source (via the `?raw` webpack rule) so each `<Story>` example
// renders a code footer with its function's source. See `StoryModule.__source`.
export { default as __source } from './checkbox.stories?raw';

export const meta: StoryMeta = {
  group: 'Components',
  status: 'stable',
  title: 'Checkbox',
  source: 'packages/mosaic/src/components/checkbox/checkbox.tsx',
  styles: {
    _variants: {
      size: { sm: {}, md: {} },
      indeterminate: { true: {}, false: {} },
      disabled: { true: {}, false: {} },
    },
    _defaultVariants: {
      size: 'md',
      indeterminate: 'false',
      disabled: 'false',
    },
  },
};

function knobsAsProps(props: Record<string, unknown>) {
  const { indeterminate, disabled, ...rest } = props;
  return {
    ...rest,
    indeterminate: indeterminate === true || indeterminate === 'true',
    disabled: disabled === true || disabled === 'true',
  } as unknown as CheckboxProps;
}

export function Default(props: Record<string, unknown>) {
  return (
    <Checkbox
      aria-label='Select row'
      {...knobsAsProps(props)}
    />
  );
}

export function States() {
  return (
    <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
      <Checkbox aria-label='Unchecked' />
      <Checkbox
        aria-label='Checked'
        defaultChecked
      />
      <Checkbox
        aria-label='Indeterminate'
        indeterminate
      />
      <Checkbox
        aria-label='Disabled'
        disabled
      />
      <Checkbox
        aria-label='Disabled checked'
        disabled
        defaultChecked
      />
    </div>
  );
}

export function Sizes() {
  return (
    <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
      <Checkbox
        aria-label='Small'
        size='sm'
        defaultChecked
      />
      <Checkbox
        aria-label='Medium'
        size='md'
        defaultChecked
      />
    </div>
  );
}

export function WithField() {
  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', gap: 16, width: 280, resize: 'horizontal', overflow: 'auto' }}
    >
      <Field.Root orientation='horizontal'>
        <Checkbox
          name='productUpdates'
          size='sm'
        />
        <Field.Label>Send me product updates, feature announcements, and occasional offers by email</Field.Label>
      </Field.Root>
      <Field.Root orientation='horizontal'>
        <Checkbox
          name='signOutOfOtherSessions'
          defaultChecked
        />
        <Field.Content>
          <Field.Label>Sign out of all other devices that may have used your old password</Field.Label>
          <Field.Description>You stay signed in on this device.</Field.Description>
        </Field.Content>
      </Field.Root>
    </div>
  );
}

export function RevealedContent() {
  return (
    <Field.Root orientation='horizontal'>
      <Checkbox defaultChecked />
      <Field.Content>
        <Field.Label>Limit membership</Field.Label>
        <Field.Description>Stop new members from joining once the limit is reached.</Field.Description>
        <Field.Details>
          <Field.Root>
            <Field.Label>Maximum members</Field.Label>
            <Input
              type='number'
              defaultValue={10}
            />
          </Field.Root>
        </Field.Details>
      </Field.Content>
    </Field.Root>
  );
}
