import { describe, expect, it, vi } from 'vitest';

import { click, query, render } from '../../../__tests__/testing';
import { Card } from '../../../components/card';
import { MosaicProvider } from '../../../mosaic-provider';
import { oauthConsentMessages } from '../oauth-consent.messages';
import type {
  OAuthConsentOrganizationAccess,
  OAuthConsentOrganizationSelection,
  OAuthConsentViewProps,
} from '../oauth-consent.types';
import { OAuthConsentView } from '../oauth-consent.view';

function propsFor(overrides: Partial<OAuthConsentViewProps> = {}): OAuthConsentViewProps {
  return {
    messages: oauthConsentMessages,
    oauthApplicationName: 'Linear',
    clientIdentity: null,
    identifier: 'alice@example.com',
    applicationName: 'Acme',
    scopes: [
      { scope: 'email', label: 'View your email address', description: 'alice@example.com', required: true },
      { scope: 'projects', label: 'Read your projects', description: 'Read the projects in your account.' },
    ],
    scopeSelection: { checked: ['email', 'projects'], onCheckedChange: vi.fn() },
    scope: 'email projects',
    hasOfflineAccess: false,
    organizations: [],
    organizationSelection: { multiple: true, organizationIds: [], onOrganizationIdsChange: vi.fn(), limit: 5 },
    redirectUrl: 'https://app.linear.example.com/oauth/callback',
    redirectDomain: 'example.com',
    isRedirectUrlOpen: false,
    onAllow: vi.fn(),
    onDeny: vi.fn(),
    onRedirectUrlOpenChange: vi.fn(),
    actionUrl: '#',
    formId: 'oauth-consent-form',
    forwardedParams: [],
    ...overrides,
  };
}

async function renderView(overrides: Partial<OAuthConsentViewProps> = {}) {
  await render(
    <MosaicProvider>
      <Card.Root renderBranding={false}>
        <OAuthConsentView {...propsFor(overrides)} />
      </Card.Root>
    </MosaicProvider>,
  );
}

describe('OAuthConsentView', () => {
  describe('scope selection', () => {
    it('labels each checkbox with its scope and shows the description', async () => {
      await renderView({ scopeSelection: { checked: ['projects'], onCheckedChange: vi.fn() } });

      expect(query.checkbox(/Read your projects/)).toBeChecked();
      expect(query.text('Read the projects in your account.')).toBeVisible();
    });

    it('keeps a required scope checked and locked', async () => {
      await renderView({ scopeSelection: { checked: [], onCheckedChange: vi.fn() } });

      const email = query.checkbox(/View your email address/);
      expect(email).toBeChecked();
      expect(email).toBeDisabled();
      expect(query.text('Required')).toBeVisible();
    });

    it('reports the scope the user unchecks', async () => {
      const onCheckedChange = vi.fn();
      await renderView({ scopeSelection: { checked: ['projects'], onCheckedChange } });

      await click(query.checkbox(/Read your projects/));

      expect(onCheckedChange).toHaveBeenCalledWith('projects', false);
    });

    it('locks every checkbox while the form submits', async () => {
      await renderView({ pendingAction: 'allow', scopeSelection: { checked: ['projects'], onCheckedChange: vi.fn() } });

      expect(query.checkbox(/Read your projects/)).toBeDisabled();
    });
  });

  describe('organization selection', () => {
    const organizations = [
      { value: 'org_1', label: 'My workspace' },
      { value: 'org_2', label: 'Globex' },
      { value: 'org_3', label: 'Initech' },
    ];

    function postedOrganizationIds() {
      return [...document.querySelectorAll<HTMLInputElement>('input[name="organization_id"]')].map(
        input => input.value,
      );
    }

    function multiple(
      overrides: { organizationIds?: string[]; onOrganizationIdsChange?: (ids: string[]) => void; limit?: number } = {},
    ): OAuthConsentOrganizationSelection {
      return { multiple: true, organizationIds: [], onOrganizationIdsChange: vi.fn(), ...overrides };
    }

    function access(
      overrides: {
        access?: OAuthConsentOrganizationAccess;
        onAccessChange?: (access: OAuthConsentOrganizationAccess) => void;
        organizationIds?: string[];
        onOrganizationIdsChange?: (ids: string[]) => void;
      } = {},
    ): OAuthConsentOrganizationSelection {
      return {
        multiple: true,
        access: 'all',
        onAccessChange: vi.fn(),
        organizationIds: [],
        onOrganizationIdsChange: vi.fn(),
        ...overrides,
      };
    }

    describe('single', () => {
      it('reports the picked organization and posts only it', async () => {
        const onChange = vi.fn();
        await renderView({
          organizations,
          organizationSelection: { organizationId: 'org_1', onOrganizationIdChange: onChange },
        });

        expect(postedOrganizationIds()).toEqual(['org_1']);
        await click(query.combobox(/^Grant access for:/));
        await click(query.option('Globex'));

        expect(onChange).toHaveBeenCalledWith('org_2');
      });
    });

    describe('multiple', () => {
      it('reports every organization the user picks', async () => {
        const onChange = vi.fn();
        await renderView({
          organizations,
          organizationSelection: multiple({ organizationIds: ['org_1'], onOrganizationIdsChange: onChange }),
        });

        await click(query.combobox(/^Grant access for:/));
        await click(query.option('Globex'));

        expect(onChange).toHaveBeenCalledWith(['org_1', 'org_2']);
      });

      it('posts the selected organizations as one space-separated organization_id', async () => {
        await renderView({ organizations, organizationSelection: multiple({ organizationIds: ['org_1', 'org_3'] }) });

        expect(postedOrganizationIds()).toEqual(['org_1 org_3']);
      });

      it('lets the user deselect the last picked organization', async () => {
        const onChange = vi.fn();
        await renderView({
          organizations,
          organizationSelection: multiple({ organizationIds: ['org_2'], onOrganizationIdsChange: onChange }),
        });

        await click(query.combobox(/^Grant access for:/));
        await click(query.option('Globex'));

        expect(onChange).toHaveBeenCalledWith([]);
      });

      it('blocks Allow and posts no organization_id while none is selected', async () => {
        await renderView({ organizations, organizationSelection: multiple({ organizationIds: [] }) });

        expect(postedOrganizationIds()).toEqual([]);
        expect(query.button('Allow')).toBeDisabled();
      });

      it('names a single selected organization in the picker', async () => {
        await renderView({ organizations, organizationSelection: multiple({ organizationIds: ['org_2'] }) });

        expect(query.combobox(/^Grant access for:/)).toHaveTextContent('Globex');
      });

      it('counts several selected organizations in the picker', async () => {
        await renderView({ organizations, organizationSelection: multiple({ organizationIds: ['org_1', 'org_2'] }) });

        expect(query.combobox(/^Grant access for:/)).toHaveTextContent('2 organizations');
      });

      it('disables the unpicked organizations once the limit is picked', async () => {
        await renderView({
          organizations,
          organizationSelection: multiple({ organizationIds: ['org_1', 'org_2'], limit: 2 }),
        });

        await click(query.combobox(/^Grant access for:/));

        expect(query.option('Initech')).toHaveAttribute('aria-disabled', 'true');
        expect(query.option('Globex')).not.toHaveAttribute('aria-disabled');
        expect(query.text('You can select up to 2 organizations.')).toBeVisible();
      });

      it('blocks Allow and shows an error when more than the limit are selected', async () => {
        await renderView({
          organizations,
          organizationSelection: multiple({ organizationIds: ['org_1', 'org_2', 'org_3'], limit: 2 }),
        });

        expect(query.combobox(/^Grant access for:/)).toHaveAttribute('aria-invalid', 'true');
        expect(query.text('Select 2 or fewer organizations to continue.')).toBeVisible();
        expect(query.button('Allow')).toBeDisabled();
      });
    });

    describe('access', () => {
      it('grants every organization without a picker when all organizations is chosen', async () => {
        await renderView({ organizations, organizationSelection: access({ access: 'all' }) });

        expect(query.radio('All organizations')).toBeChecked();
        expect(query.combobox.maybe()).toBeNull();
        expect(postedOrganizationIds()).toEqual(['org_1 org_2 org_3']);
      });

      it('reports a switch to only selected organizations', async () => {
        const onAccessChange = vi.fn();
        await renderView({ organizations, organizationSelection: access({ onAccessChange }) });

        await click(query.radio('Only selected organizations'));

        expect(onAccessChange).toHaveBeenCalledWith('selected');
      });

      it('clears the picked organizations when switching back to all organizations', async () => {
        const onAccessChange = vi.fn();
        const onChange = vi.fn();
        await renderView({
          organizations,
          organizationSelection: access({
            access: 'selected',
            organizationIds: ['org_2'],
            onAccessChange,
            onOrganizationIdsChange: onChange,
          }),
        });

        await click(query.radio('All organizations'));

        expect(onAccessChange).toHaveBeenCalledWith('all');
        expect(onChange).toHaveBeenCalledWith([]);
      });

      it('shows a placeholder and blocks Allow while no organization is picked', async () => {
        await renderView({ organizations, organizationSelection: access({ access: 'selected' }) });

        expect(query.combobox()).toHaveTextContent('Select organizations');
        expect(postedOrganizationIds()).toEqual([]);
        expect(query.button('Allow')).toBeDisabled();
      });

      it('posts only the selected organizations', async () => {
        await renderView({
          organizations,
          organizationSelection: access({ access: 'selected', organizationIds: ['org_2'] }),
        });

        expect(postedOrganizationIds()).toEqual(['org_2']);
      });
    });
  });
});
