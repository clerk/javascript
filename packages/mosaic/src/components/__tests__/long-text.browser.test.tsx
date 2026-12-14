import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { MosaicProvider } from '../../mosaic-provider';
import { ActionBar } from '../action-bar';
import { Banner } from '../banner';
import { Card } from '../card';
import { DataList } from '../data-list';
import { Field } from '../field';
import { SegmentedControl } from '../segmented-control';
import { Stepper } from '../stepper';
import { Tabs } from '../tabs';
import { useToastManager } from '../toast/use-toast-manager';

const identifier = 'organization'.repeat(30);
const longLabel = 'Manage organization authentication and security preferences';

afterEach(() => cleanup());

function expectContained(element: HTMLElement) {
  expect(element.clientWidth).toBeGreaterThan(0);
  expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth + 1);
}

function ToastTrigger() {
  const manager = useToastManager();
  return (
    <button onClick={() => manager.add({ label: identifier, description: identifier, type: 'error' })}>Notify</button>
  );
}

function BulkActions() {
  const anchor = React.useRef<HTMLDivElement>(null);
  return (
    <>
      <div ref={anchor}>Members</div>
      <ActionBar.Root
        open
        anchor={anchor}
        aria-label='Bulk actions'
      >
        <ActionBar.Count>{longLabel}</ActionBar.Count>
        <ActionBar.Action>{identifier}</ActionBar.Action>
        <ActionBar.Action>Remove</ActionBar.Action>
        <ActionBar.Dismiss />
      </ActionBar.Root>
    </>
  );
}

describe('Long text in constrained layouts', () => {
  it.each([false, true])('keeps segmented controls within their parent (fullWidth=%s)', fullWidth => {
    render(
      <div style={{ width: 240 }}>
        <SegmentedControl.Root
          defaultValue='first'
          fullWidth={fullWidth}
          aria-label='Settings'
        >
          <SegmentedControl.Item value='first'>{longLabel}</SegmentedControl.Item>
          <SegmentedControl.Item value='second'>{identifier}</SegmentedControl.Item>
        </SegmentedControl.Root>
      </div>,
    );
    const group = screen.getByRole('radiogroup');
    expectContained(group);
    expect(group.getBoundingClientRect().width).toBeLessThanOrEqual(240);
    for (const item of screen.getAllByRole('radio')) {
      expectContained(item);
    }
  });

  it('keeps long tab labels inside the tab list', () => {
    render(
      <div style={{ width: 240 }}>
        <Tabs.Root defaultValue='first'>
          <Tabs.List aria-label='Settings'>
            <Tabs.Tab value='first'>{longLabel}</Tabs.Tab>
            <Tabs.Tab value='second'>{identifier}</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>
      </div>,
    );
    expectContained(screen.getByRole('tablist'));
    for (const name of [longLabel, identifier]) {
      const tab = screen.getByRole('tab', { name });
      const labelBounds = within(tab).getByText(name).getBoundingClientRect();
      const tabBounds = tab.getBoundingClientRect();
      expect(labelBounds.left).toBeGreaterThanOrEqual(tabBounds.left - 1);
      expect(labelBounds.right).toBeLessThanOrEqual(tabBounds.right + 1);
    }
  });

  it('leaves room for a data value beside a long label', () => {
    render(
      <div style={{ width: 240 }}>
        <DataList.Root>
          <DataList.Item>
            <DataList.Label>{identifier}</DataList.Label>
            <DataList.Value>Active</DataList.Value>
          </DataList.Item>
        </DataList.Root>
      </div>,
    );
    const label = screen.getByText(identifier);
    const value = screen.getByText('Active');
    expectContained(label);
    expectContained(value);
    expect(label.getBoundingClientRect().right).toBeLessThan(value.getBoundingClientRect().left);
  });

  it('wraps step copy without overflowing its parent', () => {
    const { container } = render(
      <div style={{ width: 240 }}>
        <Stepper
          value={1}
          max={4}
          label={identifier}
        />
      </div>,
    );
    const parent = container.firstElementChild;
    if (!(parent instanceof HTMLElement)) {
      throw new Error('Missing stepper parent');
    }
    expectContained(parent);
    expect(screen.getByText(identifier).getBoundingClientRect().height).toBeGreaterThan(30);
  });

  it.each([
    <Banner.Root key='banner'>
      <Banner.Content>
        <Banner.Description>{identifier}</Banner.Description>
      </Banner.Content>
    </Banner.Root>,
    <Card.Root key='card'>
      <Card.Header>
        <Card.Description>{identifier}</Card.Description>
      </Card.Header>
    </Card.Root>,
    <Field.Root key='field'>
      <Field.Error>{identifier}</Field.Error>
    </Field.Root>,
  ])('wraps unbroken copy inside its surface (%#)', content => {
    render(<div style={{ width: 240 }}>{content}</div>);
    const text = screen.getByText(identifier);
    expectContained(text);
    expect(text.getBoundingClientRect().height).toBeGreaterThan(30);
  });

  it('wraps unbroken toast copy', async () => {
    render(
      <MosaicProvider>
        <ToastTrigger />
      </MosaicProvider>,
    );
    screen.getByRole('button', { name: 'Notify' }).click();
    const toast = await screen.findByRole('dialog', { name: identifier });
    expectContained(toast);
    for (const text of screen.getAllByText(identifier)) {
      expectContained(text);
      expect(text.getBoundingClientRect().height).toBeGreaterThan(30);
    }
  });

  it('keeps bulk actions within the viewport when a label is very long', async () => {
    render(<BulkActions />);
    const bar = screen.getByRole('toolbar', { name: 'Bulk actions' });
    await waitFor(() => {
      expectContained(bar);
      const rect = bar.getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(0);
      expect(rect.right).toBeLessThanOrEqual(window.innerWidth);
      expectContained(screen.getByRole('button', { name: identifier }));
    });
  });
});
