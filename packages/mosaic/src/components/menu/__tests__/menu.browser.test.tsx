import * as stylex from '@stylexjs/stylex';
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

  it('stays open while typing shrinks it away from the pointer resting on the input', async () => {
    const input = await openSubmenuWithPointer();
    const popup = submenuPopup(input);
    const top = popup.getBoundingClientRect().top;
    const rest = input.getBoundingClientRect();
    const pointer = { x: Math.round(rest.left + rest.width / 2), y: Math.round(rest.top + rest.height / 2) };

    await userEvent.keyboard('zo');
    await expect.poll(() => popup.getBoundingClientRect().top).toBeGreaterThan(top);
    await userEvent.hover(document.documentElement, { position: pointer });
    await new Promise(resolve => setTimeout(resolve, 300));

    expect(screen.getByRole('menuitem', { name: 'Assign' })).toHaveAttribute('data-open', '');
    expect(input).toHaveFocus();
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

describe('Menu filtering', () => {
  it('keeps the search row in place while the items under it scroll', async () => {
    await page.viewport(1024, 400);
    const names = Array.from({ length: 40 }, (_, index) => `Member ${index + 1}`);
    render(
      <MosaicProvider>
        <Menu.Root
          items={names}
          itemToStringLabel={name => name}
        >
          <Menu.Trigger>Assign</Menu.Trigger>
          <Menu.Popup>
            <Menu.InputGroup>
              <Menu.Input aria-label='Filter members' />
            </Menu.InputGroup>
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
      </MosaicProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Assign' }));
    const input = await screen.findByRole('searchbox', { name: 'Filter members' });
    const list = screen.getByRole('menu');
    const popup = screen.getByRole('dialog');
    await Promise.all(popup.getAnimations().map(animation => animation.finished));
    const top = input.getBoundingClientRect().top;

    list.scrollTop = 200;
    await expect.poll(() => list.scrollTop).toBeGreaterThan(0);

    expect(input.getBoundingClientRect().top).toBe(top);
  });

  it('hides a custom Clear element while the input is empty', async () => {
    render(
      <MosaicProvider>
        <Menu.Root
          items={people}
          itemToStringLabel={name => name}
        >
          <Menu.Trigger>Assign</Menu.Trigger>
          <Menu.Popup>
            <Menu.InputGroup>
              <Menu.Input aria-label='Filter people' />
              <Menu.Clear
                aria-label='Clear search'
                render={props => <button {...props} />}
              />
            </Menu.InputGroup>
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
      </MosaicProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Assign' }));
    const input = await screen.findByRole('searchbox', { name: 'Filter people' });
    const clear = screen.getByLabelText('Clear search');

    expect(getComputedStyle(clear).visibility).toBe('hidden');

    await userEvent.type(input, 'z');

    expect(getComputedStyle(clear).visibility).toBe('visible');
  });
});

describe('Menu scrolling', () => {
  function LongMenu() {
    return (
      <MosaicProvider>
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Popup>
            <Menu.Item label='First'>
              <Menu.Label>First</Menu.Label>
            </Menu.Item>
            <Menu.Separator />
            {Array.from({ length: 40 }, (_, index) => (
              <Menu.Item
                key={index}
                label={`Action ${index + 1}`}
              >
                <Menu.Label>{`Action ${index + 1}`}</Menu.Label>
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Root>
      </MosaicProvider>
    );
  }

  async function openLongMenu() {
    await page.viewport(1024, 400);
    render(<LongMenu />);
    await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
    const menu = await screen.findByRole('menu');
    const popup = menu.querySelector('.cl-menu-popup');
    const viewport = menu.querySelector('.cl-menu-viewport');
    if (!(popup instanceof HTMLElement) || !(viewport instanceof HTMLElement)) {
      throw new Error('No popup or viewport in the menu');
    }
    return { popup, viewport };
  }

  it('scrolls the items inside the viewport and leaves the popup unmasked', async () => {
    const { popup, viewport } = await openLongMenu();

    viewport.scrollTop = 200;
    await expect.poll(() => viewport.scrollTop).toBeGreaterThan(0);

    expect(popup.scrollTop).toBe(0);
    expect(getComputedStyle(popup).maskImage).toBe('none');
  });

  it('keeps rows and separators at full height when the items overflow', async () => {
    const { viewport } = await openLongMenu();
    const heights = screen.getAllByRole('menuitem').map(item => item.offsetHeight);

    expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight);
    expect(new Set(heights).size).toBe(1);
    expect(heights[0]).toBeGreaterThanOrEqual(24);
    expect(screen.getByRole('separator').getBoundingClientRect().height).toBeGreaterThan(0);
  });

  it('composes consumer xstyle onto the popup and items', async () => {
    await page.viewport(1024, 400);
    const caller = stylex.create({ popup: { marginTop: '8px' }, item: { paddingInlineStart: 0 } });
    render(
      <MosaicProvider>
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Popup xstyle={caller.popup}>
            <Menu.Item
              label='Sign out'
              xstyle={caller.item}
            >
              <Menu.Label>Sign out</Menu.Label>
            </Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      </MosaicProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
    const item = await screen.findByRole('menuitem', { name: 'Sign out' });
    const popup = item.closest('.cl-menu-popup');
    if (!(popup instanceof HTMLElement)) {
      throw new Error('No popup around the item');
    }

    expect(getComputedStyle(popup).marginTop).toBe('8px');
    expect(getComputedStyle(item).paddingLeft).toBe('0px');
  });
});
