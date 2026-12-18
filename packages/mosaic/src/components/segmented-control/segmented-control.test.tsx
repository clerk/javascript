import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, focus, press, query, render } from '../../__tests__/testing';
import { DirectionProvider } from '../../primitives/direction-provider';
import { SegmentedControl } from '.';

function BillingPeriod(props: Partial<React.ComponentProps<typeof SegmentedControl.Root>>) {
  return (
    <SegmentedControl.Root
      aria-label='Billing period'
      {...props}
    >
      <SegmentedControl.Item value='monthly'>Monthly</SegmentedControl.Item>
      <SegmentedControl.Item value='annual'>Annual</SegmentedControl.Item>
    </SegmentedControl.Root>
  );
}

describe('Mosaic SegmentedControl', () => {
  it('renders a radio group with styled parts', async () => {
    await render(<BillingPeriod defaultValue='monthly' />);

    expect(query.radiogroup('Billing period')).toHaveClass('cl-segmented-control-root');
    const monthly = query.radio('Monthly');
    expect(monthly).toHaveClass('cl-segmented-control-item');
    expect(monthly).toHaveAttribute('aria-checked', 'true');
    expect(monthly).toHaveAttribute('data-selected');
    expect(query.radio('Annual')).toHaveAttribute('aria-checked', 'false');
  });

  it('selects an item on click', async () => {
    const onValueChange = vi.fn();
    await render(
      <BillingPeriod
        defaultValue='monthly'
        onValueChange={onValueChange}
      />,
    );

    await click(query.radio('Annual'));

    expect(query.radio('Annual')).toHaveAttribute('aria-checked', 'true');
    expect(onValueChange).toHaveBeenCalledWith('annual');
  });

  it('tabs onto the selected item and moves the selection with arrow keys', async () => {
    await render(<BillingPeriod defaultValue='annual' />);

    await press.Tab();
    expect(query.radio('Annual')).toHaveFocus();

    await press.ArrowLeft();
    const monthly = query.radio('Monthly');
    expect(monthly).toHaveFocus();
    expect(monthly).toHaveAttribute('aria-checked', 'true');
  });

  it('flips the arrow keys in a right-to-left layout', async () => {
    await render(
      <DirectionProvider direction='rtl'>
        <BillingPeriod defaultValue='monthly' />
      </DirectionProvider>,
    );

    await press.Tab();
    await press.ArrowLeft();

    expect(query.radio('Annual')).toHaveFocus();
    expect(query.radio('Annual')).toHaveAttribute('aria-checked', 'true');
  });

  it('does not select an item that is focused without keyboard navigation', async () => {
    const onValueChange = vi.fn();
    await render(
      <BillingPeriod
        value='monthly'
        onValueChange={onValueChange}
      />,
    );

    await focus(query.radio('Annual'));

    expect(onValueChange).not.toHaveBeenCalled();
    expect(query.radio('Monthly')).toHaveAttribute('aria-checked', 'true');
  });

  it('keeps a disabled item focusable and skips it with the arrow keys', async () => {
    await render(
      <SegmentedControl.Root
        aria-label='Billing period'
        defaultValue='monthly'
      >
        <SegmentedControl.Item value='monthly'>Monthly</SegmentedControl.Item>
        <SegmentedControl.Item
          value='annual'
          disabled
        >
          Annual
        </SegmentedControl.Item>
        <SegmentedControl.Item value='lifetime'>Lifetime</SegmentedControl.Item>
      </SegmentedControl.Root>,
    );

    expect(query.radio('Annual')).not.toHaveAttribute('disabled');
    expect(query.radio('Annual')).toHaveAttribute('aria-disabled', 'true');

    await press.Tab();
    await press.ArrowRight();

    expect(query.radio('Lifetime')).toHaveFocus();
    expect(query.radio('Lifetime')).toHaveAttribute('aria-checked', 'true');
  });

  it('moves to and selects the first and last enabled items with Home and End', async () => {
    await render(
      <SegmentedControl.Root
        aria-label='Billing period'
        defaultValue='monthly'
      >
        <SegmentedControl.Item
          value='free'
          disabled
        >
          Free
        </SegmentedControl.Item>
        <SegmentedControl.Item value='monthly'>Monthly</SegmentedControl.Item>
        <SegmentedControl.Item value='annual'>Annual</SegmentedControl.Item>
        <SegmentedControl.Item
          value='lifetime'
          disabled
        >
          Lifetime
        </SegmentedControl.Item>
      </SegmentedControl.Root>,
    );

    await press.Tab();
    await press.End();

    expect(query.radio('Annual')).toHaveFocus();
    expect(query.radio('Annual')).toHaveAttribute('aria-checked', 'true');

    await press.Home();

    expect(query.radio('Monthly')).toHaveFocus();
    expect(query.radio('Monthly')).toHaveAttribute('aria-checked', 'true');
  });

  it('keeps moving focus with the arrow keys when a controlled parent ignores onValueChange', async () => {
    const onValueChange = vi.fn();
    await render(
      <SegmentedControl.Root
        aria-label='Billing period'
        value='monthly'
        onValueChange={onValueChange}
      >
        <SegmentedControl.Item value='monthly'>Monthly</SegmentedControl.Item>
        <SegmentedControl.Item value='annual'>Annual</SegmentedControl.Item>
        <SegmentedControl.Item value='lifetime'>Lifetime</SegmentedControl.Item>
      </SegmentedControl.Root>,
    );

    await press.Tab();
    await press.ArrowRight();
    await press.ArrowRight();

    expect(query.radio('Lifetime')).toHaveFocus();
    expect(onValueChange).toHaveBeenLastCalledWith('lifetime');
    expect(query.radio('Monthly')).toHaveAttribute('aria-checked', 'true');
  });

  it('does not select a disabled item', async () => {
    await render(
      <SegmentedControl.Root
        aria-label='Billing period'
        defaultValue='monthly'
      >
        <SegmentedControl.Item value='monthly'>Monthly</SegmentedControl.Item>
        <SegmentedControl.Item
          value='annual'
          disabled
        >
          Annual
        </SegmentedControl.Item>
      </SegmentedControl.Root>,
    );

    await click(query.radio('Annual'));

    expect(query.radio('Annual')).toHaveAttribute('aria-checked', 'false');
    expect(query.radio('Annual')).toHaveAttribute('data-disabled');
  });

  it('marks the indicator with the direction the selection traveled', async () => {
    const { container } = await render(<BillingPeriod defaultValue='monthly' />);
    const indicator = container.querySelector('.cl-segmented-control-indicator');

    expect(indicator).toHaveAttribute('aria-hidden', 'true');

    await click(query.radio('Annual'));
    expect(indicator).toHaveAttribute('data-direction', 'forward');

    await click(query.radio('Monthly'));
    expect(indicator).toHaveAttribute('data-direction', 'backward');
  });

  it('marks the direction when a controlled value changes', async () => {
    const { container, rerender } = await render(<BillingPeriod value='annual' />);
    await rerender(<BillingPeriod value='monthly' />);

    expect(container.querySelector('.cl-segmented-control-indicator')).toHaveAttribute('data-direction', 'backward');
  });

  it('marks the direction when a controlled parent follows onValueChange', async () => {
    function Controlled() {
      const [value, setValue] = React.useState('annual');
      return (
        <BillingPeriod
          value={value}
          onValueChange={setValue}
        />
      );
    }
    const { container } = await render(<Controlled />);

    await click(query.radio('Monthly'));

    expect(query.radio('Monthly')).toHaveAttribute('aria-checked', 'true');
    expect(container.querySelector('.cl-segmented-control-indicator')).toHaveAttribute('data-direction', 'backward');
  });

  it('emits data-selected ahead of the roving tabindex', async () => {
    await render(<BillingPeriod defaultValue='monthly' />);
    const names = Array.from(query.radio('Monthly').attributes).map(a => a.name);

    expect(names.indexOf('data-selected')).toBeGreaterThanOrEqual(0);
    expect(names.indexOf('data-selected')).toBeLessThan(names.indexOf('tabindex'));
  });
});
