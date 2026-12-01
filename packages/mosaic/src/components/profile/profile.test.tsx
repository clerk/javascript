import * as stylex from '@stylexjs/stylex';
import { act, isInaccessible, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UserCircle } from '../../icons/glyphs/user-circle';
import { MosaicProvider } from '../../mosaic-provider';
import { axe } from '../../primitives/test-utils/axe';
import { Badge } from '../badge';
import { Card } from '../card';
import { Dialog } from '../dialog';
import { HeadingLevelProvider } from '../heading';
import { Icon } from '../icon';
import { Panel } from '../panel';
import { usePanelTitle } from '../panel/panel';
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
          </Panel.Root>
        </Profile.ContentPanel>
        <Profile.ContentPanel value='security'>
          <Panel.Root>
            <Panel.Title>Security</Panel.Title>
            Security page
          </Panel.Root>
        </Profile.ContentPanel>
      </Profile.Content>
    </Profile.Root>
  );
}

function Passkeys() {
  return (
    <Panel.Root>
      <Panel.Title>Passkeys</Panel.Title>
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
            <Panel.Title>Account</Panel.Title>
          </Panel.Root>
        </Profile.ContentPanel>
        <Profile.ContentPanel
          value='security'
          label='Security'
          subPage={subPage}
          onSubPageChange={onSubPageChange}
        >
          <Profile.SubPage value={null}>
            <Panel.Root>
              <Panel.Title>Security</Panel.Title>
              <button
                type='button'
                onClick={() => onSubPageChange('passkeys')}
              >
                Manage
              </button>
            </Panel.Root>
          </Profile.SubPage>
          <Profile.SubPage value='passkeys'>
            <Passkeys />
          </Profile.SubPage>
        </Profile.ContentPanel>
      </Profile.Content>
    </Profile.Root>
  );
}

function renderSurface(props: Partial<ProfileRootProps> = {}) {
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
            <Panel.Title>Account</Panel.Title>
            Account page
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
  it('renders trailing badge content in a navigation item', () => {
    render(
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

    expect(screen.getByText('3').closest('.cl-profile-nav-item-badge')).toBeInTheDocument();
  });

  it('defaults a navigation item badge to the neutral color', () => {
    render(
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

  it('is a labelled navigation of tabs beside the selected page', () => {
    renderSurface();

    const title = screen.getByRole('heading', { level: 2, name: 'User profile' });
    expect(title).toHaveClass('cl-profile-title', 'cl-visually-hidden');
    expect(screen.getByRole('navigation', { name: 'User profile' })).toHaveAttribute('aria-labelledby', title.id);
    expect(screen.getByRole('tablist')).toHaveAttribute('aria-orientation', 'vertical');
    const account = screen.getByRole('tab', { name: 'Account' });
    const page = screen.getByRole('tabpanel');
    expect(account).toHaveAttribute('aria-selected', 'true');
    expect(account).toHaveAttribute('aria-controls', page.id);
    expect(page).toHaveTextContent('Email addresses');
    expect(screen.queryByText('Security page')).not.toBeInTheDocument();
  });

  it('reports a selection, and moves it with the arrow keys', async () => {
    const onValueChange = vi.fn();
    const user = userEvent.setup();
    renderSurface({ onValueChange });

    await user.click(screen.getByRole('tab', { name: 'Security' }));
    expect(onValueChange).toHaveBeenCalledWith('security');

    screen.getByRole('tab', { name: 'Account' }).focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('tab', { name: 'Security' })).toHaveFocus();
  });

  it('exposes its parts through stable slots and state attributes', () => {
    const probe = stylex.create({ root: { maxWidth: '900px' } });
    const { container } = renderSurface({ value: 'security', xstyle: probe.root });

    expect(container.firstChild).toHaveClass('cl-profile');
    expect(Array.from(container.firstChild instanceof Element ? container.firstChild.classList : [])).toEqual(
      expect.arrayContaining(atomsOf(probe.root)),
    );
    expect(screen.getByRole('navigation')).toHaveClass('cl-profile-nav');
    expect(screen.getByRole('tablist')).toHaveClass('cl-profile-nav-list');
    const security = screen.getByRole('tab', { name: 'Security' });
    expect(security).toHaveClass('cl-profile-nav-item');
    expect(security).toHaveAttribute('data-selected');
    expect(screen.getByRole('tab', { name: 'Account' })).not.toHaveAttribute('data-selected');
    expect(screen.getByRole('tabpanel')).toHaveClass('cl-profile-content-panel');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('data-value', 'security');
    expect(container.querySelector('.cl-profile-content')).toContainElement(screen.getByRole('tabpanel'));
  });

  it('merges the className a render source hands the root', () => {
    const { container } = renderSurface({ render: <section className='from-render' /> });

    expect(container.firstChild).toHaveClass('cl-profile', 'from-render');
  });

  it('claims no main landmark', () => {
    renderSurface();

    expect(screen.queryByRole('main')).not.toBeInTheDocument();
  });

  it('hides a destination icon from assistive tech', () => {
    renderSurface();

    const icon = screen.getByRole('tab', { name: 'Account' }).querySelector('.cl-profile-nav-item-icon');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toContainElement(document.querySelector('.cl-icon'));
  });

  it('signs the navigation with Clerk unless told not to', () => {
    const branded = renderSurface();
    expect(screen.getByRole('navigation')).toContainElement(screen.getByText(/Secured by/));
    expect(screen.getByRole('link', { name: 'Clerk' })).toBeInTheDocument();
    branded.unmount();

    renderSurface({ renderBranding: false });
    expect(screen.queryByText(/Secured by/)).not.toBeInTheDocument();
  });

  it('is the named container its compact layout queries', () => {
    const probe = stylex.create({ container: { containerName: 'cl-profile', containerType: 'inline-size' } });
    const { container } = renderSurface();

    expect(Array.from((container.firstChild as HTMLElement).classList)).toEqual(
      expect.arrayContaining(atomsOf(probe.container)),
    );
  });

  it('hides the in-place navigation under the compact query', () => {
    const probe = stylex.create({
      hidden: { display: { default: 'flex', '@container (width < 48rem)': 'none' } },
    });
    renderSurface();

    expect(Array.from(screen.getByRole('navigation').classList)).toEqual(expect.arrayContaining(atomsOf(probe.hidden)));
  });

  describe('heading levels', () => {
    it('nests the title, page title, and section titles one level apart', () => {
      renderSurface();
      expect(screen.getByRole('heading', { level: 2, name: 'User profile' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 3, name: 'Account' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 4, name: 'Email addresses' })).toBeInTheDocument();
    });

    it('starts from the level of an enclosing HeadingLevelProvider', () => {
      render(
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

    it('lets the render prop override the title level', () => {
      render(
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
    it('is a plain heading while the navigation is beside the content', () => {
      renderSurface();
      expect(screen.getByRole('heading', { level: 3, name: 'Account' })).toHaveClass('cl-profile-page-title');
      expect(screen.queryByRole('button', { name: 'Account' })).not.toBeInTheDocument();
    });

    it('is the only page title, follows the selection, and names the tabpanel', () => {
      const { rerender } = renderSurface();
      expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
      expect(screen.queryByText('Account', { selector: '.cl-panel-title *' })).not.toBeInTheDocument();
      expect(screen.getByRole('tabpanel', { name: 'Account' })).toBeInTheDocument();

      rerender(
        <MosaicProvider>
          <Surface value='security' />
        </MosaicProvider>,
      );
      expect(screen.getByRole('heading', { level: 3, name: 'Security' })).toBeInTheDocument();
      expect(screen.getByRole('tabpanel', { name: 'Security' })).toHaveTextContent('Security page');
    });

    it('warns when the open page has no Panel.Title', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { rerender } = render(
        <Profile.Root value='account'>
          <Profile.Title>User profile</Profile.Title>
          <Profile.Content>
            <Profile.ContentPanel value='account'>
              <Panel.Root>
                <Panel.Title>Account</Panel.Title>
              </Panel.Root>
            </Profile.ContentPanel>
            <Profile.ContentPanel value='security'>Security page</Profile.ContentPanel>
          </Profile.Content>
        </Profile.Root>,
      );
      await settle();
      expect(warn).not.toHaveBeenCalled();

      rerender(
        <Profile.Root value='security'>
          <Profile.Title>User profile</Profile.Title>
          <Profile.Content>
            <Profile.ContentPanel value='account'>
              <Panel.Root>
                <Panel.Title>Account</Panel.Title>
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
                  <Panel.Title>Account</Panel.Title>
                </Panel.Root>
              </Profile.ContentPanel>
            </Profile.Content>
          </Profile.Root>
        </MosaicProvider>
      );
      const container = document.createElement('div');
      container.innerHTML = renderToString(page);
      document.body.append(container);
      render(page, { container, hydrate: true });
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
            <Panel.Title>Account</Panel.Title>
          </Panel.Root>
        );
      }
      const Lazy = React.lazy(() => ready.then(() => ({ default: Account })));
      render(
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
            <Panel.Title>Account</Panel.Title>
          </Panel.Root>
        );
      }
      const Lazy = React.lazy(() => ready.then(() => ({ default: Account })));
      render(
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
      expect(screen.getByText('Loading')).toBeInTheDocument();
      await settle();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('<Profile.ContentPanel value="loading">'));
      await act(async () => {
        resolve();
        await ready;
      });
    });

    it('does not warn when the title is inside a Flow step', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { rerender } = render(<SubPageSurface value='account' />);
      await settle();
      rerender(<SubPageSurface value='security' />);
      await settle();
      rerender(
        <SubPageSurface
          value='security'
          subPage='passkeys'
        />,
      );
      await settle();
      expect(warn).not.toHaveBeenCalled();
    });

    it('sits in its page, in the scrolling content', () => {
      renderSurface();
      const title = screen.getByRole('heading', { level: 3, name: 'Account' });
      expect(document.querySelector('.cl-profile-content-body')).toContainElement(title);
      expect(screen.getByRole('tabpanel')).toContainElement(title);
    });
  });

  describe('sub-pages', () => {
    it('tells an empty-string sub-page apart from the page itself', () => {
      render(
        <Profile.Root value='security'>
          <Profile.Title>User profile</Profile.Title>
          <Profile.Content>
            <Profile.ContentPanel
              value='security'
              label='Security'
              subPage=''
              onSubPageChange={() => {}}
            >
              <Profile.SubPage value={null}>
                <Panel.Root>
                  <Panel.Title>Security</Panel.Title>
                </Panel.Root>
              </Profile.SubPage>
              <Profile.SubPage value=''>
                <Panel.Root>
                  <Panel.Title>Passkeys</Panel.Title>
                </Panel.Root>
              </Profile.SubPage>
            </Profile.ContentPanel>
          </Profile.Content>
        </Profile.Root>,
      );
      expect(screen.getByRole('heading', { name: 'Passkeys' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Security' })).not.toBeInTheDocument();
    });

    it('puts a back button to the parent page above the sub-page title', async () => {
      const onSubPageChange = vi.fn();
      render(
        <MosaicProvider>
          <SubPageSurface
            value='security'
            subPage='passkeys'
            onSubPageChange={onSubPageChange}
          />
        </MosaicProvider>,
      );

      const back = screen.getByRole('button', { name: 'Back to Security' });
      const heading = screen.getByRole('heading', { level: 3, name: 'Passkeys' });
      expect(heading).not.toContainElement(back);
      expect(back.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      await userEvent.click(back);
      expect(onSubPageChange).toHaveBeenCalledExactlyOnceWith(null);
    });

    it('shows only the open sub-page, and no back button on the page itself', () => {
      const { rerender } = render(
        <MosaicProvider>
          <SubPageSurface value='security' />
        </MosaicProvider>,
      );
      expect(screen.getByRole('tabpanel', { name: 'Security' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Passkeys' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Back to/ })).not.toBeInTheDocument();

      rerender(
        <MosaicProvider>
          <SubPageSurface
            value='security'
            subPage='passkeys'
          />
        </MosaicProvider>,
      );
      expect(screen.getByRole('tabpanel', { name: 'Passkeys' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Security' })).not.toBeInTheDocument();
    });

    it('focuses the page title when going back from a sub-page', () => {
      const { rerender } = render(
        <MosaicProvider>
          <SubPageSurface
            value='security'
            subPage='passkeys'
          />
        </MosaicProvider>,
      );
      screen.getByRole('button', { name: 'Back to Security' }).focus();

      rerender(
        <MosaicProvider>
          <SubPageSurface value='security' />
        </MosaicProvider>,
      );

      expect(screen.getByRole('heading', { name: 'Security' })).toHaveFocus();
    });

    it.each([
      ['forward into a sub-page', null, 'passkeys', '1'],
      ['back to the page', 'passkeys', null, '-1'],
    ])('moves %s', (_name, from, to, direction) => {
      const { rerender } = render(
        <SubPageSurface
          value='security'
          subPage={from}
        />,
      );
      rerender(
        <SubPageSurface
          value='security'
          subPage={to}
        />,
      );

      const step = document.querySelector('.cl-flow-step:not([inert])');
      expect(step).toHaveStyle({ '--cl-flow-transition-direction': direction });
    });

    it('warns when no sub-page matches the open one', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(
        <SubPageSurface
          value='security'
          subPage='missing'
        />,
      );
      await settle();
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('<Profile.ContentPanel value="security" subPage="missing">'),
      );
    });

    it('throws when a sub-page is outside a page with sub-pages', () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      expect(() =>
        render(
          <Profile.Root value='account'>
            <Profile.Content>
              <Profile.ContentPanel value='account'>
                <Profile.SubPage value='passkeys'>
                  <Passkeys />
                </Profile.SubPage>
              </Profile.ContentPanel>
            </Profile.Content>
          </Profile.Root>,
        ),
      ).toThrow('Profile.SubPage must be rendered inside a Profile.ContentPanel with subPage');
    });

    it('names the page by the sub-page title', () => {
      render(
        <MosaicProvider>
          <SubPageSurface
            value='security'
            subPage='passkeys'
          />
        </MosaicProvider>,
      );

      expect(screen.getByRole('tabpanel', { name: 'Passkeys' })).toBeInTheDocument();
    });

    it('shows no back button for the same panel outside a sub-page', () => {
      render(
        <MosaicProvider>
          <Passkeys />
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

      expect(screen.getAllByRole('heading', { name: 'Passkeys' })).toHaveLength(2);
      expect(screen.queryByRole('button', { name: /Back to/ })).not.toBeInTheDocument();
    });

    it('reads the back button name from the catalog', () => {
      render(
        <MosaicProvider localization={{ overrides: { 'profile.backTo': 'Retour à {page}' } }}>
          <SubPageSurface
            value='security'
            subPage='passkeys'
          />
        </MosaicProvider>,
      );

      expect(screen.getByRole('button', { name: 'Retour à Security' })).toBeInTheDocument();
    });

    it('focuses the sub-page title, not its back button, when the sub-page opens', () => {
      const { rerender } = render(
        <MosaicProvider>
          <SubPageSurface value='security' />
        </MosaicProvider>,
      );
      screen.getByRole('button', { name: 'Manage' }).focus();

      rerender(
        <MosaicProvider>
          <SubPageSurface
            value='security'
            subPage='passkeys'
          />
        </MosaicProvider>,
      );

      expect(screen.getByRole('heading', { name: 'Passkeys' })).toHaveFocus();
    });

    it('supports nested sub-page back overrides and disabled state on Profile.SubPage', async () => {
      const user = userEvent.setup();
      const onSubPageChange = vi.fn();
      const onBack = vi.fn();

      const { rerender } = render(
        <MosaicProvider>
          <Profile.Root value='access'>
            <Profile.Title>Organization profile</Profile.Title>
            <Profile.Content>
              <Profile.ContentPanel
                value='access'
                label='Access'
                subPage='directory'
                subPageDirection={-1}
                onSubPageChange={onSubPageChange}
              >
                <Profile.SubPage value={null}>
                  <Panel.Root>
                    <Panel.Title>Access</Panel.Title>
                  </Panel.Root>
                </Profile.SubPage>
                <Profile.SubPage
                  value='directory'
                  backLabel='Edit policy'
                  onBack={onBack}
                  backDisabled
                >
                  <Panel.Root>
                    <Panel.Title>Directory sync</Panel.Title>
                  </Panel.Root>
                </Profile.SubPage>
              </Profile.ContentPanel>
            </Profile.Content>
          </Profile.Root>
        </MosaicProvider>,
      );

      expect(screen.getByRole('button', { name: 'Back to Edit policy' })).toBeDisabled();

      rerender(
        <MosaicProvider>
          <Profile.Root value='access'>
            <Profile.Title>Organization profile</Profile.Title>
            <Profile.Content>
              <Profile.ContentPanel
                value='access'
                label='Access'
                subPage='directory'
                onSubPageChange={onSubPageChange}
              >
                <Profile.SubPage value={null}>
                  <Panel.Root>
                    <Panel.Title>Access</Panel.Title>
                  </Panel.Root>
                </Profile.SubPage>
                <Profile.SubPage
                  value='directory'
                  backLabel='Edit policy'
                  onBack={onBack}
                >
                  <Panel.Root>
                    <Panel.Title>Directory sync</Panel.Title>
                  </Panel.Root>
                </Profile.SubPage>
              </Profile.ContentPanel>
            </Profile.Content>
          </Profile.Root>
        </MosaicProvider>,
      );

      await user.click(screen.getByRole('button', { name: 'Back to Edit policy' }));
      expect(onBack).toHaveBeenCalledOnce();
      expect(onSubPageChange).not.toHaveBeenCalled();
    });
  });

  describe('footer', () => {
    it('portals only the active page or sub-page footer outside the scroll viewport', () => {
      function FooterSurface({
        value,
        subPage,
        elevation = 'card',
      }: {
        value: string;
        subPage: string | null;
        elevation?: 'card' | 'flush';
      }) {
        return (
          <MosaicProvider>
            <Profile.Root
              value={value}
              elevation={elevation}
            >
              <Profile.Title>Organization profile</Profile.Title>
              <Profile.Nav>
                <Profile.NavItem value='general'>General</Profile.NavItem>
                <Profile.NavItem value='access'>Access</Profile.NavItem>
              </Profile.Nav>
              <Profile.Content>
                <Profile.ContentPanel value='general'>
                  <Panel.Root>
                    <Panel.Title>General</Panel.Title>
                    <Profile.Footer>
                      <button type='button'>Save general</button>
                    </Profile.Footer>
                  </Panel.Root>
                </Profile.ContentPanel>
                <Profile.ContentPanel
                  value='access'
                  label='Access'
                  subPage={subPage}
                  onSubPageChange={() => {}}
                >
                  <Profile.SubPage value={null}>
                    <Panel.Root>
                      <Panel.Title>Access</Panel.Title>
                    </Panel.Root>
                  </Profile.SubPage>
                  <Profile.SubPage value='editor'>
                    <Panel.Root>
                      <Panel.Title>Edit policy</Panel.Title>
                      <Profile.Footer>
                        <button type='button'>Save policy</button>
                      </Profile.Footer>
                    </Panel.Root>
                  </Profile.SubPage>
                </Profile.ContentPanel>
              </Profile.Content>
            </Profile.Root>
          </MosaicProvider>
        );
      }

      const { rerender } = render(
        <FooterSurface
          value='access'
          subPage='editor'
        />,
      );

      const savePolicy = screen.getByRole('button', { name: 'Save policy' });
      const footer = savePolicy.closest('.cl-profile-footer');
      const content = document.querySelector('.cl-profile-content');
      const viewport = document.querySelector('.cl-profile-content-viewport');
      expect(footer).toBeInTheDocument();
      expect(content).toContainElement(footer);
      expect(viewport).not.toContainElement(footer);
      expect(footer).not.toHaveAttribute('data-inline');
      expect(screen.queryByRole('button', { name: 'Save general' })).not.toBeInTheDocument();

      rerender(
        <FooterSurface
          value='access'
          subPage={null}
        />,
      );
      expect(screen.queryByRole('button', { name: 'Save policy' })).not.toBeInTheDocument();

      rerender(
        <FooterSurface
          value='general'
          subPage={null}
          elevation='flush'
        />,
      );
      const generalFooter = screen.getByRole('button', { name: 'Save general' }).closest('.cl-profile-footer');
      expect(generalFooter).toHaveAttribute('data-inline');
    });

    it('renders inline outside Profile.Content and supports render', () => {
      render(
        <Profile.Footer render={<footer />}>
          <button type='button'>Save</button>
        </Profile.Footer>,
      );

      const footer = screen.getByRole('contentinfo');
      expect(footer).toHaveClass('cl-profile-footer');
      expect(footer).toContainElement(screen.getByRole('button', { name: 'Save' }));
    });
  });

  // The sentinel reports 1px column, 2px select, 3px sheet.
  describe('navigation groups', () => {
    it('labels each group and describes its tabs by that label', () => {
      render(<GroupedSurface />);

      const label = screen.getByText('Acme Inc');
      expect(label).toHaveClass('cl-profile-nav-group-label');
      expect(label.closest('.cl-profile-nav-group')).toContainElement(
        screen.getByRole('tab', { name: 'General', description: 'Acme Inc' }),
      );
      expect(screen.getByRole('tab', { name: 'Security', description: 'Personal' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Security', description: 'Acme Inc' })).toBeInTheDocument();
    });

    it('keeps the group labels out of the tablist for assistive tech', () => {
      render(<GroupedSurface />);

      expect(isInaccessible(screen.getByText('Personal'))).toBe(true);
      expect(isInaccessible(screen.getByText('Acme Inc'))).toBe(true);
    });

    it('moves between groups with the arrow keys', async () => {
      const user = userEvent.setup();
      render(<GroupedSurface />);

      screen.getByRole('tab', { name: 'Security', description: 'Personal' }).focus();
      await user.keyboard('{ArrowDown}');

      expect(screen.getByRole('tab', { name: 'General' })).toHaveFocus();
    });

    it('has no accessibility violations', async () => {
      const { container } = render(<GroupedSurface />);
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
      const user = userEvent.setup();
      const onValueChange = vi.fn();
      renderSurface({ onValueChange });
      act(() => observe?.(3));

      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
      const headline = screen.getByRole('button', { name: 'Account' });
      expect(headline).toHaveAttribute('aria-expanded', 'false');
      expect(headline).toHaveAttribute('aria-haspopup', 'dialog');
      expect(screen.getByRole('heading', { level: 3, name: 'Account' })).toContainElement(headline);

      await user.click(headline);
      const sheet = screen.getByRole('dialog', { name: 'User profile' });
      expect(sheet).toHaveClass('cl-drawer-popup');
      expect(sheet).toContainElement(screen.getByRole('tablist'));
      expect(screen.queryByText(/Secured by/)).not.toBeInTheDocument();

      await user.click(screen.getByRole('tab', { name: 'Security' }));
      expect(onValueChange).toHaveBeenCalledWith('security');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it.each([
      ['select', 2],
      ['sheet', 3],
    ])('keeps a sub-page title out of the navigation trigger in the %s layout', (_layout, width) => {
      render(
        <MosaicProvider>
          <SubPageSurface
            value='security'
            subPage='passkeys'
          />
        </MosaicProvider>,
      );
      act(() => observe?.(width));

      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Passkeys' })).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 3, name: 'Passkeys' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Back to Security' })).toBeInTheDocument();
    });

    it.each([
      ['select', 2, 'combobox'],
      ['sheet', 3, 'button'],
    ])('gives the navigation trigger back to the page title in the %s layout', (_layout, width, role) => {
      const { rerender } = render(
        <MosaicProvider>
          <SubPageSurface
            value='security'
            subPage='passkeys'
          />
        </MosaicProvider>,
      );
      act(() => observe?.(width));

      rerender(
        <MosaicProvider>
          <SubPageSurface value='security' />
        </MosaicProvider>,
      );

      expect(screen.getByRole(role, { name: 'Security' })).toBeInTheDocument();
    });

    it('picks the page from a listbox under the page title off a phone', async () => {
      const user = userEvent.setup();
      const onValueChange = vi.fn();
      renderSurface({ onValueChange });
      act(() => observe?.(2));

      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
      const headline = screen.getByRole('combobox', { name: 'Account' });
      expect(screen.getByRole('heading', { level: 3, name: 'Account' })).toContainElement(headline);
      await user.click(headline);
      const listbox = screen.getByRole('listbox');
      expect(headline).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('option', { name: 'Account' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('option', { name: 'Account' })).toHaveClass('cl-profile-nav-item');
      expect(listbox).toContainElement(screen.getByRole('option', { name: 'Security' }));
      expect(document.querySelector('.cl-drawer-popup')).not.toBeInTheDocument();

      await user.click(screen.getByRole('option', { name: 'Security' }));
      expect(onValueChange).toHaveBeenCalledWith('security');
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    });

    it('groups the listbox options under each group label', async () => {
      const user = userEvent.setup();
      render(
        <MosaicProvider>
          <GroupedSurface />
        </MosaicProvider>,
      );
      act(() => observe?.(2));

      await user.click(screen.getByRole('combobox', { name: 'Account' }));

      expect(screen.getByRole('group', { name: 'Acme Inc' })).toContainElement(
        screen.getByRole('option', { name: 'General' }),
      );
      expect(screen.getByRole('group', { name: 'Personal' })).toContainElement(
        screen.getByRole('option', { name: 'Account' }),
      );
    });

    it('opens the listbox from the keyboard, picks with the arrows, and keeps focus on the title', async () => {
      const user = userEvent.setup();
      function Controlled() {
        const [value, setValue] = React.useState('account');
        return (
          <Surface
            value={value}
            onValueChange={setValue}
          />
        );
      }
      render(
        <MosaicProvider>
          <Controlled />
        </MosaicProvider>,
      );
      act(() => observe?.(2));
      const headline = screen.getByRole('combobox', { name: 'Account' });

      headline.focus();
      await user.keyboard('{Enter}');
      await waitFor(() => expect(screen.getByRole('option', { name: 'Account' })).toHaveFocus());
      await user.keyboard('{ArrowDown}');
      expect(screen.getByRole('option', { name: 'Security' })).toHaveFocus();
      await user.keyboard('{Enter}');

      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
      expect(screen.getByRole('combobox', { name: 'Security' })).toHaveFocus();
      expect(screen.getByRole('group', { name: 'Security' })).toHaveTextContent('Security page');
    });

    it('returns focus to the page title when the listbox is escaped', async () => {
      const user = userEvent.setup();
      renderSurface();
      act(() => observe?.(2));
      const headline = screen.getByRole('combobox', { name: 'Account' });

      await user.click(headline);
      expect(screen.getByRole('listbox')).toBeInTheDocument();
      await user.keyboard('{Escape}');

      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
      expect(headline).toHaveFocus();
    });

    it('closes the listbox when the page title is pressed again', async () => {
      const user = userEvent.setup();
      renderSurface();
      act(() => observe?.(2));
      const headline = screen.getByRole('combobox', { name: 'Account' });
      await user.click(headline);
      expect(screen.getByRole('listbox')).toBeInTheDocument();

      await user.click(headline);
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
      expect(headline).toHaveAttribute('aria-expanded', 'false');
    });

    it('closes the sheet on Escape and returns focus to the page title', async () => {
      const user = userEvent.setup();
      renderSurface();
      act(() => observe?.(3));
      const headline = screen.getByRole('button', { name: 'Account' });
      headline.focus();
      await user.keyboard('{Enter}');
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(headline).toHaveFocus();
    });

    it('does not take focus on a later page change when a choice was not applied', async () => {
      const user = userEvent.setup();
      const { rerender } = render(
        <MosaicProvider>
          <Surface value='account' />
          <button type='button'>Elsewhere</button>
        </MosaicProvider>,
      );
      act(() => observe?.(3));
      await user.click(screen.getByRole('button', { name: 'Account' }));
      await user.click(screen.getByRole('tab', { name: 'Security' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

      const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
      elsewhere.focus();
      rerender(
        <MosaicProvider>
          <Surface value='security' />
          <button type='button'>Elsewhere</button>
        </MosaicProvider>,
      );

      expect(elsewhere).toHaveFocus();
    });

    it('hands focus back to the page title once the sheet closes on a choice', async () => {
      const user = userEvent.setup();
      function Controlled() {
        const [value, setValue] = React.useState('account');
        return (
          <Surface
            value={value}
            onValueChange={setValue}
          />
        );
      }
      render(
        <MosaicProvider>
          <Controlled />
        </MosaicProvider>,
      );
      act(() => observe?.(3));

      const headline = screen.getByRole('button', { name: 'Account' });
      await user.click(headline);
      await user.click(screen.getByRole('tab', { name: 'Security' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

      await waitFor(() => expect(screen.getByRole('button', { name: 'Security' })).toHaveFocus());
    });

    it.each([
      ['sheet', 3],
      ['select', 2],
    ])('falls back to the corner dismiss in a fullscreen dialog in the %s layout', (_, width) => {
      render(
        <MosaicProvider>
          <Dialog.Root defaultOpen>
            <Dialog.Popup variant='fullscreen'>
              <Surface />
            </Dialog.Popup>
          </Dialog.Root>
        </MosaicProvider>,
      );
      expect(screen.getByRole('button', { name: 'Back to app' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();

      act(() => observe?.(width));

      expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Back to app' })).not.toBeInTheDocument();
    });

    it.each([
      ['sheet', 3],
      ['select', 2],
    ])('shows the page as a group named by the page title in the %s layout', (_, width) => {
      renderSurface();
      act(() => observe?.(width));
      expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument();
      const page = screen.getByRole('group', { name: 'Account' });
      expect(page).toHaveTextContent('Email addresses');
      expect(page).not.toHaveAttribute('tabindex');
    });

    it('closes the sheet when the layout widens, and does not bring it back on narrowing', async () => {
      const user = userEvent.setup();
      renderSurface();
      act(() => observe?.(3));
      await user.click(screen.getByRole('button', { name: 'Account' }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      act(() => observe?.(1));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      act(() => observe?.(3));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('closes the navigation when it moves between the sheet and the select', async () => {
      const user = userEvent.setup();
      renderSurface();
      act(() => observe?.(2));
      await user.click(screen.getByRole('combobox', { name: 'Account' }));
      expect(screen.getByRole('listbox')).toBeInTheDocument();

      act(() => observe?.(3));
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('keeps a page title ref on the page title across layouts', () => {
      const titleRef = React.createRef<HTMLDivElement>();
      render(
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

    it('makes the page title the panel title inside a profile page', () => {
      let panelTitle: () => HTMLDivElement | null = () => null;
      function ReadPanelTitle() {
        panelTitle = usePanelTitle();
        return null;
      }
      render(
        <MosaicProvider>
          <Profile.Root value='account'>
            <Profile.Title>User profile</Profile.Title>
            <Profile.Nav>
              <Profile.NavItem value='account'>Account</Profile.NavItem>
            </Profile.Nav>
            <Profile.Content>
              <Profile.ContentPanel value='account'>
                <Panel.Root>
                  <Panel.Title>Account</Panel.Title>
                  <Panel.Sections>
                    <ReadPanelTitle />
                  </Panel.Sections>
                </Panel.Root>
              </Profile.ContentPanel>
            </Profile.Content>
          </Profile.Root>
        </MosaicProvider>,
      );

      expect(panelTitle()).toBe(screen.getByRole('heading', { level: 3, name: 'Account' }));
    });

    it('returns the tablist to the column when the width comes back', () => {
      renderSurface();
      act(() => observe?.(3));
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
      act(() => observe?.(1));
      expect(screen.getByRole('navigation', { name: 'User profile' })).toContainElement(screen.getByRole('tablist'));
    });
  });

  it('takes the flush presentation from its elevation prop', () => {
    const probe = stylex.create({ frameless: { borderWidth: '0px', backgroundColor: 'transparent' } });
    const flush = renderSurface({ elevation: 'flush' });
    expect(flush.container.querySelector('.cl-profile')).toHaveAttribute('data-elevation', 'flush');
    expect(Array.from(flush.container.querySelector('.cl-profile-layout')!.classList)).toEqual(
      expect.arrayContaining(atomsOf(probe.frameless)),
    );
    expect(flush.container.querySelector('.cl-profile-content')).toHaveAttribute('data-inline');
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    flush.unmount();

    const framed = renderSurface();
    expect(framed.container.querySelector('.cl-profile')).toHaveAttribute('data-elevation', 'card');
  });

  describe('inside a dialog', () => {
    function renderInDialog(props: Partial<ProfileRootProps> = {}) {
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

    it('brings its own surface even when asked to be flush', () => {
      renderInDialog({ elevation: 'flush' });

      expect(document.querySelector('.cl-profile')).toHaveAttribute('data-elevation', 'card');
      expect(document.querySelector('.cl-profile-content')).not.toHaveAttribute('data-inline');
    });

    it('names the dialog and carries its dismiss', () => {
      renderInDialog();

      const popup = screen.getByRole('dialog', { name: 'User profile' });
      expect(popup).toContainElement(document.querySelector('.cl-profile'));
      expect(popup).toContainElement(screen.getByRole('button', { name: 'Close' }));
      expect(popup).toContainElement(screen.getByRole('tab', { name: 'Security' }));
    });

    it('withholds the corner dismiss inside an alert dialog', () => {
      render(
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

      expect(screen.getByRole('alertdialog', { name: 'User profile' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Close', exact: true })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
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

      it('puts a back button first in the navigation in place of the corner dismiss', () => {
        renderFullscreen();

        const back = screen.getByRole('button', { name: 'Back to app' });
        expect(screen.getByRole('navigation', { name: 'User profile' })).toContainElement(back);
        expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
        expect(back.compareDocumentPosition(screen.getByRole('tablist'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      });

      it('dismisses the dialog from the back button', async () => {
        const onOpenChange = vi.fn();
        renderFullscreen(onOpenChange);

        await userEvent.setup().click(screen.getByRole('button', { name: 'Back to app' }));

        expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());
      });

      it('reads the back button label from the catalog', () => {
        renderFullscreen(vi.fn(), { overrides: { 'profile.backToApp': 'Retour à l’application' } });

        expect(screen.getByRole('button', { name: 'Retour à l’application' })).toBeInTheDocument();
      });
    });

    it('has no back button in a profile dialog, or standalone', () => {
      const standalone = renderSurface();
      expect(screen.queryByRole('button', { name: 'Back to app' })).not.toBeInTheDocument();
      standalone.unmount();

      renderInDialog();
      expect(screen.queryByRole('button', { name: 'Back to app' })).not.toBeInTheDocument();
    });

    it('follows showCloseButton on the dialog', () => {
      render(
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

      expect(screen.queryByRole('button', { name: 'Close', exact: true })).not.toBeInTheDocument();
    });

    it('carries no dismiss standalone', () => {
      renderSurface();

      expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    });

    it('holds a fixed height standalone, and hands it to the popup over the page', () => {
      const probe = stylex.create({ fixed: { blockSize: '45rem' }, handed: { blockSize: 'auto' } });
      const fixed = atomsOf(probe.fixed);
      const handed = atomsOf(probe.handed);

      const frame = () => Array.from(document.querySelector('.cl-profile-layout')!.classList);

      const standalone = renderSurface();
      expect(frame()).toEqual(expect.arrayContaining(fixed));
      standalone.unmount();

      renderInDialog();
      expect(frame()).toEqual(expect.arrayContaining(handed));
    });

    it('is flush and unframed at that elevation, and scrolls with the page', () => {
      const probe = stylex.create({
        frameless: { borderWidth: '0px', overflow: 'visible', backgroundColor: 'transparent', blockSize: 'auto' },
        scroller: { overflowY: 'auto' },
      });
      renderSurface({ elevation: 'flush' });

      const frame = document.querySelector('.cl-profile-layout')!;
      expect(Array.from(frame.classList)).toEqual(expect.arrayContaining(atomsOf(probe.frameless)));
      const viewport = document.querySelector('.cl-profile-content-viewport')!;
      expect(Array.from(viewport.classList)).not.toEqual(expect.arrayContaining(atomsOf(probe.scroller)));
      expect(document.querySelector('.cl-profile-content')).toHaveAttribute('data-inline');

      const branding = screen.getByText(/Secured by/);
      expect(document.querySelector('.cl-profile-content-body')).toContainElement(branding);
      expect(screen.getByRole('navigation')).not.toContainElement(branding);
    });
  });
});
