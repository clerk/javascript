import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import { MosaicProvider } from '../../../mosaic-provider';
import { Menu } from '../index';

afterEach(() => cleanup());

const people = ['Colin Sidoti', 'Braden Wiggins', 'José Martínez', 'Zoë Fischer', 'Nikos Douvlis', 'Laura Beatris'];

function FilteringSubmenu() {
  return (
    <MosaicProvider>
      <div style={{ height: 250 }} />
      <Menu.Root>
        <Menu.Trigger>Issue</Menu.Trigger>
        <Menu.Popup>
          <Menu.Item label='Rename'>
            <Menu.Label>Rename</Menu.Label>
          </Menu.Item>
          <Menu.Root
            items={people}
            itemToStringLabel={name => name}
          >
            <Menu.Trigger>Assign</Menu.Trigger>
            <Menu.Popup>
              <Menu.InputGroup>
                <Menu.Input
                  aria-label='Filter people'
                  size={30}
                />
                <Menu.Clear aria-label='Clear search' />
              </Menu.InputGroup>
              <Menu.Empty>No people found</Menu.Empty>
              <Menu.List>
                <Menu.Collection>
                  {(name: string) => (
                    <Menu.Item
                      key={name}
                      label={name}
                    >
                      <Menu.Label>{name}</Menu.Label>
                    </Menu.Item>
                  )}
                </Menu.Collection>
              </Menu.List>
            </Menu.Popup>
          </Menu.Root>
        </Menu.Popup>
      </Menu.Root>
    </MosaicProvider>
  );
}

async function openSubmenuWithPointer() {
  render(<FilteringSubmenu />);
  await userEvent.click(screen.getByRole('button', { name: 'Issue' }));
  await userEvent.hover(await screen.findByRole('menuitem', { name: 'Assign' }));
  const input = await screen.findByRole('searchbox', { name: 'Filter people' });
  await userEvent.click(input);
  return input;
}

function submenuPopup(input: HTMLElement) {
  const popup = input.closest('[data-side]');
  if (!(popup instanceof HTMLElement)) {
    throw new Error('No positioner around the submenu input');
  }
  return popup;
}

describe('Menu filtering in a submenu', () => {
  beforeEach(async () => {
    await page.viewport(1024, 400);
  });

  it('flips to end-align with its trigger when it overflows, and keeps that alignment while filtering', async () => {
    const input = await openSubmenuWithPointer();
    const popup = submenuPopup(input);
    const trigger = screen.getByRole('menuitem', { name: 'Assign' });
    const gap = () => popup.getBoundingClientRect().bottom - trigger.getBoundingClientRect().bottom;
    const opened = gap();

    await userEvent.keyboard('zo');
    await expect.poll(() => screen.queryByRole('menuitem', { name: 'Colin Sidoti' })).toBeNull();

    expect(Math.abs(opened)).toBeLessThanOrEqual(4);
    expect(gap()).toBe(opened);
  });

  it('keeps its width, both menus open and focus in the input when Clear is clicked', async () => {
    await page.viewport(1024, 800);
    const input = await openSubmenuWithPointer();
    const popup = submenuPopup(input);
    const width = popup.getBoundingClientRect().width;
    await userEvent.keyboard('zo');

    await userEvent.click(await screen.findByRole('button', { name: 'Clear search' }));
    await new Promise(resolve => setTimeout(resolve, 300));

    expect(popup.getBoundingClientRect().width).toBe(width);
    expect(screen.queryByRole('menuitem', { name: 'Colin Sidoti' })).not.toBeNull();
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
    expect(screen.getByRole('menuitem', { name: 'Assign' })).toHaveAttribute('data-open', '');
  });

  it('grows back to its first height once the query clears', async () => {
    const input = await openSubmenuWithPointer();
    const popup = submenuPopup(input);
    const before = popup.getBoundingClientRect().height;

    await userEvent.keyboard('zo');
    await expect.poll(() => popup.getBoundingClientRect().height).toBeLessThan(before);
    await userEvent.keyboard('{Backspace}{Backspace}');

    await expect.poll(() => popup.getBoundingClientRect().height).toBe(before);
  });
});
