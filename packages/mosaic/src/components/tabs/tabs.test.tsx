import * as stylex from '@stylexjs/stylex';
import { screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { click, query, render } from '../../__tests__/testing';
import { Tabs } from '.';
import { styles } from './tabs.styles';

const atoms = stylex.create({
  spaced: { marginTop: '8px' },
});

describe('Mosaic Tabs', () => {
  it('renders styled parts and changes the visible panel', async () => {
    await render(
      <Tabs.Root defaultValue='members'>
        <Tabs.List>
          <Tabs.Tab value='members'>Members</Tabs.Tab>
          <Tabs.Tab value='invitations'>Invitations</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panels>
          <Tabs.Panel value='members'>Member list</Tabs.Panel>
          <Tabs.Panel value='invitations'>Invitation list</Tabs.Panel>
        </Tabs.Panels>
      </Tabs.Root>,
    );

    expect(query.tablist()).toHaveClass('cl-tabs-list');
    expect(query.tab('Members')).toHaveClass('cl-tabs-tab');
    expect(query.text('Member list')).toBeVisible();
    expect(query.text.maybe('Invitation list')).toBeNull();

    await click(query.tab('Invitations'));

    expect(query.tab('Invitations')).toHaveAttribute('data-selected');
    expect(query.text('Invitation list')).toBeVisible();
  });

  it('renders the anchored indicator in the list and a fallback indicator in each tab', async () => {
    await render(
      <Tabs.Root defaultValue='members'>
        <Tabs.List aria-label='Members'>
          <Tabs.Tab value='members'>Members</Tabs.Tab>
          <Tabs.Tab value='invitations'>Invitations</Tabs.Tab>
        </Tabs.List>
      </Tabs.Root>,
    );

    const list = query.tablist();
    const anchored = list.firstElementChild;
    expect(anchored).toHaveClass('cl-tabs-indicator', stylex.props(styles.indicator).className ?? '');
    expect(anchored).toHaveAttribute('aria-hidden', 'true');

    for (const tab of query.tab.all()) {
      const fallback = tab.querySelector('.cl-tabs-indicator');
      expect(fallback).toHaveClass(stylex.props(styles.fallbackIndicator).className ?? '');
      expect(fallback).toHaveAttribute('aria-hidden', 'true');
    }
    expect(query.tab('Members')).toHaveAccessibleName('Members');
  });

  it('marks the indicator with the direction the selection traveled', async () => {
    await render(
      <Tabs.Root defaultValue='invitations'>
        <Tabs.List>
          <Tabs.Tab value='members'>Members</Tabs.Tab>
          <Tabs.Tab value='invitations'>Invitations</Tabs.Tab>
          <Tabs.Tab value='requests'>Requests</Tabs.Tab>
        </Tabs.List>
      </Tabs.Root>,
    );
    const indicator = query.tablist().firstElementChild;

    await click(query.tab('Members'));
    expect(indicator).toHaveAttribute('data-direction', 'backward');

    await click(query.tab('Requests'));
    expect(indicator).toHaveAttribute('data-direction', 'forward');
  });

  it('keeps a nested tab list on its own indicator', async () => {
    await render(
      <Tabs.Root defaultValue='outer-a'>
        <Tabs.List aria-label='Outer'>
          <Tabs.Tab value='outer-a'>Outer A</Tabs.Tab>
          <Tabs.Tab value='outer-b'>Outer B</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value='outer-a'>
          <Tabs.Root defaultValue='inner-b'>
            <Tabs.List aria-label='Inner'>
              <Tabs.Tab value='inner-a'>Inner A</Tabs.Tab>
              <Tabs.Tab value='inner-b'>Inner B</Tabs.Tab>
            </Tabs.List>
          </Tabs.Root>
        </Tabs.Panel>
      </Tabs.Root>,
    );
    const outer = query.tablist('Outer');
    const inner = query.tablist('Inner');

    await click(query.tab('Inner A'));

    expect(inner.firstElementChild).toHaveAttribute('data-direction', 'backward');
    expect(outer.firstElementChild).toHaveAttribute('data-direction', 'forward');
    expect(outer).toHaveClass(stylex.props(styles.list).className ?? '');
    expect(inner).toHaveClass(stylex.props(styles.list).className ?? '');
  });

  it('renders a stackable panel wrapper with a ref and xstyle', async () => {
    const ref = React.createRef<HTMLDivElement>();
    await render(
      <Tabs.Root defaultValue='members'>
        <Tabs.Panels
          ref={ref}
          xstyle={atoms.spaced}
        >
          <Tabs.Panel value='members'>Member list</Tabs.Panel>
        </Tabs.Panels>
      </Tabs.Root>,
    );

    const atom = stylex.props(atoms.spaced).className ?? '';
    const panelsAtom = stylex.props(styles.panels).className ?? '';
    const panelAtom = stylex.props(styles.panel).className ?? '';
    expect(ref.current).toHaveClass('cl-tabs-panels', panelsAtom, atom);
    expect(query.tabpanel()).toHaveClass('cl-tabs-panel', panelAtom);
  });

  it('renders a custom panel wrapper and merges its refs and classes', async () => {
    const ref = React.createRef<HTMLDivElement>();
    const renderRef = React.createRef<HTMLDivElement>();
    await render(
      <Tabs.Root defaultValue='members'>
        <Tabs.Panels
          ref={ref}
          render={
            <div
              ref={renderRef}
              data-testid='custom-panels'
              className='from-source'
            />
          }
        >
          <Tabs.Panel value='members'>Member list</Tabs.Panel>
        </Tabs.Panels>
      </Tabs.Root>,
    );

    const panels = screen.getByTestId('custom-panels');
    const panelsAtom = stylex.props(styles.panels).className ?? '';
    expect(ref.current).toBe(panels);
    expect(renderRef.current).toBe(panels);
    expect(panels).toHaveClass('cl-tabs-panels', panelsAtom, 'from-source');
    expect(panels).toContainElement(query.tabpanel());
  });
});
