import { act, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { click, query, render } from '../../../__tests__/testing';
import { ProviderButton, ProviderButtonGroup } from '../index';

const googleProps = {
  icon: <svg data-testid='icon' />,
  longLabel: 'Continue with Google',
  shortLabel: 'Google',
};

const spinner = () => document.querySelector('.cl-spinner');
const iconBox = () => screen.getByTestId('icon').parentElement;

describe('Mosaic ProviderButton', () => {
  it('renders a neutral outline button that does not submit forms', async () => {
    await render(<ProviderButton {...googleProps} />);
    const button = query.button();
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveAttribute('data-color', 'neutral');
    expect(button).toHaveAttribute('data-variant', 'outline');
  });

  it('is named by the long label', async () => {
    await render(<ProviderButton {...googleProps} />);
    expect(query.button()).toHaveAccessibleName('Continue with Google');
  });

  it('forwards its ref and other button props', async () => {
    const ref = React.createRef<HTMLButtonElement>();
    const onClick = vi.fn();
    await render(
      <ProviderButton
        {...googleProps}
        ref={ref}
        onClick={onClick}
      />,
    );
    query.button().click();
    expect(ref.current).toBe(query.button());
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('renders no spinner while idle', async () => {
    await render(<ProviderButton {...googleProps} />);
    expect(spinner()).not.toBeInTheDocument();
    expect(query.button()).not.toHaveAttribute('aria-busy');
  });

  describe('while pending', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('goes inert and announces busy immediately, but stays focusable', async () => {
      await render(
        <ProviderButton
          {...googleProps}
          isPending
        />,
      );
      const button = query.button();
      expect(button).toHaveAttribute('aria-busy', 'true');
      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).not.toHaveAttribute('disabled');
      expect(button).toHaveAttribute('data-pending');
      expect(query.progressbar('pending')).toBeInTheDocument();
    });

    it('adds the pending label to the accessible name', async () => {
      await render(
        <ProviderButton
          {...googleProps}
          badge='Last used'
          isPending
          pendingLabel='Connecting'
        />,
      );
      expect(query.button()).toHaveAccessibleName(`${googleProps.longLabel}, Connecting, Last used`);
    });

    it('swaps the icon for the spinner only after the delay, and keeps the labels', async () => {
      await render(
        <ProviderButton
          {...googleProps}
          isPending
        />,
      );
      const idleClass = iconBox()?.className;
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(iconBox()?.className).not.toBe(idleClass);
      expect(screen.getByTestId('icon')).toBeInTheDocument();
      expect(query.text('Continue with Google')).toBeInTheDocument();
      expect(query.text('Google')).toBeInTheDocument();
    });

    it('does not draw the spinner for an action that ends before the delay', async () => {
      const { rerender } = await render(
        <ProviderButton
          {...googleProps}
          isPending
        />,
      );
      const hiddenClass = iconBox()?.className;
      act(() => {
        vi.advanceTimersByTime(100);
      });
      await rerender(<ProviderButton {...googleProps} />);
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(spinner()).not.toBeInTheDocument();
      expect(iconBox()?.className).toBe(hiddenClass);
    });

    it('takes a custom pending label', async () => {
      await render(
        <ProviderButton
          {...googleProps}
          isPending
          pendingLabel='Connecting'
        />,
      );
      expect(query.progressbar('Connecting')).toBeInTheDocument();
    });
  });

  it('does not fire clicks while pending', async () => {
    const onClick = vi.fn();
    await render(
      <ProviderButton
        {...googleProps}
        isPending
        onClick={onClick}
      />,
    );
    await click(query.button());
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('Mosaic ProviderButtonGroup', () => {
  it('defaults to the inline layout', async () => {
    await render(<ProviderButtonGroup data-testid='group' />);
    expect(screen.getByTestId('group')).toHaveClass('cl-provider-button-group');
    expect(screen.getByTestId('group')).toHaveAttribute('data-layout', 'inline');
  });

  it('takes the stacked layout', async () => {
    await render(
      <ProviderButtonGroup
        data-testid='group'
        layout='stacked'
      />,
    );
    expect(screen.getByTestId('group')).toHaveAttribute('data-layout', 'stacked');
  });

  it('keeps a pending button focusable while the group is disabled', async () => {
    await render(
      <ProviderButtonGroup disabled>
        <ProviderButton
          {...googleProps}
          isPending
        />
      </ProviderButtonGroup>,
    );
    expect(query.button()).toHaveAttribute('aria-disabled', 'true');
    expect(query.button()).not.toHaveAttribute('disabled');
  });

  it('sizes every button', async () => {
    await render(
      <ProviderButtonGroup size='sm'>
        <ProviderButton {...googleProps} />
        <ProviderButton
          {...googleProps}
          longLabel='Continue with GitHub'
          shortLabel='GitHub'
          size='lg'
        />
      </ProviderButtonGroup>,
    );
    expect(query.button('Continue with Google')).toHaveAttribute('data-size', 'sm');
    expect(query.button('Continue with GitHub')).toHaveAttribute('data-size', 'lg');
  });

  it('disables every button', async () => {
    await render(
      <ProviderButtonGroup disabled>
        <ProviderButton {...googleProps} />
        <ProviderButton
          {...googleProps}
          longLabel='Continue with GitHub'
          shortLabel='GitHub'
        />
      </ProviderButtonGroup>,
    );
    for (const button of query.button.all()) {
      expect(button).toBeDisabled();
    }
  });

  it('lets a button enable itself in a disabled group', async () => {
    await render(
      <ProviderButtonGroup disabled>
        <ProviderButton {...googleProps} />
        <ProviderButton
          {...googleProps}
          longLabel='Continue with GitHub'
          shortLabel='GitHub'
          disabled={false}
        />
      </ProviderButtonGroup>,
    );
    expect(query.button('Continue with Google')).toBeDisabled();
    expect(query.button('Continue with GitHub')).toBeEnabled();
  });
});
