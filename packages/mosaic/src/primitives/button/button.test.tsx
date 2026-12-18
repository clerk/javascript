import { cleanup } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, focus, press, query, render } from '../../__tests__/testing';
import { axe } from '../test-utils/axe';
import { Button } from './index';

afterEach(() => cleanup());

describe('Button', () => {
  describe('native button', () => {
    it('renders a button with an explicit type', async () => {
      await render(<Button>Save</Button>);

      const button = query.button('Save');
      expect(button.tagName).toBe('BUTTON');
      expect(button).toHaveAttribute('type', 'button');
    });

    it('lets the consumer override the type', async () => {
      await render(<Button type='submit'>Save</Button>);

      expect(query.button('Save')).toHaveAttribute('type', 'submit');
    });

    it('calls onClick when enabled', async () => {
      const onClick = vi.fn();
      await render(<Button onClick={onClick}>Save</Button>);

      await click(query.button('Save'));

      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('forwards its ref', async () => {
      const ref = React.createRef<HTMLButtonElement>();
      await render(<Button ref={ref}>Save</Button>);

      expect(ref.current).toBe(query.button('Save'));
    });
  });

  describe('disabled', () => {
    it('sets the native disabled attribute', async () => {
      await render(<Button disabled>Save</Button>);

      const button = query.button('Save');
      expect(button).toBeDisabled();
      expect(button).not.toHaveAttribute('aria-disabled');
      expect(button).toHaveAttribute('data-disabled');
    });

    it('is not reachable by keyboard', async () => {
      await render(<Button disabled>Save</Button>);

      await press.Tab();

      expect(query.button('Save')).not.toHaveFocus();
    });
  });

  describe('focusableWhenDisabled', () => {
    it('marks the button aria-disabled instead of disabled', async () => {
      await render(
        <Button
          disabled
          focusableWhenDisabled
        >
          Save
        </Button>,
      );

      const button = query.button('Save');
      expect(button).not.toBeDisabled();
      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).toHaveAttribute('data-disabled');
    });

    it('stays reachable by keyboard', async () => {
      await render(
        <Button
          disabled
          focusableWhenDisabled
        >
          Save
        </Button>,
      );

      await press.Tab();

      expect(query.button('Save')).toHaveFocus();
    });

    it('keeps focus when it becomes disabled', async () => {
      const { rerender } = await render(<Button focusableWhenDisabled>Save</Button>);
      const button = query.button('Save');
      button.focus();

      await rerender(
        <Button
          disabled
          focusableWhenDisabled
        >
          Save
        </Button>,
      );

      expect(button).toHaveFocus();
    });

    it('does not call onClick on click', async () => {
      const onClick = vi.fn();
      await render(
        <Button
          disabled
          focusableWhenDisabled
          onClick={onClick}
        >
          Save
        </Button>,
      );

      await click(query.button('Save'));

      expect(onClick).not.toHaveBeenCalled();
    });

    it('does not call onClick on Enter or Space', async () => {
      const onClick = vi.fn();
      await render(
        <Button
          disabled
          focusableWhenDisabled
          onClick={onClick}
        >
          Save
        </Button>,
      );

      await focus(query.button('Save'));
      await press.Enter();
      await press.Space();

      expect(onClick).not.toHaveBeenCalled();
    });

    it('does not submit the surrounding form', async () => {
      const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
      await render(
        <form onSubmit={onSubmit}>
          <Button
            type='submit'
            disabled
            focusableWhenDisabled
          >
            Save
          </Button>
        </form>,
      );

      await click(query.button('Save'));

      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('can be tabbed past', async () => {
      await render(
        <div>
          <Button
            disabled
            focusableWhenDisabled
          >
            Save
          </Button>
          <input aria-label='After' />
        </div>,
      );

      await focus(query.button('Save'));
      await press.Tab();

      expect(query.textbox('After')).toHaveFocus();
    });

    it('lets keys still reach an ancestor', async () => {
      const onAncestorKeyDown = vi.fn();
      await render(
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- stands in for a dialog listening for Escape
        <div onKeyDown={onAncestorKeyDown}>
          <Button
            disabled
            focusableWhenDisabled
          >
            Save
          </Button>
        </div>,
      );

      await focus(query.button('Save'));
      await press.Escape();

      expect(onAncestorKeyDown).toHaveBeenCalled();
    });

    it('does not take focus on pointer interaction', async () => {
      await render(
        <div>
          <input aria-label='Name' />
          <Button
            disabled
            focusableWhenDisabled
          >
            Save
          </Button>
        </div>,
      );

      const input = query.textbox('Name');
      input.focus();
      await click(query.button('Save'));

      expect(input).toHaveFocus();
    });
  });

  describe('non-native button', () => {
    it('applies button semantics to the rendered element', async () => {
      await render(
        <Button
          nativeButton={false}
          render={<span />}
        >
          Save
        </Button>,
      );

      const button = query.button('Save');
      expect(button.tagName).toBe('SPAN');
      expect(button).toHaveAttribute('tabindex', '0');
      expect(button).not.toHaveAttribute('type');
    });

    it('activates on Enter and Space', async () => {
      const onClick = vi.fn();
      await render(
        <Button
          nativeButton={false}
          render={<span />}
          onClick={onClick}
        >
          Save
        </Button>,
      );

      await focus(query.button('Save'));
      await press.Enter();
      await press.Space();

      expect(onClick).toHaveBeenCalledTimes(2);
    });

    it('activates a link once on Enter', async () => {
      const onClick = vi.fn((event: React.MouseEvent) => event.preventDefault());
      await render(
        <Button
          nativeButton={false}
          render={<a href='#target' />}
          onClick={onClick}
        >
          Save
        </Button>,
      );

      await focus(query.button('Save'));
      await press.Enter();

      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('drops out of the tab order when disabled', async () => {
      await render(
        <Button
          nativeButton={false}
          render={<span />}
          disabled
        >
          Save
        </Button>,
      );

      const button = query.button('Save');
      expect(button).toHaveAttribute('tabindex', '-1');
      expect(button).toHaveAttribute('aria-disabled', 'true');
    });

    // An anchor is tabbable on its own, so this needs the explicit `-1` rather than
    // the absence of the attribute.
    it('drops a disabled link out of the tab order', async () => {
      await render(
        <div>
          <Button
            nativeButton={false}
            render={<a href='#target' />}
            disabled
          >
            Save
          </Button>
          <input aria-label='After' />
        </div>,
      );

      await press.Tab();

      expect(query.textbox('After')).toHaveFocus();
    });

    it('forwards a ref to the rendered element', async () => {
      const ref = React.createRef<HTMLAnchorElement>();
      await render(
        <Button
          nativeButton={false}
          ref={ref}
          render={<a href='#target' />}
        >
          Save
        </Button>,
      );

      expect(ref.current).toBe(query.button('Save'));
    });

    it('stays in the tab order when disabled and focusable', async () => {
      const onClick = vi.fn();
      await render(
        <Button
          nativeButton={false}
          render={<span />}
          disabled
          focusableWhenDisabled
          onClick={onClick}
        >
          Save
        </Button>,
      );

      await press.Tab();
      const button = query.button('Save');
      expect(button).toHaveFocus();

      await press.Enter();
      expect(onClick).not.toHaveBeenCalled();
    });
  });

  describe('accessibility', () => {
    it('has no axe violations when disabled and focusable', async () => {
      const { container } = await render(
        <Button
          disabled
          focusableWhenDisabled
        >
          Save
        </Button>,
      );

      const results = await axe(container);
      expect(results.violations).toEqual([]);
    });
  });
});
