import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { click, query, render } from '../../../__tests__/testing';
import { Dialog } from '../../../components/dialog';
import { MosaicProvider } from '../../../mosaic-provider';
import type { UserProfileViewProps } from '../user-profile.view';
import { UserProfileView } from '../user-profile.view';
import { UserProfileBillingPanelView } from '../user-profile-billing-panel.view';
import { UserProfileProfilePanelView } from '../user-profile-profile-panel.view';
import { UserProfileSecurityPanelView } from '../user-profile-security-panel.view';

const pages: UserProfileViewProps['pages'] = {
  account: <UserProfileProfilePanelView />,
  security: <UserProfileSecurityPanelView />,
  billing: (
    <UserProfileBillingPanelView
      subscription={{
        planName: 'Basic Plan',
        priceLabel: '$12 / Month',
        totalDueLabel: '$12.00',
        renewsAtLabel: 'Renews Aug 26',
      }}
      paymentMethods={[]}
      historyItems={[]}
    />
  ),
  apiKeys: <p>API keys content</p>,
};

async function renderView(overrides: Partial<UserProfileViewProps> = {}) {
  const props: UserProfileViewProps = {
    activePage: 'account',
    pages,
    onPageChange: vi.fn(),
    ...overrides,
  };

  return {
    ...(await render(
      <MosaicProvider>
        <UserProfileView {...props} />
      </MosaicProvider>,
    )),
    props,
  };
}

describe('UserProfileView', () => {
  it('renders the active page and every available destination, in order', async () => {
    await renderView();

    expect(query.navigation('User profile')).toBeInTheDocument();
    expect(query.tab.all().map(tab => tab.textContent)).toEqual(['Account', 'Security', 'Billing', 'API Keys']);
    expect(query.tab('Account')).toHaveAttribute('aria-selected', 'true');
    expect(query.tabpanel()).toHaveAccessibleName('Account');
    expect(screen.getByRole('heading', { level: 3, name: 'Account' })).toBeInTheDocument();
    expect(query.text(/Secured by/)).toBeInTheDocument();
  });

  it('forwards page changes', async () => {
    const onPageChange = vi.fn();
    await renderView({ onPageChange });

    await click(query.tab('Security'));

    expect(onPageChange).toHaveBeenCalledWith('security');
  });

  it('only lists the pages it was given content for', async () => {
    await renderView({ pages: { account: pages.account, apiKeys: pages.apiKeys } });

    expect(query.tab.all().map(tab => tab.textContent)).toEqual(['Account', 'API Keys']);
  });

  it('falls back to the first page when the requested one is unavailable', async () => {
    await renderView({ activePage: 'billing', pages: { account: pages.account } });

    expect(query.tab('Account')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { level: 3, name: 'Account' })).toBeInTheDocument();
  });

  it('adds custom pages after the built-ins and renders their content', async () => {
    const onPageChange = vi.fn();
    await renderView({
      onPageChange,
      customPages: [
        { label: 'Terms', path: 'terms', icon: <svg data-testid='terms-icon' />, content: <p>Terms of service</p> },
      ],
    });

    const terms = query.tab('Terms');
    expect(query.tab.all().at(-1)).toBe(terms);
    expect(terms).toContainElement(screen.getByTestId('terms-icon'));
    expect(query.text.maybe('Terms of service')).toBeNull();

    await click(terms);
    expect(onPageChange).toHaveBeenCalledWith('terms');
  });

  it('shows a custom page when it is the active one', async () => {
    await renderView({
      activePage: 'terms',
      customPages: [{ label: 'Terms', path: 'terms', content: <p>Terms of service</p> }],
    });

    expect(query.tab('Terms')).toHaveAttribute('aria-selected', 'true');
    expect(query.text('Terms of service')).toBeVisible();
  });

  it('reorders the navigation by id, leaving the unnamed behind the named', async () => {
    await renderView({
      customPages: [{ label: 'Terms', path: 'terms', content: <p>Terms of service</p> }],
      pageOrder: ['terms', 'security'],
    });

    expect(query.tab.all().map(tab => tab.textContent)).toEqual([
      'Terms',
      'Security',
      'Account',
      'Billing',
      'API Keys',
    ]);
  });

  it('can omit Clerk branding, and be renamed', async () => {
    await renderView({ renderBranding: false, label: 'Mon compte' });

    expect(query.text.maybe(/Secured by/)).toBeNull();
    expect(query.navigation('Mon compte')).toBeInTheDocument();
  });

  // The shape the account profile takes as a modal: the profile inside the popup, self-contained.
  it('names a profile dialog and carries its dismiss from inside the popup', async () => {
    await render(
      <MosaicProvider>
        <Dialog.Root defaultOpen>
          <Dialog.Popup variant='profile'>
            <UserProfileView
              activePage='account'
              pages={pages}
              onPageChange={vi.fn()}
            />
          </Dialog.Popup>
        </Dialog.Root>
      </MosaicProvider>,
    );

    const popup = query.dialog('User profile');
    expect(popup).toContainElement(query.button('Close'));
    expect(popup).toContainElement(query.tab('Security'));
  });

  it('replaces the close button with a back button in a fullscreen dialog', async () => {
    const onOpenChange = vi.fn();
    await render(
      <MosaicProvider>
        <Dialog.Root
          defaultOpen
          onOpenChange={onOpenChange}
        >
          <Dialog.Popup variant='fullscreen'>
            <UserProfileView
              activePage='account'
              pages={pages}
              onPageChange={vi.fn()}
            />
          </Dialog.Popup>
        </Dialog.Root>
      </MosaicProvider>,
    );

    const popup = query.dialog('User profile');
    expect(query.button.maybe('Close')).toBeNull();
    const back = query.button('Back to app');
    expect(popup).toContainElement(back);

    await click(back);

    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());
  });

  it('warns when there are no pages to show', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await renderView({ pages: {} });

    expect(warn).toHaveBeenCalledWith('[Clerk] UserProfile has no pages to show.');
  });
  describe('with an organization', () => {
    const organization: NonNullable<UserProfileViewProps['organization']> = {
      pages: { general: <p>General content</p>, apiKeys: <p>Organization API keys content</p> },
    };

    function tabs() {
      return query.tab.all().map(tab => tab.textContent);
    }

    it('groups the organization pages under Organization, after the account pages', async () => {
      await renderView({ organization });

      expect(tabs()).toEqual(['Account', 'Security', 'Billing', 'API Keys', 'General', 'API Keys']);
      expect(query.tab('Security')).toHaveAccessibleDescription('Account');
      expect(query.tab('General')).toHaveAccessibleDescription('Organization');
    });

    it('gives the organization pages their own ids', async () => {
      const onPageChange = vi.fn();
      await renderView({ organization, onPageChange });

      await click(query.tab('General'));

      expect(onPageChange).toHaveBeenCalledWith('organization/general');
    });

    it('opens the organization page a shared id names, not the account one', async () => {
      await renderView({ organization, activePage: 'organization/apiKeys' });

      expect(screen.getByRole('tab', { name: 'API Keys', description: 'Organization' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      expect(query.text('Organization API keys content')).toBeVisible();
      expect(query.text.maybe('API keys content')).toBeNull();
    });

    it('adds and orders custom pages within the organization group', async () => {
      const onPageChange = vi.fn();
      await renderView({
        onPageChange,
        organization: {
          ...organization,
          customPages: [{ label: 'Audit log', path: 'audit', content: <p>Audit content</p> }],
          pageOrder: ['audit'],
        },
      });

      expect(tabs()).toEqual(['Account', 'Security', 'Billing', 'API Keys', 'Audit log', 'General', 'API Keys']);
      await click(query.tab('Audit log'));
      expect(onPageChange).toHaveBeenCalledWith('organization/audit');
    });

    it('falls back to the first page once the organization is gone', async () => {
      await renderView({ activePage: 'organization/general' });

      expect(query.tab('Account')).toHaveAttribute('aria-selected', 'true');
      expect(document.querySelector('.cl-profile-nav-group')).not.toBeInTheDocument();
    });
  });
});
