import * as stylex from '@stylexjs/stylex';
import { cleanup } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { focus, hover, query, render } from '../../__tests__/testing';
import { Tooltip } from '.';

afterEach(() => cleanup());

describe('Mosaic Tooltip', () => {
  it('opens on hover and names the popup as a tooltip', async () => {
    await render(
      <Tooltip.Root delay={0}>
        <Tooltip.Trigger>Hover me</Tooltip.Trigger>
        <Tooltip.Popup>Helpful label</Tooltip.Popup>
      </Tooltip.Root>,
    );

    expect(query.tooltip.maybe()).toBeNull();

    const trigger = query.button('Hover me');
    await hover(trigger);

    const tooltip = query.tooltip();
    expect(tooltip).toHaveTextContent('Helpful label');
    expect(trigger).toHaveAttribute('aria-describedby', tooltip.id);
  });

  it('opens on focus', async () => {
    await render(
      <Tooltip.Root delay={0}>
        <Tooltip.Trigger>Focus me</Tooltip.Trigger>
        <Tooltip.Popup>Helpful label</Tooltip.Popup>
      </Tooltip.Root>,
    );

    await focus(query.button('Focus me'));

    expect(query.tooltip()).toHaveTextContent('Helpful label');
  });

  it('renders a custom trigger through the render prop', async () => {
    await render(
      <Tooltip.Root>
        <Tooltip.Trigger
          render={props => (
            <a
              href='#settings'
              {...props}
            >
              Settings
            </a>
          )}
        />
        <Tooltip.Popup>Open settings</Tooltip.Popup>
      </Tooltip.Root>,
    );

    expect(query.link('Settings')).toHaveAttribute('data-closed', '');
  });

  it('carries the mosaic slot classes on the trigger, positioner and popup', async () => {
    await render(
      <Tooltip.Root defaultOpen>
        <Tooltip.Trigger>Hover me</Tooltip.Trigger>
        <Tooltip.Popup>Helpful label</Tooltip.Popup>
      </Tooltip.Root>,
    );

    expect(document.querySelector('.cl-tooltip-trigger')).toBeInTheDocument();
    expect(document.querySelector('.cl-tooltip-positioner')).toBeInTheDocument();
    expect(document.querySelector('.cl-tooltip-popup')).toBeInTheDocument();
  });

  it('composes consumer xstyle onto the trigger alongside the slot class', async () => {
    const caller = stylex.create({ trigger: { marginInlineStart: '4px' } });
    await render(
      <Tooltip.Root>
        <Tooltip.Trigger xstyle={caller.trigger}>Hover me</Tooltip.Trigger>
        <Tooltip.Popup>Helpful label</Tooltip.Popup>
      </Tooltip.Root>,
    );

    expect(query.button('Hover me')).toHaveClass('cl-tooltip-trigger', stylex.props(caller.trigger).className ?? '');
  });

  it('merges the className a render source hands the trigger', async () => {
    await render(
      <Tooltip.Root>
        <Tooltip.Trigger
          render={
            <button
              type='button'
              className='from-render'
            />
          }
        >
          Hover me
        </Tooltip.Trigger>
        <Tooltip.Popup>Helpful label</Tooltip.Popup>
      </Tooltip.Root>,
    );

    expect(query.button('Hover me')).toHaveClass('cl-tooltip-trigger', 'from-render');
  });

  it('composes consumer xstyle onto the popup', async () => {
    const caller = stylex.create({ popup: { marginTop: '8px' } });
    await render(
      <Tooltip.Root defaultOpen>
        <Tooltip.Trigger>Hover me</Tooltip.Trigger>
        <Tooltip.Popup xstyle={caller.popup}>Helpful label</Tooltip.Popup>
      </Tooltip.Root>,
    );

    expect(document.querySelector('.cl-tooltip-popup')).toHaveClass(
      'cl-tooltip-popup',
      stylex.props(caller.popup).className ?? '',
    );
  });

  it('forwards the ref to the popup element', async () => {
    const ref = React.createRef<HTMLDivElement>();
    await render(
      <Tooltip.Root defaultOpen>
        <Tooltip.Trigger>Hover me</Tooltip.Trigger>
        <Tooltip.Popup ref={ref}>Helpful label</Tooltip.Popup>
      </Tooltip.Root>,
    );

    expect(ref.current).toBe(document.querySelector('.cl-tooltip-popup'));
  });
});
