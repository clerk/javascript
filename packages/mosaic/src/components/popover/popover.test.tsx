import * as stylex from '@stylexjs/stylex';
import { cleanup, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { click, query, render, sleep, waitFor } from '../../__tests__/testing';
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

describe('button defaults', () => {
  it('does not inherit full width from a card footer it is opened from', async () => {
    await render(
      <Card.Footer>
        <Popover.Root defaultOpen>
          <Popover.Popup aria-label='Panel'>
            <Button>Inside popup</Button>
          </Popover.Popup>
        </Popover.Root>
      </Card.Footer>,
    );

    expect(query.button('Inside popup')).not.toHaveAttribute('data-full-width');
  });

  it('does not inherit disabled from an enclosing provider', async () => {
    await render(
      <ButtonContext.Provider value={{ disabled: true }}>
        <Popover.Root defaultOpen>
          <Popover.Popup aria-label='Panel'>
            <Button>Inside popup</Button>
          </Popover.Popup>
        </Popover.Root>
      </ButtonContext.Provider>,
    );

    expect(query.button('Inside popup')).toBeEnabled();
  });

  it('does not inherit the control size of a relaxed card it is opened from', async () => {
    await render(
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

    expect(query.button('Inside popup')).toHaveAttribute('data-size', 'md');
    expect(query.textbox('Inside popup')).toHaveAttribute('data-size', 'md');
    expect(query.textbox('Popup group')).toHaveAttribute('data-size', 'md');
  });

  it('does not join an input group it is opened from', async () => {
    await render(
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

    const input = query.textbox('Inside popup');
    expect(input).toBeEnabled();
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('data-size', 'md');
    expect(input).toHaveAttribute('data-variant', 'default');
  });

  it('does not take avatar group or card footer defaults from where it is opened', async () => {
    await render(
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
    const { rerender } = await render(example(anchor));
    await waitFor(() => expect(measureAnchor).toHaveBeenCalled());

    const measureTrigger = vi.spyOn(query.button('Open'), 'getBoundingClientRect');
    measureAnchor.mockClear();
    await rerender(example(null));
    await waitFor(() => expect(measureTrigger).toHaveBeenCalled());
    expect(measureAnchor).not.toHaveBeenCalled();
  });

  it('renders the trigger and opens the popup on click', async () => {
    await render(
      <Popover.Root>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup>
          <div>Panel body</div>
        </Popover.Popup>
      </Popover.Root>,
    );

    expect(query.text.maybe('Panel body')).toBeNull();

    await click(query.button('Open'));

    expect(query.text('Panel body')).toBeInTheDocument();
  });

  it('renders a custom trigger through the render prop', async () => {
    await render(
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

    expect(query.link('Open')).toHaveAttribute('aria-haspopup', 'dialog');
  });

  it('carries the mosaic slot classes on the trigger, positioner and popup', async () => {
    await render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup>Body</Popover.Popup>
      </Popover.Root>,
    );

    expect(document.querySelector('.cl-popover-trigger')).toBeInTheDocument();
    expect(document.querySelector('.cl-popover-positioner')).toBeInTheDocument();
    expect(document.querySelector('.cl-popover-popup')).toBeInTheDocument();
  });

  it('composes consumer xstyle onto the trigger alongside the slot class', async () => {
    const caller = stylex.create({ trigger: { marginInlineStart: '4px' } });
    await render(
      <Popover.Root>
        <Popover.Trigger xstyle={caller.trigger}>Open</Popover.Trigger>
        <Popover.Popup>Body</Popover.Popup>
      </Popover.Root>,
    );

    expect(query.button('Open')).toHaveClass('cl-popover-trigger', stylex.props(caller.trigger).className ?? '');
  });

  it('merges the className a render source hands the trigger', async () => {
    await render(
      <Popover.Root>
        <Popover.Trigger render={<button className='from-render' />}>Open</Popover.Trigger>
        <Popover.Popup>Body</Popover.Popup>
      </Popover.Root>,
    );

    expect(query.button('Open')).toHaveClass('cl-popover-trigger', 'from-render');
  });

  it('defaults the popup to the md size and reflects it as data-size', async () => {
    await render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup>Body</Popover.Popup>
      </Popover.Root>,
    );

    expect(document.querySelector('.cl-popover-popup')).toHaveAttribute('data-size', 'md');
  });

  it('reflects an explicit size as data-size', async () => {
    await render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup size='lg'>Body</Popover.Popup>
      </Popover.Root>,
    );

    expect(document.querySelector('.cl-popover-popup')).toHaveAttribute('data-size', 'lg');
  });

  it('composes consumer xstyle onto the popup', async () => {
    const caller = stylex.create({ popup: { marginTop: '8px' } });
    await render(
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
    await render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup>
          <div>Body</div>
          <Popover.Close>Dismiss</Popover.Close>
        </Popover.Popup>
      </Popover.Root>,
    );

    expect(query.text('Body')).toBeInTheDocument();
    await click(query.button('Dismiss'));
    expect(query.text.maybe('Body')).toBeNull();
  });

  it('closes on an outside click and does not reopen from the same gesture', async () => {
    await render(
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

    await click(query.button('Open'));
    expect(query.text('Body')).toBeInTheDocument();

    await click(screen.getByTestId('outside'));
    expect(query.text.maybe('Body')).toBeNull();
  });

  it('closes when the trigger is clicked while open', async () => {
    await render(
      <Popover.Root>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup>
          <div>Body</div>
        </Popover.Popup>
      </Popover.Root>,
    );

    const button = query.button('Open');
    await click(button);
    expect(query.text('Body')).toBeInTheDocument();

    // The dismiss that closes the popup must not let the same click reopen it.
    await click(button);
    expect(query.text.maybe('Body')).toBeNull();
  });

  it('names the dialog from aria-label and does not warn', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup aria-label='Account'>
          <div>Body</div>
        </Popover.Popup>
      </Popover.Root>,
    );

    expect(query.dialog('Account')).toBeInTheDocument();
    await sleep();
    expect(warn).not.toHaveBeenCalled();
  });

  it('warns when the dialog has no accessible name', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup>
          <div>Body</div>
        </Popover.Popup>
      </Popover.Root>,
    );

    await sleep();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('no accessible name'));
  });

  it('does not warn when a Popover.Title supplies the name', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup>
          <Popover.Title>Account</Popover.Title>
        </Popover.Popup>
      </Popover.Root>,
    );

    expect(query.dialog('Account')).toBeInTheDocument();
    await sleep();
    expect(warn).not.toHaveBeenCalled();
  });

  it('forwards the ref to the popup element', async () => {
    const ref = React.createRef<HTMLDivElement>();
    await render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Popup ref={ref}>Body</Popover.Popup>
      </Popover.Root>,
    );

    expect(ref.current).toBe(document.querySelector('.cl-popover-popup'));
  });
});
