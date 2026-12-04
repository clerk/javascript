import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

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

  it('caps a long value and cuts it with an ellipsis', () => {
    const long = 'example.com'.repeat(20);
    render(
      <MosaicProvider>
        <div style={{ width: 2000 }}>
          <Filter.Root
            fields={[{ id: 'email', label: 'Email', type: 'text' }]}
            defaultValue={[{ id: 'a', field: 'email', operator: 'contains', value: long }]}
          >
            <Filter.Bar />
          </Filter.Root>
        </div>
      </MosaicProvider>,
    );

    const value = screen.getByRole('button', { name: `Email value: ${long}` });
    const text = value.firstElementChild;

    expect(value.getBoundingClientRect().width).toBeLessThan(400);
    expect(text).not.toBeNull();
    expect(text && getComputedStyle(text).textOverflow).toBe('ellipsis');
    expect(text && text.scrollWidth > text.clientWidth).toBe(true);
  });

  it('returns focus to the value button when Apply is clicked', async () => {
    const user = userEvent.setup();
    render(
      <MosaicProvider>
        <Filter.Root
          fields={[{ id: 'email', label: 'Email', type: 'text' }]}
          defaultValue={[{ id: 'a', field: 'email', operator: 'contains', value: 'ada' }]}
        >
          <Filter.Bar />
        </Filter.Root>
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Email value: ada' }));
    const input = await screen.findByRole('textbox', { name: 'Email' });
    await user.type(input, 'm');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    const value = screen.getByRole('button', { name: 'Email value: adam' });
    await vi.waitFor(() => expect(document.activeElement).toBe(value));
  });

  it('moves focus to the new chip when a draft is applied', async () => {
    const user = userEvent.setup();
    render(
      <MosaicProvider>
        <Filter.Root fields={[{ id: 'email', label: 'Email', type: 'text' }]}>
          <Filter.Add />
          <Filter.Bar />
        </Filter.Root>
      </MosaicProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Add filter' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Email' }));
    const input = await screen.findByRole('textbox', { name: 'Email' });
    await user.type(input, 'ada');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    const value = screen.getByRole('button', { name: 'Email value: ada' });
    await vi.waitFor(() => expect(document.activeElement).toBe(value));
  });
});
