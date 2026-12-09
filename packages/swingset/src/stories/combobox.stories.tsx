'use client';

import { Avatar } from '@clerk/mosaic/components/avatar';
import { Combobox } from '@clerk/mosaic/components/combobox';
import { Field } from '@clerk/mosaic/components/field';
import { InputGroup } from '@clerk/mosaic/components/input-group';
import * as stylex from '@stylexjs/stylex';

import type { StoryMeta } from '@/lib/types';

const styles = stylex.create({
  fieldWidth: { width: 320 },
});

export { default as __source } from './combobox.stories?raw';

export const meta: StoryMeta = {
  group: 'Components',
  status: 'stable',
  title: 'Combobox',
  source: 'packages/mosaic/src/components/combobox/combobox.tsx',
};

export function Default() {
  const options = ['Apple', 'Apricot', 'Banana', 'Blackberry', 'Cherry', 'Fig', 'Grape', 'Pear', 'Plum'];

  return (
    <Combobox.Root
      items={options}
      itemToStringLabel={option => option}
    >
      <Field.Root xstyle={styles.fieldWidth}>
        <Field.Label>Fruit</Field.Label>
        <Combobox.InputGroup>
          <Combobox.Input placeholder='Search fruit…' />
          <InputGroup.End>
            <Combobox.Clear aria-label='Clear fruit' />
            <Combobox.Trigger aria-label='Toggle fruit options' />
          </InputGroup.End>
        </Combobox.InputGroup>
      </Field.Root>
      <Combobox.Popup>
        <Combobox.Empty>No fruit found</Combobox.Empty>
        <Combobox.Collection>
          {(option: string) => (
            <Combobox.Item
              key={option}
              value={option.toLowerCase()}
              label={option}
            >
              {option}
              <Combobox.ItemIndicator />
            </Combobox.Item>
          )}
        </Combobox.Collection>
      </Combobox.Popup>
    </Combobox.Root>
  );
}

export function Multiple() {
  const options = ['Apple', 'Apricot', 'Banana', 'Blackberry', 'Cherry', 'Fig', 'Grape', 'Pear', 'Plum'];

  return (
    <Combobox.Root
      multiple
      items={options}
      itemToStringLabel={option => option}
      defaultValue={['Apple', 'Cherry']}
    >
      <Field.Root xstyle={styles.fieldWidth}>
        <Field.Label>Fruits</Field.Label>
        <Combobox.Chips aria-label='Selected fruits'>
          <Combobox.Value>
            {(values: string[]) =>
              values.map(value => (
                <Combobox.Chip
                  key={value}
                  value={value}
                />
              ))
            }
          </Combobox.Value>
          <Combobox.Input placeholder='Add fruit…' />
        </Combobox.Chips>
      </Field.Root>
      <Combobox.Popup>
        <Combobox.SelectAll label='Select all fruits' />
        <Combobox.Separator />
        <Combobox.Empty>No fruit found</Combobox.Empty>
        <Combobox.Collection>
          {(option: string) => (
            <Combobox.Item
              key={option}
              value={option}
            >
              {option}
              <Combobox.ItemIndicator />
            </Combobox.Item>
          )}
        </Combobox.Collection>
      </Combobox.Popup>
    </Combobox.Root>
  );
}

export function MaxSelected() {
  const options = ['Apple', 'Apricot', 'Banana', 'Blackberry', 'Cherry', 'Fig', 'Grape', 'Pear', 'Plum'];

  return (
    <Combobox.Root
      multiple
      maxSelected={3}
      items={options}
      itemToStringLabel={option => option}
      defaultValue={['Apple', 'Cherry']}
    >
      <Field.Root xstyle={styles.fieldWidth}>
        <Field.Label>Fruits</Field.Label>
        <Combobox.Chips aria-label='Selected fruits'>
          <Combobox.Value>
            {(values: string[]) =>
              values.map(value => (
                <Combobox.Chip
                  key={value}
                  value={value}
                />
              ))
            }
          </Combobox.Value>
          <Combobox.Input placeholder='Add fruit…' />
        </Combobox.Chips>
        <Field.Description>Pick up to 3.</Field.Description>
      </Field.Root>
      <Combobox.Popup>
        <Combobox.Empty>No fruit found</Combobox.Empty>
        <Combobox.Collection>
          {(option: string) => (
            <Combobox.Item
              key={option}
              value={option}
            >
              {option}
              <Combobox.ItemIndicator />
            </Combobox.Item>
          )}
        </Combobox.Collection>
      </Combobox.Popup>
    </Combobox.Root>
  );
}

const ORGS = [
  { id: 'clerk', name: 'Clerk' },
  { id: 'vercel', name: 'Vercel' },
  { id: 'nextjs', name: 'Next.js' },
  { id: 'github', name: 'GitHub' },
  { id: 'facebook', name: 'React' },
];

function OrgAvatar({ org }: { org: (typeof ORGS)[number] }) {
  return (
    <Avatar.Root size='fit'>
      <Avatar.Image
        src={`https://github.com/${org.id}.png`}
        alt=''
      />
      <Avatar.Fallback>{org.name.slice(0, 1)}</Avatar.Fallback>
    </Avatar.Root>
  );
}

export function MultipleWithMedia() {
  return (
    <Combobox.Root
      multiple
      items={ORGS}
      itemToStringLabel={org => org.name}
      defaultValue={['clerk', 'vercel']}
    >
      <Field.Root xstyle={styles.fieldWidth}>
        <Field.Label>Organizations</Field.Label>
        <Combobox.Chips aria-label='Selected organizations'>
          <Combobox.Value>
            {(values: string[]) =>
              values
                .flatMap(id => ORGS.filter(org => org.id === id))
                .map(org => (
                  <Combobox.Chip
                    key={org.id}
                    value={org.id}
                  >
                    <Combobox.ChipMedia>
                      <OrgAvatar org={org} />
                    </Combobox.ChipMedia>
                    <Combobox.ChipLabel>{org.name}</Combobox.ChipLabel>
                  </Combobox.Chip>
                ))
            }
          </Combobox.Value>
          <Combobox.Input placeholder='Add organization…' />
        </Combobox.Chips>
      </Field.Root>
      <Combobox.Popup>
        <Combobox.Empty>No organization found</Combobox.Empty>
        <Combobox.Collection>
          {(org: (typeof ORGS)[number]) => (
            <Combobox.Item
              key={org.id}
              value={org.id}
            >
              <Combobox.Media>
                <OrgAvatar org={org} />
              </Combobox.Media>
              {org.name}
              <Combobox.ItemIndicator />
            </Combobox.Item>
          )}
        </Combobox.Collection>
      </Combobox.Popup>
    </Combobox.Root>
  );
}

export function Scrolling() {
  const options = Array.from({ length: 40 }, (_, index) => `Fruit ${index + 1}`);

  return (
    <Combobox.Root
      items={options}
      itemToStringLabel={option => option}
    >
      <Field.Root xstyle={styles.fieldWidth}>
        <Field.Label>Fruit</Field.Label>
        <Combobox.InputGroup>
          <Combobox.Input placeholder='Search fruit…' />
          <InputGroup.End>
            <Combobox.Clear aria-label='Clear fruit' />
            <Combobox.Trigger aria-label='Toggle fruit options' />
          </InputGroup.End>
        </Combobox.InputGroup>
      </Field.Root>
      <Combobox.Popup>
        <Combobox.Empty>No fruit found</Combobox.Empty>
        <Combobox.Collection>
          {(option: string) => (
            <Combobox.Item
              key={option}
              value={option.toLowerCase()}
              label={option}
            >
              {option}
              <Combobox.ItemIndicator />
            </Combobox.Item>
          )}
        </Combobox.Collection>
      </Combobox.Popup>
    </Combobox.Root>
  );
}

export function ItemParts() {
  const currencies = [
    { code: 'USD', name: 'US Dollar', symbol: '$' },
    { code: 'EUR', name: 'Euro', symbol: '€' },
    { code: 'GBP', name: 'British Pound', symbol: '£' },
    { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
    { code: 'CHF', name: 'Swiss Franc with a long name that truncates', symbol: '₣' },
  ];

  return (
    <Combobox.Root
      items={currencies}
      itemToStringLabel={currency => currency.name}
    >
      <Field.Root xstyle={styles.fieldWidth}>
        <Field.Label>Currency</Field.Label>
        <Combobox.InputGroup>
          <Combobox.Input placeholder='Search currencies…' />
          <InputGroup.End>
            <Combobox.Trigger aria-label='Toggle currency options' />
          </InputGroup.End>
        </Combobox.InputGroup>
      </Field.Root>
      <Combobox.Popup>
        <Combobox.Empty>No currency found</Combobox.Empty>
        <Combobox.Collection>
          {(currency: (typeof currencies)[number]) => (
            <Combobox.Item
              key={currency.code}
              value={currency.code}
              label={currency.name}
            >
              <Combobox.Media aria-hidden='true'>{currency.symbol}</Combobox.Media>
              <Combobox.Label>{currency.name}</Combobox.Label>
              <Combobox.Detail>{currency.code}</Combobox.Detail>
              <Combobox.ItemIndicator />
            </Combobox.Item>
          )}
        </Combobox.Collection>
      </Combobox.Popup>
    </Combobox.Root>
  );
}
