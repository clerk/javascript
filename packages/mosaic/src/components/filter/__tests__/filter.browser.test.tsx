import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { MosaicProvider } from '../../../mosaic-provider';
import { Filter } from '../index';

afterEach(() => cleanup());

describe('Filter', () => {
  it('sizes the chips, Add filter and Clear filters to one height and text size', () => {
    render(
      <MosaicProvider>
        <Filter.Root
          fields={[{ id: 'role', label: 'Role', type: 'option', options: [{ value: 'admin', label: 'Admin' }] }]}
          defaultValue={[{ id: 'a', field: 'role', operator: 'isAnyOf', value: ['admin'] }]}
        >
          <Filter.Add />
          <Filter.Bar />
        </Filter.Root>
      </MosaicProvider>,
    );

    const add = screen.getByRole('button', { name: 'Add filter' });
    const clear = screen.getByRole('button', { name: 'Clear filters' });
    const chip = screen.getByRole('group', { name: 'Role is any of Admin' });
    const height = (element: Element) => element.getBoundingClientRect().height;
    const fontSize = (element: Element) => getComputedStyle(element).fontSize;

    expect(height(chip)).toBe(height(add));
    expect(height(clear)).toBe(height(add));
    expect(fontSize(chip)).toBe(fontSize(add));
  });
});
