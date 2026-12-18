import { cleanup } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { render } from '../../../__tests__/testing';
import { Select } from '..';

afterEach(() => cleanup());

const roles = [
  { value: 'all', label: 'All roles' },
  { value: 'admin', label: 'Admin' },
  { value: 'member', label: 'Member' },
];

const describedRoles = [
  { value: 'member', label: 'Member', description: 'Non-privileged permissions.' },
  { value: 'admin', label: 'Admin', description: 'Elevated permissions.' },
];

async function renderSelect(props?: Partial<Extract<React.ComponentProps<typeof Select.Root>, { multiple?: false }>>) {
  return render(
    <div style={{ paddingTop: 200 }}>
      <Select.Root
        items={roles}
        defaultValue='all'
        defaultOpen
        {...props}
      >
        <Select.Trigger placeholder='Choose a role' />
        <Select.Popup />
      </Select.Root>
    </div>,
  );
}

function positioner() {
  const element = document.querySelector('.cl-select-positioner');
  if (!(element instanceof HTMLElement)) {
    throw new Error('positioner not rendered');
  }
  return element;
}

describe('Select alignItemWithTrigger', () => {
  it('aligns the selected option over the trigger by default', async () => {
    await renderSelect();
    expect(positioner()).toHaveAttribute('data-side', 'none');
  });

  it('hangs below the trigger by default when any item has a description', async () => {
    await renderSelect({ items: describedRoles, defaultValue: 'member' });
    expect(positioner()).toHaveAttribute('data-side', 'bottom');
  });

  it('hangs below the trigger by default when multiple', async () => {
    await render(
      <div style={{ paddingTop: 200 }}>
        <Select.Root
          items={roles}
          multiple
          defaultValue={['admin']}
          defaultOpen
        >
          <Select.Trigger />
          <Select.Popup />
        </Select.Root>
      </div>,
    );
    expect(positioner()).toHaveAttribute('data-side', 'bottom');
  });

  it('lets an explicit alignItemWithTrigger override the derived default', async () => {
    await renderSelect({ items: describedRoles, defaultValue: 'member', alignItemWithTrigger: true });
    expect(positioner()).toHaveAttribute('data-side', 'none');
  });
});
