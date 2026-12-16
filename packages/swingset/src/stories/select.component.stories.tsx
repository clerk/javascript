import { Avatar } from '@clerk/mosaic/components/avatar';
import { Field } from '@clerk/mosaic/components/field';
import { Select } from '@clerk/mosaic/components/select';
import { Text } from '@clerk/mosaic/components/text';
import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import type { StoryMeta } from '@/lib/types';

// Exposes this file's own source (via the `?raw` webpack rule) so each `<Story>` example
// renders a code footer with its function's source. See `StoryModule.__source`.
export { default as __source } from './select.component.stories?raw';

const styles = stylex.create({ stack: { display: 'grid', gap: 8, maxWidth: 384 } });

export const meta: StoryMeta = {
  group: 'Components',
  status: 'stable',
  title: 'Select',
  source: 'packages/mosaic/src/components/select/select.tsx',
};

const roleFilters = [
  { value: 'all', label: 'All roles' },
  { value: 'admin', label: 'Admin' },
  { value: 'member', label: 'Member' },
];

/** The selected option opens over the trigger, like a native `<select>`. */
export function Default() {
  return (
    <Select.Root
      items={roleFilters}
      defaultValue='all'
    >
      <Select.Trigger />
      <Select.Popup />
    </Select.Root>
  );
}

const roles = [
  { value: 'member', label: 'Member', description: 'Role with non-privileged permissions in the organization.' },
  { value: 'admin', label: 'Admin', description: 'Role with elevated permissions in the organization.' },
];

/**
 * Rows with a description are taller than the trigger, so nothing in them could line up with it:
 * the list hangs below the trigger instead.
 */
export function Descriptions() {
  return (
    <Field.Root xstyle={styles.stack}>
      <Field.Label>Role</Field.Label>
      <Select.Root
        items={roles}
        defaultValue='member'
      >
        <Select.Trigger />
        <Select.Popup />
      </Select.Root>
    </Field.Root>
  );
}

const seats = [
  { value: 'admin', label: 'Admin' },
  { value: 'billing', label: 'Billing manager', description: 'No seats left.', disabled: true },
  { value: 'basic', label: 'Basic member' },
  { value: 'member', label: 'Member' },
];

/** The arrow keys reach the disabled row, but typing skips it. */
export function Disabled() {
  return (
    <Field.Root xstyle={styles.stack}>
      <Field.Label>Role</Field.Label>
      <Select.Root
        items={seats}
        defaultValue='admin'
      >
        <Select.Trigger />
        <Select.Popup />
      </Select.Root>
    </Field.Root>
  );
}

const organizations = [
  { value: 'acme', label: 'Acme Inc.', description: 'Owner', initials: 'AI' },
  { value: 'globex', label: 'Globex', description: 'Member', initials: 'GX' },
  { value: 'initech', label: 'Initech', initials: 'IN' },
];

export function Media() {
  const [value, setValue] = useState('acme');
  const selected = organizations.find(organization => organization.value === value);
  return (
    <Field.Root xstyle={styles.stack}>
      <Field.Label>Organization</Field.Label>
      <Select.Root
        items={organizations}
        value={value}
        onValueChange={setValue}
        alignItemWithTrigger={false}
      >
        <Select.Trigger>
          {selected ? (
            <Select.Media>
              <Avatar.Root
                shape='square'
                size='fit'
              >
                <Avatar.Fallback>{selected.initials}</Avatar.Fallback>
              </Avatar.Root>
            </Select.Media>
          ) : null}
          <Select.Value />
        </Select.Trigger>
        <Select.Popup>
          {organizations.map(organization => (
            <Select.Item
              key={organization.value}
              value={organization.value}
              label={organization.label}
            >
              <Select.Media>
                <Avatar.Root
                  shape='square'
                  size='fit'
                >
                  <Avatar.Fallback>{organization.initials}</Avatar.Fallback>
                </Avatar.Root>
              </Select.Media>
              <Select.Content>
                <Select.Label>{organization.label}</Select.Label>
                {organization.description ? <Select.Description>{organization.description}</Select.Description> : null}
              </Select.Content>
              <Select.ItemIndicator />
            </Select.Item>
          ))}
        </Select.Popup>
      </Select.Root>
    </Field.Root>
  );
}

const members = [
  { name: 'Preston Booth', email: 'preston@clerk.dev', role: 'member' },
  { name: 'Colin Sidoti', email: 'colin@clerk.dev', role: 'admin' },
];

/** The `ghost` trigger drops the border for a select that sits inside a table row. */
export function Ghost() {
  return (
    <div style={{ display: 'grid', maxWidth: 480 }}>
      {members.map(member => (
        <div
          key={member.email}
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr auto',
            alignItems: 'center',
            gap: 16,
            paddingBlock: 8,
            borderBlockEnd: '1px solid var(--cl-color-border-subtle)',
          }}
        >
          <div style={{ display: 'grid' }}>
            <Text>{member.name}</Text>
            <Text size='sm'>{member.email}</Text>
          </div>
          <Select.Root
            items={roles}
            defaultValue={member.role}
          >
            <Select.Trigger variant='ghost' />
            <Select.Popup />
          </Select.Root>
        </div>
      ))}
    </div>
  );
}

/** A `placeholder` fills the trigger until something is chosen. */
export function Placeholder() {
  return (
    <Select.Root items={roleFilters}>
      <Select.Trigger placeholder='Choose a role' />
      <Select.Popup />
    </Select.Root>
  );
}

/**
 * Inside a `Field` the trigger takes the field's id, state, and label and message relationships.
 * The label renders as a span that focuses the trigger, since a `<label>` would open it.
 */
export function WithField() {
  return (
    <Field.Root
      required
      invalid
      xstyle={styles.stack}
    >
      <Field.Label>Role</Field.Label>
      <Select.Root
        items={roleFilters}
        defaultValue='member'
      >
        <Select.Trigger />
        <Select.Popup />
      </Select.Root>
      <Field.Description>Applies to new members of the organization.</Field.Description>
      <Field.Error>Choose a role.</Field.Error>
    </Field.Root>
  );
}

export function Controlled() {
  const [value, setValue] = useState('member');

  return (
    <div style={{ display: 'grid', gap: 8, justifyItems: 'start' }}>
      <Select.Root
        items={roleFilters}
        value={value}
        onValueChange={setValue}
      >
        <Select.Trigger />
        <Select.Popup />
      </Select.Root>
      <Text size='sm'>Selected: {value}</Text>
    </div>
  );
}

const languages = [
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'python', label: 'Python' },
  { value: 'java', label: 'Java' },
  { value: 'csharp', label: 'C#' },
  { value: 'php', label: 'PHP' },
  { value: 'cpp', label: 'C++' },
  { value: 'rust', label: 'Rust' },
  { value: 'go', label: 'Go' },
  { value: 'swift', label: 'Swift' },
];

function renderLanguages(value: unknown[]) {
  if (value.length === 0) {
    return 'Select languages';
  }

  const firstLanguage = languages.find(language => language.value === value[0])?.label;
  const additionalLanguages = value.length > 1 ? ` (+${value.length - 1} more)` : '';
  return `${firstLanguage}${additionalLanguages}`;
}

/** Picking an option adds or removes it and keeps the list open. */
export function Multiple() {
  return (
    <Select.Root
      items={languages}
      multiple
      defaultValue={['javascript', 'typescript']}
    >
      <Select.Trigger>{renderLanguages}</Select.Trigger>
      <Select.Popup />
    </Select.Root>
  );
}

/** A select-all row selects every enabled option, shows a dash while only some are selected, and clears them all on a second press. */
export function SelectAll() {
  return (
    <Select.Root
      items={languages}
      multiple
      defaultValue={['javascript']}
    >
      <Select.Trigger>{renderLanguages}</Select.Trigger>
      <Select.Popup>
        <Select.SelectAll label='Select all' />
        <Select.Separator />
        {languages.map(language => (
          <Select.Item
            key={language.value}
            {...language}
          />
        ))}
      </Select.Popup>
    </Select.Root>
  );
}

export function MaxSelected() {
  return (
    <Field.Root xstyle={styles.stack}>
      <Field.Label>Languages</Field.Label>
      <Select.Root
        items={languages}
        multiple
        maxSelected={3}
        defaultValue={['javascript', 'typescript']}
      >
        <Select.Trigger>{renderLanguages}</Select.Trigger>
        <Select.Popup>
          <Select.SelectAll label='Select all' />
          <Select.Separator />
          {languages.map(language => (
            <Select.Item
              key={language.value}
              {...language}
            />
          ))}
        </Select.Popup>
      </Select.Root>
      <Field.Description>Pick up to 3.</Field.Description>
    </Field.Root>
  );
}

const timezones = Array.from({ length: 27 }, (_, index) => {
  const offset = index - 12;
  const sign = offset < 0 ? '-' : '+';
  return { value: `utc${sign}${Math.abs(offset)}`, label: `UTC${sign}${String(Math.abs(offset)).padStart(2, '0')}:00` };
});

/**
 * More rows than fit. The popup caps at the available height and the rows scroll inside it, with
 * the selected row still opened over the trigger.
 */
export function Overflowing() {
  return (
    <Select.Root
      items={timezones}
      defaultValue='utc+0'
    >
      <Select.Trigger />
      <Select.Popup />
    </Select.Root>
  );
}
