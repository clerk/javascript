import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Checkbox } from '../../checkbox';
import { Radio } from '../../radio';
import { Menu } from '..';

afterEach(() => cleanup());

describe('Menu.CheckboxItemIndicator', () => {
  it('shows the default check only on the checked item', () => {
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.CheckboxItem
            label='Archived'
            defaultChecked
          >
            <Menu.Label>Archived</Menu.Label>
            <Menu.CheckboxItemIndicator data-testid='archived-check' />
          </Menu.CheckboxItem>
          <Menu.CheckboxItem label='Drafts'>
            <Menu.Label>Drafts</Menu.Label>
            <Menu.CheckboxItemIndicator data-testid='drafts-check' />
          </Menu.CheckboxItem>
        </Menu.Popup>
      </Menu.Root>,
    );

    const visibility = (testId: string) => {
      const glyph = screen.getByTestId(testId).querySelector('svg');
      return glyph ? getComputedStyle(glyph).visibility : 'missing';
    };
    expect(visibility('archived-check')).toBe('visible');
    expect(visibility('drafts-check')).toBe('hidden');
  });

  it('composes a checkbox that stays visible, follows the item and never takes focus', async () => {
    const user = userEvent.setup();
    render(
      <Menu.Root defaultOpen>
        <Menu.Trigger />
        <Menu.Popup>
          <Menu.CheckboxItem label='Drafts'>
            <Menu.CheckboxItemIndicator data-testid='drafts-check'>
              <Checkbox />
            </Menu.CheckboxItemIndicator>
            <Menu.Label>Drafts</Menu.Label>
          </Menu.CheckboxItem>
        </Menu.Popup>
      </Menu.Root>,
    );

    const indicator = screen.getByTestId('drafts-check');
    const box = indicator.querySelector('input');
    expect(getComputedStyle(indicator).visibility).toBe('visible');
    expect(box).not.toBeChecked();

    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Drafts' }));

    expect(box).toBeChecked();
    expect(screen.getByRole('menuitemcheckbox', { name: 'Drafts' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByRole('checkbox')).toBeNull();

    box?.focus();
    expect(box).not.toHaveFocus();
  });

  it('draws the composed checkbox tick in the checkbox color, not the menu icon color', () => {
    render(
      <>
        <Checkbox
          defaultChecked
          size='sm'
          data-testid='standalone'
        />
        <Menu.Root defaultOpen>
          <Menu.Trigger />
          <Menu.Popup>
            <Menu.CheckboxItem
              label='Drafts'
              defaultChecked
            >
              <Menu.CheckboxItemIndicator data-testid='drafts-check'>
                <Checkbox />
              </Menu.CheckboxItemIndicator>
              <Menu.Label>Drafts</Menu.Label>
            </Menu.CheckboxItem>
          </Menu.Popup>
        </Menu.Root>
      </>,
    );

    const tickColor = (root: Element | null | undefined) => {
      const tick = root?.querySelector('svg');
      return tick ? getComputedStyle(tick).color : 'missing';
    };
    const standalone = screen.getByTestId('standalone').parentElement;
    expect(tickColor(screen.getByTestId('drafts-check'))).toBe(tickColor(standalone));
    const composed = screen.getByTestId('drafts-check').querySelector('input');
    expect(composed?.getBoundingClientRect().width).toBe(
      screen.getByTestId('standalone').getBoundingClientRect().width,
    );
  });
});

describe('Menu.RadioItemIndicator', () => {
  it('composes a radio that stays visible, follows the group and never takes focus', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Radio.Item
          size='sm'
          data-testid='standalone'
        />
        <Menu.Root defaultOpen>
          <Menu.Trigger />
          <Menu.Popup>
            <Menu.RadioGroup defaultValue='any'>
              <Menu.RadioItem
                value='any'
                label='is any of'
              >
                <Menu.RadioItemIndicator data-testid='any-radio'>
                  <Radio.Item />
                </Menu.RadioItemIndicator>
                <Menu.Label>is any of</Menu.Label>
              </Menu.RadioItem>
              <Menu.RadioItem
                value='none'
                label='is none of'
              >
                <Menu.RadioItemIndicator data-testid='none-radio'>
                  <Radio.Item />
                </Menu.RadioItemIndicator>
                <Menu.Label>is none of</Menu.Label>
              </Menu.RadioItem>
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Root>
      </>,
    );

    const any = screen.getByTestId('any-radio').querySelector('input');
    const none = screen.getByTestId('none-radio').querySelector('input');
    expect(getComputedStyle(screen.getByTestId('none-radio')).visibility).toBe('visible');
    expect(any).toBeChecked();
    expect(none).not.toBeChecked();
    expect(none?.getBoundingClientRect().width).toBe(screen.getByTestId('standalone').getBoundingClientRect().width);

    await user.click(screen.getByRole('menuitemradio', { name: 'is none of' }));

    expect(any).not.toBeChecked();
    expect(none).toBeChecked();
    expect(screen.getAllByRole('radio')).toHaveLength(1);

    none?.focus();
    expect(none).not.toHaveFocus();
  });
});

describe('Menu closing', () => {
  it('leaves focus where it went when the pointer leaves an item of a closing menu', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Menu.Root>
          <Menu.Trigger aria-label='Actions' />
          <Menu.Popup>
            <Menu.Item
              label='Rename'
              onClick={() => requestAnimationFrame(() => screen.getByRole('textbox', { name: 'Name' }).focus())}
            >
              <Menu.Label>Rename</Menu.Label>
            </Menu.Item>
          </Menu.Popup>
        </Menu.Root>
        <input aria-label='Name' />
      </>,
    );

    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Rename' }));
    const input = screen.getByRole('textbox', { name: 'Name' });
    await vi.waitFor(() => expect(document.activeElement).toBe(input));
    await user.hover(input);

    expect(document.activeElement).toBe(input);
  });
});
