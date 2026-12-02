import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { MosaicProvider } from '../../mosaic-provider';
import { Profile } from '../profile';
import { Panel } from './index';

afterEach(() => cleanup());

function Page({ step, rows }: { step: string; rows: number }) {
  return (
    <MosaicProvider>
      <Profile.Root value='security'>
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
