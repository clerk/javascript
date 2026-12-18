import * as stylex from '@stylexjs/stylex';
import { act, isInaccessible, screen } from '@testing-library/react';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { click, focus, press, query, render, waitFor } from '../../__tests__/testing';
import { UserCircle } from '../../icons/glyphs/user-circle';
import { MosaicProvider } from '../../mosaic-provider';
import { axe } from '../../primitives/test-utils/axe';
import { Badge } from '../badge';
import { Card } from '../card';
import { Dialog } from '../dialog';
import { HeadingLevelProvider } from '../heading';
import { Icon } from '../icon';
import type { PanelBack } from '../panel';
import { Panel } from '../panel';
import { PanelContext } from '../panel/panel';
import { Section } from '../section';
import { Profile } from '.';
import type { ProfileRootProps } from './profile';

const settle = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });

function Surface(rootProps: Partial<ProfileRootProps>) {
  return (
    <Profile.Root
      value='account'
      {...rootProps}
    >
      <Profile.Title>User profile</Profile.Title>
      <Profile.Nav>
        <Profile.NavItem
          value='account'
          icon={<Icon glyph={UserCircle} />}
        >
          Account
        </Profile.NavItem>
        <Profile.NavItem value='security'>Security</Profile.NavItem>
      </Profile.Nav>
      <Profile.Content>
        <Profile.ContentPanel value='account'>
          <Panel.Root>
            <Panel.Body>
              <Panel.Title>Account</Panel.Title>
              <Panel.Sections>
                <Section.Root>
                  <Section.Group>
                    <Section.Header>
                      <Section.Content>
                        <Section.Title>Email addresses</Section.Title>
                      </Section.Content>
                    </Section.Header>
                  </Section.Group>
                </Section.Root>
              </Panel.Sections>
            </Panel.Body>
          </Panel.Root>
        </Profile.ContentPanel>
        <Profile.ContentPanel value='security'>
          <Panel.Root>
            <Panel.Body>
              <Panel.Title>Security</Panel.Title>
              Security page
            </Panel.Body>
          </Panel.Root>
        </Profile.ContentPanel>
      </Profile.Content>
    </Profile.Root>
  );
}

function Passkeys({ back }: { back?: PanelBack }) {
  return (
    <Panel.Root back={back}>
      <Panel.Body>
        <Panel.Title>Passkeys</Panel.Title>
      </Panel.Body>
    </Panel.Root>
  );
}

function SubPageSurface({
  value,
  subPage = null,
  onSubPageChange = () => {},
}: {
  value: string;
  subPage?: string | null;
  onSubPageChange?: (subPage: string | null) => void;
}) {
  return (
    <Profile.Root value={value}>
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
          <Panel.Steps value={subPage ?? 'page'}>
            <Panel.Step ids={['page']}>
              <Panel.Root>
                <Panel.Body>
                  <Panel.Title>Security</Panel.Title>
                  <button
                    type='button'
                    onClick={() => onSubPageChange('passkeys')}
                  >
                    Manage
                  </button>
                </Panel.Body>
              </Panel.Root>
            </Panel.Step>
            <Panel.Step ids={['passkeys']}>
              <Passkeys back={{ label: 'Security', onClick: () => onSubPageChange(null) }} />
            </Panel.Step>
          </Panel.Steps>
        </Profile.ContentPanel>
      </Profile.Content>
    </Profile.Root>
  );
}

async function renderSurface(props: Partial<ProfileRootProps> = {}) {
  return render(
    <MosaicProvider>
      <Surface {...props} />
    </MosaicProvider>,
  );
}

function GroupedSurface(rootProps: Partial<ProfileRootProps>) {
  return (
    <Profile.Root
      value='account'
      {...rootProps}
    >
      <Profile.Title>Settings</Profile.Title>
      <Profile.Nav>
        <Profile.NavGroup label='Personal'>
          <Profile.NavItem value='account'>Account</Profile.NavItem>
          <Profile.NavItem value='security'>Security</Profile.NavItem>
        </Profile.NavGroup>
        <Profile.NavGroup label='Acme Inc'>
          <Profile.NavItem value='organization/general'>General</Profile.NavItem>
          <Profile.NavItem value='organization/security'>Security</Profile.NavItem>
        </Profile.NavGroup>
      </Profile.Nav>
      <Profile.Content>
        <Profile.ContentPanel value='account'>
          <Panel.Root>
            <Panel.Body>
              <Panel.Title>Account</Panel.Title>
              Account page
            </Panel.Body>
          </Panel.Root>
        </Profile.ContentPanel>
      </Profile.Content>
    </Profile.Root>
  );
}

function atomsOf(style: stylex.StyleXStyles): string[] {
  return stylex
    .props(style)
    .className!.split(' ')
    .filter(name => !name.includes('__'));
}

describe('Profile', () => {
  it('renders trailing badge content in a navigation item', async () => {
    await render(
      <Profile.Root value='account'>
        <Profile.Title>Settings</Profile.Title>
        <Profile.Nav>
          <Profile.NavItem
            value='account'
            badge={<Badge>3</Badge>}
          >
            Account
          </Profile.NavItem>
        </Profile.Nav>
        <Profile.Content>
          <Profile.ContentPanel value='account'>Account content</Profile.ContentPanel>
        </Profile.Content>
      </Profile.Root>,
    );

    expect(query.text('3').closest('.cl-profile-nav-item-badge')).toBeInTheDocument();
  });

  it('defaults a navigation item badge to the neutral color', async () => {
    await render(
      <Profile.Root value='account'>
        <Profile.Title>Settings</Profile.Title>
        <Profile.Nav>
          <Profile.NavItem
            value='account'
            badge={<Badge data-testid='account-badge'>3</Badge>}
          >
            Account
          </Profile.NavItem>
          <Profile.NavItem
            value='security'
            badge={
              <Badge
                color='warning'
                data-testid='security-badge'
              >
                1
              </Badge>
            }
          >
            Security
          </Profile.NavItem>
        </Profile.Nav>
        <Profile.Content>
          <Profile.ContentPanel value='account'>Account content</Profile.ContentPanel>
          <Profile.ContentPanel value='security'>Security content</Profile.ContentPanel>
        </Profile.Content>
      </Profile.Root>,
    );

    expect(screen.getByTestId('account-badge')).toHaveAttribute('data-color', 'neutral');
    expect(screen.getByTestId('security-badge')).toHaveAttribute('data-color', 'warning');
  });

  it('is a labelled navigation of tabs beside the selected page', async () => {
    await renderSurface();

    const title = screen.getByRole('heading', { level: 2, name: 'User profile' });
    expect(title).toHaveClass('cl-profile-title', 'cl-visually-hidden');
    expect(query.navigation('User profile')).toHaveAttribute('aria-labelledby', title.id);
    expect(query.tablist()).toHaveAttribute('aria-orientation', 'vertical');
    const account = query.tab('Account');
    const page = query.tabpanel();
    expect(account).toHaveAttribute('aria-selected', 'true');
    expect(account).toHaveAttribute('aria-controls', page.id);
    expect(page).toHaveTextContent('Email addresses');
    expect(query.text.maybe('Security page')).toBeNull();
  });

  it('reports a selection, and moves it with the arrow keys', async () => {
    const onValueChange = vi.fn();
    await renderSurface({ onValueChange });

    await click(query.tab('Security'));
    expect(onValueChange).toHaveBeenCalledWith('security');

    await focus(query.tab('Account'));
    await press.ArrowDown();
    expect(query.tab('Security')).toHaveFocus();
  });

  it('exposes its parts through stable slots and state attributes', async () => {
    const probe = stylex.create({ root: { maxWidth: '900px' } });
    const { container } = await renderSurface({ value: 'security', xstyle: probe.root });

    expect(container.firstChild).toHaveClass('cl-profile');
    expect(Array.from(container.firstChild instanceof Element ? container.firstChild.classList : [])).toEqual(
      expect.arrayContaining(atomsOf(probe.root)),
    );
    expect(query.navigation()).toHaveClass('cl-profile-nav');
    expect(query.tablist()).toHaveClass('cl-profile-nav-list');
    const security = query.tab('Security');
    expect(security).toHaveClass('cl-profile-nav-item');
    expect(security).toHaveAttribute('data-selected');
    expect(query.tab('Account')).not.toHaveAttribute('data-selected');
    expect(query.tabpanel()).toHaveClass('cl-profile-content-panel');
    expect(query.tabpanel()).toHaveAttribute('data-value', 'security');
    expect(container.querySelector('.cl-profile-content')).toContainElement(query.tabpanel());
  });

  it('merges the className a render source hands the root', async () => {
    const { container } = await renderSurface({ render: <section className='from-render' /> });

    expect(container.firstChild).toHaveClass('cl-profile', 'from-render');
  });

  it('claims no main landmark', async () => {
    await renderSurface();

    expect(query.main.maybe()).toBeNull();
  });

  it('hides a destination icon from assistive tech', async () => {
    await renderSurface();

    const icon = query.tab('Account').querySelector('.cl-profile-nav-item-icon');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toContainElement(document.querySelector('.cl-icon'));
  });

  it('signs the navigation with Clerk unless told not to', async () => {
    const branded = await renderSurface();
    expect(query.navigation()).toContainElement(query.text(/Secured by/));
    expect(query.link('Clerk')).toBeInTheDocument();
    branded.unmount();

    await renderSurface({ renderBranding: false });
    expect(query.text.maybe(/Secured by/)).toBeNull();
  });

  it('is the named container its compact layout queries', async () => {
    const probe = stylex.create({ container: { containerName: 'cl-profile', containerType: 'inline-size' } });
    const { container } = await renderSurface();

    expect(Array.from((container.firstChild as HTMLElement).classList)).toEqual(
      expect.arrayContaining(atomsOf(probe.container)),
    );
  });

  it('hides the in-place navigation under the compact query', async () => {
    const probe = stylex.create({
      hidden: { display: { default: 'flex', '@container (width < 48rem)': 'none' } },
    });
    await renderSurface();

    expect(Array.from(query.navigation().classList)).toEqual(expect.arrayContaining(atomsOf(probe.hidden)));
  });

  describe('heading levels', () => {
    it('nests the title, page title, and section titles one level apart', async () => {
      await renderSurface();
      expect(screen.getByRole('heading', { level: 2, name: 'User profile' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 3, name: 'Account' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 4, name: 'Email addresses' })).toBeInTheDocument();
    });

    it('starts from the level of an enclosing HeadingLevelProvider', async () => {
      await render(
        <MosaicProvider>
          <HeadingLevelProvider level={3}>
            <Surface />
          </HeadingLevelProvider>
        </MosaicProvider>,
      );
      expect(screen.getByRole('heading', { level: 3, name: 'User profile' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 4, name: 'Account' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 5, name: 'Email addresses' })).toBeInTheDocument();
    });

    it('lets the render prop override the title level', async () => {
      await render(
        <MosaicProvider>
          <Profile.Root value='account'>
            <Profile.Title render={<h1 />}>User profile</Profile.Title>
          </Profile.Root>
        </MosaicProvider>,
      );
      expect(screen.getByRole('heading', { level: 1, name: 'User profile' })).toHaveClass('cl-profile-title');
    });
  });

  describe('page title', () => {
    it('is a plain heading while the navigation is beside the content', async () => {
      await renderSurface();
      expect(screen.getByRole('heading', { level: 3, name: 'Account' })).toHaveClass('cl-profile-page-title');
      expect(query.button.maybe('Account')).toBeNull();
    });

    it('is the only page title, follows the selection, and names the tabpanel', async () => {
      const { rerender } = await renderSurface();
      expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
      expect(screen.queryByText('Account', { selector: '.cl-panel-title *' })).toBeNull();
      expect(query.tabpanel('Account')).toBeInTheDocument();

      await rerender(
        <MosaicProvider>
          <Surface value='security' />
        </MosaicProvider>,
      );
      expect(screen.getByRole('heading', { level: 3, name: 'Security' })).toBeInTheDocument();
      expect(query.tabpanel('Security')).toHaveTextContent('Security page');
    });

    it('warns when the open page has no Panel.Title', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { rerender } = await render(
        <Profile.Root value='account'>
          <Profile.Title>User profile</Profile.Title>
          <Profile.Content>
            <Profile.ContentPanel value='account'>
              <Panel.Root>
                <Panel.Body>
                  <Panel.Title>Account</Panel.Title>
                </Panel.Body>
              </Panel.Root>
            </Profile.ContentPanel>
            <Profile.ContentPanel value='security'>Security page</Profile.ContentPanel>
          </Profile.Content>
        </Profile.Root>,
      );
      await settle();
      expect(warn).not.toHaveBeenCalled();

      await rerender(
        <Profile.Root value='security'>
          <Profile.Title>User profile</Profile.Title>
          <Profile.Content>
            <Profile.ContentPanel value='account'>
              <Panel.Root>
                <Panel.Body>
                  <Panel.Title>Account</Panel.Title>
                </Panel.Body>
              </Panel.Root>
            </Profile.ContentPanel>
            <Profile.ContentPanel value='security'>Security page</Profile.ContentPanel>
          </Profile.Content>
        </Profile.Root>,
      );
      await settle();
      expect(warn).toHaveBeenCalledOnce();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('<Profile.ContentPanel value="security">'));
    });

    it('does not warn after hydrating a page that has a Panel.Title', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const page = (
        <MosaicProvider>
          <Profile.Root value='hydrated'>
            <Profile.Title>User profile</Profile.Title>
            <Profile.Content>
              <Profile.ContentPanel value='hydrated'>
                <Panel.Root>
                  <Panel.Body>
                    <Panel.Title>Account</Panel.Title>
                  </Panel.Body>
                </Panel.Root>
              </Profile.ContentPanel>
            </Profile.Content>
          </Profile.Root>
        </MosaicProvider>
      );
      const container = document.createElement('div');
      container.innerHTML = renderToString(page);
      document.body.append(container);
      await render(page, { container, hydrate: true });
      await settle();
      expect(screen.getByRole('heading', { level: 3, name: 'Account' })).toBeInTheDocument();
      expect(warn).not.toHaveBeenCalled();
    });

    it('warns while the page waits on suspended content', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      let resolve = () => {};
      const ready = new Promise<void>(r => {
        resolve = r;
      });
      function Account() {
        return (
          <Panel.Root>
            <Panel.Body>
              <Panel.Title>Account</Panel.Title>
            </Panel.Body>
          </Panel.Root>
        );
      }
      const Lazy = React.lazy(() => ready.then(() => ({ default: Account })));
      await render(
        <Profile.Root value='lazy'>
          <Profile.Title>User profile</Profile.Title>
          <Profile.Content>
            <Profile.ContentPanel value='lazy'>
              <Lazy />
            </Profile.ContentPanel>
          </Profile.Content>
        </Profile.Root>,
      );
      await settle();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('<Profile.ContentPanel value="lazy">'));
      await act(async () => {
        resolve();
        await ready;
      });
    });

    it('warns while the page shows its own Suspense fallback without a title', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      let resolve = () => {};
      const ready = new Promise<void>(r => {
        resolve = r;
      });
      function Account() {
        return (
          <Panel.Root>
            <Panel.Body>
              <Panel.Title>Account</Panel.Title>
            </Panel.Body>
          </Panel.Root>
        );
      }
      const Lazy = React.lazy(() => ready.then(() => ({ default: Account })));
      await render(
        <Profile.Root value='loading'>
          <Profile.Title>User profile</Profile.Title>
          <Profile.Content>
            <Profile.ContentPanel value='loading'>
              <React.Suspense fallback={<p>Loading</p>}>
                <Lazy />
              </React.Suspense>
            </Profile.ContentPanel>
          </Profile.Content>
        </Profile.Root>,
      );
      expect(query.text('Loading')).toBeInTheDocument();
      await settle();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('<Profile.ContentPanel value="loading">'));
      await act(async () => {
        resolve();
        await ready;
      });
    });

    it('does not warn when the title is inside a Flow step', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { rerender } = await render(<SubPageSurface value='account' />);
      await settle();
      await rerender(<SubPageSurface value='security' />);
      await settle();
      await rerender(
        <SubPageSurface
          value='security'
          subPage='passkeys'
        />,
      );
      await settle();
      expect(warn).not.toHaveBeenCalled();
    });

    it('sits in its page, in the scrolling content', async () => {
      await renderSurface();
      const title = screen.getByRole('heading', { level: 3, name: 'Account' });
      expect(document.querySelector('.cl-profile-content-body')).toContainElement(title);
      expect(query.tabpanel()).toContainElement(title);
    });
  });

  describe('sub-pages', () => {
    it('puts a back button to the parent page above the sub-page title', async () => {
      const onSubPageChange = vi.fn();
      await render(
        <MosaicProvider>
          <SubPageSurface
            value='security'
            subPage='passkeys'
            onSubPageChange={onSubPageChange}
          />
        </MosaicProvider>,
      );

      const back = query.button('Back to Security');
      const heading = screen.getByRole('heading', { level: 3, name: 'Passkeys' });
      expect(heading).not.toContainElement(back);
      expect(back.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      await click(back);
      expect(onSubPageChange).toHaveBeenCalledExactlyOnceWith(null);
    });

    it('shows only the open sub-page, and no back button on the page itself', async () => {
      const { rerender } = await render(
        <MosaicProvider>
          <SubPageSurface value='security' />
        </MosaicProvider>,
      );
      expect(query.tabpanel('Security')).toBeInTheDocument();
      expect(query.heading.maybe('Passkeys')).toBeNull();
      expect(query.button.maybe(/Back to/)).toBeNull();

      await rerender(
        <MosaicProvider>
          <SubPageSurface
            value='security'
            subPage='passkeys'
          />
        </MosaicProvider>,
      );
      expect(query.tabpanel('Passkeys')).toBeInTheDocument();
      expect(query.heading.maybe('Security')).toBeNull();
    });

    it('focuses the page title when going back from a sub-page', async () => {
      const { rerender } = await render(
        <MosaicProvider>
          <SubPageSurface
            value='security'
            subPage='passkeys'
          />
        </MosaicProvider>,
      );
      await focus(query.button('Back to Security'));

      await rerender(
        <MosaicProvider>
          <SubPageSurface value='security' />
        </MosaicProvider>,
      );

      expect(query.heading('Security')).toHaveFocus();
    });

    it('focuses the sub-page title, not its back button, when the sub-page opens', async () => {
      const { rerender } = await render(
        <MosaicProvider>
          <SubPageSurface value='security' />
        </MosaicProvider>,
      );
      await focus(query.button('Manage'));

      await rerender(
        <MosaicProvider>
          <SubPageSurface
            value='security'
            subPage='passkeys'
          />
        </MosaicProvider>,
      );

      expect(query.heading('Passkeys')).toHaveFocus();
    });

    it('reads the back button name from the catalog', async () => {
      await render(
        <MosaicProvider localization={{ overrides: { 'profile.backTo': 'Retour à {page}' } }}>
          <SubPageSurface
            value='security'
            subPage='passkeys'
          />
        </MosaicProvider>,
      );

      expect(query.button('Retour à Security')).toBeInTheDocument();
    });

    it('shows no back button for the same panel without back', async () => {
      await render(
        <MosaicProvider>
          <Profile.Root value='passkeys'>
            <Profile.Title>User profile</Profile.Title>
            <Profile.Content>
              <Profile.ContentPanel value='passkeys'>
                <Passkeys />
              </Profile.ContentPanel>
            </Profile.Content>
          </Profile.Root>
        </MosaicProvider>,
      );

      expect(query.heading('Passkeys')).toBeInTheDocument();
      expect(query.button.maybe(/Back to/)).toBeNull();
    });
  });

  describe('footer', () => {
    it('renders only the open step footer, after the scrolling body', async () => {
      function Steps({ step }: { step: string }) {
        return (
          <Profile.Root value='security'>
            <Profile.Title>User profile</Profile.Title>
            <Profile.Content>
              <Profile.ContentPanel value='security'>
                <Panel.Steps value={step}>
                  <Panel.Step ids={['page']}>
                    <Panel.Root>
                      <Panel.Body>
                        <Panel.Title>Security</Panel.Title>
                      </Panel.Body>
                      <Panel.Footer>
                        <button type='button'>Save security</button>
                      </Panel.Footer>
                    </Panel.Root>
                  </Panel.Step>
                  <Panel.Step ids={['policy']}>
                    <Panel.Root>
                      <Panel.Body>
                        <Panel.Title>Policy</Panel.Title>
                      </Panel.Body>
                      <Panel.Footer>
                        <button type='button'>Save policy</button>
                      </Panel.Footer>
                    </Panel.Root>
                  </Panel.Step>
                </Panel.Steps>
              </Profile.ContentPanel>
            </Profile.Content>
          </Profile.Root>
        );
      }
      await render(
        <MosaicProvider>
          <Steps step='policy' />
        </MosaicProvider>,
      );

      const save = query.button('Save policy');
      const footer = save.closest('.cl-profile-footer');
      expect(footer).toBeInTheDocument();
      expect(query.button.maybe('Save security')).toBeNull();
      expect(document.querySelector('.cl-profile-content-viewport')).not.toContainElement(save);
    });
  });

  describe('navigation groups', () => {
    it('labels each group and describes its tabs by that label', async () => {
      await render(<GroupedSurface />);

      const label = query.text('Acme Inc');
      expect(label).toHaveClass('cl-profile-nav-group-label');
      expect(label.closest('.cl-profile-nav-group')).toContainElement(
        screen.getByRole('tab', { name: 'General', description: 'Acme Inc' }),
      );
      expect(screen.getByRole('tab', { name: 'Security', description: 'Personal' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Security', description: 'Acme Inc' })).toBeInTheDocument();
    });

    it('keeps the group labels out of the tablist for assistive tech', async () => {
      await render(<GroupedSurface />);

      expect(isInaccessible(query.text('Personal'))).toBe(true);
      expect(isInaccessible(query.text('Acme Inc'))).toBe(true);
    });

    it('moves between groups with the arrow keys', async () => {
      await render(<GroupedSurface />);

      await focus(screen.getByRole('tab', { name: 'Security', description: 'Personal' }));
      await press.ArrowDown();

      expect(query.tab('General')).toHaveFocus();
    });

    it('has no accessibility violations', async () => {
      const { container } = await render(<GroupedSurface />);
      expect((await axe(container)).violations).toEqual([]);
    });
  });

  describe('compact', () => {
    let observe: ((width: number) => void) | null = null;
    const original = globalThis.ResizeObserver;

    beforeEach(() => {
      observe = null;
      class FakeResizeObserver {
        private readonly callback: ResizeObserverCallback;
        constructor(callback: ResizeObserverCallback) {
          this.callback = callback;
        }
        observe(target: Element) {
          // The select's positioning observes its trigger too; only the sentinel reports the layout.
          if (!target.classList.contains('cl-profile-sentinel')) {
            return;
          }
          observe = width => {
            Object.defineProperty(target, 'offsetWidth', { configurable: true, value: width });
            Object.defineProperty(target, 'offsetHeight', { configurable: true, value: 600 });
            this.callback([], this);
          };
        }
        disconnect() {}
        unobserve() {}
      }
      globalThis.ResizeObserver = FakeResizeObserver;
    });

    afterEach(() => {
      globalThis.ResizeObserver = original;
    });

    it('moves the tablist into a sheet the page title opens, and closes it on a choice', async () => {
      const onValueChange = vi.fn();
      await renderSurface({ onValueChange });
      act(() => observe?.(3));

      expect(query.tablist.maybe()).toBeNull();
      const headline = query.button('Account');
      expect(headline).toHaveAttribute('aria-expanded', 'false');
      expect(headline).toHaveAttribute('aria-haspopup', 'dialog');
      expect(screen.getByRole('heading', { level: 3, name: 'Account' })).toContainElement(headline);

      await click(headline);
      const sheet = query.dialog('User profile');
      expect(sheet).toHaveClass('cl-drawer-popup');
      expect(sheet).toContainElement(query.tablist());
      expect(query.text.maybe(/Secured by/)).toBeNull();

      await click(query.tab('Security'));
      expect(onValueChange).toHaveBeenCalledWith('security');
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    });

    it.each([
      ['select', 2],
      ['sheet', 3],
    ])('keeps a sub-page title out of the navigation trigger in the %s layout', async (_layout, width) => {
      await render(
        <MosaicProvider>
          <SubPageSurface
            value='security'
            subPage='passkeys'
          />
        </MosaicProvider>,
      );
      act(() => observe?.(width));

      expect(query.combobox.maybe()).toBeNull();
      expect(query.button.maybe('Passkeys')).toBeNull();
      expect(screen.getByRole('heading', { level: 3, name: 'Passkeys' })).toBeInTheDocument();
      expect(query.button('Back to Security')).toBeInTheDocument();
    });

    it.each([
      ['select', 2, 'combobox'],
      ['sheet', 3, 'button'],
    ])('gives the navigation trigger back to the page title in the %s layout', async (_layout, width, role) => {
      const { rerender } = await render(
        <MosaicProvider>
          <SubPageSurface
            value='security'
            subPage='passkeys'
          />
        </MosaicProvider>,
      );
      act(() => observe?.(width));

      await rerender(
        <MosaicProvider>
          <SubPageSurface value='security' />
        </MosaicProvider>,
      );

      expect(screen.getByRole(role, { name: 'Security' })).toBeInTheDocument();
    });

    it('picks the page from a listbox under the page title off a phone', async () => {
      const onValueChange = vi.fn();
      await renderSurface({ onValueChange });
      act(() => observe?.(2));

      expect(query.tablist.maybe()).toBeNull();
      expect(query.navigation.maybe()).toBeNull();
      const headline = query.combobox('Account');
      expect(screen.getByRole('heading', { level: 3, name: 'Account' })).toContainElement(headline);
      await click(headline);
      const listbox = query.listbox();
      expect(headline).toHaveAttribute('aria-expanded', 'true');
      expect(query.option('Account')).toHaveAttribute('aria-selected', 'true');
      expect(query.option('Account')).toHaveClass('cl-profile-nav-item');
      expect(listbox).toContainElement(query.option('Security'));
      expect(document.querySelector('.cl-drawer-popup')).not.toBeInTheDocument();

      await click(query.option('Security'));
      expect(onValueChange).toHaveBeenCalledWith('security');
      await waitFor(() => expect(query.listbox.maybe()).toBeNull());
    });

    it('groups the listbox options under each group label', async () => {
      await render(
        <MosaicProvider>
          <GroupedSurface />
        </MosaicProvider>,
      );
      act(() => observe?.(2));

      await click(query.combobox('Account'));

      expect(query.group('Acme Inc')).toContainElement(query.option('General'));
      expect(query.group('Personal')).toContainElement(query.option('Account'));
    });

    it('opens the listbox from the keyboard, picks with the arrows, and keeps focus on the title', async () => {
      function Controlled() {
        const [value, setValue] = React.useState('account');
        return (
          <Surface
            value={value}
            onValueChange={setValue}
          />
        );
      }
      await render(
        <MosaicProvider>
          <Controlled />
        </MosaicProvider>,
      );
      act(() => observe?.(2));
      const headline = query.combobox('Account');

      headline.focus();
      await press.Enter();
      await waitFor(() => expect(query.option('Account')).toHaveFocus());
      await press.ArrowDown();
      expect(query.option('Security')).toHaveFocus();
      await press.Enter();

      await waitFor(() => expect(query.listbox.maybe()).toBeNull());
      expect(query.combobox('Security')).toHaveFocus();
      expect(query.group('Security')).toHaveTextContent('Security page');
    });

    it('returns focus to the page title when the listbox is escaped', async () => {
      await renderSurface();
      act(() => observe?.(2));
      const headline = query.combobox('Account');

      await click(headline);
      expect(query.listbox()).toBeInTheDocument();
      await press.Escape();

      await waitFor(() => expect(query.listbox.maybe()).toBeNull());
      expect(headline).toHaveFocus();
    });

    it('closes the listbox when the page title is pressed again', async () => {
      await renderSurface();
      act(() => observe?.(2));
      const headline = query.combobox('Account');
      await click(headline);
      expect(query.listbox()).toBeInTheDocument();

      await click(headline);
      await waitFor(() => expect(query.listbox.maybe()).toBeNull());
      expect(headline).toHaveAttribute('aria-expanded', 'false');
    });

    it('closes the sheet on Escape and returns focus to the page title', async () => {
      await renderSurface();
      act(() => observe?.(3));
      const headline = query.button('Account');
      headline.focus();
      await press.Enter();
      expect(query.dialog()).toBeInTheDocument();

      await press.Escape();
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
      expect(headline).toHaveFocus();
    });

    it('does not take focus on a later page change when a choice was not applied', async () => {
      const { rerender } = await render(
        <MosaicProvider>
          <Surface value='account' />
          <button type='button'>Elsewhere</button>
        </MosaicProvider>,
      );
      act(() => observe?.(3));
      await click(query.button('Account'));
      await click(query.tab('Security'));
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());

      const elsewhere = query.button('Elsewhere');
      elsewhere.focus();
      await rerender(
        <MosaicProvider>
          <Surface value='security' />
          <button type='button'>Elsewhere</button>
        </MosaicProvider>,
      );

      expect(elsewhere).toHaveFocus();
    });

    it('hands focus back to the page title once the sheet closes on a choice', async () => {
      function Controlled() {
        const [value, setValue] = React.useState('account');
        return (
          <Surface
            value={value}
            onValueChange={setValue}
          />
        );
      }
      await render(
        <MosaicProvider>
          <Controlled />
        </MosaicProvider>,
      );
      act(() => observe?.(3));

      const headline = query.button('Account');
      await click(headline);
      await click(query.tab('Security'));
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());

      await waitFor(() => expect(query.button('Security')).toHaveFocus());
    });

    it.each([
      ['sheet', 3],
      ['select', 2],
    ])('falls back to the corner dismiss in a fullscreen dialog in the %s layout', async (_, width) => {
      await render(
        <MosaicProvider>
          <Dialog.Root defaultOpen>
            <Dialog.Popup variant='fullscreen'>
              <Surface />
            </Dialog.Popup>
          </Dialog.Root>
        </MosaicProvider>,
      );
      expect(query.button('Back to app')).toBeInTheDocument();
      expect(query.button.maybe('Close')).toBeNull();

      act(() => observe?.(width));

      expect(query.button('Close')).toBeInTheDocument();
      expect(query.button.maybe('Back to app')).toBeNull();
    });

    it.each([
      ['sheet', 3],
      ['select', 2],
    ])('shows the page as a group named by the page title in the %s layout', async (_, width) => {
      await renderSurface();
      act(() => observe?.(width));
      expect(query.tabpanel.maybe()).toBeNull();
      const page = query.group('Account');
      expect(page).toHaveTextContent('Email addresses');
      expect(page).not.toHaveAttribute('tabindex');
    });

    it('closes the sheet when the layout widens, and does not bring it back on narrowing', async () => {
      await renderSurface();
      act(() => observe?.(3));
      await click(query.button('Account'));
      expect(query.dialog()).toBeInTheDocument();

      act(() => observe?.(1));
      await waitFor(() => expect(query.dialog.maybe()).toBeNull());
      act(() => observe?.(3));
      expect(query.dialog.maybe()).toBeNull();
    });

    it('closes the navigation when it moves between the sheet and the select', async () => {
      await renderSurface();
      act(() => observe?.(2));
      await click(query.combobox('Account'));
      expect(query.listbox()).toBeInTheDocument();

      act(() => observe?.(3));
      await waitFor(() => expect(query.listbox.maybe()).toBeNull());
      expect(query.dialog.maybe()).toBeNull();
    });

    it('keeps a page title ref on the page title across layouts', async () => {
      const titleRef = React.createRef<HTMLDivElement>();
      await render(
        <MosaicProvider>
          <Profile.Root value='account'>
            <Profile.Title>User profile</Profile.Title>
            <Profile.Nav>
              <Profile.NavItem value='account'>Account</Profile.NavItem>
            </Profile.Nav>
            <Profile.Content>
              <Profile.ContentPanel value='account'>
                <Panel.Title ref={titleRef}>Account</Panel.Title>
              </Profile.ContentPanel>
            </Profile.Content>
          </Profile.Root>
        </MosaicProvider>,
      );
      const title = () => screen.getByRole('heading', { level: 3, name: 'Account' });
      expect(titleRef.current).toBe(title());

      act(() => observe?.(2));
      expect(titleRef.current).toBe(title());
      act(() => observe?.(3));
      expect(titleRef.current).toBe(title());
    });

    it('makes the page title the panel title inside a profile page', async () => {
      let panelTitle: () => HTMLDivElement | null = () => null;
      function ReadPanelTitle() {
        const panel = React.useContext(PanelContext);
        panelTitle = () => panel?.titleRef.current ?? null;
        return null;
      }
      await render(
        <MosaicProvider>
          <Profile.Root value='account'>
            <Profile.Title>User profile</Profile.Title>
            <Profile.Nav>
              <Profile.NavItem value='account'>Account</Profile.NavItem>
            </Profile.Nav>
            <Profile.Content>
              <Profile.ContentPanel value='account'>
                <Panel.Root>
                  <Panel.Body>
                    <Panel.Title>Account</Panel.Title>
                    <Panel.Sections>
                      <ReadPanelTitle />
                    </Panel.Sections>
                  </Panel.Body>
                </Panel.Root>
              </Profile.ContentPanel>
            </Profile.Content>
          </Profile.Root>
        </MosaicProvider>,
      );

      expect(panelTitle()).toBe(screen.getByRole('heading', { level: 3, name: 'Account' }));
    });

    it('returns the tablist to the column when the width comes back', async () => {
      await renderSurface();
      act(() => observe?.(3));
      expect(query.tablist.maybe()).toBeNull();
      act(() => observe?.(1));
      expect(query.navigation('User profile')).toContainElement(query.tablist());
    });
  });

  it('takes the flush presentation from its elevation prop', async () => {
    const probe = stylex.create({ frameless: { borderWidth: '0px', backgroundColor: 'transparent' } });
    const flush = await renderSurface({ elevation: 'flush' });
    expect(flush.container.querySelector('.cl-profile')).toHaveAttribute('data-elevation', 'flush');
    expect(Array.from(flush.container.querySelector('.cl-profile-layout')!.classList)).toEqual(
      expect.arrayContaining(atomsOf(probe.frameless)),
    );
    expect(flush.container.querySelector('.cl-profile-content')).toHaveAttribute('data-inline');
    expect(query.button.maybe('Close')).toBeNull();
    flush.unmount();

    const framed = await renderSurface();
    expect(framed.container.querySelector('.cl-profile')).toHaveAttribute('data-elevation', 'card');
  });

  describe('inside a dialog', () => {
    async function renderInDialog(props: Partial<ProfileRootProps> = {}) {
      return render(
        <MosaicProvider>
          <Dialog.Root defaultOpen>
            <Dialog.Popup variant='profile'>
              <Surface {...props} />
            </Dialog.Popup>
          </Dialog.Root>
        </MosaicProvider>,
      );
    }

    it('brings its own surface even when asked to be flush', async () => {
      await renderInDialog({ elevation: 'flush' });

      expect(document.querySelector('.cl-profile')).toHaveAttribute('data-elevation', 'card');
      expect(document.querySelector('.cl-profile-content')).not.toHaveAttribute('data-inline');
    });

    it('names the dialog and carries its dismiss', async () => {
      await renderInDialog();

      const popup = query.dialog('User profile');
      expect(popup).toContainElement(document.querySelector('.cl-profile'));
      expect(popup).toContainElement(query.button('Close'));
      expect(popup).toContainElement(query.tab('Security'));
    });

    it('withholds the corner dismiss inside an alert dialog', async () => {
      await render(
        <MosaicProvider>
          <Dialog.Root
            defaultOpen
            role='alertdialog'
          >
            <Dialog.Popup variant='profile'>
              <Surface />
              <Card.Description>Review your profile before continuing.</Card.Description>
              <Dialog.Close>Cancel</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Root>
        </MosaicProvider>,
      );

      expect(query.alertdialog('User profile')).toBeInTheDocument();
      expect(query.button.maybe('Close')).toBeNull();
      expect(query.button('Cancel')).toBeInTheDocument();
    });

    describe('fullscreen', () => {
      function renderFullscreen(
        onOpenChange = vi.fn(),
        localization?: React.ComponentProps<typeof MosaicProvider>['localization'],
      ) {
        return render(
          <MosaicProvider localization={localization}>
            <Dialog.Root
              defaultOpen
              onOpenChange={onOpenChange}
            >
              <Dialog.Popup variant='fullscreen'>
                <Surface />
              </Dialog.Popup>
            </Dialog.Root>
          </MosaicProvider>,
        );
      }

      it('puts a back button first in the navigation in place of the corner dismiss', async () => {
        await renderFullscreen();

        const back = query.button('Back to app');
        expect(query.navigation('User profile')).toContainElement(back);
        expect(query.button.maybe('Close')).toBeNull();
        expect(back.compareDocumentPosition(query.tablist())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      });

      it('dismisses the dialog from the back button', async () => {
        const onOpenChange = vi.fn();
        await renderFullscreen(onOpenChange);

        await click(query.button('Back to app'));

        expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());
      });

      it('reads the back button label from the catalog', async () => {
        await renderFullscreen(vi.fn(), { overrides: { 'profile.backToApp': 'Retour à l’application' } });

        expect(query.button('Retour à l’application')).toBeInTheDocument();
      });
    });

    it('has no back button in a profile dialog, or standalone', async () => {
      const standalone = await renderSurface();
      expect(query.button.maybe('Back to app')).toBeNull();
      standalone.unmount();

      await renderInDialog();
      expect(query.button.maybe('Back to app')).toBeNull();
    });

    it('follows showCloseButton on the dialog', async () => {
      await render(
        <MosaicProvider>
          <Dialog.Root
            defaultOpen
            showCloseButton={false}
          >
            <Dialog.Popup variant='profile'>
              <Surface />
            </Dialog.Popup>
          </Dialog.Root>
        </MosaicProvider>,
      );

      expect(query.button.maybe('Close')).toBeNull();
    });

    it('carries no dismiss standalone', async () => {
      await renderSurface();

      expect(query.button.maybe('Close')).toBeNull();
    });

    it('holds a fixed height standalone, and hands it to the popup over the page', async () => {
      const probe = stylex.create({ fixed: { blockSize: '45rem' }, handed: { blockSize: 'auto' } });
      const fixed = atomsOf(probe.fixed);
      const handed = atomsOf(probe.handed);

      const frame = () => Array.from(document.querySelector('.cl-profile-layout')!.classList);

      const standalone = await renderSurface();
      expect(frame()).toEqual(expect.arrayContaining(fixed));
      standalone.unmount();

      await renderInDialog();
      expect(frame()).toEqual(expect.arrayContaining(handed));
    });

    it('is flush and unframed at that elevation, and scrolls with the page', async () => {
      const probe = stylex.create({
        frameless: { borderWidth: '0px', overflow: 'visible', backgroundColor: 'transparent', blockSize: 'auto' },
        scroller: { overflowY: 'auto' },
      });
      await renderSurface({ elevation: 'flush' });

      const frame = document.querySelector('.cl-profile-layout')!;
      expect(Array.from(frame.classList)).toEqual(expect.arrayContaining(atomsOf(probe.frameless)));
      const viewport = document.querySelector('.cl-profile-content-viewport')!;
      expect(Array.from(viewport.classList)).not.toEqual(expect.arrayContaining(atomsOf(probe.scroller)));
      expect(document.querySelector('.cl-profile-content')).toHaveAttribute('data-inline');

      const branding = query.text(/Secured by/);
      expect(document.querySelector('.cl-profile-content')).toContainElement(branding);
      expect(query.navigation()).not.toContainElement(branding);
    });
  });
});
