import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import { MosaicProvider } from '../../../mosaic-provider';
import { Panel } from '../../panel';
import { Profile } from '../index';

afterEach(() => cleanup());

function Controlled({ width }: { width: number }) {
  const [value, setValue] = React.useState('account');
  return (
    <div style={{ width }}>
      <Profile.Root
        value={value}
        onValueChange={setValue}
      >
        <Profile.Title>User profile</Profile.Title>
        <Profile.Nav>
          <Profile.NavItem value='account'>Account</Profile.NavItem>
          <Profile.NavItem value='security'>Security</Profile.NavItem>
        </Profile.Nav>
        <Profile.Content>
          <Profile.ContentPanel value='account'>
            <Panel.Root>
              <Panel.Body>
                <Panel.Title>Account</Panel.Title>
              </Panel.Body>
            </Panel.Root>
          </Profile.ContentPanel>
          <Profile.ContentPanel value='security'>
            <Panel.Root>
              <Panel.Body>
                <Panel.Title>Security</Panel.Title>
              </Panel.Body>
            </Panel.Root>
          </Profile.ContentPanel>
        </Profile.Content>
      </Profile.Root>
    </div>
  );
}

const manyPages = Array.from({ length: 30 }, (_, i) => `Page ${i + 1}`);

function LongNav({ elevation }: { elevation: 'card' | 'flush' }) {
  return (
    <Profile.Root
      value='Page 1'
      elevation={elevation}
    >
      <Profile.Title>Settings</Profile.Title>
      <Profile.Nav>
        {manyPages.map(label => (
          <Profile.NavItem
            key={label}
            value={label}
          >
            {label}
          </Profile.NavItem>
        ))}
      </Profile.Nav>
      <Profile.Content>
        <Profile.ContentPanel value='Page 1'>
          <Panel.Root>
            <Panel.Body>
              <Panel.Title>Page 1</Panel.Title>
            </Panel.Body>
          </Panel.Root>
        </Profile.ContentPanel>
      </Profile.Content>
    </Profile.Root>
  );
}

describe('Profile in a real browser', () => {
  it('scrolls a navigation taller than the framed surface to reach its last page', async () => {
    await page.viewport(1280, 900);
    render(
      <MosaicProvider>
        <LongNav elevation='card' />
      </MosaicProvider>,
    );
    const last = await screen.findByRole('tab', { name: 'Page 30' });
    const nav = screen.getByRole('navigation');

    last.focus();

    const navRect = nav.getBoundingClientRect();
    const lastRect = last.getBoundingClientRect();
    expect(lastRect.bottom).toBeLessThanOrEqual(navRect.bottom);
    expect(lastRect.top).toBeGreaterThanOrEqual(navRect.top);
  });

  it('lets a flush navigation grow with the page instead of scrolling', async () => {
    await page.viewport(1280, 900);
    render(
      <MosaicProvider>
        <LongNav elevation='flush' />
      </MosaicProvider>,
    );
    const list = await screen.findByRole('tablist');

    expect(getComputedStyle(list).overflowY).toBe('visible');
    expect(list.scrollHeight).toBeLessThanOrEqual(list.clientHeight);
  });

  it('returns focus to the new page title after a keyboard pick in the select', async () => {
    await page.viewport(1024, 768);
    render(
      <MosaicProvider>
        <Controlled width={600} />
      </MosaicProvider>,
    );
    const trigger = await screen.findByRole('combobox', { name: 'Account' });
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement?.getAttribute('role')).toBe('option');
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{Enter}');

    await expect.poll(() => screen.queryByRole('listbox')).toBeNull();
    await expect.poll(() => document.activeElement).toBe(screen.getByRole('combobox', { name: 'Security' }));
  });

  it('returns focus to the new page title after a keyboard pick in the sheet', async () => {
    await page.viewport(375, 700);
    render(
      <MosaicProvider>
        <Controlled width={375} />
      </MosaicProvider>,
    );
    const trigger = await screen.findByRole('button', { name: 'Account' });
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement?.getAttribute('role')).toBe('dialog');
    await userEvent.keyboard('{Tab}');
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{Enter}');

    await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
    await expect.poll(() => document.activeElement).toBe(screen.getByRole('button', { name: 'Security' }));
  });
});
