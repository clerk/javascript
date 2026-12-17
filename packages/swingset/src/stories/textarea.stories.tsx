import { Field } from '@clerk/mosaic/components/field';
import { Textarea } from '@clerk/mosaic/components/textarea';

import type { StoryMeta } from '@/lib/types';

export { default as __source } from './textarea.stories?raw';

export const meta: StoryMeta = {
  group: 'Components',
  title: 'Textarea',
  source: 'packages/mosaic/src/components/textarea/textarea.tsx',
  styles: {
    _variants: { size: { sm: {}, md: {}, lg: {} } },
    _defaultVariants: { size: 'md' },
  },
};

export function Default(props: Record<string, unknown>) {
  return (
    <Textarea
      {...props}
      aria-label='Notes'
      placeholder='Add notes…'
    />
  );
}

export function Certificate() {
  return (
    <div style={{ width: '100%', maxWidth: 540 }}>
      <Field.Root>
        <Field.Label>X.509 Certificate</Field.Label>
        <Textarea
          spellCheck={false}
          placeholder='Paste your certificate'
        />
      </Field.Root>
    </div>
  );
}
