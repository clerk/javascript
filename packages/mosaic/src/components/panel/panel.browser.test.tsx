import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { MosaicProvider } from '../../mosaic-provider';
import { Profile } from '../profile';
import { Panel } from './index';

afterEach(() => cleanup());

function Page({ step, rows, elevation = 'card' }: { step: string; rows: number; elevation?: 'card' | 'flush' }) {
  return (
    <MosaicProvider>
      <Profile.Root
        value='security'
        elevation={elevation}
      >
        <Profile.Title>User profile</Profile.Title>
        <Profile.Nav>
          <Profile.NavItem value='security'>Security</Profile.NavItem>
        </Profile.Nav>
        <Profile.Content>
          <Profile.ContentPanel value='security'>
            <Panel.Steps value={step}>
              <Panel.Step ids={['page']}>
                <Panel.Root>
                  <Panel.Body>
                    <Panel.Title>Security</Panel.Title>
                  </Panel.Body>
                </Panel.Root>
              </Panel.Step>
              <Panel.Step ids={['policy']}>
                <Panel.Root back={{ label: 'Security', onClick: () => {} }}>
                  <Panel.Body data-testid='body'>
                    <Panel.Title>Policy</Panel.Title>
                    {Array.from({ length: rows }, (_, index) => (
                      <p key={index}>Row {index}</p>
                    ))}
                  </Panel.Body>
                  <Panel.Footer data-testid='footer'>
                    <button type='button'>Save</button>
                  </Panel.Footer>
                </Panel.Root>
              </Panel.Step>
            </Panel.Steps>
          </Profile.ContentPanel>
        </Profile.Content>
      </Profile.Root>
    </MosaicProvider>
  );
}

function bottomGap() {
  const footer = screen.getByTestId('footer').getBoundingClientRect();
  const layout = document.querySelector('.cl-profile-layout');
  if (!layout) {
    throw new Error('No profile layout');
  }
  return Math.round(layout.getBoundingClientRect().bottom - footer.bottom);
}

describe('Panel in a profile, in a real browser', () => {
  it.each([
    ['a short page', 1],
    ['a long page', 80],
  ])('pins the footer to the bottom of the profile on %s', async (_name, rows) => {
    await page.viewport(1280, 900);
    render(
      <Page
        step='policy'
        rows={rows}
      />,
    );
    const shortGap = bottomGap();
    expect(shortGap).toBeGreaterThanOrEqual(0);
    expect(shortGap).toBeLessThan(16);
  });

  it('scrolls the body, not the footer, on a long page', async () => {
    await page.viewport(1280, 900);
    render(
      <Page
        step='policy'
        rows={80}
      />,
    );
    const body = screen.getByTestId('body');
    expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
    expect(screen.getByTestId('footer').getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);
  });

  it('keeps the footer box still while the step enters', async () => {
    await page.viewport(1280, 900);
    const { rerender } = render(
      <Page
        step='page'
        rows={1}
      />,
    );
    rerender(
      <Page
        step='policy'
        rows={1}
      />,
    );
    const footer = screen.getByTestId('footer');
    const first = footer.getBoundingClientRect();
    const sizes: string[] = [];
    for (let frame = 0; frame < 20; frame++) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      const box = footer.getBoundingClientRect();
      sizes.push(`${Math.round(box.width)}x${Math.round(box.height)}@${Math.round(box.left)}`);
    }
    expect(new Set(sizes)).toEqual(
      new Set([`${Math.round(first.width)}x${Math.round(first.height)}@${Math.round(first.left)}`]),
    );
  });
});

describe('Panel steps in a profile, in a real browser', () => {
  it.each(['card', 'flush'] as const)('swaps steps without a transition in a %s profile', async elevation => {
    await page.viewport(1280, 900);
    const { rerender } = render(
      <Page
        step='policy'
        rows={40}
        elevation={elevation}
      />,
    );
    const lastRow = screen.getByText('Row 39');
    rerender(
      <Page
        step='page'
        rows={40}
        elevation={elevation}
      />,
    );
    await new Promise(resolve => requestAnimationFrame(resolve));
    const title = screen.getByRole('heading', { name: 'Security' });
    expect(lastRow.checkVisibility({ opacityProperty: true })).toBe(false);
    expect(title.checkVisibility({ opacityProperty: true })).toBe(true);
    expect(getComputedStyle(title.closest('.cl-panel-step') ?? title).opacity).toBe('1');
  });
});

describe('Panel steps on their own, in a real browser', () => {
  it('fills its container when that container centres its children', () => {
    render(
      <MosaicProvider>
        <div
          data-testid='container'
          style={{ display: 'flex', justifyContent: 'center', width: 700 }}
        >
          <Panel.Steps value='page'>
            <Panel.Step ids={['page']}>
              <Panel.Root>
                <Panel.Body>
                  <Panel.Title>Security</Panel.Title>
                </Panel.Body>
              </Panel.Root>
            </Panel.Step>
          </Panel.Steps>
        </div>
      </MosaicProvider>,
    );

    const panel = screen.getByRole('heading', { name: 'Security' }).closest('.cl-panel');
    expect(panel?.getBoundingClientRect().width).toBe(700);
  });
});

describe('Panel steps with a transition the caller adds, in a real browser', () => {
  it('keeps the leaving step for its fade and gives it the direction', async () => {
    const fade = document.createElement('style');
    fade.textContent =
      '.cl-panel-step { transition: opacity 200ms } .cl-panel-step:is([data-starting-style], [data-ending-style]) { opacity: 0 }';
    document.head.append(fade);
    function Security({ step }: { step: string }) {
      return (
        <MosaicProvider>
          <Panel.Steps
            value={step}
            direction={step === 'page' ? -1 : 1}
          >
            <Panel.Step ids={['page']}>
              <Panel.Root>
                <Panel.Body>
                  <Panel.Title>Security</Panel.Title>
                </Panel.Body>
              </Panel.Root>
            </Panel.Step>
            <Panel.Step ids={['policy']}>
              <Panel.Root>
                <Panel.Body>
                  <Panel.Title>Policy</Panel.Title>
                </Panel.Body>
              </Panel.Root>
            </Panel.Step>
          </Panel.Steps>
        </MosaicProvider>
      );
    }
    const { rerender } = render(<Security step='policy' />);
    const leaving = screen.getByRole('heading', { name: 'Policy' }).closest('.cl-panel-step');
    rerender(<Security step='page' />);
    await new Promise(resolve => requestAnimationFrame(resolve));

    expect(leaving?.isConnected).toBe(true);
    expect(leaving?.hasAttribute('data-ending-style')).toBe(true);
    expect(leaving instanceof HTMLElement && leaving.style.getPropertyValue('--cl-flow-transition-direction')).toBe(
      '-1',
    );
    await expect.poll(() => leaving?.isConnected).toBe(false);
    fade.remove();
  });
});
