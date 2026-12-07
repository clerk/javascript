import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DirectionProvider } from '../direction-provider';
import { Popover } from '../popover';
import { axe } from '../test-utils/axe';
import { Menu } from './index';

afterEach(() => cleanup());

describe('Menu', () => {
  describe('ARIA attributes', () => {
    it('keeps the trigger/menu aria-controls pairing intact when a custom id is passed to the positioner', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner
            id='consumer-custom-id'
            data-testid='menu-positioner'
          >
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));

      const trigger = screen.getByText('Actions');
      const positioner = document.querySelector('[data-testid="menu-positioner"]');

      // The menu id is owned by floating-ui: a consumer-supplied id must not
      // override it, or the trigger's aria-controls pairing would silently break.
      expect(positioner).not.toHaveAttribute('id', 'consumer-custom-id');
      expect(trigger.getAttribute('aria-controls')).toBe(positioner?.getAttribute('id'));
    });
  });

  describe('open/close', () => {
    it('opens on trigger click', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));

      expect(screen.getByText('Cut')).toBeInTheDocument();
      expect(screen.getByText('Actions')).toHaveAttribute('data-open', '');
    });

    it('lets a mouse press focus the trigger as it opens', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );
      const onFocus = vi.fn();
      screen.getByText('Actions').addEventListener('focus', onFocus);

      await user.pointer({ keys: '[MouseLeft>]', target: screen.getByText('Actions') });

      expect(onFocus).toHaveBeenCalled();
      expect(screen.getByText('Cut')).toBeInTheDocument();
    });

    it('closes on trigger click when open', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await user.click(screen.getByText('Actions'));

      expect(screen.getByText('Actions')).toHaveAttribute('data-closed', '');
    });

    it('closes on Escape', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await user.keyboard('{Escape}');

      expect(screen.getByText('Actions')).toHaveAttribute('data-closed', '');
    });

    it('closes when item is clicked', async () => {
      const onClick = vi.fn();
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item
                label='Cut'
                onClick={onClick}
              >
                Cut
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await user.click(screen.getByText('Cut'));

      expect(onClick).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Actions')).toHaveAttribute('data-closed', '');
    });

    it('does not close on item click when closeOnClick=false', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item
                label='Toggle'
                closeOnClick={false}
              >
                Toggle
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await user.click(screen.getByText('Toggle'));

      expect(screen.getByText('Actions')).toHaveAttribute('data-open', '');
    });

    it('calls onOpenChange', async () => {
      const onOpenChange = vi.fn();
      const user = userEvent.setup();
      render(
        <Menu.Root onOpenChange={onOpenChange}>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      expect(onOpenChange).toHaveBeenCalledWith(true);
    });
    it('renders nothing into a portal while closed', () => {
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item label='Cut'>Cut</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      expect(document.body.childElementCount).toBe(1);
    });
  });

  describe('item interaction', () => {
    it('fires onClick on item click', async () => {
      const onClick = vi.fn();
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item
                label='Cut'
                onClick={onClick}
              >
                Cut
              </Menu.Item>
              <Menu.Item label='Copy'>Copy</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await user.click(screen.getByText('Cut'));

      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('items are buttons with role=menuitem that never submit a surrounding form', async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
      render(
        <form onSubmit={onSubmit}>
          <Menu.Root>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item label='Cut'>Cut</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Root>
        </form>,
      );

      await user.click(screen.getByText('Actions'));
      const item = screen.getByText('Cut');
      expect(item.tagName).toBe('BUTTON');
      expect(item).toHaveAttribute('role', 'menuitem');

      await user.click(item);

      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('typeaheads by the label rather than the text, and skips disabled items', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
              <Menu.Item
                label='Rename'
                disabled
              >
                Rename
              </Menu.Item>
              <Menu.Item label='Redo'>Edit again</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );
      await user.click(screen.getByText('Actions'));
      await user.keyboard('{ArrowDown}');

      await user.keyboard('r');

      expect(screen.getByRole('menuitem', { name: 'Edit again' })).toHaveFocus();
    });
  });

  describe('checkbox and radio items', () => {
    function Checkable({
      checked,
      onCheckedChange,
      value,
      onValueChange,
      groupDisabled,
      itemDisabled,
      closeOnClick,
      keepMounted,
    }: {
      checked?: boolean;
      onCheckedChange?: (checked: boolean) => void;
      value?: string;
      onValueChange?: (value: string) => void;
      groupDisabled?: boolean;
      itemDisabled?: boolean;
      closeOnClick?: boolean;
      keepMounted?: boolean;
    }) {
      return (
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Edit'>Edit</Menu.Item>
              <Menu.CheckboxItem
                label='Archived'
                checked={checked}
                onCheckedChange={onCheckedChange}
                disabled={itemDisabled}
                closeOnClick={closeOnClick}
              >
                Archived
                <Menu.CheckboxItemIndicator
                  data-testid='archived-indicator'
                  keepMounted={keepMounted}
                />
              </Menu.CheckboxItem>
              <Menu.RadioGroup
                aria-label='Sort'
                defaultValue={value === undefined ? 'name' : undefined}
                value={value}
                onValueChange={onValueChange}
                disabled={groupDisabled}
              >
                <Menu.RadioItem
                  label='Name'
                  value='name'
                >
                  Name
                  <Menu.RadioItemIndicator data-testid='name-indicator' />
                </Menu.RadioItem>
                <Menu.RadioItem
                  label='Date'
                  value='date'
                  closeOnClick={closeOnClick}
                >
                  Date
                  <Menu.RadioItemIndicator data-testid='date-indicator' />
                </Menu.RadioItem>
              </Menu.RadioGroup>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>
      );
    }

    async function open(ui: React.ReactElement) {
      const user = userEvent.setup();
      render(ui);
      await user.click(screen.getByText('Actions'));
      return user;
    }

    it('toggles a checkbox item by click, Enter and Space, and keeps the menu open', async () => {
      const onCheckedChange = vi.fn();
      const user = await open(<Checkable onCheckedChange={onCheckedChange} />);
      const item = screen.getByRole('menuitemcheckbox', { name: 'Archived' });
      expect(item).toHaveAttribute('aria-checked', 'false');

      await user.click(item);
      expect(item).toHaveAttribute('aria-checked', 'true');
      expect(item).toHaveAttribute('data-checked', '');
      expect(onCheckedChange).toHaveBeenLastCalledWith(true);

      item.focus();
      await user.keyboard('{Enter}');
      expect(item).toHaveAttribute('aria-checked', 'false');
      expect(item).toHaveAttribute('data-unchecked', '');

      await user.keyboard(' ');
      expect(item).toHaveAttribute('aria-checked', 'true');
      expect(onCheckedChange).toHaveBeenCalledTimes(3);
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    it('leaves a controlled checkbox item to its owner', async () => {
      const onCheckedChange = vi.fn();
      const user = await open(
        <Checkable
          checked
          onCheckedChange={onCheckedChange}
        />,
      );
      const item = screen.getByRole('menuitemcheckbox', { name: 'Archived' });

      await user.click(item);

      expect(onCheckedChange).toHaveBeenCalledWith(false);
      expect(item).toHaveAttribute('aria-checked', 'true');
    });

    it('checks one radio item in its group and keeps the menu open', async () => {
      const onValueChange = vi.fn();
      const user = await open(<Checkable onValueChange={onValueChange} />);
      expect(screen.getByRole('group', { name: 'Sort' })).not.toHaveAttribute('aria-disabled');
      const name = screen.getByRole('menuitemradio', { name: 'Name' });
      const date = screen.getByRole('menuitemradio', { name: 'Date' });
      expect(name).toHaveAttribute('aria-checked', 'true');
      expect(date).toHaveAttribute('aria-checked', 'false');

      await user.click(date);

      expect(onValueChange).toHaveBeenCalledWith('date');
      expect(date).toHaveAttribute('aria-checked', 'true');
      expect(date).toHaveAttribute('data-checked', '');
      expect(name).toHaveAttribute('aria-checked', 'false');
      expect(name).toHaveAttribute('data-unchecked', '');
      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    it('closes the menu when an item asks to', async () => {
      const user = await open(<Checkable closeOnClick />);

      await user.click(screen.getByRole('menuitemradio', { name: 'Date' }));

      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('ignores a disabled checkbox item and a disabled radio group', async () => {
      const onCheckedChange = vi.fn();
      const onValueChange = vi.fn();
      const user = await open(
        <Checkable
          itemDisabled
          groupDisabled
          value='name'
          onCheckedChange={onCheckedChange}
          onValueChange={onValueChange}
        />,
      );
      const archived = screen.getByRole('menuitemcheckbox', { name: 'Archived' });
      const date = screen.getByRole('menuitemradio', { name: 'Date' });
      expect(archived).toHaveAttribute('aria-disabled', 'true');
      expect(date).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByRole('group', { name: 'Sort' })).toHaveAttribute('aria-disabled', 'true');

      await user.click(archived);
      await user.click(date);

      expect(onCheckedChange).not.toHaveBeenCalled();
      expect(onValueChange).not.toHaveBeenCalled();
      expect(archived).toHaveAttribute('aria-checked', 'false');
      expect(date).toHaveAttribute('aria-checked', 'false');
    });

    it('renders an indicator only while its item is checked, unless kept mounted', async () => {
      const user = await open(<Checkable />);
      expect(screen.getByTestId('name-indicator')).toHaveAttribute('aria-hidden', 'true');
      expect(screen.queryByTestId('date-indicator')).not.toBeInTheDocument();
      expect(screen.queryByTestId('archived-indicator')).not.toBeInTheDocument();

      await user.click(screen.getByRole('menuitemradio', { name: 'Date' }));

      expect(screen.getByTestId('date-indicator')).toBeInTheDocument();
      expect(screen.queryByTestId('name-indicator')).not.toBeInTheDocument();
    });

    it('keeps a kept-mounted indicator in the DOM, marked unchecked', async () => {
      await open(<Checkable keepMounted />);

      expect(screen.getByTestId('archived-indicator')).toHaveAttribute('data-unchecked', '');
    });

    it('passes the item state to an indicator render function', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root defaultOpen>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.CheckboxItem label='Archived'>
                Archived
                <Menu.CheckboxItemIndicator
                  keepMounted
                  render={(props, state) => <span {...props}>{state.checked ? 'on' : 'off'}</span>}
                  data-testid='archived-indicator'
                />
              </Menu.CheckboxItem>
              <Menu.RadioGroup defaultValue='name'>
                <Menu.RadioItem
                  label='Name'
                  value='name'
                  disabled
                >
                  Name
                  <Menu.RadioItemIndicator
                    render={(props, state) => <span {...props}>{state.disabled ? 'disabled' : 'enabled'}</span>}
                    data-testid='name-indicator'
                  />
                </Menu.RadioItem>
              </Menu.RadioGroup>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      expect(screen.getByTestId('archived-indicator')).toHaveTextContent('off');
      expect(screen.getByTestId('name-indicator')).toHaveTextContent('disabled');
      expect(screen.getByTestId('name-indicator')).toHaveAttribute('data-disabled', '');
      expect(screen.getByTestId('archived-indicator')).not.toHaveAttribute('data-disabled');

      await user.click(screen.getByRole('menuitemcheckbox', { name: 'Archived' }));

      expect(screen.getByTestId('archived-indicator')).toHaveTextContent('on');
    });

    it('navigates and typeaheads across plain, checkbox and radio items alike', async () => {
      const user = await open(<Checkable />);

      await user.keyboard('{ArrowDown}');
      expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveFocus();
      await user.keyboard('{ArrowDown}');
      expect(screen.getByRole('menuitemcheckbox', { name: 'Archived' })).toHaveFocus();
      await user.keyboard('{ArrowDown}');
      expect(screen.getByRole('menuitemradio', { name: 'Name' })).toHaveFocus();
      await user.keyboard('d');
      expect(screen.getByRole('menuitemradio', { name: 'Date' })).toHaveFocus();
    });

    it('throws when an indicator or radio item is used outside its owner', () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      expect(() => render(<Menu.Item label='Edit'>Edit</Menu.Item>)).toThrow(
        'Menu compound components must be used within <Menu>',
      );
      expect(() => render(<Menu.CheckboxItemIndicator />)).toThrow('must be used within <Menu.CheckboxItem>');
      expect(() => render(<Menu.RadioItemIndicator />)).toThrow('must be used within <Menu.RadioItem>');
      expect(() =>
        render(
          <Menu.Root defaultOpen>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.RadioItem
                  label='Name'
                  value='name'
                >
                  Name
                </Menu.RadioItem>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Root>,
        ),
      ).toThrow('must be used within <Menu.RadioGroup>');
      vi.mocked(console.error).mockRestore();
    });

    it('has no axe violations', async () => {
      await open(<Checkable />);

      expect(await axe(document.body, { rules: { region: { enabled: false } } })).toHaveNoViolations();
    });
  });

  describe('Arrow', () => {
    it('forwards a ref to the arrow element', async () => {
      const user = userEvent.setup();
      const ref = React.createRef<SVGSVGElement>();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Arrow ref={ref} />
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));

      expect(ref.current).toBeInstanceOf(SVGSVGElement);
    });
  });

  describe('disabled items', () => {
    it('marks disabled item with data-disabled', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item
                label='Cut'
                disabled
              >
                Cut
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));

      expect(screen.getByRole('menuitem', { name: 'Cut' })).toHaveAttribute('data-disabled', '');
    });

    it('disabled item has aria-disabled', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item
                label='Cut'
                disabled
              >
                Cut
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));

      expect(screen.getByRole('menuitem', { name: 'Cut' })).toHaveAttribute('aria-disabled', 'true');
    });

    it('does not close menu when clicking disabled item', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item
                label='Cut'
                disabled
              >
                Cut
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await user.click(screen.getByText('Cut'));

      expect(screen.getByText('Actions')).toHaveAttribute('data-open', '');
    });

    it('does not fire the consumer onClick when clicking a disabled item', async () => {
      const onClick = vi.fn();
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item
                label='Delete'
                disabled
                onClick={onClick}
              >
                Delete
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await user.click(screen.getByText('Delete'));

      expect(onClick).not.toHaveBeenCalled();
    });
  });

  describe('keyboard navigation', () => {
    it('navigates items with ArrowDown', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
              <Menu.Item label='Copy'>Copy</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await new Promise(r => requestAnimationFrame(r));
      await user.keyboard('{ArrowDown}');

      expect(screen.getByText('Cut')).toHaveAttribute('data-active', '');
    });

    it('navigates items with ArrowUp from last to first', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
              <Menu.Item label='Copy'>Copy</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await new Promise(r => requestAnimationFrame(r));
      await user.keyboard('{ArrowDown}{ArrowUp}');

      expect(screen.getByText('Cut')).toHaveAttribute('data-active', '');
    });

    function renderWithEnabledAriaFlag(flagged: 'first' | 'last') {
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item
                label='Cut'
                aria-disabled={flagged === 'first' ? false : undefined}
              >
                Cut
              </Menu.Item>
              <Menu.Item label='Copy'>Copy</Menu.Item>
              <Menu.Item
                label='Paste'
                aria-disabled={flagged === 'last' ? false : undefined}
              >
                Paste
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );
    }

    it('treats aria-disabled="false" as enabled when pressing Home', async () => {
      const user = userEvent.setup();
      renderWithEnabledAriaFlag('first');

      await user.click(screen.getByText('Actions'));
      await user.keyboard('{ArrowDown}{Home}');

      expect(screen.getByRole('menuitem', { name: 'Cut' })).toHaveAttribute('data-active');
    });

    it('treats aria-disabled="false" as enabled when pressing End', async () => {
      const user = userEvent.setup();
      renderWithEnabledAriaFlag('last');

      await user.click(screen.getByText('Actions'));
      await user.keyboard('{End}');

      expect(screen.getByRole('menuitem', { name: 'Paste' })).toHaveAttribute('data-active');
    });

    it('Home moves to first item', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
              <Menu.Item label='Copy'>Copy</Menu.Item>
              <Menu.Item label='Paste'>Paste</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await new Promise(r => requestAnimationFrame(r));
      await user.keyboard('{ArrowDown}{ArrowDown}{Home}');

      expect(screen.getByText('Cut')).toHaveAttribute('data-active', '');
    });

    it('End moves to last item', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
              <Menu.Item label='Copy'>Copy</Menu.Item>
              <Menu.Item label='Paste'>Paste</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await new Promise(r => requestAnimationFrame(r));
      await user.keyboard('{End}');

      expect(screen.getByText('Paste')).toHaveAttribute('data-active', '');
    });
  });

  describe('focus management', () => {
    it('focuses the menu itself, not an item, when opened with a pointer', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner data-testid='menu-positioner'>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await new Promise(r => requestAnimationFrame(r));

      expect(document.activeElement).toBe(document.querySelector('[data-testid="menu-positioner"]'));
    });

    it('focuses the first item when opened with the keyboard', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      screen.getByText('Actions').focus();
      await user.keyboard('{Enter}');
      await new Promise(r => requestAnimationFrame(r));

      expect(document.activeElement).toBe(screen.getByText('Cut'));
    });

    it('returns focus to trigger on close via Escape', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await user.keyboard('{Escape}');

      expect(document.activeElement).toBe(screen.getByText('Actions'));
    });

    it('returns focus to trigger on item click', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await user.click(screen.getByText('Cut'));

      expect(document.activeElement).toBe(screen.getByText('Actions'));
    });
  });

  describe('ARIA roles and states', () => {
    it('trigger has aria-expanded', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      expect(screen.getByText('Actions')).toHaveAttribute('aria-expanded', 'false');

      await user.click(screen.getByText('Actions'));

      expect(screen.getByText('Actions')).toHaveAttribute('aria-expanded', 'true');
    });

    it('popup has role=menu', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));

      expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    it('trigger has aria-haspopup', () => {
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );
      expect(screen.getByText('Actions')).toHaveAttribute('aria-haspopup');
    });

    it('items have role=menuitem', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
              <Menu.Item label='Copy'>Copy</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));

      expect(screen.getAllByRole('menuitem')).toHaveLength(2);
    });

    it('separator has role=separator', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
              <Menu.Separator />
              <Menu.Item label='Paste'>Paste</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));

      expect(screen.getByRole('separator')).toBeInTheDocument();
    });
  });

  describe('nested menus', () => {
    it('renders submenu trigger as menuitem', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
              <Menu.Root>
                <Menu.Trigger>Share</Menu.Trigger>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item label='Email'>Email</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Root>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));

      const shareTrigger = screen.getByText('Share');
      expect(shareTrigger).toHaveAttribute('role', 'menuitem');
    });

    it('leaves a trigger inside a popover as a plain button', async () => {
      const user = userEvent.setup();
      render(
        <Popover.Root>
          <Popover.Trigger>Account</Popover.Trigger>
          <Popover.Positioner>
            <Popover.Popup>
              <Menu.Root>
                <Menu.Trigger>Actions</Menu.Trigger>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item label='Sign out'>Sign out</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Root>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Root>,
      );

      await user.click(screen.getByText('Account'));

      // A popover is not a menu, so its children are not menu items. Only the floating tree is
      // shared, and that is dismissal plumbing rather than menu hierarchy.
      expect(screen.getByRole('button', { name: 'Actions' })).toBeInTheDocument();
      expect(screen.getByText('Actions')).not.toHaveAttribute('role');
    });

    it('opens submenu via controlled open prop', () => {
      render(
        <Menu.Root defaultOpen>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
              <Menu.Root defaultOpen>
                <Menu.Trigger>Share</Menu.Trigger>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item label='Email'>Email</Menu.Item>
                    <Menu.Item label='Slack'>Slack</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Root>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      expect(screen.getByText('Email')).toBeInTheDocument();
      expect(screen.getByText('Slack')).toBeInTheDocument();
    });

    it('submenu items close all menus on click', async () => {
      const onClick = vi.fn();
      const user = userEvent.setup();
      render(
        <Menu.Root defaultOpen>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Root defaultOpen>
                <Menu.Trigger>Share</Menu.Trigger>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item
                      label='Email'
                      onClick={onClick}
                    >
                      Email
                    </Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Root>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Email'));

      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('Escape closes only the submenu', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Root>
                <Menu.Trigger>Share</Menu.Trigger>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item label='Email'>Email</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Root>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));
      await new Promise(r => requestAnimationFrame(r));
      await user.keyboard('{ArrowDown}');
      await user.keyboard('{ArrowRight}');
      expect(screen.getByText('Share')).toHaveAttribute('data-open', '');

      await user.keyboard('{Escape}');

      expect(screen.getByText('Share')).toHaveAttribute('data-closed', '');
      expect(screen.getByText('Actions')).toHaveAttribute('data-open', '');
    });

    it('opens and closes a submenu with the reading-direction arrow keys in RTL', async () => {
      const user = userEvent.setup();
      render(
        <DirectionProvider direction='rtl'>
          <Menu.Root>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Root>
                  <Menu.Trigger>Share</Menu.Trigger>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item label='Email'>Email</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Root>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Root>
        </DirectionProvider>,
      );

      await user.click(screen.getByText('Actions'));
      await new Promise(r => requestAnimationFrame(r));
      await user.keyboard('{ArrowDown}');
      await user.keyboard('{ArrowRight}');
      expect(screen.getByText('Share')).not.toHaveAttribute('data-open');

      await user.keyboard('{ArrowLeft}');
      expect(screen.getByText('Share')).toHaveAttribute('data-open', '');

      await new Promise(r => requestAnimationFrame(r));
      await user.keyboard('{ArrowRight}');
      expect(screen.getByText('Share')).toHaveAttribute('data-closed', '');
      expect(screen.getByText('Actions')).toHaveAttribute('data-open', '');
    });

    describe('opened by hover', () => {
      function renderHoverSubmenu() {
        render(
          <>
            <button type='button'>Elsewhere</button>
            <Menu.Root>
              <Menu.Trigger>Actions</Menu.Trigger>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item label='Cut'>Cut</Menu.Item>
                  <Menu.Root>
                    <Menu.Trigger>Share</Menu.Trigger>
                    <Menu.Positioner>
                      <Menu.Popup data-testid='share-popup'>
                        <Menu.Item label='Email'>Email</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Root>
                  <Menu.Root>
                    <Menu.Trigger>Move</Menu.Trigger>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item label='Archive'>Archive</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Root>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Root>
          </>,
        );
      }

      async function hoverOpenShare(user: ReturnType<typeof userEvent.setup>) {
        await user.click(screen.getByText('Actions'));
        await user.hover(screen.getByText('Share'));
        await screen.findByText('Email');
      }

      it('stays open when the mouse leaves after moving inside it', async () => {
        const user = userEvent.setup();
        renderHoverSubmenu();
        await hoverOpenShare(user);

        fireEvent.mouseMove(screen.getByTestId('share-popup'));
        await user.pointer({ target: screen.getByText('Elsewhere') });

        expect(screen.getByText('Share')).toHaveAttribute('data-open', '');
      });

      it('closes when another item in its parent is hovered after moving inside it', async () => {
        const user = userEvent.setup();
        renderHoverSubmenu();
        await hoverOpenShare(user);

        fireEvent.mouseMove(screen.getByTestId('share-popup'));
        await user.hover(screen.getByText('Cut'));

        expect(screen.getByText('Share')).toHaveAttribute('data-closed', '');
        expect(screen.getByText('Actions')).toHaveAttribute('data-open', '');
      });

      it('closes when a sibling submenu opens without being hovered', async () => {
        const user = userEvent.setup();
        function Siblings({ moveOpen }: { moveOpen: boolean }) {
          return (
            <Menu.Root>
              <Menu.Trigger>Actions</Menu.Trigger>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Root>
                    <Menu.Trigger>Share</Menu.Trigger>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item label='Email'>Email</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Root>
                  <Menu.Root open={moveOpen}>
                    <Menu.Trigger>Move</Menu.Trigger>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item label='Archive'>Archive</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Root>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Root>
          );
        }
        const { rerender } = render(<Siblings moveOpen={false} />);
        await user.click(screen.getByText('Actions'));
        await user.hover(screen.getByText('Share'));
        await screen.findByText('Email');

        rerender(<Siblings moveOpen />);

        expect(await screen.findByText('Archive')).toBeInTheDocument();
        await waitFor(() => expect(screen.queryByText('Email')).not.toBeInTheDocument());
      });

      it('closes when a sibling submenu trigger is hovered after moving inside it', async () => {
        const user = userEvent.setup();
        renderHoverSubmenu();
        await hoverOpenShare(user);

        fireEvent.mouseMove(screen.getByTestId('share-popup'));
        await user.hover(screen.getByText('Move'));

        expect(screen.getByText('Share')).toHaveAttribute('data-closed', '');
      });

      it('highlights a submenu trigger on hover like any other item', async () => {
        const user = userEvent.setup();
        renderHoverSubmenu();
        await user.click(screen.getByText('Actions'));

        await user.hover(screen.getByText('Share'));

        expect(screen.getByText('Share')).toHaveFocus();
        expect(screen.getByText('Share')).toHaveAttribute('tabindex', '0');
      });

      it('stays open when its own trigger is hovered again after moving inside it', async () => {
        const user = userEvent.setup();
        renderHoverSubmenu();
        await hoverOpenShare(user);

        fireEvent.mouseMove(screen.getByTestId('share-popup'));
        await user.hover(screen.getByText('Share'));

        expect(screen.getByText('Share')).toHaveAttribute('data-open', '');
      });

      it('closes on mouse leave again once it has been closed and reopened', async () => {
        const user = userEvent.setup();
        renderHoverSubmenu();
        await hoverOpenShare(user);
        fireEvent.mouseMove(screen.getByTestId('share-popup'));
        await user.hover(screen.getByText('Cut'));
        expect(screen.getByText('Share')).toHaveAttribute('data-closed', '');

        await user.hover(screen.getByText('Share'));
        await screen.findByText('Email');
        await user.pointer({ target: screen.getByText('Elsewhere') });

        expect(screen.getByText('Share')).toHaveAttribute('data-closed', '');
      });
    });
  });

  describe('pressing the trigger', () => {
    function renderMenu(props: Partial<React.ComponentProps<typeof Menu.Root>> = {}) {
      return render(
        <Menu.Root {...props}>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );
    }

    function press(element: Element, pointerType: string, button = 0) {
      fireEvent.pointerDown(element, { pointerType, button });
      fireEvent.mouseDown(element, { button });
    }

    function nextFrame() {
      return act(() => new Promise(resolve => requestAnimationFrame(resolve)));
    }

    it('opens on the frame after a mouse or pen press', async () => {
      renderMenu();
      const trigger = screen.getByRole('button', { name: 'Actions' });

      press(trigger, 'pen');
      expect(trigger).toHaveAttribute('data-closed', '');
      await nextFrame();

      expect(trigger).toHaveAttribute('data-open', '');
    });

    it('opens as soon as a touch press lands', () => {
      renderMenu();
      const trigger = screen.getByRole('button', { name: 'Actions' });

      press(trigger, 'touch');

      expect(trigger).toHaveAttribute('data-open', '');
    });

    it('closes on a second touch press', () => {
      renderMenu();
      const trigger = screen.getByRole('button', { name: 'Actions' });

      press(trigger, 'touch');
      press(trigger, 'touch');

      expect(trigger).toHaveAttribute('data-closed', '');
    });

    it('ignores a press with any button but the main one', async () => {
      renderMenu();
      const trigger = screen.getByRole('button', { name: 'Actions' });

      press(trigger, 'mouse', 2);
      await nextFrame();

      expect(trigger).toHaveAttribute('data-closed', '');
    });

    it('stays closed when pressed twice before it opens', async () => {
      renderMenu();
      const trigger = screen.getByRole('button', { name: 'Actions' });

      press(trigger, 'mouse');
      press(trigger, 'mouse');
      await nextFrame();

      expect(trigger).toHaveAttribute('data-closed', '');
    });

    it('does not open once it unmounts during a press', async () => {
      const onOpenChange = vi.fn();
      const { unmount } = renderMenu({ onOpenChange });

      press(screen.getByRole('button', { name: 'Actions' }), 'mouse');
      unmount();
      await nextFrame();

      expect(onOpenChange).not.toHaveBeenCalled();
    });
  });

  describe('sibling submenus', () => {
    function renderSiblings(shareOpen = false) {
      render(
        <>
          <button type='button'>Elsewhere</button>
          <Menu.Root defaultOpen>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Root defaultOpen={shareOpen}>
                  <Menu.Trigger>Share</Menu.Trigger>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item label='Email'>Email</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Root>
                <Menu.Root>
                  <Menu.Trigger>Move</Menu.Trigger>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item label='Archive'>Archive</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Root>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Root>
        </>,
      );
    }

    function tap(element: Element) {
      fireEvent.pointerDown(element, { pointerType: 'touch' });
      fireEvent.mouseDown(element);
    }

    it('keeps a submenu that starts open while its siblings stay closed', () => {
      renderSiblings(true);

      expect(screen.getByRole('menuitem', { name: 'Share' })).toHaveAttribute('data-open', '');
    });

    it('closes an open submenu when a sibling opens', async () => {
      renderSiblings();
      tap(screen.getByRole('menuitem', { name: 'Share' }));
      await screen.findByText('Email');

      tap(screen.getByRole('menuitem', { name: 'Move' }));
      await screen.findByText('Archive');

      expect(screen.getByRole('menuitem', { name: 'Share' })).toHaveAttribute('data-closed', '');
    });

    it('keeps a submenu open on a second tap of its trigger', async () => {
      renderSiblings();
      const share = screen.getByRole('menuitem', { name: 'Share' });
      tap(share);
      await screen.findByText('Email');

      tap(share);

      expect(share).toHaveAttribute('data-open', '');
    });

    it('closes every menu on a press outside them', async () => {
      const user = userEvent.setup();
      renderSiblings(true);

      await user.click(screen.getByRole('button', { name: 'Elsewhere' }));

      expect(screen.queryByText('Email')).toBeNull();
      expect(screen.getByRole('button', { name: 'Actions' })).toHaveAttribute('data-closed', '');
    });
  });

  describe('inside a popover', () => {
    function renderMenuInPopover() {
      return render(
        <Popover.Root defaultOpen>
          <Popover.Trigger>Open popover</Popover.Trigger>
          <Popover.Positioner>
            <Popover.Popup>
              <Menu.Root>
                <Menu.Trigger>Actions</Menu.Trigger>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item label='Cut'>Cut</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Root>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Root>,
      );
    }

    it('Escape closes only the menu', async () => {
      const user = userEvent.setup();
      renderMenuInPopover();

      await user.click(screen.getByText('Actions'));
      expect(screen.getByText('Actions')).toHaveAttribute('data-open', '');

      await user.keyboard('{Escape}');

      expect(screen.getByText('Actions')).toHaveAttribute('data-closed', '');
      expect(screen.getByText('Open popover')).toHaveAttribute('data-open', '');
    });

    it('Escape closes the popover once the menu is closed', async () => {
      const user = userEvent.setup();
      renderMenuInPopover();

      await user.click(screen.getByText('Actions'));
      await user.keyboard('{Escape}');
      // The whole point of the two-step: the first Escape must spend itself on the menu and leave
      // the popover up, or the second one is closing something that was already closed.
      expect(screen.getByText('Actions')).toHaveAttribute('data-closed', '');
      expect(screen.getByText('Open popover')).toHaveAttribute('data-open', '');

      await user.keyboard('{Escape}');

      expect(screen.getByText('Open popover')).toHaveAttribute('data-closed', '');
    });
  });

  describe('open on hover', () => {
    beforeEach(() => {
      vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(768);
    });

    beforeEach(() => {
      vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
      vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(768);
    });

    function renderHoverMenu(children?: React.ReactNode) {
      return render(
        <>
          <button type='button'>Elsewhere</button>
          <Menu.Root openOnHover>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Positioner data-testid='menu-positioner'>
              <Menu.Popup>
                <Menu.Item label='Cut'>Cut</Menu.Item>
                {children}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Root>
        </>,
      );
    }

    function place(element: Element, x: number, y: number, width: number, height: number) {
      vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(x, y, width, height));
    }

    function positionerOf(text: string) {
      const positioner = screen.getByText(text).closest('[data-side]');
      if (!positioner) {
        throw new Error(`No positioner around ${text}`);
      }
      return positioner;
    }

    it('opens when the mouse rests on the trigger', async () => {
      const user = userEvent.setup();
      renderHoverMenu();

      await user.hover(screen.getByText('Actions'));

      expect(await screen.findByText('Cut')).toBeInTheDocument();
    });

    it('does not open on hover without openOnHover', () => {
      vi.useFakeTimers();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      try {
        fireEvent.mouseEnter(screen.getByText('Actions'));
        act(() => {
          vi.runAllTimers();
        });

        expect(screen.queryByText('Cut')).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it('stays open as the mouse moves from the trigger into the menu', async () => {
      const user = userEvent.setup();
      renderHoverMenu();
      place(screen.getByText('Actions'), 0, 0, 100, 20);

      await user.pointer({ target: screen.getByText('Actions'), coords: { clientX: 50, clientY: 10 } });
      await screen.findByText('Cut');
      place(positionerOf('Cut'), 0, 24, 160, 100);
      await user.pointer([
        { target: document.documentElement, coords: { clientX: 50, clientY: 22 } },
        { target: screen.getByText('Cut'), coords: { clientX: 60, clientY: 40 } },
      ]);

      expect(screen.getByText('Actions')).toHaveAttribute('data-open', '');
    });

    it('closes when the mouse leaves the menu', async () => {
      const user = userEvent.setup();
      renderHoverMenu();
      place(screen.getByText('Actions'), 0, 0, 100, 20);

      await user.pointer({ target: screen.getByText('Actions'), coords: { clientX: 50, clientY: 10 } });
      await screen.findByText('Cut');
      place(positionerOf('Cut'), 0, 24, 160, 100);
      await user.pointer([
        { target: document.documentElement, coords: { clientX: 50, clientY: 22 } },
        { target: screen.getByText('Cut'), coords: { clientX: 60, clientY: 40 } },
      ]);
      expect(screen.getByText('Actions')).toHaveAttribute('data-open', '');

      await user.pointer({ target: screen.getByText('Elsewhere'), coords: { clientX: 400, clientY: 400 } });

      expect(screen.getByText('Actions')).toHaveAttribute('data-closed', '');
    });

    it('stays open when the trigger is pressed after a hover opened it', async () => {
      const user = userEvent.setup();
      renderHoverMenu();

      await user.hover(screen.getByText('Actions'));
      await screen.findByText('Cut');
      await user.click(screen.getByText('Actions'));
      await user.hover(screen.getByText('Elsewhere'));

      expect(screen.getByText('Actions')).toHaveAttribute('data-open', '');
    });

    it('stays open when the mouse leaves a menu opened by a press', async () => {
      const user = userEvent.setup();
      renderHoverMenu();

      await user.pointer({ keys: '[MouseLeft]', target: screen.getByText('Actions') });
      await user.hover(screen.getByText('Elsewhere'));

      expect(screen.getByText('Actions')).toHaveAttribute('data-open', '');
    });

    it('stays open when the mouse leaves a menu pressed open just before the hover delay ran out', () => {
      vi.useFakeTimers();
      try {
        renderHoverMenu();
        const trigger = screen.getByText('Actions');

        fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
        fireEvent.mouseEnter(trigger);
        fireEvent.pointerDown(trigger, { pointerType: 'mouse' });
        fireEvent.mouseDown(trigger, { button: 0 });
        act(() => {
          vi.advanceTimersByTime(100);
        });
        expect(trigger).toHaveAttribute('data-open', '');

        fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
        fireEvent.mouseLeave(trigger, { relatedTarget: screen.getByText('Elsewhere') });
        act(() => {
          vi.runAllTimers();
        });

        expect(trigger).toHaveAttribute('data-open', '');
      } finally {
        vi.useRealTimers();
      }
    });

    it('closes on a second press of the trigger', async () => {
      const user = userEvent.setup();
      renderHoverMenu();

      await user.hover(screen.getByText('Actions'));
      await screen.findByText('Cut');
      await user.click(screen.getByText('Actions'));
      await user.click(screen.getByText('Actions'));

      expect(screen.getByText('Actions')).toHaveAttribute('data-closed', '');
    });

    it('leaves focus on the page when a hover opens it', async () => {
      const user = userEvent.setup();
      renderHoverMenu();
      const before = document.activeElement;

      await user.hover(screen.getByText('Actions'));
      await screen.findByText('Cut');
      await new Promise(r => requestAnimationFrame(r));

      expect(document.activeElement).toBe(before);
    });

    it('focuses the first item when opened with the keyboard', async () => {
      const user = userEvent.setup();
      renderHoverMenu();

      screen.getByText('Actions').focus();
      await user.keyboard('{Enter}');
      await new Promise(r => requestAnimationFrame(r));

      expect(document.activeElement).toBe(screen.getByText('Cut'));
    });

    it('waits before opening on hover', () => {
      vi.useFakeTimers();
      try {
        renderHoverMenu();
        const trigger = screen.getByText('Actions');

        fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
        fireEvent.mouseMove(trigger);
        expect(trigger).toHaveAttribute('data-closed', '');
        act(() => {
          vi.runAllTimers();
        });

        expect(trigger).toHaveAttribute('data-open', '');
      } finally {
        vi.useRealTimers();
      }
    });

    it('does not open when a touch passes over the trigger', () => {
      vi.useFakeTimers();
      try {
        renderHoverMenu();
        const trigger = screen.getByText('Actions');

        fireEvent.pointerEnter(trigger, { pointerType: 'touch' });
        fireEvent.mouseMove(trigger);
        act(() => {
          vi.runAllTimers();
        });

        expect(trigger).toHaveAttribute('data-closed', '');
      } finally {
        vi.useRealTimers();
      }
    });

    it('stays open when the mouse leaves after a click inside the menu', async () => {
      const user = userEvent.setup();
      renderHoverMenu();
      place(screen.getByText('Actions'), 0, 0, 100, 20);
      await user.pointer({ target: screen.getByText('Actions'), coords: { clientX: 50, clientY: 10 } });
      await screen.findByText('Cut');
      place(positionerOf('Cut'), 0, 24, 160, 100);
      await user.pointer({ target: document.documentElement, coords: { clientX: 50, clientY: 22 } });

      fireEvent.click(screen.getByTestId('menu-positioner'));
      await user.pointer({ target: screen.getByText('Elsewhere'), coords: { clientX: 400, clientY: 400 } });

      expect(screen.getByText('Actions')).toHaveAttribute('data-open', '');
    });

    it('opens on a tap', async () => {
      const user = userEvent.setup();
      renderHoverMenu();

      await user.pointer({ keys: '[TouchA]', target: screen.getByText('Actions') });

      expect(await screen.findByText('Cut')).toBeInTheDocument();
    });

    it('stays open while the mouse moves into a submenu', async () => {
      const user = userEvent.setup();
      renderHoverMenu(
        <Menu.Root>
          <Menu.Trigger>Share</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Copy link'>Copy link</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );
      place(screen.getByText('Actions'), 0, 0, 100, 20);

      await user.pointer({ target: screen.getByText('Actions'), coords: { clientX: 50, clientY: 10 } });
      await screen.findByText('Share');
      place(positionerOf('Cut'), 0, 24, 160, 100);
      place(screen.getByText('Share'), 4, 60, 152, 28);
      await user.pointer([
        { target: document.documentElement, coords: { clientX: 50, clientY: 22 } },
        { target: screen.getByText('Share'), coords: { clientX: 80, clientY: 74 } },
      ]);
      await screen.findByText('Copy link');
      place(positionerOf('Copy link'), 160, 56, 160, 60);
      await user.pointer([
        { target: document.documentElement, coords: { clientX: 158, clientY: 74 } },
        { target: screen.getByText('Copy link'), coords: { clientX: 200, clientY: 70 } },
      ]);

      expect(screen.getByText('Actions')).toHaveAttribute('data-open', '');
      expect(screen.getByText('Share')).toHaveAttribute('data-open', '');
    });

    function ItemsPopup({ label }: { label: string }) {
      return (
        <Menu.Popup>
          <Menu.Input aria-label={label} />
          <Menu.List>
            <Menu.Collection>
              {(item: string) => (
                <Menu.Item
                  key={item}
                  label={item}
                >
                  {item}
                </Menu.Item>
              )}
            </Menu.Collection>
          </Menu.List>
        </Menu.Popup>
      );
    }

    it('filters a menu it opened, as the user moves to the input and types', async () => {
      const user = userEvent.setup();
      const actions = ['Cut', 'Copy', 'Paste'];
      render(
        <Menu.Root
          openOnHover
          items={actions}
          itemToStringLabel={action => action}
        >
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <ItemsPopup label='Filter actions' />
          </Menu.Positioner>
        </Menu.Root>,
      );
      place(screen.getByText('Actions'), 0, 0, 100, 20);

      await user.pointer({ target: screen.getByText('Actions'), coords: { clientX: 50, clientY: 10 } });
      const input = await screen.findByRole('searchbox', { name: 'Filter actions' });
      place(positionerOf('Cut'), 0, 24, 160, 120);
      place(input, 0, 24, 160, 32);
      await user.pointer([
        { target: document.documentElement, coords: { clientX: 50, clientY: 22 } },
        { target: input, coords: { clientX: 60, clientY: 40 }, keys: '[MouseLeft]' },
      ]);
      await user.keyboard('pa');

      expect(input).toHaveValue('pa');
      expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Paste']);
      expect(screen.getByText('Actions')).toHaveAttribute('data-open', '');
    });

    it('filters a submenu it opened, as the user moves to its input and types', async () => {
      const user = userEvent.setup();
      const channels = ['Copy link', 'Email', 'Slack'];
      renderHoverMenu(
        <Menu.Root
          items={channels}
          itemToStringLabel={channel => channel}
        >
          <Menu.Trigger>Share</Menu.Trigger>
          <Menu.Positioner>
            <ItemsPopup label='Filter channels' />
          </Menu.Positioner>
        </Menu.Root>,
      );
      place(screen.getByText('Actions'), 0, 0, 100, 20);

      await user.pointer({ target: screen.getByText('Actions'), coords: { clientX: 50, clientY: 10 } });
      await screen.findByText('Share');
      place(positionerOf('Cut'), 0, 24, 160, 100);
      place(screen.getByText('Share'), 4, 60, 152, 28);
      await user.pointer([
        { target: document.documentElement, coords: { clientX: 50, clientY: 22 } },
        { target: screen.getByText('Share'), coords: { clientX: 80, clientY: 74 } },
      ]);
      const input = await screen.findByRole('searchbox', { name: 'Filter channels' });
      place(positionerOf('Copy link'), 160, 56, 160, 120);
      place(input, 160, 56, 160, 32);
      await user.pointer([
        { target: document.documentElement, coords: { clientX: 158, clientY: 74 } },
        { target: input, coords: { clientX: 200, clientY: 70 }, keys: '[MouseLeft]' },
      ]);
      await user.keyboard('sl');

      expect(input).toHaveValue('sl');
      expect(screen.queryByRole('menuitem', { name: 'Email' })).toBeNull();
      expect(screen.getByRole('menuitem', { name: 'Slack' })).toBeInTheDocument();
      expect(screen.getByText('Share')).toHaveAttribute('data-open', '');
    });

    it('leaves the popover it sits in open when the mouse leaves', async () => {
      const user = userEvent.setup();
      render(
        <>
          <button type='button'>Elsewhere</button>
          <Popover.Root defaultOpen>
            <Popover.Trigger>Open popover</Popover.Trigger>
            <Popover.Positioner>
              <Popover.Popup>
                <Menu.Root openOnHover>
                  <Menu.Trigger>Actions</Menu.Trigger>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item label='Cut'>Cut</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Root>
        </>,
      );

      await user.hover(screen.getByText('Actions'));
      await user.hover(await screen.findByText('Cut'));
      await user.hover(screen.getByText('Open popover'));

      expect(screen.getByText('Actions')).toHaveAttribute('data-closed', '');
      expect(screen.getByText('Open popover')).toHaveAttribute('data-open', '');
    });
  });

  describe('positioner', () => {
    it('not rendered when closed', () => {
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner data-testid='menu-positioner'>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      expect(document.querySelector('[data-testid="menu-positioner"]')).not.toBeInTheDocument();
    });

    it('has data-side when open', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner data-testid='menu-positioner'>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));

      expect(document.querySelector('[data-testid="menu-positioner"]')).toHaveAttribute('data-side');
    });
  });

  describe('popup', () => {
    it('holds the items at their last frame while the popup exits', async () => {
      const user = userEvent.setup();

      function Actions() {
        const [primary, setPrimary] = React.useState('home');
        return (
          <Menu.Root>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Positioner>
              <Menu.Popup data-testid='menu-popup'>
                {primary === 'home' ? (
                  <Menu.Item
                    label='Set as primary'
                    onClick={() => setPrimary('work')}
                  >
                    Set as primary
                  </Menu.Item>
                ) : null}
                <Menu.Item label='Remove'>Remove</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Root>
        );
      }

      render(<Actions />);

      await user.click(screen.getByText('Actions'));
      const popup = screen.getByTestId('menu-popup');
      Object.defineProperty(popup, 'getAnimations', {
        value: () => [{ finished: new Promise<void>(() => {}) }],
      });

      await user.click(screen.getByText('Set as primary'));

      expect(popup).toHaveAttribute('data-closed', '');
      expect(screen.getByText('Set as primary')).toBeInTheDocument();
    });
  });

  describe('accessibility (axe)', () => {
    it('has no violations when closed', async () => {
      const { container } = render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
              <Menu.Item label='Copy'>Copy</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );
      expect(await axe(container)).toHaveNoViolations();
    });

    it('has no violations when open', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
              <Menu.Item label='Copy'>Copy</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );

      await user.click(screen.getByText('Actions'));

      expect(await axe(document.body, { rules: { region: { enabled: false } } })).toHaveNoViolations();
    });
  });

  it('forwards a ref to the separator', () => {
    const ref = React.createRef<HTMLDivElement>();
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Positioner>
          <Menu.Popup>
            <Menu.Item label='Cut'>Cut</Menu.Item>
            <Menu.Separator ref={ref} />
            <Menu.Item label='Copy'>Copy</Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Root>,
    );
    expect(ref.current).toBe(screen.getByRole('separator'));
  });

  describe('filtering', () => {
    const actions = ['Edit', 'Café settings', 'Delete'];

    function FilteredMenu(
      props: Partial<React.ComponentProps<typeof Menu.Root<string>>> & {
        onEdit?: () => void;
        keepClearMounted?: boolean;
      },
    ) {
      const { onEdit, keepClearMounted, ...rootProps } = props;
      return (
        <Menu.Root
          items={actions}
          itemToStringLabel={action => action}
          {...rootProps}
        >
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Input aria-label='Filter actions' />
              <Menu.Clear keepMounted={keepClearMounted} />
              <Menu.Empty>No actions found</Menu.Empty>
              <Menu.List>
                <Menu.Collection>
                  {(action: string) => (
                    <React.Fragment key={action}>
                      {action === 'Delete' && <Menu.Separator />}
                      <Menu.Item
                        label={action}
                        onClick={action === 'Edit' ? onEdit : undefined}
                      >
                        {action}
                      </Menu.Item>
                    </React.Fragment>
                  )}
                </Menu.Collection>
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>
      );
    }

    async function openWithKeyboard(user: ReturnType<typeof userEvent.setup>) {
      screen.getByRole('button', { name: 'Actions' }).focus();
      await user.keyboard('{Enter}');
      await new Promise(r => requestAnimationFrame(r));
    }

    function input() {
      return screen.getByRole('searchbox', { name: 'Filter actions' });
    }

    function itemNames() {
      return screen.queryAllByRole('menuitem').map(item => item.textContent);
    }

    it('focuses the input when opened with a pointer or the keyboard', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);

      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await new Promise(r => requestAnimationFrame(r));
      expect(input()).toHaveFocus();

      await user.keyboard('{Escape}');
      await openWithKeyboard(user);
      expect(input()).toHaveFocus();
    });

    it('leaves focus on the trigger when opened by touch, so the on-screen keyboard stays down', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      const trigger = screen.getByRole('button', { name: 'Actions' });

      await user.pointer({ keys: '[TouchA]', target: trigger });
      await new Promise(r => requestAnimationFrame(r));

      expect(input()).toBeInTheDocument();
      expect(input()).not.toHaveFocus();
    });

    it('shows only the items whose label contains the query, ignoring case and accents', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);

      await user.keyboard('CAFE');

      expect(itemNames()).toEqual(['Café settings']);
    });

    it('trims the query before matching', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);

      await user.keyboard('  del ');

      expect(itemNames()).toEqual(['Delete']);
    });

    it('renders filteredItems in place of its own matching', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu filteredItems={['Delete', 'Edit']} />);
      await openWithKeyboard(user);

      await user.keyboard('zzz');

      expect(itemNames()).toEqual(['Delete', 'Edit']);
      expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveAttribute('data-active', '');
    });

    it('hides separators while the query has text', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);

      await user.keyboard('del');
      expect(screen.queryByRole('separator')).not.toBeInTheDocument();

      await user.clear(input());
      expect(screen.getByRole('separator')).toBeInTheDocument();
    });

    it('types characters into the input instead of running typeahead', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);

      await user.keyboard('d');

      expect(input()).toHaveValue('d');
      expect(input()).toHaveFocus();
    });

    it('moves the highlight with the arrow keys while the input keeps focus', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);

      await user.keyboard('{ArrowDown}{ArrowDown}');

      const cafe = screen.getByRole('menuitem', { name: 'Café settings' });
      expect(input()).toHaveFocus();
      expect(cafe).toHaveAttribute('data-active', '');
      expect(input()).toHaveAttribute('aria-activedescendant', cafe.id);
    });

    it('activates the highlighted item with Enter', async () => {
      const user = userEvent.setup();
      const onEdit = vi.fn();
      render(<FilteredMenu onEdit={onEdit} />);
      await openWithKeyboard(user);

      await user.keyboard('ed{ArrowDown}{Enter}');

      expect(onEdit).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('searchbox')).toBeNull();
    });

    it('activates a highlighted item that has its own id with Enter', async () => {
      const user = userEvent.setup();
      const onEdit = vi.fn();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Input aria-label='Filter actions' />
              <Menu.List>
                <Menu.Item
                  id='edit-item'
                  label='Edit'
                  onClick={onEdit}
                >
                  Edit
                </Menu.Item>
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );
      await openWithKeyboard(user);

      await user.keyboard('{ArrowDown}');
      expect(input()).toHaveAttribute('aria-activedescendant', 'edit-item');

      await user.keyboard('{Enter}');
      expect(onEdit).toHaveBeenCalledTimes(1);
    });

    it('does nothing on Enter when no item is highlighted', async () => {
      const user = userEvent.setup();
      const onEdit = vi.fn();
      const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
      render(
        <form onSubmit={onSubmit}>
          <FilteredMenu onEdit={onEdit} />
        </form>,
      );
      await openWithKeyboard(user);

      await user.keyboard('zzz{Enter}');

      expect(onEdit).not.toHaveBeenCalled();
      expect(onSubmit).not.toHaveBeenCalled();
      expect(input()).toHaveFocus();
    });

    it('activates the highlighted item with Space while the input is empty, and types a space otherwise', async () => {
      const user = userEvent.setup();
      const onEdit = vi.fn();
      render(<FilteredMenu onEdit={onEdit} />);
      await openWithKeyboard(user);

      await user.keyboard('e{ArrowDown} ');
      expect(input()).toHaveValue('e ');
      expect(onEdit).not.toHaveBeenCalled();

      await user.clear(input());
      await user.keyboard(' ');
      expect(onEdit).toHaveBeenCalledTimes(1);
    });

    it('jumps with Home and End only while the input is empty', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);

      await user.keyboard('{ArrowDown}{End}');
      expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveAttribute('data-active', '');
      await user.keyboard('{Home}');
      expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveAttribute('data-active', '');

      await user.keyboard('e{End}');
      expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveAttribute('data-active', '');
    });

    it('points aria-activedescendant at the id a render element gives the highlighted item', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root
          items={actions}
          itemToStringLabel={action => action}
        >
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Input aria-label='Filter actions' />
              <Menu.List>
                <Menu.Collection>
                  {(action: string) => (
                    <Menu.Item
                      key={action}
                      label={action}
                      render={<button id={`custom-${action.length}`} />}
                    >
                      {action}
                    </Menu.Item>
                  )}
                </Menu.Collection>
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );
      await openWithKeyboard(user);

      await user.keyboard('{ArrowDown}');

      const active = screen.getAllByRole('menuitem').find(item => item.hasAttribute('data-active'));
      expect(active?.id).toMatch(/^custom-/);
      expect(input()).toHaveAttribute('aria-activedescendant', active?.id);
    });

    it('follows a render element id that changes while its item stays highlighted', async () => {
      const user = userEvent.setup();
      function Actions({ version }: { version: number }) {
        return (
          <Menu.Root
            items={actions}
            itemToStringLabel={action => action}
          >
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Input aria-label='Filter actions' />
                <Menu.List>
                  <Menu.Collection>
                    {(action: string) => (
                      <Menu.Item
                        key={action}
                        label={action}
                        render={<button id={`item-${action.length}-v${version}`} />}
                      >
                        {action}
                      </Menu.Item>
                    )}
                  </Menu.Collection>
                </Menu.List>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Root>
        );
      }
      const { rerender } = render(<Actions version={1} />);
      await openWithKeyboard(user);
      await user.keyboard('{ArrowDown}');

      rerender(<Actions version={2} />);

      const active = screen.getAllByRole('menuitem').find(item => item.hasAttribute('data-active'));
      expect(active?.id).toMatch(/-v2$/);
      expect(input()).toHaveAttribute('aria-activedescendant', active?.id);
    });

    it('highlights nothing when reopened by a click after a query was cleared on close', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      const trigger = screen.getByRole('button', { name: 'Actions' });
      await user.click(trigger);
      await user.keyboard('e{Escape}');
      await waitFor(() => expect(screen.queryByRole('searchbox')).not.toBeInTheDocument());

      await user.click(trigger);

      expect(await screen.findByRole('searchbox')).toHaveValue('');
      expect(screen.getAllByRole('menuitem').filter(item => item.hasAttribute('data-active'))).toEqual([]);
      expect(input()).not.toHaveAttribute('aria-activedescendant');
    });

    it('highlights the best match whenever the query changes', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);

      await user.keyboard('{ArrowDown}{ArrowDown}set');

      const cafe = screen.getByRole('menuitem', { name: 'Café settings' });
      expect(cafe).toHaveAttribute('data-active', '');
      expect(input()).toHaveAttribute('aria-activedescendant', cafe.id);
    });

    describe('with items', () => {
      const actions = ['Asset library', 'Reset password', 'Settings'];

      function ItemsMenu() {
        return (
          <Menu.Root
            items={actions}
            itemToStringLabel={action => action}
          >
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Input aria-label='Filter actions' />
                <Menu.Empty>No actions found</Menu.Empty>
                <Menu.List>
                  <Menu.Collection>
                    {(action: string) => (
                      <Menu.Item
                        key={action}
                        label={action}
                      >
                        {action}
                      </Menu.Item>
                    )}
                  </Menu.Collection>
                </Menu.List>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Root>
        );
      }

      it('renders every item in order, then the matches with the best first', async () => {
        const user = userEvent.setup();
        render(<ItemsMenu />);
        await openWithKeyboard(user);
        expect(itemNames()).toEqual(actions);

        await user.keyboard('set');

        expect(itemNames()).toEqual(['Settings', 'Asset library', 'Reset password']);
      });

      it('highlights the best match after the ranking reorders the items', async () => {
        const user = userEvent.setup();
        render(<ItemsMenu />);
        await openWithKeyboard(user);

        await user.keyboard('set');

        const settings = screen.getByRole('menuitem', { name: 'Settings' });
        expect(settings).toHaveAttribute('data-active', '');
        expect(input()).toHaveAttribute('aria-activedescendant', settings.id);
      });

      it('shows Empty when no item matches', async () => {
        const user = userEvent.setup();
        render(<ItemsMenu />);
        await openWithKeyboard(user);

        await user.keyboard('zzz');

        expect(itemNames()).toEqual([]);
        expect(screen.getByRole('status')).toHaveTextContent('No actions found');
      });
    });

    it('keeps aria-activedescendant on the input only', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);

      await user.keyboard('{ArrowDown}');

      expect(input()).toHaveAttribute('aria-activedescendant');
      expect(document.querySelectorAll('[aria-activedescendant]')).toHaveLength(1);
    });

    it('shows Empty as a polite status only when nothing matches', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);

      const status = screen.getByRole('status');
      expect(status).toHaveAttribute('aria-live', 'polite');
      expect(status).toHaveAttribute('aria-atomic', 'true');
      expect(status).not.toHaveTextContent('No actions found');

      await user.keyboard('zzz');
      expect(status).toHaveTextContent('No actions found');
    });

    it('renders Clear only while the input has text, and clearing keeps focus in the input', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);

      expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
      await user.keyboard('del');
      await user.click(screen.getByRole('button', { name: 'Clear' }));

      expect(input()).toHaveValue('');
      expect(input()).toHaveFocus();
      expect(itemNames()).toEqual(['Edit', 'Café settings', 'Delete']);
    });

    it('keeps Clear out of the tab order, out of form submits, and from taking focus on press', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);
      await user.keyboard('del');
      const clear = screen.getByRole('button', { name: 'Clear' });

      expect(clear).toHaveAttribute('type', 'button');
      expect(clear).toHaveAttribute('tabindex', '-1');
      expect(fireEvent.mouseDown(clear)).toBe(false);
    });

    it('moves focus back to the input when Clear is pressed while it has focus', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);
      await user.keyboard('del');
      const clear = screen.getByRole('button', { name: 'Clear' });

      act(() => clear.focus());
      fireEvent.click(clear);

      expect(input()).toHaveFocus();
    });

    it('keeps Clear mounted with keepMounted, marked data-empty while the input has no text', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu keepClearMounted />);
      await openWithKeyboard(user);
      const clear = screen.getByRole('button', { name: 'Clear' });

      expect(clear).toHaveAttribute('data-empty', '');
      await user.keyboard('del');
      expect(clear).not.toHaveAttribute('data-empty');
      await user.click(clear);

      expect(screen.getByRole('button', { name: 'Clear' })).toBe(clear);
      expect(clear).toHaveAttribute('data-empty', '');
      expect(input()).toHaveValue('');
      expect(input()).toHaveFocus();
    });

    it('does not report an unchanged empty query when the menu closes', async () => {
      const user = userEvent.setup();
      const onInputValueChange = vi.fn();
      render(<FilteredMenu onInputValueChange={onInputValueChange} />);
      await openWithKeyboard(user);

      await user.keyboard('{Escape}');

      expect(onInputValueChange).not.toHaveBeenCalled();
    });

    it('resets the query after the menu closes', async () => {
      const user = userEvent.setup();
      const onInputValueChange = vi.fn();
      render(<FilteredMenu onInputValueChange={onInputValueChange} />);
      await openWithKeyboard(user);

      await user.keyboard('del{Escape}');
      await openWithKeyboard(user);

      expect(input()).toHaveValue('');
      expect(onInputValueChange).toHaveBeenLastCalledWith('');
    });

    it('filters by a controlled inputValue', async () => {
      const user = userEvent.setup();
      function Controlled() {
        const [value, setValue] = React.useState('');
        return (
          <>
            <output>{value}</output>
            <FilteredMenu
              inputValue={value}
              onInputValueChange={setValue}
            />
          </>
        );
      }
      render(<Controlled />);
      await openWithKeyboard(user);

      await user.keyboard('edit');

      expect(document.querySelector('output')).toHaveTextContent('edit');
      expect(itemNames()).toEqual(['Edit']);
    });

    it('toggles a checkbox item and keeps focus in the input', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>View</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Input aria-label='Filter actions' />
              <Menu.List>
                <Menu.CheckboxItem label='Show archived'>Show archived</Menu.CheckboxItem>
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );
      await user.click(screen.getByRole('button', { name: 'View' }));
      await new Promise(r => requestAnimationFrame(r));

      await user.click(screen.getByRole('menuitemcheckbox', { name: 'Show archived' }));

      expect(screen.getByRole('menuitemcheckbox', { name: 'Show archived' })).toHaveAttribute('aria-checked', 'true');
      expect(input()).toHaveFocus();
    });

    it('closes on Shift+Tab and returns focus to the trigger', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);

      await user.keyboard('{Shift>}{Tab}{/Shift}');

      expect(screen.queryByRole('searchbox')).toBeNull();
      expect(screen.getByRole('button', { name: 'Actions' })).toHaveFocus();
    });

    it('closes on Escape and returns focus to the trigger', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);

      await user.keyboard('ed{Escape}');

      expect(screen.getByRole('button', { name: 'Actions' })).toHaveFocus();
    });

    it('opens a highlighted submenu with ArrowRight only at the end of the query', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Input aria-label='Filter actions' />
              <Menu.List>
                <Menu.Item label='Edit'>Edit</Menu.Item>
                <Menu.Root>
                  <Menu.Trigger>Share</Menu.Trigger>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item label='Email'>Email</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Root>
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );
      await openWithKeyboard(user);

      await user.keyboard('sha{ArrowDown}');
      expect(input()).toHaveAttribute('aria-activedescendant', screen.getByRole('menuitem', { name: 'Share' }).id);

      await user.keyboard('{ArrowLeft}{ArrowRight}');
      expect(screen.queryByRole('menuitem', { name: 'Email' })).toBeNull();
      expect(input()).toHaveValue('sha');

      await user.keyboard('{ArrowRight}');
      await new Promise(r => requestAnimationFrame(r));
      expect(screen.getByRole('menuitem', { name: 'Email' })).toBeInTheDocument();
    });

    it.each([
      ['ArrowLeft', '{ArrowLeft}'],
      ['Shift+Tab', '{Shift>}{Tab}{/Shift}'],
    ])('closes a searchable submenu with %s and returns focus to its trigger', async (_, keys) => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Edit'>Edit</Menu.Item>
              <Menu.Root>
                <Menu.Trigger id='share-trigger'>Share</Menu.Trigger>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Input aria-label='Filter people' />
                    <Menu.List>
                      <Menu.Item label='Colin'>Colin</Menu.Item>
                    </Menu.List>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Root>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );
      await openWithKeyboard(user);
      await user.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}');
      await new Promise(r => requestAnimationFrame(r));
      expect(screen.getByRole('searchbox', { name: 'Filter people' })).toHaveFocus();

      await user.keyboard(keys);

      expect(screen.queryByRole('searchbox', { name: 'Filter people' })).toBeNull();
      expect(screen.getByRole('menuitem', { name: 'Share' })).toHaveFocus();
    });

    describe('input keys', () => {
      function SearchableWithSubmenu() {
        return (
          <Menu.Root>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Input aria-label='Filter actions' />
                <Menu.List>
                  <Menu.Item label='Edit'>Edit</Menu.Item>
                  <Menu.Root>
                    <Menu.Trigger>Share</Menu.Trigger>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item label='Email'>Email</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Root>
                </Menu.List>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Root>
        );
      }

      it('names the search dialog after its trigger, following the trigger id as it changes', async () => {
        const user = userEvent.setup();
        function Labelled({ triggerId }: { triggerId?: string }) {
          return (
            <Menu.Root>
              <Menu.Trigger id={triggerId}>Actions</Menu.Trigger>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Input aria-label='Filter actions' />
                  <Menu.List>
                    <Menu.Item label='Edit'>Edit</Menu.Item>
                  </Menu.List>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Root>
          );
        }
        const { rerender } = render(<Labelled triggerId='first' />);
        await user.click(screen.getByRole('button', { name: 'Actions' }));
        expect(screen.getByRole('dialog', { name: 'Actions' })).toHaveAttribute('aria-labelledby', 'first');

        rerender(<Labelled triggerId='second' />);
        expect(screen.getByRole('dialog', { name: 'Actions' })).toHaveAttribute('aria-labelledby', 'second');

        rerender(<Labelled />);
        const trigger = screen.getByRole('button', { name: 'Actions' });
        expect(trigger.id).not.toBe('second');
        expect(screen.getByRole('dialog', { name: 'Actions' })).toHaveAttribute('aria-labelledby', trigger.id);
      });

      it('turns off browser autocomplete and spellcheck on a text input', async () => {
        const user = userEvent.setup();
        render(<FilteredMenu />);
        await openWithKeyboard(user);

        expect(input()).toHaveAttribute('type', 'text');
        expect(input()).toHaveAttribute('autocomplete', 'off');
        expect(input()).toHaveAttribute('spellcheck', 'false');
      });

      it('ignores Enter while an IME composition is in progress', async () => {
        const user = userEvent.setup();
        const onEdit = vi.fn();
        render(<FilteredMenu onEdit={onEdit} />);
        await openWithKeyboard(user);
        await user.keyboard('ed');

        fireEvent.keyDown(input(), { key: 'Enter', isComposing: true });

        expect(onEdit).not.toHaveBeenCalled();
        expect(input()).toBeInTheDocument();
      });

      it('stays open on ArrowLeft with the caret at the start of a root menu search', async () => {
        const user = userEvent.setup();
        render(<FilteredMenu />);
        await openWithKeyboard(user);

        await user.keyboard('{ArrowLeft}');

        expect(input()).toHaveFocus();
      });

      it('moves focus out of the menu on Tab', async () => {
        const user = userEvent.setup();
        render(
          <>
            <FilteredMenu />
            <button type='button'>After</button>
          </>,
        );
        await openWithKeyboard(user);

        await user.keyboard('{Tab}');

        expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
      });

      it('returns to a plain menu when the input unmounts', async () => {
        const user = userEvent.setup();
        function Toggle() {
          const [searchable, setSearchable] = React.useState(true);
          return (
            <Menu.Root>
              <Menu.Trigger>Actions</Menu.Trigger>
              <Menu.Positioner>
                <Menu.Popup>
                  {searchable && <Menu.Input aria-label='Filter actions' />}
                  <Menu.List>
                    <Menu.Item
                      label='Plain'
                      closeOnClick={false}
                      onClick={() => setSearchable(false)}
                    >
                      Plain
                    </Menu.Item>
                  </Menu.List>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Root>
          );
        }
        render(<Toggle />);
        await openWithKeyboard(user);
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        await user.keyboard('{ArrowDown}{Enter}');

        expect(screen.queryByRole('searchbox')).toBeNull();
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.getByRole('menuitem', { name: 'Plain' })).toBeInTheDocument();
      });

      it('opens a highlighted submenu with the reading-direction arrow in RTL', async () => {
        const user = userEvent.setup();
        render(
          <DirectionProvider direction='rtl'>
            <SearchableWithSubmenu />
          </DirectionProvider>,
        );
        await openWithKeyboard(user);
        await user.keyboard('sha{ArrowDown}');

        await user.keyboard('{ArrowLeft}');
        await new Promise(r => requestAnimationFrame(r));

        expect(screen.getByRole('menuitem', { name: 'Email' })).toBeInTheDocument();
      });

      it('keeps a highlighted submenu closed on ArrowRight while query text is selected', async () => {
        const user = userEvent.setup();
        render(<SearchableWithSubmenu />);
        await openWithKeyboard(user);
        await user.keyboard('sha{ArrowDown}');
        input().setSelectionRange(0, 3);

        await user.keyboard('{ArrowRight}');
        await new Promise(r => requestAnimationFrame(r));

        expect(screen.queryByRole('menuitem', { name: 'Email' })).toBeNull();
      });
    });
    describe('in a submenu', () => {
      const people = ['Colin', 'Zoë', 'Nikos'];

      function SubmenuFilter({ onPick }: { onPick?: (name: string) => void }) {
        return (
          <Menu.Root>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item label='Edit'>Edit</Menu.Item>
                <Menu.Root
                  items={people}
                  itemToStringLabel={name => name}
                >
                  <Menu.Trigger>Share</Menu.Trigger>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Input aria-label='Filter people' />
                      <Menu.Clear />
                      <Menu.Empty>No people found</Menu.Empty>
                      <Menu.List>
                        <Menu.Collection>
                          {(name: string) => (
                            <Menu.Item
                              key={name}
                              label={name}
                              onClick={() => onPick?.(name)}
                            >
                              {name}
                            </Menu.Item>
                          )}
                        </Menu.Collection>
                      </Menu.List>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Root>
                <Menu.Item label='Delete'>Delete</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Root>
        );
      }

      function submenuInput() {
        return screen.getByRole('searchbox', { name: 'Filter people' });
      }

      async function openSubmenuWithKeyboard(user: ReturnType<typeof userEvent.setup>) {
        await openWithKeyboard(user);
        await user.keyboard('{ArrowDown}');
        expect(screen.getByRole('menuitem', { name: 'Share' })).toHaveFocus();
        await user.keyboard('{ArrowRight}');
        await new Promise(r => requestAnimationFrame(r));
      }

      it('filters the submenu items as the user types, leaving the parent items alone', async () => {
        const user = userEvent.setup();
        render(<SubmenuFilter />);
        await openSubmenuWithKeyboard(user);
        expect(submenuInput()).toHaveFocus();

        await user.keyboard('zo');

        expect(submenuInput()).toHaveValue('zo');
        expect(submenuInput()).toHaveFocus();
        expect(screen.getByRole('menuitem', { name: 'Zoë' })).toHaveAttribute('data-active', '');
        expect(screen.queryByRole('menuitem', { name: 'Colin' })).toBeNull();
        expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
        expect(screen.getByRole('menuitem', { name: 'Delete' })).toBeInTheDocument();
      });

      it('moves the highlight with the arrow keys and picks with Enter', async () => {
        const user = userEvent.setup();
        const onPick = vi.fn();
        render(<SubmenuFilter onPick={onPick} />);
        await openSubmenuWithKeyboard(user);

        await user.keyboard('o{ArrowDown}');

        expect(submenuInput()).toHaveAttribute(
          'aria-activedescendant',
          screen.getByRole('menuitem', { name: 'Zoë' }).id,
        );

        await user.keyboard('{Enter}');

        expect(onPick).toHaveBeenCalledWith('Zoë');
      });

      it('keeps the submenu and its parent open when Clear is clicked', async () => {
        const user = userEvent.setup();
        render(<SubmenuFilter />);
        await openSubmenuWithKeyboard(user);
        await user.keyboard('zo');

        await user.click(screen.getByRole('button', { name: 'Clear' }));

        expect(submenuInput()).toHaveValue('');
        expect(submenuInput()).toHaveFocus();
        expect(screen.getByRole('menuitem', { name: 'Colin' })).toBeInTheDocument();
        expect(screen.getByRole('menuitem', { name: 'Share' })).toHaveAttribute('data-open', '');
      });

      it('shows Empty when nothing in the submenu matches', async () => {
        const user = userEvent.setup();
        render(<SubmenuFilter />);
        await openSubmenuWithKeyboard(user);

        await user.keyboard('xyz');

        expect(screen.getByText('No people found')).toBeInTheDocument();
        expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
      });

      it('moves the caret with ArrowLeft and closes only once the caret reaches the start', async () => {
        const user = userEvent.setup();
        render(<SubmenuFilter />);
        await openSubmenuWithKeyboard(user);
        await user.keyboard('co');

        await user.keyboard('{ArrowLeft}{ArrowLeft}');
        expect(submenuInput()).toHaveFocus();
        expect(submenuInput()).toHaveProperty('selectionStart', 0);

        await user.keyboard('{ArrowLeft}');
        expect(screen.queryByRole('searchbox', { name: 'Filter people' })).toBeNull();
        expect(screen.getByRole('menuitem', { name: 'Share' })).toHaveFocus();
      });

      it('keeps the submenu open on ArrowLeft while text from the start is selected', async () => {
        const user = userEvent.setup();
        render(<SubmenuFilter />);
        await openSubmenuWithKeyboard(user);
        await user.keyboard('co');
        submenuInput().setSelectionRange(0, 2);

        await user.keyboard('{ArrowLeft}');

        expect(submenuInput()).toHaveFocus();
      });

      it('keeps every menu open when ArrowLeft moves the caret in a third-level search', async () => {
        const user = userEvent.setup();
        render(
          <Menu.Root>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Root>
                  <Menu.Trigger>Share</Menu.Trigger>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Root>
                        <Menu.Trigger>People</Menu.Trigger>
                        <Menu.Positioner>
                          <Menu.Popup>
                            <Menu.Input aria-label='Filter people' />
                            <Menu.List>
                              <Menu.Item label='Colin'>Colin</Menu.Item>
                            </Menu.List>
                          </Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Root>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Root>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Root>,
        );
        await openWithKeyboard(user);
        await user.keyboard('{ArrowDown}{ArrowRight}');
        await new Promise(r => requestAnimationFrame(r));
        await user.keyboard('{ArrowRight}');
        await new Promise(r => requestAnimationFrame(r));
        expect(submenuInput()).toHaveFocus();

        await user.keyboard('co{ArrowLeft}');

        expect(submenuInput()).toHaveFocus();
        expect(screen.getByRole('menuitem', { name: 'Share' })).toHaveAttribute('data-open', '');
        expect(screen.getByRole('menuitem', { name: 'People' })).toHaveAttribute('data-open', '');
      });
    });

    it('labels the popup as a dialog holding a searchbox and a menu', async () => {
      const user = userEvent.setup();
      render(<FilteredMenu />);
      await openWithKeyboard(user);

      const menu = screen.getByRole('menu');
      expect(screen.getByRole('dialog')).toContainElement(menu);
      expect(input()).toHaveAttribute('aria-controls', menu.id);
      expect(await axe(document.body, { rules: { region: { enabled: false } } })).toHaveNoViolations();
    });

    it('keeps a menu without an input on real focus', async () => {
      const user = userEvent.setup();
      render(
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item label='Cut'>Cut</Menu.Item>
              <Menu.Item label='Copy'>Copy</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Root>,
      );
      await openWithKeyboard(user);

      await user.keyboard('co');

      expect(screen.getByRole('menuitem', { name: 'Copy' })).toHaveFocus();
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });
});
