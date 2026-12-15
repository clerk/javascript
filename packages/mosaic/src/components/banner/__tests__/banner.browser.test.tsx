import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Button } from '../../button';
import { Banner } from '..';

afterEach(() => cleanup());

const center = (rect: DOMRect) => rect.top + rect.height / 2;

function rectOf(selector: string) {
  const element = document.querySelector(selector);
  if (!element) {
    throw new Error(`${selector} did not render`);
  }
  return element.getBoundingClientRect();
}

function renderBanner(style: React.CSSProperties, { description = true } = {}) {
  render(
    <div style={style}>
      <Banner.Root>
        <Banner.Content>
          <Banner.Label>Your trial ends soon</Banner.Label>
          {description ? <Banner.Description>Add a payment method to keep access.</Banner.Description> : null}
        </Banner.Content>
        <Banner.Actions>
          <Button>Dismiss</Button>
          <Button>Upgrade</Button>
        </Banner.Actions>
      </Banner.Root>
    </div>,
  );
  const root = document.querySelector('.cl-banner-root');
  if (!root) {
    throw new Error('Banner.Root did not render');
  }
  const styles = getComputedStyle(root);
  return {
    root: root.getBoundingClientRect(),
    inset: {
      block: parseFloat(styles.paddingTop) + parseFloat(styles.borderTopWidth),
      end: parseFloat(styles.paddingRight) + parseFloat(styles.borderRightWidth),
    },
    icon: rectOf('.cl-banner-icon'),
    content: rectOf('.cl-banner-content'),
    label: screen.getByText('Your trial ends soon').getBoundingClientRect(),
    description: screen.queryByText('Add a payment method to keep access.')?.getBoundingClientRect(),
    dismiss: screen.getByRole('button', { name: 'Dismiss' }).getBoundingClientRect(),
    upgrade: screen.getByRole('button', { name: 'Upgrade' }).getBoundingClientRect(),
  };
}

describe('Banner.Actions layout', () => {
  it('sits to the right of the content, 4px apart, when there is room', () => {
    const { label, dismiss, upgrade } = renderBanner({ width: 640 });
    expect(dismiss.left).toBeGreaterThan(label.right);
    expect(upgrade.left - dismiss.right).toBeCloseTo(4, 0);
  });

  it('centers the actions and the icon on a one-line label, inside the default padding', () => {
    const { root, inset, icon, label, upgrade } = renderBanner({ width: 640 }, { description: false });
    expect(center(upgrade)).toBeCloseTo(center(label), 0);
    expect(center(icon)).toBeCloseTo(center(label), 0);
    expect(upgrade.top - root.top).toBeCloseTo(inset.block, 0);
    expect(root.bottom - upgrade.bottom).toBeCloseTo(inset.block, 0);
    expect(root.right - upgrade.right).toBeCloseTo(inset.end, 0);
  });

  it('centers the actions on the whole content and keeps the icon on the first line', () => {
    const { content, icon, label, upgrade } = renderBanner({ width: 640 });
    expect(center(upgrade)).toBeCloseTo(center(content), 0);
    expect(center(icon)).toBeCloseTo(center(label), 0);
  });

  it('wraps below the content, aligned with it, inside the default padding, when space is limited', () => {
    const { root, inset, label, description, dismiss } = renderBanner({ width: 280 });
    expect(description).toBeDefined();
    expect(dismiss.top).toBeGreaterThanOrEqual(description?.bottom ?? Infinity);
    expect(dismiss.left).toBeCloseTo(label.left, 0);
    expect(root.bottom - dismiss.bottom).toBeCloseTo(inset.block, 0);
  });

  it('keeps its copy on one line and wraps the actions under it when its parent sizes to content', () => {
    const { label, description, dismiss } = renderBanner({ display: 'flex', justifyContent: 'center', width: 900 });
    expect(description?.height).toBeLessThan(2 * label.height);
    expect(dismiss.top).toBeGreaterThanOrEqual(description?.bottom ?? Infinity);
    expect(dismiss.left).toBeCloseTo(label.left, 0);
  });

  it('leaves a banner without actions at its default spacing', () => {
    render(
      <Banner.Root>
        <Banner.Label>Label</Banner.Label>
      </Banner.Root>,
    );
    const root = rectOf('.cl-banner-root');
    const label = screen.getByText('Label').getBoundingClientRect();
    const icon = rectOf('.cl-banner-icon');
    const rootStyles = getComputedStyle(document.querySelector('.cl-banner-root') ?? document.body);
    expect(label.top - root.top).toBeCloseTo(parseFloat(rootStyles.paddingTop) + 1, 0);
    expect(center(icon)).toBeCloseTo(center(label), 0);
  });
});
