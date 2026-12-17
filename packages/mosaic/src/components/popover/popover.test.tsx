import * as stylex from '@stylexjs/stylex';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Avatar } from '../avatar';
import { AvatarGroup } from '../avatar-group';
import { Button } from '../button';
import { ButtonContext } from '../button/button.context';
import { Card } from '../card';
import { Input } from '../input';
import { InputGroup } from '../input-group';
import { Text } from '../text';
import { Popover } from '.';

afterEach(() => cleanup());

// The accessible-name warning is deferred by a task so `Popover.Title` can report itself.
const settle = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });

describe('button defaults', () => {
  it('does not inherit full width from a card footer it is opened from', () => {
    render(
      <Card.Footer>
        <Popover.Root defaultOpen>
          <Popover.Popup aria-label='Panel'>
            <Button>Inside popup</Button>
          </Popover.Popup>
        </Popover.Root>
      </Card.Footer>,
    );

    expect(screen.getByRole('button', { name: 'Inside popup' })).not.toHaveAttribute('data-full-width');
  });

  it('does not inherit disabled from an enclosing provider', () => {
    render(
      <ButtonContext.Provider value={{ disabled: true }}>
        <Popover.Root defaultOpen>
          <Popover.Popup aria-label='Panel'>
            <Button>Inside popup</Button>
          </Popover.Popup>
        </Popover.Root>
      </ButtonContext.Provider>,
    );

    expect(screen.getByRole('button', { name: 'Inside popup' })).toBeEnabled();
  });

  it('does not inherit the control size of a relaxed card it is opened from', () => {
    render(
      <Card.Root density='relaxed'>
        <Popover.Root defaultOpen>
          <Popover.Popup aria-label='Panel'>
            <Button>Inside popup</Button>
            <Input aria-label='Inside popup' />
            <InputGroup.Root>
              <InputGroup.Input aria-label='Popup group' />
            </InputGroup.Root>
          </Popover.Popup>
        </Popover.Root>
      </Card.Root>,
    );

    expect(screen.getByRole('button', { name: 'Inside popup' })).toHaveAttribute('data-size', 'md');
    expect(screen.getByRole('textbox', { name: 'Inside popup' })).toHaveAttribute('data-size', 'md');
    expect(screen.getByRole('textbox', { name: 'Popup group' })).toHaveAttribute('data-size', 'md');
  });

  it('does not join an input group it is opened from', () => {
    render(
      <InputGroup.Root
        size='lg'
        disabled
        invalid
      >
        <Popover.Root defaultOpen>
          <Popover.Popup aria-label='Panel'>
            <Input aria-label='Inside popup' />
          </Popover.Popup>
        </Popover.Root>
      </InputGroup.Root>,
    );

    const input = screen.getByRole('textbox', { name: 'Inside popup' });
    expect(input).toBeEnabled();
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('data-size', 'md');
    expect(input).toHaveAttribute('data-variant', 'default');
  });

  it('does not take avatar group or card footer defaults from where it is opened', () => {
    render(
      <>
        <Avatar.Root data-testid='reference-avatar'>
          <Avatar.Fallback>AB</Avatar.Fallback>
        </Avatar.Root>
        <Text data-testid='reference-text'>Reference</Text>
        <AvatarGroup.Root
          shape='square'
          size='lg'
        >
          <Popover.Root defaultOpen>
            <Popover.Popup aria-label='Panel'>
              <Avatar.Root data-testid='popup-avatar'>
                <Avatar.Fallback>AB</Avatar.Fallback>
              </Avatar.Root>
            </Popover.Popup>
          </Popover.Root>
        </AvatarGroup.Root>
        <Card.Root>
          <Card.Footer>
            <Popover.Root defaultOpen>
              <Popover.Popup aria-label='Footer panel'>
                <Text data-testid='popup-text'>Inside popup</Text>
              </Popover.Popup>
            </Popover.Root>
          </Card.Footer>
        </Card.Root>
      </>,
    );

    const referenceAvatar = screen.getByTestId('reference-avatar');
    const popupAvatar = screen.getByTestId('popup-avatar');
    expect(popupAvatar).not.toHaveAttribute('data-shape', 'square');
    expect(popupAvatar).not.toHaveAttribute('data-size', 'lg');
    expect(popupAvatar.className).toBe(referenceAvatar.className);
    const popupText = screen.getByTestId('popup-text');
    expect(popupText).not.toHaveAttribute('data-size', 'xs');
    expect(popupText.className).toBe(screen.getByTestId('reference-text').className);
  });
});

describe('Mosaic Popover', () => {
  it('uses a custom anchor and restores the trigger when it is removed', async () => {
    const anchor = document.createElement('div');
    const measureAnchor = vi.spyOn(anchor, 'getBoundingClientRect');
    const example = (element: HTMLElement | null) => (
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup
          anchor={element}
          size='anchor'
          aria-label='Panel'
        >
          Body
        </Popover.Popup>
      </Popover.Root>
    );
    const { rerender } = render(example(anchor));
    await waitFor(() => expect(measureAnchor).toHaveBeenCalled());

    const measureTrigger = vi.spyOn(screen.getByRole('button', { name: 'Open' }), 'getBoundingClientRect');
    measureAnchor.mockClear();
    rerender(example(null));
    await waitFor(() => expect(measureTrigger).toHaveBeenCalled());
    expect(measureAnchor).not.toHaveBeenCalled();
  });

  it('renders the trigger and opens the popup on click', async () => {
    const user = userEvent.setup();
    render(
      <Popover.Root>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup>
          <div>Panel body</div>
        </Popover.Popup>
      </Popover.Root>,
    );

    expect(screen.queryByText('Panel body')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open' }));

    expect(screen.getByText('Panel body')).toBeInTheDocument();
  });

  it('renders a custom trigger through the render prop', () => {
    render(
      <Popover.Root>
        <Popover.Trigger
          render={props => (
            <a
              href='#account'
              {...props}
            >
              Open
            </a>
          )}
        />
        <Popover.Popup>Body</Popover.Popup>
      </Popover.Root>,
    );

    expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute('aria-haspopup', 'dialog');
  });

  it('carries the mosaic slot classes on the trigger, positioner and popup', () => {
    render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup>Body</Popover.Popup>
      </Popover.Root>,
    );

    expect(document.querySelector('.cl-popover-trigger')).toBeInTheDocument();
    expect(document.querySelector('.cl-popover-positioner')).toBeInTheDocument();
    expect(document.querySelector('.cl-popover-popup')).toBeInTheDocument();
  });

  it('composes consumer xstyle onto the trigger alongside the slot class', () => {
    const caller = stylex.create({ trigger: { marginInlineStart: '4px' } });
    render(
      <Popover.Root>
        <Popover.Trigger xstyle={caller.trigger}>Open</Popover.Trigger>
        <Popover.Popup>Body</Popover.Popup>
      </Popover.Root>,
    );

    expect(screen.getByRole('button', { name: 'Open' })).toHaveClass(
      'cl-popover-trigger',
      stylex.props(caller.trigger).className ?? '',
    );
  });

  it('merges the className a render source hands the trigger', () => {
    render(
      <Popover.Root>
        <Popover.Trigger render={<button className='from-render' />}>Open</Popover.Trigger>
        <Popover.Popup>Body</Popover.Popup>
      </Popover.Root>,
    );

    expect(screen.getByRole('button', { name: 'Open' })).toHaveClass('cl-popover-trigger', 'from-render');
  });

  it('defaults the popup to the md size and reflects it as data-size', () => {
    render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup>Body</Popover.Popup>
      </Popover.Root>,
    );

    expect(document.querySelector('.cl-popover-popup')).toHaveAttribute('data-size', 'md');
  });

  it('reflects an explicit size as data-size', () => {
    render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup size='lg'>Body</Popover.Popup>
      </Popover.Root>,
    );

    expect(document.querySelector('.cl-popover-popup')).toHaveAttribute('data-size', 'lg');
  });

  it('composes consumer xstyle onto the popup', () => {
    const caller = stylex.create({ popup: { marginTop: '8px' } });
    render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup xstyle={caller.popup}>Body</Popover.Popup>
      </Popover.Root>,
    );

    expect(document.querySelector('.cl-popover-popup')).toHaveClass(
      'cl-popover-popup',
      stylex.props(caller.popup).className ?? '',
    );
  });

  it('closes via Popover.Close', async () => {
    const user = userEvent.setup();
    render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup>
          <div>Body</div>
          <Popover.Close>Dismiss</Popover.Close>
        </Popover.Popup>
      </Popover.Root>,
    );

    expect(screen.getByText('Body')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Body')).not.toBeInTheDocument();
  });

  it('closes on an outside click and does not reopen from the same gesture', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <Popover.Root>
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Popup>
            <div>Body</div>
          </Popover.Popup>
        </Popover.Root>
        <div data-testid='outside'>outside</div>
      </div>,
    );

    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByText('Body')).toBeInTheDocument();

    await user.click(screen.getByTestId('outside'));
    expect(screen.queryByText('Body')).not.toBeInTheDocument();
  });

  it('closes when the trigger is clicked while open', async () => {
    const user = userEvent.setup();
    render(
      <Popover.Root>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup>
          <div>Body</div>
        </Popover.Popup>
      </Popover.Root>,
    );

    const button = screen.getByRole('button', { name: 'Open' });
    await user.click(button);
    expect(screen.getByText('Body')).toBeInTheDocument();

    // The dismiss that closes the popup must not let the same click reopen it.
    await user.click(button);
    expect(screen.queryByText('Body')).not.toBeInTheDocument();
  });

  it('names the dialog from aria-label and does not warn', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup aria-label='Account'>
          <div>Body</div>
        </Popover.Popup>
      </Popover.Root>,
    );

    expect(screen.getByRole('dialog', { name: 'Account' })).toBeInTheDocument();
    await settle();
    expect(warn).not.toHaveBeenCalled();
  });

  it('warns when the dialog has no accessible name', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup>
          <div>Body</div>
        </Popover.Popup>
      </Popover.Root>,
    );

    await settle();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('no accessible name'));
  });

  it('does not warn when a Popover.Title supplies the name', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup>
          <Popover.Title>Account</Popover.Title>
        </Popover.Popup>
      </Popover.Root>,
    );

    expect(screen.getByRole('dialog', { name: 'Account' })).toBeInTheDocument();
    await settle();
    expect(warn).not.toHaveBeenCalled();
  });

  it('forwards the ref to the popup element', () => {
    const ref = React.createRef<HTMLDivElement>();
    render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup ref={ref}>Body</Popover.Popup>
      </Popover.Root>,
    );

    expect(ref.current).toBe(document.querySelector('.cl-popover-popup'));
  });
});
