'use client';

import { Combobox } from '@clerk/mosaic/primitives/combobox';

import type { StoryMeta } from '@/lib/types';

export const meta: StoryMeta = {
  group: 'Primitives',
  status: 'stable',
  title: 'Combobox',
  source: 'packages/mosaic/src/primitives/combobox/index.ts',
};

const FRUITS = ['Apple', 'Banana', 'Cherry', 'Date', 'Elderberry', 'Fig'];

export function Default() {
  return (
    <Combobox.Root
      items={FRUITS}
      itemToStringLabel={fruit => fruit}
    >
      <Combobox.Input
        aria-label='Fruit'
        placeholder='Choose a fruit…'
      />
      <Combobox.Trigger aria-label='Toggle fruit options'>⌄</Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.Empty>No fruit found</Combobox.Empty>
            <Combobox.Collection>
              {(fruit: string) => (
                <Combobox.Item
                  key={fruit}
                  value={fruit}
                >
                  {fruit}
                  <Combobox.ItemIndicator>✓</Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.Collection>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

const chipsStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 4,
  padding: 4,
  width: 320,
  border: '1px solid currentColor',
  borderRadius: 6,
} as const;

const chipStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  paddingInline: 6,
  borderRadius: 4,
  background: 'rgb(127 127 127 / 20%)',
} as const;

export function Multiple() {
  return (
    <Combobox.Root
      multiple
      items={FRUITS}
      itemToStringLabel={fruit => fruit}
      openOnInputClick
    >
      <Combobox.Chips
        aria-label='Selected fruits'
        style={chipsStyle}
      >
        <Combobox.Value>
          {(values: string[]) =>
            values.map(fruit => (
              <Combobox.Chip
                key={fruit}
                value={fruit}
                style={chipStyle}
              >
                {fruit}
                <Combobox.ChipRemove aria-label={`Remove ${fruit}`}>×</Combobox.ChipRemove>
              </Combobox.Chip>
            ))
          }
        </Combobox.Value>
        <Combobox.Input
          aria-label='Fruits'
          placeholder='Add a fruit…'
          style={{ flex: 1, minWidth: 80, border: 0, outline: 'none', background: 'transparent' }}
        />
      </Combobox.Chips>
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.Empty>No fruit found</Combobox.Empty>
            <Combobox.Collection>
              {(fruit: string) => (
                <Combobox.Item
                  key={fruit}
                  value={fruit}
                >
                  {fruit}
                  <Combobox.ItemIndicator>✓</Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.Collection>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
