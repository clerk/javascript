import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { MosaicProvider } from '../../../../mosaic-provider';
import { OrganizationProfileView } from '../../organization-profile.view';
import { OrganizationProfileAccessPanel } from '../organization-profile-access-panel';
import type {
  EnterpriseConnectionSetup,
  OrganizationAccessCallbacks,
  OrganizationAccessData,
  OrganizationAccessDomain,
  OrganizationAccessPolicy,
  OrganizationAccessReadyModel,
  OrganizationEnterpriseConnection,
} from '../organization-profile-access-panel.types';

const defaultPolicy: OrganizationAccessPolicy = {
  id: 'pol_default',
  isDefault: true,
  status: 'active',
  domainIds: [],
  authentication: 'default',
  ssoConnectionIds: [],
  mfa: 'optional',
  reverificationHours: 24,
  enrollmentMode: 'manual_invitation',
  directoryConnectionId: null,
};

const acme: OrganizationAccessDomain = {
  id: 'dom_acme',
  name: 'acme.com',
  associationVerified: true,
  ownership: {
    status: 'verified',
    recordType: 'TXT',
    recordHost: '_clerk-verification.acme.com',
    recordValue: 'clerk-verification=abc',
  },
};

const okta: OrganizationEnterpriseConnection = {
  id: 'conn_okta',
  name: 'Okta Workforce',
  provider: 'saml_okta',
  active: true,
  logoPublicUrl: null,
};

const entra: OrganizationEnterpriseConnection = {
  id: 'conn_entra',
  name: 'Microsoft Entra',
  provider: 'saml_microsoft',
  active: true,
  logoPublicUrl: null,
};

const oktaSetup: EnterpriseConnectionSetup = {
  protocol: 'saml',
  connectionId: okta.id,
  ssoUrl: 'https://clerk.acme.com/saml/acs',
  audienceUri: 'https://clerk.acme.com/saml/metadata',
  testUrl: 'https://clerk.acme.com/saml/test',
  metadataUrl: '',
  idpSsoUrl: '',
  idpEntityId: '',
  idpCertificate: '',
};

function callbacks(overrides: Partial<OrganizationAccessCallbacks> = {}): OrganizationAccessCallbacks {
  return {
    onSavePolicy: vi.fn().mockResolvedValue(undefined),
    onAddDomain: vi.fn().mockResolvedValue(acme),
    onVerifyDomainOwnership: vi.fn().mockResolvedValue(undefined),
    onStartConnection: vi.fn().mockResolvedValue(oktaSetup),
    onConfigureConnection: vi.fn().mockResolvedValue(undefined),
    onTestConnection: vi.fn().mockResolvedValue([
      {
        id: 'run_1',
        status: 'success',
        summary: 'User signed in',
        createdAt: new Date(Date.UTC(2026, 8, 1)),
        error: null,
        attributes: [{ source: 'mail', target: 'Email address', value: 'jane@acme.com' }],
      },
    ]),
    onFinishConnection: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function Access({
  effects,
  initial,
}: {
  effects: OrganizationAccessCallbacks;
  initial: Partial<OrganizationAccessData>;
}) {
  const [domains, setDomains] = useState(initial.domains ?? []);
  const [ssoConnections, setSsoConnections] = useState(initial.ssoConnections ?? []);
  const access: OrganizationAccessReadyModel = {
    status: 'ready',
    policies: [defaultPolicy],
    directoryConnections: [],
    ssoProviders: [{ provider: 'saml_okta', name: 'Okta Workforce', protocol: 'saml', logoPublicUrl: null }],
    directoryProviders: [],
    ...initial,
    domains,
    ssoConnections,
    ...effects,
    onAddDomain: async name => {
      const added = await effects.onAddDomain(name);
      setDomains(current => [...current, added]);
      return added;
    },
    onFinishConnection: async (kind, connectionId) => {
      await effects.onFinishConnection(kind, connectionId);
      setSsoConnections(current => [...current, okta]);
    },
  };
  return (
    <OrganizationProfileView
      activePage='access'
      onPageChange={() => {}}
      pages={{ access: <OrganizationProfileAccessPanel model={access} /> }}
    />
  );
}

function renderAccess(effects: OrganizationAccessCallbacks, initial: Partial<OrganizationAccessData> = {}) {
  return render(
    <MosaicProvider>
      <Access
        effects={effects}
        initial={initial}
      />
    </MosaicProvider>,
  );
}

async function addDomain(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: 'Add a domain' }));
  const dialog = await screen.findByRole('dialog', { name: 'Add target' });
  await user.type(within(dialog).getByRole('textbox', { name: 'Domain' }), name);
  await user.click(within(dialog).getByRole('button', { name: 'Add' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}

describe('policies', () => {
  it('targets everyone with the default policy until another policy targets a domain', () => {
    const { unmount } = renderAccess(callbacks());
    expect(screen.getByRole('cell', { name: /^Everyone$/ })).toBeInTheDocument();
    unmount();

    renderAccess(callbacks(), {
      domains: [acme],
      policies: [{ ...defaultPolicy, id: 'pol_acme', isDefault: false, domainIds: [acme.id] }, defaultPolicy],
    });
    expect(screen.getByRole('cell', { name: /acme\.com/ })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: /Everyone else/ })).toBeInTheDocument();
  });
});

describe('adding a policy', () => {
  it('activates a policy for a domain once it has one, and returns to the list', async () => {
    const effects = callbacks();
    renderAccess(effects);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    expect(await screen.findByRole('heading', { name: 'Add policy' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back to Access' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Activate policy' })).toHaveAttribute('aria-disabled', 'true');

    await addDomain(user, 'Acme.com');
    expect(effects.onAddDomain).toHaveBeenCalledExactlyOnceWith('acme.com');
    expect(screen.getByText('acme.com')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Activate policy' }));

    expect(effects.onSavePolicy).toHaveBeenCalledExactlyOnceWith(null, {
      status: 'active',
      domainIds: [acme.id],
      authentication: 'default',
      ssoConnectionIds: [],
      mfa: 'optional',
      reverificationHours: 24,
      enrollmentMode: 'manual_invitation',
      directoryConnectionId: null,
    });
    expect(await screen.findByRole('heading', { name: 'Access' })).toBeInTheDocument();
  });

  it('saves a draft before the policy can be activated', async () => {
    const effects = callbacks();
    renderAccess(effects);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    await user.click(await screen.findByRole('button', { name: 'Save as draft' }));

    expect(effects.onSavePolicy).toHaveBeenCalledExactlyOnceWith(
      null,
      expect.objectContaining({ status: 'draft', domainIds: [] }),
    );
  });
});

describe('setting up SSO from a policy', () => {
  it('walks the SAML setup and selects the new connection for the policy', async () => {
    const effects = callbacks();
    renderAccess(effects, { ssoConnections: [entra] });
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    await addDomain(user, 'acme.com');
    await user.click(screen.getByRole('radio', { name: /Single sign-on \(SSO\)/ }));
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
    const addConnection = screen.getByRole('button', { name: 'Add connection' });
    expect(addConnection).toHaveTextContent('Add');
    await user.click(addConnection);

    const dialog = await screen.findByRole('dialog', { name: 'New SSO connection' });
    const continueButton = () => within(dialog).getByRole('button', { name: 'Continue' });
    await user.click(within(dialog).getByRole('radio', { name: 'Okta Workforce' }));
    await user.click(continueButton());
    expect(effects.onStartConnection).toHaveBeenCalledExactlyOnceWith('sso', 'saml_okta');

    expect(await within(dialog).findByRole('heading', { name: 'Create the SAML app' })).toBeInTheDocument();
    await user.click(continueButton());
    expect(await within(dialog).findByRole('heading', { name: 'Add attribute statements' })).toBeInTheDocument();
    await user.click(continueButton());
    await user.click(continueButton());

    const metadataUrl = await within(dialog).findByRole('textbox', { name: 'Metadata URL' });
    expect(continueButton()).toHaveAttribute('aria-disabled', 'true');
    await user.type(metadataUrl, 'https://acme.okta.com/app/metadata');
    await user.click(continueButton());
    expect(effects.onConfigureConnection).toHaveBeenCalledExactlyOnceWith(okta.id, {
      protocol: 'saml',
      metadataUrl: 'https://acme.okta.com/app/metadata',
    });

    expect(await within(dialog).findByText('User signed in')).toBeInTheDocument();
    await user.click(continueButton());
    expect(effects.onFinishConnection).toHaveBeenCalledExactlyOnceWith('sso', okta.id);

    expect(await within(dialog).findByRole('heading', { name: 'SSO connection saved' })).toBeInTheDocument();
    await user.click(continueButton());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(screen.getByRole('combobox', { name: /^Connection 1/ })).toHaveTextContent('Okta Workforce');
    await user.click(screen.getByRole('button', { name: 'Activate policy' }));
    expect(effects.onSavePolicy).toHaveBeenCalledExactlyOnceWith(
      null,
      expect.objectContaining({ domainIds: [acme.id], authentication: 'sso', ssoConnectionIds: [okta.id] }),
    );
  });

  it('fills the configuration step with the settings the connection already has', async () => {
    const metadataUrl = 'https://acme.okta.com/app/metadata';
    const effects = callbacks({ onStartConnection: vi.fn().mockResolvedValue({ ...oktaSetup, metadataUrl }) });
    renderAccess(effects);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Add policy' }));
    await addDomain(user, 'acme.com');
    await user.click(screen.getByRole('radio', { name: /Single sign-on \(SSO\)/ }));
    await user.click(screen.getByRole('button', { name: 'Add connection' }));

    const dialog = await screen.findByRole('dialog', { name: 'New SSO connection' });
    const continueButton = () => within(dialog).getByRole('button', { name: 'Continue' });
    await user.click(within(dialog).getByRole('radio', { name: 'Okta Workforce' }));
    await user.click(continueButton());
    await within(dialog).findByRole('heading', { name: 'Create the SAML app' });
    await user.click(continueButton());
    await within(dialog).findByRole('heading', { name: 'Add attribute statements' });
    await user.click(continueButton());
    await user.click(continueButton());

    expect(await within(dialog).findByRole('textbox', { name: 'Metadata URL' })).toHaveValue(metadataUrl);
    await user.click(continueButton());
    expect(effects.onConfigureConnection).toHaveBeenCalledExactlyOnceWith(okta.id, { protocol: 'saml', metadataUrl });
  });
});
