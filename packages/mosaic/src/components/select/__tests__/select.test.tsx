import * as stylex from '@stylexjs/stylex';
import { screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, query, render } from '../../../__tests__/testing';
import { Field } from '../../field';
import { Select } from '..';

const roles = [
  { value: 'all', label: 'All roles' },
  { value: 'admin', label: 'Admin' },
  { value: 'member', label: 'Member' },
];

async function renderSelect(props?: Partial<Extract<React.ComponentProps<typeof Select.Root>, { multiple?: false }>>) {
  return render(
    <Select.Root
      items={roles}
      defaultValue='all'
      {...props}
    >
      <Select.Trigger placeholder='Choose a role' />
      <Select.Popup />
    </Select.Root>,
  );
}

describe('Mosaic Select', () => {
  it('renders an outline neutral md Button as the default trigger, showing the selected label', async () => {
    await renderSelect();
    const trigger = query.combobox();
    expect(trigger).toHaveClass('cl-button', 'cl-select-trigger');
    expect(trigger).toHaveAttribute('data-variant', 'outline');
    expect(trigger).toHaveAttribute('data-color', 'neutral');
    expect(trigger).toHaveAttribute('data-size', 'md');
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');
    expect(trigger.querySelector('.cl-select-value')).toHaveTextContent('All roles');
    expect(trigger.querySelector('.cl-select-trigger-icon')).toBeInTheDocument();
  });

  it('shows the placeholder until a value is selected', async () => {
    await renderSelect({ defaultValue: undefined });
    expect(query.combobox().querySelector('.cl-select-value')).toHaveTextContent('Choose a role');
  });

  it('keeps focus when switching between default and composed trigger content', async () => {
    const select = (children?: React.ReactNode) => (
      <Select.Root
        items={roles}
        defaultValue='all'
      >
        <Select.Trigger>{children}</Select.Trigger>
        <Select.Popup />
      </Select.Root>
    );
    const { rerender } = await render(select());
    const trigger = query.combobox();
    trigger.focus();

    await rerender(select(<Select.Value />));
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAccessibleName('All roles');

    await rerender(select());
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAccessibleName('All roles');
  });

  it('keeps trigger media separate from the selected label and accessible name', async () => {
    await render(
      <Select.Root items={roles}>
        <Select.Trigger placeholder='Choose a role'>
          <Select.Media>AB</Select.Media>
          <Select.Value />
        </Select.Trigger>
        <Select.Popup />
      </Select.Root>,
    );
    const trigger = query.combobox('Choose a role');
    expect(trigger).toHaveTextContent('AB');
    await click(trigger);
    await click(query.option('Admin'));
    expect(trigger).toHaveAccessibleName('Admin');
    expect(trigger).toHaveTextContent('AB');
  });

  it('names the trigger using the rendered value element id', async () => {
    await render(
      <Select.Root
        items={roles}
        defaultValue='all'
      >
        <Select.Trigger>
          <Select.Value render={<span id='role-value' />} />
        </Select.Trigger>
      </Select.Root>,
    );
    expect(query.combobox()).toHaveAttribute('aria-labelledby', 'role-value');
    expect(query.combobox()).toHaveAccessibleName(roles[0].label);
  });

  it('renders the ghost variant without a border', async () => {
    await render(
      <Select.Root
        items={[{ value: 'member', label: 'Member' }]}
        defaultValue='member'
      >
        <Select.Trigger variant='ghost' />
        <Select.Popup>
          <Select.Item
            value='member'
            label='Member'
          />
        </Select.Popup>
      </Select.Root>,
    );
    const trigger = query.combobox();
    expect(trigger).toHaveAttribute('data-variant', 'ghost');
    expect(trigger).toHaveClass('cl-select-trigger');
  });

  it('renders a consumer trigger passed via render', async () => {
    await render(
      <Select.Root
        items={[{ value: 'all', label: 'All roles' }]}
        defaultValue='all'
      >
        <Select.Trigger
          render={props => (
            <button
              type='button'
              {...props}
            />
          )}
        />
        <Select.Popup>
          <Select.Item
            value='all'
            label='All roles'
          />
        </Select.Popup>
      </Select.Root>,
    );
    const trigger = query.combobox();
    expect(trigger).toHaveClass('cl-select-trigger');
    expect(trigger).not.toHaveClass('cl-button');
    expect(trigger.querySelector('.cl-select-value')).toHaveTextContent('All roles');
  });

  it('keeps the listbox closed until the trigger is clicked', async () => {
    await renderSelect();
    expect(query.listbox.maybe()).toBeNull();

    await click(query.combobox());

    // `role="listbox"` sits on the positioner (floating-ui owns it); the popup is the surface inside.
    expect(query.listbox()).toHaveClass('cl-select-positioner');
    const popup = query.listbox().querySelector('.cl-select-popup');
    expect(popup).toBeInTheDocument();
    expect(popup?.querySelector('.cl-select-viewport')).toBeInTheDocument();
    expect(query.option.all()).toHaveLength(3);
  });

  it('marks the selected item and reserves the check on every row', async () => {
    await renderSelect();

    await click(query.combobox());

    const selected = query.option('All roles');
    expect(selected).toHaveAttribute('aria-selected', 'true');
    expect(selected).toHaveAttribute('data-selected', '');
    const selectedIndicator = selected.querySelector('.cl-select-item-indicator');
    expect(selectedIndicator).toHaveAttribute('data-selected', '');
    expect(selectedIndicator).toHaveAttribute('aria-hidden', 'true');

    const other = query.option('Admin');
    expect(other).not.toHaveAttribute('data-selected');
    const otherIndicator = other.querySelector('.cl-select-item-indicator');
    expect(otherIndicator).toBeInTheDocument();
    expect(otherIndicator).not.toHaveAttribute('data-selected');
  });

  it('keeps a composed row check mounted by default, marking only the selected one', async () => {
    await render(
      <Select.Root
        items={roles}
        defaultValue='admin'
        defaultOpen
      >
        <Select.Trigger />
        <Select.Popup>
          <Select.Item
            value='admin'
            label='Admin'
          >
            <Select.Content>
              <Select.Label>Admin</Select.Label>
            </Select.Content>
            <Select.ItemIndicator />
          </Select.Item>
          <Select.Item
            value='member'
            label='Member'
          >
            <Select.Content>
              <Select.Label>Member</Select.Label>
            </Select.Content>
            <Select.ItemIndicator />
          </Select.Item>
        </Select.Popup>
      </Select.Root>,
    );

    const admin = query.option('Admin');
    expect(admin.querySelector('.cl-select-item-indicator')).toHaveAttribute('data-selected', '');
    const member = query.option('Member');
    const memberIndicator = member.querySelector('.cl-select-item-indicator');
    expect(memberIndicator).toBeInTheDocument();
    expect(memberIndicator).not.toHaveAttribute('data-selected');
  });

  it('leaves the check to a composed row, which places its own', async () => {
    await render(
      <Select.Root
        items={roles}
        defaultValue='admin'
        defaultOpen
      >
        <Select.Trigger />
        <Select.Popup>
          <Select.Item
            value='admin'
            label='Admin'
          >
            <Select.Content>
              <Select.Label>Admin</Select.Label>
            </Select.Content>
            <Select.ItemIndicator />
          </Select.Item>
          <Select.Item
            value='member'
            label='Member'
          >
            <Select.Content>
              <Select.Label>Member</Select.Label>
            </Select.Content>
          </Select.Item>
        </Select.Popup>
      </Select.Root>,
    );

    const admin = query.option('Admin');
    expect(admin.querySelectorAll('.cl-select-item-indicator')).toHaveLength(1);
    expect(admin.querySelector('.cl-select-item-indicator')).toHaveAttribute('data-selected', '');
    const member = query.option('Member');
    expect(member.querySelector('.cl-select-item-indicator')).not.toBeInTheDocument();
  });

  it('selects an option on click, closes, and updates the trigger', async () => {
    const onValueChange = vi.fn();
    await renderSelect({ onValueChange });

    await click(query.combobox());
    await click(query.option('Admin'));

    expect(onValueChange).toHaveBeenCalledWith('admin');
    expect(query.listbox.maybe()).toBeNull();
    expect(query.combobox().querySelector('.cl-select-value')).toHaveTextContent('Admin');
  });

  it('toggles options without closing and lists every selected label when multiple', async () => {
    const onValueChange = vi.fn();
    await render(
      <Select.Root
        items={roles}
        multiple
        defaultValue={['admin']}
        onValueChange={onValueChange}
      >
        <Select.Trigger placeholder='Choose roles' />
        <Select.Popup />
      </Select.Root>,
    );

    await click(query.combobox());
    await click(query.option('Member'));

    expect(onValueChange).toHaveBeenCalledWith(['admin', 'member']);
    expect(query.listbox()).toHaveAttribute('aria-multiselectable', 'true');
    expect(query.option('Admin')).toHaveAttribute('data-selected', '');
    expect(query.option('Member')).toHaveAttribute('data-selected', '');
    expect(query.combobox().querySelector('.cl-select-value')).toHaveTextContent('Admin, Member');
  });

  it('selects every role from a select-all row that shows a check when all and a dash when some', async () => {
    await render(
      <Select.Root
        items={roles}
        multiple
        defaultValue={['admin']}
      >
        <Select.Trigger placeholder='Choose roles' />
        <Select.Popup>
          <Select.SelectAll label='Select all' />
          <Select.Separator data-testid='separator' />
          {roles.map(role => (
            <Select.Item
              key={role.value}
              {...role}
            />
          ))}
        </Select.Popup>
      </Select.Root>,
    );

    await click(query.combobox());
    const selectAll = query.option('Select all');
    expect(selectAll).toHaveClass('cl-select-select-all');
    expect(screen.getByTestId('separator')).toHaveClass('cl-select-separator');
    expect(selectAll).toHaveAttribute('data-indeterminate', '');
    expect(selectAll.querySelector('.cl-select-select-all-indicator[data-state="checked"]')).toBeInTheDocument();
    expect(selectAll.querySelector('.cl-select-select-all-indicator[data-state="indeterminate"]')).toBeInTheDocument();

    await click(selectAll);
    expect(selectAll).toHaveAttribute('data-checked', '');
    expect(query.combobox().querySelector('.cl-select-value')).toHaveTextContent('Admin, All roles, Member');
  });

  it('renders the value through a function passed as trigger children', async () => {
    await render(
      <Select.Root
        items={roles}
        multiple
        defaultValue={['admin', 'member']}
      >
        <Select.Trigger>{value => `${value.length} roles`}</Select.Trigger>
        <Select.Popup />
      </Select.Root>,
    );

    const trigger = query.combobox();
    expect(trigger.querySelector('.cl-select-value')).toHaveTextContent('2 roles');
    expect(trigger.querySelector('.cl-select-trigger-icon')).toBeInTheDocument();
  });

  it('renders and selects items whose values are objects', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onValueChange = vi.fn();
    const admin = { value: { id: 'admin' }, label: 'Admin' };
    const member = { value: { id: 'member' }, label: 'Member' };
    const renderItems = (items: (typeof admin)[]) => (
      <Select.Root
        items={items}
        onValueChange={onValueChange}
      >
        <Select.Trigger />
        <Select.Popup />
      </Select.Root>
    );
    const { rerender } = await render(renderItems([admin, member]));

    await click(query.combobox());
    await click(query.option('Member'));
    await rerender(renderItems([member, admin]));
    await click(query.combobox());

    expect(onValueChange).toHaveBeenCalledWith(member.value);
    expect(query.option.all().map(option => option.textContent)).toEqual(['Member', 'Admin']);
    expect(query.option('Member')).toHaveAttribute('data-selected', '');
    expect(query.option('Admin')).not.toHaveAttribute('data-selected');
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('renders one option per item when the popup is given no children', async () => {
    await render(
      <Select.Root
        items={[
          { value: 'member', label: 'Member', description: 'Non-privileged' },
          { value: 'admin', label: 'Admin', disabled: true },
        ]}
        defaultOpen
      >
        <Select.Trigger />
        <Select.Popup />
      </Select.Root>,
    );

    const member = query.option('Member');
    expect(member).toHaveAttribute('data-described', '');
    expect(member).toHaveAccessibleDescription('Non-privileged');
    expect(query.option('Admin')).toHaveAttribute('aria-disabled', 'true');
  });

  it('renders the label and description as separate slots, with the description off the name', async () => {
    await render(
      <Select.Root
        items={[{ value: 'admin', label: 'Admin' }]}
        defaultOpen
      >
        <Select.Trigger />
        <Select.Popup>
          <Select.Item
            value='admin'
            label='Admin'
            description='Can manage members and settings'
          />
        </Select.Popup>
      </Select.Root>,
    );

    const option = query.option('Admin');
    expect(option).toHaveAttribute('data-described', '');
    expect(option.querySelector('.cl-select-item-label')).toHaveTextContent('Admin');
    expect(option.querySelector('.cl-select-item-description')).toHaveTextContent('Can manage members and settings');
  });

  it('composes media beside a content column of label and description', async () => {
    await render(
      <Select.Root
        items={[{ value: 'acme', label: 'Acme' }]}
        defaultOpen
      >
        <Select.Trigger />
        <Select.Popup>
          <Select.Item
            value='acme'
            label='Acme'
          >
            <Select.Media>
              <svg data-testid='acme-logo' />
            </Select.Media>
            <Select.Content>
              <Select.Label>Acme</Select.Label>
              <Select.Description>Owner</Select.Description>
            </Select.Content>
          </Select.Item>
        </Select.Popup>
      </Select.Root>,
    );

    const option = query.option('Acme');
    expect(option).toHaveAttribute('data-described', '');
    expect(option).toHaveAccessibleDescription('Owner');

    const media = screen.getByTestId('acme-logo').parentElement;
    expect(media?.tagName).toBe('SPAN');
    expect(media).toHaveClass('cl-select-item-media');
    expect(media?.parentElement).toBe(option);

    const content = option.querySelector('.cl-select-item-content');
    expect(content?.previousElementSibling).toBe(media);
    expect(content?.querySelector('.cl-select-item-label')).toHaveTextContent('Acme');
    expect(content?.querySelector('.cl-select-item-description')).toHaveTextContent('Owner');
  });

  it('leaves a composed option without a description undescribed', async () => {
    await render(
      <Select.Root
        items={[{ value: 'acme', label: 'Acme' }]}
        defaultOpen
      >
        <Select.Trigger />
        <Select.Popup>
          <Select.Item
            value='acme'
            label='Acme'
          >
            <Select.Media />
            <Select.Content>
              <Select.Label>Acme</Select.Label>
            </Select.Content>
          </Select.Item>
        </Select.Popup>
      </Select.Root>,
    );

    const option = query.option('Acme');
    expect(option).not.toHaveAttribute('data-described');
    expect(option).not.toHaveAttribute('aria-describedby');
  });

  it('keeps the remaining description when another one in the option unmounts', async () => {
    function Options({ showSecond }: { showSecond: boolean }) {
      return (
        <Select.Root
          items={[{ value: 'acme', label: 'Acme' }]}
          defaultOpen
        >
          <Select.Trigger />
          <Select.Popup>
            <Select.Item
              value='acme'
              label='Acme'
            >
              <Select.Content>
                <Select.Label>Acme</Select.Label>
                <Select.Description>Owner</Select.Description>
                {showSecond ? <Select.Description>Billing</Select.Description> : null}
              </Select.Content>
            </Select.Item>
          </Select.Popup>
        </Select.Root>
      );
    }

    const { rerender } = await render(<Options showSecond />);
    expect(query.option('Acme')).toHaveAccessibleDescription('Owner Billing');

    await rerender(<Options showSecond={false} />);
    expect(query.option('Acme')).toHaveAccessibleDescription('Owner');
  });

  it('forwards the media ref and swaps its element via render', async () => {
    const ref = React.createRef<HTMLSpanElement>();
    await render(
      <Select.Root
        items={[{ value: 'acme', label: 'Acme' }]}
        defaultOpen
      >
        <Select.Trigger />
        <Select.Popup>
          <Select.Item
            value='acme'
            label='Acme'
          >
            <Select.Media
              ref={ref}
              render={<span data-testid='custom-media' />}
            />
            <Select.Content>
              <Select.Label>Acme</Select.Label>
            </Select.Content>
          </Select.Item>
        </Select.Popup>
      </Select.Root>,
    );

    expect(ref.current).toBe(screen.getByTestId('custom-media'));
    expect(ref.current).toHaveClass('cl-select-item-media');
  });

  it('marks a disabled option as aria-disabled and does not select it', async () => {
    const onValueChange = vi.fn();
    await render(
      <Select.Root
        items={[{ value: 'admin', label: 'Admin' }]}
        defaultOpen
        onValueChange={onValueChange}
      >
        <Select.Trigger />
        <Select.Popup>
          <Select.Item
            value='admin'
            label='Admin'
            disabled
          />
        </Select.Popup>
      </Select.Root>,
    );

    const option = query.option('Admin');
    expect(option).toHaveAttribute('aria-disabled', 'true');

    await click(option);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('composes consumer xstyle onto the popup and items', async () => {
    const caller = stylex.create({ popup: { marginTop: '8px' }, item: { paddingInline: 0 } });
    await render(
      <Select.Root
        items={[{ value: 'admin', label: 'Admin' }]}
        defaultOpen
      >
        <Select.Trigger />
        <Select.Popup xstyle={caller.popup}>
          <Select.Item
            value='admin'
            label='Admin'
            xstyle={caller.item}
          />
        </Select.Popup>
      </Select.Root>,
    );

    expect(query.listbox().querySelector('.cl-select-popup')).toHaveClass(
      'cl-select-popup',
      stylex.props(caller.popup).className ?? '',
    );
    expect(query.option('Admin')).toHaveClass('cl-select-item', stylex.props(caller.item).className ?? '');
  });

  it('merges the className a render source hands an option', async () => {
    await render(
      <Select.Root
        items={[{ value: 'admin', label: 'Admin' }]}
        defaultOpen
      >
        <Select.Trigger />
        <Select.Popup>
          <Select.Item
            value='admin'
            label='Admin'
            render={<div className='from-render' />}
          />
        </Select.Popup>
      </Select.Root>,
    );

    expect(query.option('Admin')).toHaveClass('cl-select-item', 'from-render');
  });

  it('forwards the trigger ref', async () => {
    const ref = React.createRef<HTMLButtonElement>();
    await render(
      <Select.Root items={[{ value: 'admin', label: 'Admin' }]}>
        <Select.Trigger ref={ref} />
        <Select.Popup>
          <Select.Item
            value='admin'
            label='Admin'
          />
        </Select.Popup>
      </Select.Root>,
    );
    expect(ref.current).toBe(query.combobox());
  });

  it('connects the trigger to a surrounding Field', async () => {
    await render(
      <Field.Root
        required
        invalid
      >
        <Field.Label>Role</Field.Label>
        <Select.Root
          items={roles}
          defaultValue='admin'
        >
          <Select.Trigger />
          <Select.Popup />
        </Select.Root>
        <Field.Description>Who can manage members.</Field.Description>
        <Field.Error>Pick a role.</Field.Error>
      </Field.Root>,
    );

    const trigger = query.combobox();
    const label = query.text('Role');
    const value = trigger.querySelector('.cl-select-value');
    const description = query.text('Who can manage members.');
    const error = query.text('Pick a role.').closest('p');
    expect(value?.id).not.toBe('');
    expect(trigger).toHaveAttribute('aria-labelledby', `${label.id} ${value?.id}`);
    expect(trigger).toHaveAttribute('aria-describedby', `${description.id} ${error?.id}`);
    expect(trigger).toHaveAttribute('aria-invalid', 'true');
    expect(trigger).toHaveAttribute('aria-required', 'true');
    expect(trigger).not.toHaveAttribute('required');
    expect(trigger).toHaveAccessibleName('Role Admin');

    await click(trigger);
    await click(query.option('Member'));
    expect(trigger).toHaveAccessibleName('Role Member');
  });

  it('disables the trigger from a disabled Field', async () => {
    await render(
      <Field.Root disabled>
        <Field.Label>Role</Field.Label>
        <Select.Root
          items={roles}
          defaultValue='admin'
        >
          <Select.Trigger />
          <Select.Popup />
        </Select.Root>
      </Field.Root>,
    );
    expect(query.combobox()).toBeDisabled();
  });

  it('names the trigger by its value outside a Field', async () => {
    await renderSelect();
    const trigger = query.combobox();
    const value = trigger.querySelector('.cl-select-value');
    expect(trigger).toHaveAttribute('aria-labelledby', value?.id);
    expect(trigger).toHaveAccessibleName('All roles');
  });

  it('keeps a consumer aria-label ahead of the value', async () => {
    await render(
      <Select.Root
        items={roles}
        defaultValue='all'
      >
        <Select.Trigger aria-label='Filter by role' />
        <Select.Popup />
      </Select.Root>,
    );
    expect(query.combobox()).toHaveAccessibleName('Filter by role All roles');
  });

  it('does not reference the value id when the trigger renders its own children', async () => {
    await render(
      <Select.Root
        items={roles}
        defaultValue='all'
      >
        <Select.Trigger aria-label='Filter by role'>Custom</Select.Trigger>
        <Select.Popup />
      </Select.Root>,
    );
    const trigger = query.combobox();
    expect(trigger).toHaveAttribute('aria-labelledby', trigger.id);
    expect(trigger).toHaveAccessibleName('Filter by role');
    expect(screen.getByText('Custom')).toHaveClass('cl-button-label');
  });
});
