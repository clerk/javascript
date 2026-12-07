import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Checkbox } from '../../checkbox';
import { Radio } from '../../radio';
import { Menu } from '..';

function renderMenu(props?: { onSignOut?: () => void }) {
  return render(
    <Menu.Root>
      <Menu.Trigger />
      <Menu.Popup>
        <Menu.Item label='Add organization'>
          <Menu.Media>
            <svg data-testid='add-icon' />
          </Menu.Media>
          <Menu.Label>Add organization</Menu.Label>
        </Menu.Item>
        <Menu.Separator />
        <Menu.Item
          label='Sign out'
          onClick={props?.onSignOut}
        >
          <Menu.Label>Sign out</Menu.Label>
        </Menu.Item>
      </Menu.Popup>
    </Menu.Root>,
  );
}

const members = ['Colin', 'Mary'];

function renderFilteredMenu() {
  return render(
    <Menu.Root
      items={members}
      itemToStringLabel={member => member}
    >
      <Menu.Trigger>Assign</Menu.Trigger>
      <Menu.Popup>
        <Menu.InputGroup>
          <Menu.Input aria-label='Filter members' />
          <Menu.Clear aria-label='Clear search' />
        </Menu.InputGroup>
        <Menu.Empty>No members found</Menu.Empty>
        <Menu.List>
          <Menu.Collection>
            {(member: string) => (
              <Menu.Item
                key={member}
                label={member}
              >
                <Menu.Label>{member}</Menu.Label>
              </Menu.Item>
            )}
          </Menu.Collection>
        </Menu.List>
      </Menu.Popup>
    </Menu.Root>,
  );
}

describe('Mosaic Menu', () => {
  it('renders a ghost sm icon Button as the default trigger', () => {
    renderMenu();
    const trigger = screen.getByRole('button');
    expect(trigger).toHaveClass('cl-button', 'cl-menu-trigger');
    expect(trigger).toHaveAttribute('data-variant', 'ghost');
    expect(trigger).toHaveAttribute('data-size', 'sm');
    expect(trigger).toHaveAttribute('data-shape', 'square');
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
  });

  it('keeps a disabled default trigger focusable and closed when focusableWhenDisabled is set', async () => {
    render(
      <Menu.Root>
        <Menu.Trigger
          aria-label='Actions'
          disabled
          focusableWhenDisabled
        />
        <Menu.Popup>
          <Menu.Item label='Add organization'>
            <Menu.Label>Add organization</Menu.Label>
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );
    const trigger = screen.getByRole('button', { name: 'Actions' });

    expect(trigger).toBeEnabled();
    expect(trigger).toHaveAttribute('aria-disabled', 'true');

    const act = userEvent.setup();
    await act.tab();
    expect(trigger).toHaveFocus();

    await act.keyboard('{Enter}');
    await act.click(trigger);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('renders a consumer trigger passed via render', () => {
    render(
      <Menu.Root>
        <Menu.Trigger
          render={props => (
            <button
              type='button'
              {...props}
            />
          )}
        >
          Actions
        </Menu.Trigger>
        <Menu.Popup>
          <Menu.Item label='Add organization'>
            <Menu.Label>Add organization</Menu.Label>
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );
    const trigger = screen.getByRole('button', { name: 'Actions' });
    expect(trigger).toHaveClass('cl-menu-trigger');
    expect(trigger).not.toHaveClass('cl-button');
  });

  it('keeps the menu closed until the trigger is clicked', async () => {
    const user = userEvent.setup();
    renderMenu();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button'));

    // `role="menu"` sits on the positioner (floating-ui owns it); the popup is the surface inside.
    expect(screen.getByRole('menu')).toHaveClass('cl-menu-positioner');
    expect(screen.getByRole('menu').querySelector('.cl-menu-popup')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Add organization' })).toHaveAttribute('data-color', 'neutral');
    expect(screen.getByRole('separator')).toHaveClass('cl-menu-separator');
    expect(screen.getByTestId('add-icon')).toBeInTheDocument();
  });

  it('puts the items in a viewport inside the popup', async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole('button'));

    const popup = screen.getByRole('menu').querySelector('.cl-menu-popup');
    const viewport = popup?.querySelector('.cl-menu-viewport');
    expect(viewport).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Sign out' }).closest('.cl-menu-viewport')).toBe(viewport);
  });

  it('puts the search row outside the list', async () => {
    const user = userEvent.setup();
    renderFilteredMenu();

    await user.click(screen.getByRole('button', { name: 'Assign' }));

    expect(screen.getByRole('menu')).toHaveClass('cl-menu-list');
    expect(screen.getByRole('searchbox', { name: 'Filter members' }).closest('.cl-menu-list')).toBeNull();
  });

  it('keeps the clear button in the search row, marked empty until it has text, and clearing keeps focus', async () => {
    const user = userEvent.setup();
    renderFilteredMenu();

    await user.click(screen.getByRole('button', { name: 'Assign' }));
    const search = screen.getByRole('searchbox', { name: 'Filter members' });
    const clear = screen.getByRole('button', { name: 'Clear search' });
    expect(clear).toHaveAttribute('data-empty', '');
    expect(search.closest('.cl-menu-input-group')).not.toBeNull();

    await user.type(search, 'zzz');
    expect(screen.getByRole('status')).toHaveTextContent('No members found');
    expect(clear).not.toHaveAttribute('data-empty');

    await user.click(clear);
    expect(clear).toHaveAttribute('data-empty', '');
    expect(search).toHaveValue('');
    expect(search).toHaveFocus();
    expect(screen.getByRole('menuitem', { name: 'Colin' })).toBeInTheDocument();
  });

  it('calls an item handler and closes the menu on click', async () => {
    const user = userEvent.setup();
    const onSignOut = vi.fn();
    renderMenu({ onSignOut });

    await user.click(screen.getByRole('button'));
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }));

    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('marks a disabled item as aria-disabled and skips its handler', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.Item
            label='Sign out'
            disabled
            onClick={onClick}
          >
            <Menu.Label>Sign out</Menu.Label>
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );

    const item = screen.getByRole('menuitem', { name: 'Sign out' });
    expect(item).toHaveAttribute('aria-disabled', 'true');

    await user.click(item);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('reflects negative color on the item', () => {
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.Item
            label='Delete user'
            color='negative'
          >
            <Menu.Media>
              <svg data-testid='delete-icon' />
            </Menu.Media>
            <Menu.Label>Delete user</Menu.Label>
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );

    expect(screen.getByRole('menuitem', { name: 'Delete user' })).toHaveAttribute('data-color', 'negative');
    expect(screen.getByTestId('delete-icon').closest('.cl-menu-item')).toBeInTheDocument();
  });

  it('merges the className a render source hands an item', () => {
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.Item
            label='Sign out'
            render={<div className='from-render' />}
          >
            <Menu.Label>Sign out</Menu.Label>
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );

    expect(screen.getByRole('menuitem', { name: 'Sign out' })).toHaveClass('cl-menu-item', 'from-render');
  });

  it('renders the media slot as a span, so it is valid inside the item button', () => {
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.Item label='Add organization'>
            <Menu.Media>
              <svg data-testid='add-icon' />
            </Menu.Media>
            <Menu.Label>Add organization</Menu.Label>
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );

    const media = screen.getByTestId('add-icon').parentElement;
    expect(media?.tagName).toBe('SPAN');
    expect(media).toHaveClass('cl-menu-item-media');
    expect(media?.parentElement).toHaveClass('cl-menu-item');
  });

  it('holds the media column even where an item leads with nothing', () => {
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.Item label='Sign out'>
            <Menu.Media />
            <Menu.Label>Sign out</Menu.Label>
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );

    // The empty slot must not name the item, or every unillustrated row would read differently.
    expect(screen.getByRole('menuitem', { name: 'Sign out' }).querySelector('.cl-menu-item-media')).toBeInTheDocument();
  });

  it('styles checkbox and radio items as rows and marks their indicator with its own slot', async () => {
    const user = userEvent.setup();
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.CheckboxItem label='Show archived'>
            <Menu.Label>Show archived</Menu.Label>
            <Menu.CheckboxItemIndicator data-testid='archived-check' />
          </Menu.CheckboxItem>
          <Menu.RadioGroup
            aria-label='Accounts'
            defaultValue='alice'
          >
            <Menu.RadioItem
              label='Alice'
              value='alice'
            >
              <Menu.Label>Alice</Menu.Label>
              <Menu.RadioItemIndicator data-testid='alice-check' />
            </Menu.RadioItem>
          </Menu.RadioGroup>
        </Menu.Popup>
      </Menu.Root>,
    );

    const archived = screen.getByRole('menuitemcheckbox', { name: 'Show archived' });
    expect(archived).toHaveClass('cl-menu-checkbox-item');
    expect(screen.getByRole('group', { name: 'Accounts' })).toHaveClass('cl-menu-radio-group');
    expect(screen.getByRole('menuitemradio', { name: 'Alice' })).toHaveClass('cl-menu-radio-item');
    expect(screen.getByTestId('alice-check')).toHaveClass('cl-menu-radio-item-indicator');
    expect(screen.getByTestId('archived-check')).not.toHaveAttribute('data-checked');

    await user.click(archived);

    expect(screen.getByTestId('archived-check')).toHaveClass('cl-menu-checkbox-item-indicator');
  });

  it('keeps a check mounted in every row by default, marking only the checked one', () => {
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.RadioGroup
            aria-label='Accounts'
            defaultValue='alice'
          >
            <Menu.RadioItem
              label='Alice'
              value='alice'
            >
              <Menu.Label>Alice</Menu.Label>
              <Menu.RadioItemIndicator data-testid='alice-check' />
            </Menu.RadioItem>
            <Menu.RadioItem
              label='Bob'
              value='bob'
            >
              <Menu.Label>Bob</Menu.Label>
              <Menu.RadioItemIndicator data-testid='bob-check' />
            </Menu.RadioItem>
          </Menu.RadioGroup>
        </Menu.Popup>
      </Menu.Root>,
    );

    expect(screen.getByTestId('alice-check').querySelector('svg')).toBeInTheDocument();
    expect(screen.getByTestId('bob-check').querySelector('svg')).toBeInTheDocument();
    expect(screen.getByTestId('alice-check')).toHaveAttribute('data-checked', '');
    expect(screen.getByTestId('bob-check')).not.toHaveAttribute('data-checked');
  });

  it('forwards the media ref and swaps its element via render', () => {
    const ref = React.createRef<HTMLSpanElement>();
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.Item label='Sign out'>
            <Menu.Media
              ref={ref}
              render={props => <i {...props} />}
            />
            <Menu.Label>Sign out</Menu.Label>
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );

    expect(ref.current?.tagName).toBe('I');
    expect(ref.current).toHaveClass('cl-menu-item-media');
  });

  it('renders the label as a span inside the item, and names it', () => {
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.Item label='colin@clerk.dev'>
            <Menu.Media />
            <Menu.Label>colin@clerk.dev</Menu.Label>
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );

    const label = screen.getByRole('menuitem', { name: 'colin@clerk.dev' }).querySelector('.cl-menu-item-label');
    expect(label?.tagName).toBe('SPAN');
    expect(label).toHaveTextContent('colin@clerk.dev');
  });

  it('forwards the trigger ref', () => {
    const ref = React.createRef<HTMLButtonElement>();
    render(
      <Menu.Root>
        <Menu.Trigger ref={ref} />
        <Menu.Popup>
          <Menu.Item label='Sign out'>
            <Menu.Label>Sign out</Menu.Label>
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );
    expect(ref.current).toBe(screen.getByRole('button'));
  });

  it('forwards a ref to the separator', () => {
    const ref = React.createRef<HTMLDivElement>();
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.Item>Cut</Menu.Item>
          <Menu.Separator ref={ref} />
          <Menu.Item>Copy</Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );
    expect(ref.current).toBe(screen.getByRole('separator'));
  });

  it('gives a trigger with text the default Button shape', () => {
    render(
      <Menu.Root>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Popup>
          <Menu.Item label='Edit'>
            <Menu.Label>Edit</Menu.Label>
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );

    expect(screen.getByRole('button', { name: 'Actions' })).toHaveAttribute('data-shape', 'default');
  });

  it('marks only the negative item with the negative color', () => {
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.Item label='Edit'>
            <Menu.Label>Edit</Menu.Label>
          </Menu.Item>
          <Menu.Item
            label='Delete'
            color='negative'
          >
            <Menu.Label>Delete</Menu.Label>
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>,
    );

    expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveAttribute('data-color', 'negative');
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveAttribute('data-color', 'neutral');
  });

  it('renders the default check indicators inert with a check icon', () => {
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.CheckboxItem label='Show archived'>
            <Menu.Label>Show archived</Menu.Label>
            <Menu.CheckboxItemIndicator data-testid='archived-check' />
          </Menu.CheckboxItem>
          <Menu.RadioGroup
            aria-label='Accounts'
            defaultValue='alice'
          >
            <Menu.RadioItem
              label='Alice'
              value='alice'
            >
              <Menu.Label>Alice</Menu.Label>
              <Menu.RadioItemIndicator data-testid='alice-check' />
            </Menu.RadioItem>
          </Menu.RadioGroup>
        </Menu.Popup>
      </Menu.Root>,
    );

    for (const id of ['archived-check', 'alice-check']) {
      expect(screen.getByTestId(id)).toHaveAttribute('inert');
      expect(screen.getByTestId(id).querySelector('svg')).toBeInTheDocument();
    }
  });

  it("gives a Checkbox or Radio.Item inside an indicator the item's checked state, read-only and small", async () => {
    const user = userEvent.setup();
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.CheckboxItem
            label='Show archived'
            closeOnClick={false}
          >
            <Menu.Label>Show archived</Menu.Label>
            <Menu.CheckboxItemIndicator>
              <Checkbox data-testid='archived-box' />
            </Menu.CheckboxItemIndicator>
          </Menu.CheckboxItem>
          <Menu.RadioGroup
            aria-label='Accounts'
            defaultValue='alice'
          >
            <Menu.RadioItem
              label='Alice'
              value='alice'
              disabled
            >
              <Menu.Label>Alice</Menu.Label>
              <Menu.RadioItemIndicator>
                <Radio.Item data-testid='alice-radio' />
              </Menu.RadioItemIndicator>
            </Menu.RadioItem>
          </Menu.RadioGroup>
        </Menu.Popup>
      </Menu.Root>,
    );
    const box = screen.getByTestId('archived-box');
    const radio = screen.getByTestId('alice-radio');

    expect(box).not.toBeChecked();
    expect(box).toHaveAttribute('readonly');
    expect(box.closest('.cl-checkbox')).toHaveAttribute('data-size', 'sm');
    expect(radio).toBeChecked();
    expect(radio).toBeDisabled();
    expect(radio).toHaveAttribute('readonly');
    expect(radio.closest('.cl-radio')).toHaveAttribute('data-size', 'sm');

    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Show archived' }));

    expect(box).toBeChecked();
  });

  it('gives the search parts their styling hooks and renders Clear as a Button with an X', async () => {
    const user = userEvent.setup();
    renderFilteredMenu();

    await user.click(screen.getByRole('button', { name: 'Assign' }));
    await user.type(screen.getByRole('searchbox', { name: 'Filter members' }), 'zzz');

    expect(screen.getByRole('searchbox', { name: 'Filter members' })).toHaveClass('cl-menu-input');
    expect(screen.getByRole('button', { name: 'Clear search' })).toHaveClass('cl-menu-clear', 'cl-button');
    expect(screen.getByRole('button', { name: 'Clear search' }).querySelector('svg')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveClass('cl-menu-empty');
  });
});
