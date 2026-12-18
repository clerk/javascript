import { ClerkAPIResponseError } from '@clerk/shared/error';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bindCreateFixtures } from '@/test/create-fixtures';
import { act, render, waitFor } from '@/test/utils';

import { OptionsProvider } from '../../../contexts';
import { OAuthConsent } from '../OAuthConsent';

const { createFixtures } = bindCreateFixtures('OAuthConsent');

const fakeConsentInfo = {
  oauthApplicationName: 'Clerk CLI',
  oauthApplicationLogoUrl: 'https://example.com/logo.png',
  oauthApplicationUrl: 'https://example.com',
  clientId: 'client_test',
  state: 'abc',
  redirectDomain: 'example.com',
  scopes: [
    { scope: 'openid', description: 'View your identity', requiresConsent: true },
    { scope: 'email', description: 'Access your email address', requiresConsent: true },
  ],
};

const fakeConsentInfoWithOrgScope = {
  ...fakeConsentInfo,
  scopes: [
    ...fakeConsentInfo.scopes,
    { scope: 'user:org:read', description: 'Access your organizations', requiresConsent: true },
  ],
};

const fakeConsentInfoWithPrivateMetadataScope = {
  ...fakeConsentInfo,
  scopes: [
    ...fakeConsentInfo.scopes,
    { scope: 'private_metadata', description: 'Your private metadata', requiresConsent: true },
  ],
};

/**
 * `oauthApplication` is a getter on the Clerk prototype and cannot be assigned
 * directly. Use Object.defineProperty to replace it with a configurable mock.
 */
function mockOAuthApplication(
  clerkInstance: any,
  impl: { getConsentInfo: ReturnType<typeof vi.fn>; buildConsentActionUrl?: ReturnType<typeof vi.fn> },
) {
  const merged = {
    buildConsentActionUrl: vi.fn().mockReturnValue('https://clerk.example/__clerk_api/v1/me/oauth/consent/client_test'),
    ...impl,
  };
  Object.defineProperty(clerkInstance, 'oauthApplication', {
    configurable: true,
    get: () => merged,
  });
}

describe('OAuthConsent', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: {
        ...originalLocation,
        origin: 'https://app.example',
        search: '?client_id=client_test&redirect_uri=https%3A%2F%2Fapp.example%2Fcallback',
        href: 'https://app.example/?client_id=client_test&redirect_uri=https%3A%2F%2Fapp.example%2Fcallback',
      },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: originalLocation,
    });
    // Do not call vi.restoreAllMocks() here — it would restore the matchMedia mock
    // set in the global vitest setup file, which would cause subsequent tests to fail
    // with "Cannot read properties of undefined (reading 'matches')".
    vi.clearAllMocks();
  });

  it('renders consent card when hook data loads (public path)', async () => {
    const { wrapper, fixtures, props } = await createFixtures(f => {
      f.withUser({ email_addresses: ['jane@example.com'] });
    });

    // Provide a minimal context so ComponentContextProvider doesn't crash on
    // undefined props. The public path derives data from the hook, not context.
    props.setProps({ componentName: 'OAuthConsent' } as any);

    const getConsentInfo = vi.fn().mockResolvedValue(fakeConsentInfo);
    mockOAuthApplication(fixtures.clerk, { getConsentInfo });

    const { getByText } = render(<OAuthConsent />, { wrapper });

    await waitFor(() => {
      expect(getByText('Clerk CLI')).toBeVisible();
      expect(getByText('This will allow Clerk CLI access to:')).toBeVisible();
      expect(getByText('View your identity')).toBeVisible();
      expect(getByText('Access your email address')).toBeVisible();
    });

    expect(getConsentInfo).toHaveBeenCalledWith({
      oauthClientId: 'client_test',
      redirectUri: 'https://app.example/callback',
    });
  });

  it('toggles only the selected scope when its description is clicked', async () => {
    const { wrapper, fixtures, props } = await createFixtures(f => {
      f.withUser({ email_addresses: ['jane@example.com'] });
    });

    props.setProps({ componentName: 'OAuthConsent' } as any);
    mockOAuthApplication(fixtures.clerk, {
      getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfo),
    });

    const { findByRole, getByText, userEvent, baseElement } = render(<OAuthConsent />, { wrapper });

    const identity = await findByRole('checkbox', { name: 'View your identity' });
    const email = await findByRole('checkbox', { name: 'Access your email address' });
    expect(identity).toBeChecked();
    expect(email).toBeChecked();
    expect(email).toHaveClass('cl-listGroupItemCheckbox');

    await userEvent.click(getByText('Access your email address'));

    expect(email).not.toBeChecked();
    expect(identity).toBeChecked();
    expect(new FormData(baseElement.querySelector('form')!).getAll('scope')).toEqual(['openid']);
  });

  it('identifies private metadata as potentially sensitive data set by the Clerk application', async () => {
    const { wrapper, fixtures, props } = await createFixtures(f => {
      f.withUser({ email_addresses: ['jane@example.com'] });
    });

    props.setProps({ componentName: 'OAuthConsent' } as any);
    mockOAuthApplication(fixtures.clerk, {
      getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfoWithPrivateMetadataScope),
    });

    const { getByText, queryByText } = render(<OAuthConsent />, { wrapper });

    await waitFor(() => {
      expect(getByText('Your private metadata set by TestApp, which may include sensitive information')).toBeVisible();
    });
    expect(queryByText('Your private metadata')).toBeNull();
  });

  it('keeps offline_access checked and disabled when it is the only requested scope', async () => {
    const { wrapper, fixtures, props } = await createFixtures(f => {
      f.withUser({ email_addresses: ['jane@example.com'] });
    });

    props.setProps({ componentName: 'OAuthConsent' } as any);
    mockOAuthApplication(fixtures.clerk, {
      getConsentInfo: vi.fn().mockResolvedValue({
        ...fakeConsentInfo,
        scopes: [{ scope: 'offline_access', description: 'Offline access', requiresConsent: true }],
      }),
    });

    const { getByText, findByRole, baseElement, userEvent } = render(<OAuthConsent />, { wrapper });

    await waitFor(() => {
      expect(getByText(/You'll stay signed in until you sign out or revoke access\./)).toBeVisible();
    });
    const checkbox = await findByRole('checkbox', { name: 'Offline access' });
    expect(checkbox).toBeChecked();
    expect(checkbox).toBeDisabled();
    await userEvent.click(getByText('Offline access'));
    expect(checkbox).toBeChecked();
    const form = baseElement.querySelector('form')!;
    expect(new FormData(form).getAll('scope')).toEqual(['offline_access']);
  });

  it('supports localizing the private metadata scope description', async () => {
    const {
      wrapper: Wrapper,
      fixtures,
      props,
    } = await createFixtures(f => {
      f.withUser({ email_addresses: ['jane@example.com'] });
    });

    props.setProps({ componentName: 'OAuthConsent' } as any);
    mockOAuthApplication(fixtures.clerk, {
      getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfoWithPrivateMetadataScope),
    });

    const wrapper = ({ children }) => (
      <Wrapper>
        <OptionsProvider
          value={{
            localization: {
              oauthConsent: {
                scopeList: {
                  privateMetadata: 'Localized private metadata from {{applicationName}}',
                },
              },
            },
          }}
        >
          {children}
        </OptionsProvider>
      </Wrapper>
    );

    const { getByText } = render(<OAuthConsent />, { wrapper });

    await waitFor(() => {
      expect(getByText('Localized private metadata from TestApp')).toBeVisible();
    });
  });

  it('renders a single form with allow/deny submit buttons in the public flow', async () => {
    const { wrapper, fixtures, props } = await createFixtures(f => {
      f.withUser({ email_addresses: ['jane@example.com'] });
    });

    props.setProps({ componentName: 'OAuthConsent' } as any);
    mockOAuthApplication(fixtures.clerk, { getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfo) });

    const { baseElement } = render(<OAuthConsent />, { wrapper });

    await waitFor(() => {
      const form = baseElement.querySelector('form[action*="/v1/me/oauth/consent/"]');
      expect(form).not.toBeNull();

      const allowButton = form!.querySelector('button[value="true"]');
      const denyButton = form!.querySelector('button[value="false"]');
      expect(allowButton).not.toBeNull();
      expect(denyButton).not.toBeNull();
    });
  });

  it('fires form submission on Allow click', async () => {
    const { wrapper, fixtures, props } = await createFixtures(f => {
      f.withUser({ email_addresses: ['jane@example.com'] });
    });

    props.setProps({ componentName: 'OAuthConsent' } as any);
    mockOAuthApplication(fixtures.clerk, { getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfo) });

    const { getByText, baseElement } = render(<OAuthConsent />, { wrapper });

    const allowButton = await waitFor(() => getByText('Allow'));
    const form = baseElement.querySelector('form[action*="/v1/me/oauth/consent/"]')!;

    let submitted = false;
    form.addEventListener('submit', e => {
      e.preventDefault();
      submitted = true;
    });

    allowButton.click();

    expect(submitted).toBe(true);
  });

  it('fires form submission on Deny click', async () => {
    const { wrapper, fixtures, props } = await createFixtures(f => {
      f.withUser({ email_addresses: ['jane@example.com'] });
    });

    props.setProps({ componentName: 'OAuthConsent' } as any);
    mockOAuthApplication(fixtures.clerk, { getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfo) });

    const { getByText, baseElement } = render(<OAuthConsent />, { wrapper });

    const denyButton = await waitFor(() => getByText('Deny'));
    const form = baseElement.querySelector('form[action*="/v1/me/oauth/consent/"]')!;

    let submitted = false;
    form.addEventListener('submit', e => {
      e.preventDefault();
      submitted = true;
    });

    denyButton.click();

    expect(submitted).toBe(true);
  });

  describe('scope selection', () => {
    it.each(['Allow', 'Deny'])('submits only checked scopes on %s and preserves OAuth parameters', async action => {
      const search =
        '?client_id=client_test&redirect_uri=https%3A%2F%2Fapp.example%2Fcallback&scope=openid+email&scope=email&state=original_state&nonce=original_nonce&code_challenge=challenge&code_challenge_method=S256&resource=https%3A%2F%2Fmcp.example&consented=true';
      window.location.search = search;
      window.location.href = `https://app.example/${search}`;

      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({ email_addresses: ['jane@example.com'] });
      });
      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, { getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfo) });

      const { findByRole, getByRole, baseElement, userEvent } = render(<OAuthConsent />, { wrapper });
      const email = await findByRole('checkbox', { name: 'Access your email address' });
      expect(email).toBeChecked();
      expect(getByRole('checkbox', { name: 'View your identity' })).toBeChecked();
      await userEvent.click(email);

      const form = baseElement.querySelector('form')!;
      const submitted = vi.fn();
      form.addEventListener('submit', event => {
        event.preventDefault();
        submitted(new FormData(form, event.submitter));
      });
      await userEvent.click(getByRole('button', { name: action }));

      expect(submitted).toHaveBeenCalledOnce();
      const data = submitted.mock.calls[0][0] as FormData;
      expect(data.getAll('scope')).toEqual(['openid']);
      expect(data.getAll('consented')).toEqual([action === 'Allow' ? 'true' : 'false']);
      expect(data.get('client_id')).toBe('client_test');
      expect(data.get('redirect_uri')).toBe('https://app.example/callback');
      expect(data.get('state')).toBe('original_state');
      expect(data.get('nonce')).toBe('original_nonce');
      expect(data.get('code_challenge')).toBe('challenge');
      expect(data.get('code_challenge_method')).toBe('S256');
      expect(data.get('resource')).toBe('https://mcp.example');
    });

    it('lets users select a scope again with the keyboard', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({ email_addresses: ['jane@example.com'] });
      });
      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, { getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfo) });

      const { findByRole, baseElement, userEvent } = render(<OAuthConsent />, { wrapper });
      const checkbox = await findByRole('checkbox', { name: 'Access your email address' });
      await userEvent.click(checkbox);
      expect(checkbox).not.toBeChecked();
      await userEvent.keyboard(' ');
      expect(checkbox).toBeChecked();
      expect(new FormData(baseElement.querySelector('form')!).getAll('scope')).toEqual(['openid email']);
      expect(fixtures.clerk.oauthApplication.getConsentInfo).toHaveBeenCalledOnce();
    });

    it.each([false, true])(
      'submits offline_access alone when all optional scopes are cleared (returned: %s)',
      async returned => {
        const { wrapper, fixtures, props } = await createFixtures(f => {
          f.withUser({ email_addresses: ['jane@example.com'] });
        });
        props.setProps({ componentName: 'OAuthConsent' } as any);
        mockOAuthApplication(fixtures.clerk, {
          getConsentInfo: vi.fn().mockResolvedValue({
            ...fakeConsentInfo,
            scopes: [
              ...fakeConsentInfo.scopes,
              ...(returned ? [{ scope: 'offline_access', description: 'Offline access', requiresConsent: true }] : []),
            ],
          }),
        });

        const { findByRole, getByRole, queryByRole, baseElement, userEvent } = render(<OAuthConsent />, { wrapper });
        await userEvent.click(await findByRole('checkbox', { name: 'View your identity' }));
        await userEvent.click(getByRole('checkbox', { name: 'Access your email address' }));
        if (returned) {
          const offline = getByRole('checkbox', { name: 'Offline access' });
          expect(offline).toBeChecked();
          expect(offline).toBeDisabled();
        } else {
          expect(queryByRole('checkbox', { name: 'Offline access' })).toBeNull();
        }
        expect(getByRole('button', { name: 'Allow' })).toBeEnabled();
        expect(new FormData(baseElement.querySelector('form')!).getAll('scope')).toEqual(['offline_access']);
      },
    );

    it('does not treat requiresConsent as a required-scope flag', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({ email_addresses: ['jane@example.com'] });
      });
      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, {
        getConsentInfo: vi.fn().mockResolvedValue({
          ...fakeConsentInfo,
          scopes: [{ scope: 'email', description: 'Access your email address', requiresConsent: false }],
        }),
      });

      const { findByRole, userEvent } = render(<OAuthConsent />, { wrapper });
      const checkbox = await findByRole('checkbox', { name: 'Access your email address' });
      expect(checkbox).toBeEnabled();
      await userEvent.click(checkbox);
      expect(checkbox).not.toBeChecked();
    });

    it('clears scope choices when the OAuth client changes', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({ email_addresses: ['jane@example.com'] });
      });
      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, { getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfo) });

      const { findByRole, getByRole, rerender, userEvent } = render(<OAuthConsent />, { wrapper });
      await userEvent.click(await findByRole('checkbox', { name: 'Access your email address' }));
      props.setProps({ componentName: 'OAuthConsent', oauthClientId: 'another_client' } as any);
      rerender(<OAuthConsent />);
      await waitFor(() => expect(getByRole('checkbox', { name: 'Access your email address' })).toBeChecked());
    });
  });

  it('renders nothing when unauthenticated', async () => {
    const { wrapper, fixtures, props } = await createFixtures();

    props.setProps({ componentName: 'OAuthConsent' } as any);

    const getConsentInfo = vi.fn().mockResolvedValue(fakeConsentInfo);
    mockOAuthApplication(fixtures.clerk, { getConsentInfo });

    const { queryByText } = render(<OAuthConsent />, { wrapper });

    expect(queryByText('Clerk CLI')).toBeNull();
    expect(getConsentInfo).not.toHaveBeenCalled();
  });

  it('passes explicit oauthClientId and scope props through to the hook (public path override)', async () => {
    const { wrapper, fixtures, props } = await createFixtures(f => {
      f.withUser({ email_addresses: ['jane@example.com'] });
    });

    // Simulate the React wrapper forwarding public props through to the
    // context provider. This verifies that ClerkUIComponentsContext copies
    // `oauthClientId` and `scope` into the context (not just the legacy
    // `oAuth*` fields).
    props.setProps({
      componentName: 'OAuthConsent',
      oauthClientId: 'override_id',
      scope: 'openid email',
    } as any);

    const getConsentInfo = vi.fn().mockResolvedValue(fakeConsentInfo);
    mockOAuthApplication(fixtures.clerk, { getConsentInfo });

    render(<OAuthConsent />, { wrapper });

    await waitFor(() => {
      expect(getConsentInfo).toHaveBeenCalledWith({
        oauthClientId: 'override_id',
        scope: 'openid email',
        redirectUri: 'https://app.example/callback',
      });
    });
  });

  it('uses context values when provided (accounts portal path)', async () => {
    const onAllowSpy = vi.fn();
    const onDenySpy = vi.fn();

    const { wrapper, fixtures, props } = await createFixtures(f => {
      f.withUser({ email_addresses: ['jane@example.com'] });
    });

    // Simulate the accounts portal path: `clerk.mountOAuthConsent` is
    // called with the legacy `oAuth*` (capital-A) prop shape from
    // `OAuthConsentProps`. The `ComponentContextProvider` translates
    // these to the lowercase `oauth*` shape that the component reads from context
    // (see the `case 'OAuthConsent':` block in ClerkUIComponentsContext.tsx).
    // This test verifies the translation end-to-end: if it were broken, the
    // component would fall back to the hook mock's 'Clerk CLI' name and the
    // `getByText('Accounts Portal App')` assertion would fail.
    props.setProps({
      componentName: 'OAuthConsent',
      scopes: [{ scope: 'openid', description: 'Identity', requires_consent: true }],
      oAuthApplicationName: 'Accounts Portal App',
      oAuthApplicationLogoUrl: 'https://example.com/ap-logo.png',
      oAuthApplicationUrl: 'https://example.com/ap',
      redirectUrl: 'https://example.com/callback',
      onAllow: onAllowSpy,
      onDeny: onDenySpy,
    } as any);

    mockOAuthApplication(fixtures.clerk, { getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfo) });

    const { getByText, getByRole, baseElement, userEvent } = render(<OAuthConsent />, { wrapper });

    // Context values win: the displayed name is the accounts portal one, not 'Clerk CLI'.
    await waitFor(() => expect(getByText('Accounts Portal App')).toBeVisible());

    // No forwarded hidden inputs inside the form when context callbacks are provided.
    const form = baseElement.querySelector('form[action*="/v1/me/oauth/consent/"]')!;
    expect(form).not.toBeNull();
    const forwardedInputs = form.querySelectorAll('input[type="hidden"]');
    expect(forwardedInputs.length).toBe(0);

    const checkbox = getByRole('checkbox', { name: 'Identity' });
    expect(checkbox).toBeChecked();
    expect(checkbox).toBeDisabled();
    await userEvent.click(getByText('Identity'));
    expect(checkbox).toBeChecked();

    // Clicking Allow invokes the context callback, not a form submission.
    getByText('Allow').click();
    expect(onAllowSpy).toHaveBeenCalledTimes(1);
    expect(onAllowSpy).toHaveBeenCalledWith();
    getByText('Deny').click();
    expect(onDenySpy).toHaveBeenCalledWith();

    // The hook should NOT fire a FAPI request on the accounts portal path.
    expect(fixtures.clerk.oauthApplication.getConsentInfo).not.toHaveBeenCalled();
  });

  it('keeps the single organization select and enables Allow on the accounts portal path', async () => {
    const onAllowSpy = vi.fn();
    const { wrapper, fixtures, props } = await createFixtures(f => {
      f.withUser({
        email_addresses: ['jane@example.com'],
        organization_memberships: [
          { id: 'org_1', name: 'Org 1' },
          { id: 'org_2', name: 'Org 2' },
        ],
      });
      f.withOrganizations();
    });
    props.setProps({
      componentName: 'OAuthConsent',
      scopes: [{ scope: 'user:org:read', description: 'Access your organizations', requires_consent: true }],
      oAuthApplicationName: 'Accounts Portal App',
      redirectUrl: 'https://example.com/callback',
      onAllow: onAllowSpy,
      onDeny: vi.fn(),
    } as any);
    mockOAuthApplication(fixtures.clerk, {
      getConsentInfo: vi.fn().mockResolvedValue({ ...fakeConsentInfoWithOrgScope, maxOrganizations: 5 }),
    });

    const { findByRole, queryByText, getByRole, baseElement, userEvent } = render(<OAuthConsent />, { wrapper });

    await userEvent.click(await findByRole('button', { name: /Org 1$/ }));
    expect(await findByRole('option', { name: /Org 2/ })).toBeVisible();
    expect(queryByText(/organizations selected/)).toBeNull();
    await userEvent.keyboard('{Escape}');
    expect(baseElement.querySelector('input[name="organization_id"]')).toBeNull();
    expect(getByRole('button', { name: 'Allow' })).toBeEnabled();
    expect(fixtures.clerk.oauthApplication.getConsentInfo).not.toHaveBeenCalled();
    await userEvent.click(getByRole('button', { name: 'Allow' }));
    expect(onAllowSpy).toHaveBeenCalledWith();
  });

  it('shows missing client_id error in the public flow', async () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: {
        ...window.location,
        search: '',
        href: 'https://app.example/',
      },
    });

    const { wrapper, fixtures, props } = await createFixtures(f => {
      f.withUser({ email_addresses: ['jane@example.com'] });
    });

    mockOAuthApplication(fixtures.clerk, { getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfo) });

    props.setProps({ componentName: 'OAuthConsent' } as any);

    const { getByText } = render(<OAuthConsent />, { wrapper });

    await waitFor(() => {
      expect(getByText(/client ID is missing/i)).toBeVisible();
    });
  });

  it('shows missing redirect_uri error in the public flow', async () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: {
        ...window.location,
        search: '?client_id=client_test',
        href: 'https://app.example/?client_id=client_test',
      },
    });

    const { wrapper, fixtures, props } = await createFixtures(f => {
      f.withUser({ email_addresses: ['jane@example.com'] });
    });

    mockOAuthApplication(fixtures.clerk, { getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfo) });

    props.setProps({ componentName: 'OAuthConsent' } as any);

    const { getByText } = render(<OAuthConsent />, { wrapper });

    await waitFor(() => {
      expect(getByText(/redirect URI is missing/i)).toBeVisible();
    });
  });

  it('shows error message when the consent fetch fails in the public flow', async () => {
    const { wrapper, fixtures, props } = await createFixtures(f => {
      f.withUser({ email_addresses: ['jane@example.com'] });
    });

    mockOAuthApplication(fixtures.clerk, {
      getConsentInfo: vi.fn().mockRejectedValue(new Error('Invalid OAuth client')),
    });

    props.setProps({ componentName: 'OAuthConsent' } as any);

    const { getByText } = render(<OAuthConsent />, { wrapper });

    await waitFor(() => {
      expect(getByText(/Invalid OAuth client/i)).toBeVisible();
    });
  });

  describe('org selection', () => {
    it('removes organization selection and its form parameter when user:org:read is unchecked', async () => {
      const search =
        '?client_id=client_test&redirect_uri=https%3A%2F%2Fapp.example%2Fcallback&scope=openid+email+user%3Aorg%3Aread&organization_id=stale_org';
      window.location.search = search;
      window.location.href = `https://app.example/${search}`;
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({
          email_addresses: ['jane@example.com'],
          organization_memberships: [{ id: 'org_1', name: 'Acme Corp' }],
        });
        f.withOrganizations();
      });
      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, {
        getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfoWithOrgScope),
      });

      const { findByRole, queryByRole, baseElement, userEvent } = render(<OAuthConsent />, { wrapper });
      const checkbox = await findByRole('checkbox', { name: 'Access your organizations' });
      const form = baseElement.querySelector('form')!;
      expect(new FormData(form).getAll('organization_id')).toEqual(['org_1']);
      await userEvent.click(checkbox);
      expect(queryByRole('combobox')).toBeNull();
      expect(new FormData(form).getAll('organization_id')).toEqual([]);
      expect(new FormData(form).getAll('scope')).toEqual(['openid email']);
      await userEvent.click(checkbox);
      expect(new FormData(form).getAll('organization_id')).toEqual(['org_1']);
    });

    it('does not render the org selector when user:org:read scope is absent', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({
          email_addresses: ['jane@example.com'],
          organization_memberships: [{ id: 'org_1', name: 'Acme Corp' }],
        });
        f.withOrganizations();
      });

      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, { getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfo) });

      const { queryByRole } = render(<OAuthConsent />, { wrapper });

      await waitFor(() => {
        expect(queryByRole('combobox')).toBeNull();
      });
    });

    it('does not render the org selector when organizations feature is disabled in the dashboard', async () => {
      // SDK-63: user:org:read scope is present but organizationSettings.enabled is false,
      // so no org select and no useOrganizationList call.
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({
          email_addresses: ['jane@example.com'],
          organization_memberships: [{ id: 'org_1', name: 'Acme Corp' }],
        });
        // intentionally NOT calling f.withOrganizations()
      });

      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, {
        getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfoWithOrgScope),
      });

      const { queryByRole } = render(<OAuthConsent />, { wrapper });

      await waitFor(() => {
        expect(queryByRole('combobox')).toBeNull();
      });
    });

    it('renders the org selector when user:org:read scope is present and user has memberships', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({
          email_addresses: ['jane@example.com'],
          organization_memberships: [{ id: 'org_1', name: 'Acme Corp' }],
        });
        f.withOrganizations();
      });

      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, {
        getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfoWithOrgScope),
      });

      const { getByText } = render(<OAuthConsent />, { wrapper });

      await waitFor(() => {
        expect(getByText('Acme Corp')).toBeVisible();
      });
    });

    it('displays user:org:read in the scopes list', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({
          email_addresses: ['jane@example.com'],
          organization_memberships: [{ id: 'org_1', name: 'Acme Corp' }],
        });
        f.withOrganizations();
      });

      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, {
        getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfoWithOrgScope),
      });

      const { queryByText } = render(<OAuthConsent />, { wrapper });

      await waitFor(() => {
        expect(queryByText('Access your organizations')).toBeVisible();
      });
    });

    it('includes a hidden organization_id input when user:org:read scope is present and user has memberships', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({
          email_addresses: ['jane@example.com'],
          organization_memberships: [{ id: 'org_1', name: 'Acme Corp' }],
        });
        f.withOrganizations();
      });

      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, {
        getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfoWithOrgScope),
      });

      const { baseElement } = render(<OAuthConsent />, { wrapper });

      await waitFor(() => {
        const form = baseElement.querySelector('form[action*="/v1/me/oauth/consent/"]')!;
        const hiddenInput = form.querySelector('input[name="organization_id"]') as HTMLInputElement | null;
        expect(hiddenInput).not.toBeNull();
        expect(hiddenInput!.value).toBe('org_1');
      });
    });

    it('does not include organization_id in the form when user:org:read scope is absent', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({ email_addresses: ['jane@example.com'] });
      });

      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, { getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfo) });

      const { baseElement } = render(<OAuthConsent />, { wrapper });

      await waitFor(() => {
        const form = baseElement.querySelector('form[action*="/v1/me/oauth/consent/"]')!;
        expect(form.querySelector('input[name="organization_id"]')).toBeNull();
      });
    });

    it('defaults the selected org to session.lastActiveOrganizationId when it matches a membership', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({
          email_addresses: ['jane@example.com'],
          organization_memberships: [
            { id: 'org_1', name: 'Acme Corp' },
            { id: 'org_2', name: 'Globex' },
            { id: 'org_3', name: 'Initech' },
          ],
        });
        f.withOrganizations();
      });

      fixtures.clerk.session.lastActiveOrganizationId = 'org_3';

      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, {
        getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfoWithOrgScope),
      });

      const { baseElement } = render(<OAuthConsent />, { wrapper });

      await waitFor(() => {
        const form = baseElement.querySelector('form[action*="/v1/me/oauth/consent/"]')!;
        const hiddenInput = form.querySelector('input[name="organization_id"]') as HTMLInputElement | null;
        expect(hiddenInput).not.toBeNull();
        expect(hiddenInput!.value).toBe('org_3');
      });
    });

    it('falls back to the first membership when lastActiveOrganizationId does not match any membership', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({
          email_addresses: ['jane@example.com'],
          organization_memberships: [
            { id: 'org_1', name: 'Acme Corp' },
            { id: 'org_2', name: 'Globex' },
          ],
        });
        f.withOrganizations();
      });

      fixtures.clerk.session.lastActiveOrganizationId = 'org_deleted';

      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, {
        getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfoWithOrgScope),
      });

      const { baseElement } = render(<OAuthConsent />, { wrapper });

      await waitFor(() => {
        const form = baseElement.querySelector('form[action*="/v1/me/oauth/consent/"]')!;
        const hiddenInput = form.querySelector('input[name="organization_id"]') as HTMLInputElement | null;
        expect(hiddenInput).not.toBeNull();
        expect(hiddenInput!.value).toBe('org_1');
      });
    });

    it('falls back to the first membership when lastActiveOrganizationId is null', async () => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({
          email_addresses: ['jane@example.com'],
          organization_memberships: [
            { id: 'org_1', name: 'Acme Corp' },
            { id: 'org_2', name: 'Globex' },
          ],
        });
        f.withOrganizations();
      });

      fixtures.clerk.session.lastActiveOrganizationId = null;

      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, {
        getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfoWithOrgScope),
      });

      const { baseElement } = render(<OAuthConsent />, { wrapper });

      await waitFor(() => {
        const form = baseElement.querySelector('form[action*="/v1/me/oauth/consent/"]')!;
        const hiddenInput = form.querySelector('input[name="organization_id"]') as HTMLInputElement | null;
        expect(hiddenInput).not.toBeNull();
        expect(hiddenInput!.value).toBe('org_1');
      });
    });

    describe('multiple organizations', () => {
      async function renderWithOrgs(count: number, maxOrganizations = 5) {
        const memberships = Array.from({ length: count }, (_, i) => ({ id: `org_${i + 1}`, name: `Org ${i + 1}` }));
        const { wrapper, fixtures, props } = await createFixtures(f => {
          f.withUser({ email_addresses: ['jane@example.com'], organization_memberships: memberships });
          f.withOrganizations();
        });
        fixtures.clerk.session.lastActiveOrganizationId = null;
        props.setProps({ componentName: 'OAuthConsent' } as any);
        mockOAuthApplication(fixtures.clerk, {
          getConsentInfo: vi.fn().mockResolvedValue({ ...fakeConsentInfoWithOrgScope, maxOrganizations }),
        });
        const result = render(<OAuthConsent />, { wrapper });
        const trigger = await result.findByRole('button', { name: /Org 1$/ });
        const form = result.baseElement.querySelector('form');
        if (!form) {
          throw new Error('Consent form not rendered');
        }
        return { ...result, trigger, form };
      }

      it('posts every selected organization as one space-separated organization_id', async () => {
        const { trigger, form, findByRole, userEvent } = await renderWithOrgs(3);

        await userEvent.click(trigger);
        await userEvent.click(await findByRole('option', { name: /Org 3/ }));

        expect(new FormData(form).getAll('organization_id')).toEqual(['org_1 org_3']);
      });

      it('posts the default organization first whatever the click order', async () => {
        const { trigger, form, findByRole, userEvent } = await renderWithOrgs(3);
        const organizationIds = () => new FormData(form).getAll('organization_id');

        await userEvent.click(trigger);
        await userEvent.click(await findByRole('option', { name: /Org 2/ }));
        await userEvent.click(await findByRole('option', { name: /Org 1/ }));
        expect(organizationIds()).toEqual(['org_2']);
        await userEvent.click(await findByRole('option', { name: /Org 1/ }));
        expect(organizationIds()).toEqual(['org_1 org_2']);

        await userEvent.click(await findByRole('option', { name: /Org 1/ }));
        await userEvent.click(await findByRole('option', { name: /Org 3/ }));
        await userEvent.click(await findByRole('option', { name: /Org 2/ }));
        expect(organizationIds()).toEqual(['org_3']);
        await userEvent.click(await findByRole('option', { name: /Org 2/ }));
        expect(organizationIds()).toEqual(['org_2 org_3']);
      });

      it('posts the other organizations in list order after the default organization', async () => {
        const { trigger, form, findByRole, userEvent } = await renderWithOrgs(4);

        await userEvent.click(trigger);
        await userEvent.click(await findByRole('option', { name: /Org 4/ }));
        await userEvent.click(await findByRole('option', { name: /Org 3/ }));

        expect(new FormData(form).getAll('organization_id')).toEqual(['org_1 org_3 org_4']);
      });

      it('shows the logo of the organization when only one is selected', async () => {
        const { trigger } = await renderWithOrgs(3);

        expect(trigger.querySelector('img')).not.toBeNull();
        expect(trigger.querySelector('img')).toHaveAttribute('alt', 'Org 1');
      });

      it('does not post or count an organization that is no longer a membership', async () => {
        const { wrapper, fixtures, props } = await createFixtures(f => {
          f.withUser({
            email_addresses: ['jane@example.com'],
            organization_memberships: [
              { id: 'org_1', name: 'Org 1' },
              { id: 'org_2', name: 'Org 2' },
              { id: 'org_3', name: 'Org 3' },
            ],
          });
          f.withOrganizations();
        });
        fixtures.clerk.session.lastActiveOrganizationId = null;
        props.setProps({ componentName: 'OAuthConsent' } as any);
        mockOAuthApplication(fixtures.clerk, {
          getConsentInfo: vi.fn().mockResolvedValue({ ...fakeConsentInfoWithOrgScope, maxOrganizations: 2 }),
        });
        const { baseElement, findByRole, rerender, userEvent } = render(<OAuthConsent />, { wrapper });
        const organizationIds = () =>
          new FormData(baseElement.querySelector('form') as HTMLFormElement).getAll('organization_id');

        await userEvent.click(await findByRole('button', { name: /Org 1$/ }));
        await userEvent.click(await findByRole('option', { name: /Org 2/ }));
        expect(organizationIds()).toEqual(['org_1 org_2']);
        await userEvent.keyboard('{Escape}');

        const user = fixtures.clerk.user as any;
        user.organizationMemberships = user.organizationMemberships.filter((m: any) => m.organization.id !== 'org_2');
        rerender(<OAuthConsent />);

        await waitFor(() => expect(organizationIds()).toEqual(['org_1']));
        await userEvent.click(await findByRole('button', { name: /Org 1$/ }));
        expect(await findByRole('option', { name: /Org 3/ })).not.toHaveAttribute('aria-disabled', 'true');
      });

      it('resets the selection to the default organization when the client changes', async () => {
        const { wrapper, fixtures, props } = await createFixtures(f => {
          f.withUser({
            email_addresses: ['jane@example.com'],
            organization_memberships: [
              { id: 'org_1', name: 'Org 1' },
              { id: 'org_2', name: 'Org 2' },
            ],
          });
          f.withOrganizations();
        });
        fixtures.clerk.session.lastActiveOrganizationId = null;
        props.setProps({ componentName: 'OAuthConsent' } as any);
        mockOAuthApplication(fixtures.clerk, {
          getConsentInfo: vi.fn().mockResolvedValue({ ...fakeConsentInfoWithOrgScope, maxOrganizations: 5 }),
        });
        const { baseElement, findByRole, rerender, userEvent } = render(<OAuthConsent />, { wrapper });
        const organizationIds = () =>
          new FormData(baseElement.querySelector('form') as HTMLFormElement).getAll('organization_id');

        await userEvent.click(await findByRole('button', { name: /Org 1$/ }));
        await userEvent.click(await findByRole('option', { name: /Org 2/ }));
        expect(organizationIds()).toEqual(['org_1 org_2']);
        await userEvent.keyboard('{Escape}');

        props.setProps({ componentName: 'OAuthConsent', oauthClientId: 'another_client' } as any);
        rerender(<OAuthConsent />);

        await waitFor(() => expect(organizationIds()).toEqual(['org_1']));
      });

      it('disables Allow while no organization is selected', async () => {
        const { trigger, form, findByRole, getByRole, userEvent } = await renderWithOrgs(2);

        await userEvent.click(trigger);
        await userEvent.click(await findByRole('option', { name: /Org 1/ }));
        await userEvent.keyboard('{Escape}');

        expect(new FormData(form).getAll('organization_id')).toEqual([]);
        expect(getByRole('button', { name: 'Allow' })).toBeDisabled();
        expect(getByRole('button', { name: 'Deny' })).toBeEnabled();

        await userEvent.click(trigger);
        await userEvent.click(await findByRole('option', { name: /Org 2/ }));
        await userEvent.keyboard('{Escape}');

        expect(new FormData(form).getAll('organization_id')).toEqual(['org_2']);
        expect(getByRole('button', { name: 'Allow' })).toBeEnabled();
      });

      it('disables the unselected organizations once the limit is selected', async () => {
        const { trigger, form, findByRole, userEvent } = await renderWithOrgs(6);

        await userEvent.click(trigger);
        for (const name of ['Org 2', 'Org 3', 'Org 4']) {
          await userEvent.click(await findByRole('option', { name: new RegExp(name) }));
        }
        expect(await findByRole('option', { name: /Org 6/ })).not.toHaveAttribute('aria-disabled', 'true');

        await userEvent.click(await findByRole('option', { name: /Org 5/ }));
        expect(await findByRole('option', { name: /Org 6/ })).toHaveAttribute('aria-disabled', 'true');
        expect(await findByRole('option', { name: /Org 5/ })).not.toHaveAttribute('aria-disabled', 'true');

        await userEvent.click(await findByRole('option', { name: /Org 6/ }));
        expect(new FormData(form).getAll('organization_id')).toEqual(['org_1 org_2 org_3 org_4 org_5']);

        await userEvent.click(await findByRole('option', { name: /Org 1/ }));
        expect(await findByRole('option', { name: /Org 6/ })).not.toHaveAttribute('aria-disabled', 'true');
      });

      it('tells the user the organization limit when they have more organizations than it', async () => {
        const { findByText } = await renderWithOrgs(6);

        expect(await findByText('You can select up to 5 organizations.')).toBeVisible();
      });

      it('hides the organization limit when the user has no more organizations than it', async () => {
        const { queryByText } = await renderWithOrgs(5);

        expect(queryByText('You can select up to 5 organizations.')).toBeNull();
      });

      it('takes the limit from the consent information', async () => {
        const { trigger, form, findByRole, findByText, userEvent } = await renderWithOrgs(4, 3);

        expect(await findByText('You can select up to 3 organizations.')).toBeVisible();

        await userEvent.click(trigger);
        await userEvent.click(await findByRole('option', { name: /Org 2/ }));
        await userEvent.click(await findByRole('option', { name: /Org 3/ }));
        expect(await findByRole('option', { name: /Org 4/ })).toHaveAttribute('aria-disabled', 'true');

        await userEvent.click(await findByRole('option', { name: /Org 4/ }));
        expect(new FormData(form).getAll('organization_id')).toEqual(['org_1 org_2 org_3']);
      });

      it('keeps the selection of one organization when the consent information reports a limit of 1', async () => {
        const { trigger, form, findByRole, queryByText, userEvent } = await renderWithOrgs(3, 1);

        await userEvent.click(trigger);
        await userEvent.click(await findByRole('option', { name: /Org 3/ }));

        expect(new FormData(form).getAll('organization_id')).toEqual(['org_3']);
        expect(queryByText('You can select up to 1 organizations.')).toBeNull();
      });

      it('selects the default organization again when the limit drops to 1 after the selection was cleared', async () => {
        const { wrapper, fixtures, props } = await createFixtures(f => {
          f.withUser({
            email_addresses: ['jane@example.com'],
            organization_memberships: [
              { id: 'org_1', name: 'Org 1' },
              { id: 'org_2', name: 'Org 2' },
            ],
          });
          f.withOrganizations();
        });
        fixtures.clerk.session.lastActiveOrganizationId = null;
        props.setProps({ componentName: 'OAuthConsent' } as any);
        mockOAuthApplication(fixtures.clerk, {
          getConsentInfo: vi.fn(({ oauthClientId }: { oauthClientId: string }) =>
            Promise.resolve({
              ...fakeConsentInfoWithOrgScope,
              maxOrganizations: oauthClientId === 'another_client' ? 1 : 5,
            }),
          ),
        });
        const { baseElement, findByRole, getByRole, rerender, userEvent } = render(<OAuthConsent />, { wrapper });
        const organizationIds = () =>
          new FormData(baseElement.querySelector('form') as HTMLFormElement).getAll('organization_id');

        await userEvent.click(await findByRole('button', { name: /Org 1$/ }));
        await userEvent.click(await findByRole('option', { name: /Org 1/ }));
        await userEvent.keyboard('{Escape}');
        expect(organizationIds()).toEqual([]);

        props.setProps({ componentName: 'OAuthConsent', oauthClientId: 'another_client' } as any);
        rerender(<OAuthConsent />);

        await waitFor(() => expect(organizationIds()).toEqual(['org_1']));
        expect(getByRole('button', { name: 'Allow' })).toBeEnabled();
      });

      it.each([0, -1, 2.5])(
        'keeps the selection of one organization when the reported limit is %s',
        async maxOrganizations => {
          const { trigger, form, findByRole, getByRole, userEvent } = await renderWithOrgs(3, maxOrganizations);

          await userEvent.click(trigger);
          await userEvent.click(await findByRole('option', { name: /Org 3/ }));

          expect(new FormData(form).getAll('organization_id')).toEqual(['org_3']);
          expect(getByRole('button', { name: 'Allow' })).toBeEnabled();
        },
      );

      it('keeps the selection of one organization when the consent information reports no limit', async () => {
        const { wrapper, fixtures, props } = await createFixtures(f => {
          f.withUser({
            email_addresses: ['jane@example.com'],
            organization_memberships: [
              { id: 'org_1', name: 'Org 1' },
              { id: 'org_2', name: 'Org 2' },
            ],
          });
          f.withOrganizations();
        });
        fixtures.clerk.session.lastActiveOrganizationId = null;
        props.setProps({ componentName: 'OAuthConsent' } as any);
        mockOAuthApplication(fixtures.clerk, {
          getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfoWithOrgScope),
        });
        const { baseElement, findByRole, userEvent } = render(<OAuthConsent />, { wrapper });

        await userEvent.click(await findByRole('button', { name: /Org 1$/ }));
        await userEvent.click(await findByRole('option', { name: /Org 2/ }));

        expect(new FormData(baseElement.querySelector('form') as HTMLFormElement).getAll('organization_id')).toEqual([
          'org_2',
        ]);
      });
    });
  });

  it('renders the branded logo badge for a recognized client with no uploaded logo', async () => {
    const { wrapper, fixtures, props } = await createFixtures(f => {
      f.withUser({ email_addresses: ['jane@example.com'] });
    });

    props.setProps({ componentName: 'OAuthConsent' } as any);
    mockOAuthApplication(fixtures.clerk, {
      getConsentInfo: vi.fn().mockResolvedValue({
        ...fakeConsentInfo,
        oauthApplicationName: 'Claude',
        oauthApplicationLogoUrl: '',
        redirectDomain: 'claude.ai',
      }),
    });

    const { getByText, baseElement } = render(<OAuthConsent />, { wrapper });

    await waitFor(() => {
      expect(getByText('Claude')).toBeVisible();
      const icon = baseElement.querySelector('.cl-logoGroupIcon');
      expect(icon).not.toBeNull();
      // The brand mark conveys which app is requesting access, so it needs an accessible name.
      expect(icon).toHaveAttribute('role', 'img');
      expect(icon).toHaveAttribute('aria-label', 'Claude');
    });
  });

  describe('client identity notice', () => {
    const renderWithConsentInfo = async (consentInfo: Record<string, unknown>) => {
      const { wrapper, fixtures, props } = await createFixtures(f => {
        f.withUser({ email_addresses: ['jane@example.com'] });
      });
      props.setProps({ componentName: 'OAuthConsent' } as any);
      mockOAuthApplication(fixtures.clerk, {
        getConsentInfo: vi.fn().mockResolvedValue({ ...fakeConsentInfo, ...consentInfo }),
      });
      return render(<OAuthConsent />, { wrapper });
    };

    it('warns that a dynamically registered client named itself', async () => {
      const { getByText } = await renderWithConsentInfo({
        clientRegistration: 'dynamic',
        clientMetadataHost: null,
      });

      await waitFor(() => {
        expect(getByText('Clerk CLI registered itself, so its name and logo are not verified.')).toBeVisible();
      });
    });

    it('shows the host that publishes a client ID metadata document', async () => {
      const { getByText } = await renderWithConsentInfo({
        clientRegistration: 'metadata_document',
        clientMetadataHost: 'claude.ai',
      });

      await waitFor(() => {
        expect(getByText('Details published by claude.ai.')).toBeVisible();
      });
    });

    it('shows no notice for a pre-registered client', async () => {
      const { getByText, queryByText } = await renderWithConsentInfo({
        clientRegistration: 'preregistered',
        clientMetadataHost: null,
      });

      await waitFor(() => expect(getByText('Clerk CLI')).toBeVisible());
      expect(queryByText(/registered itself/)).toBeNull();
      expect(queryByText(/Details published by/)).toBeNull();
    });

    it('shows no notice and still renders for an unknown registration type', async () => {
      const { getByText, queryByText } = await renderWithConsentInfo({
        clientRegistration: 'something_new',
        clientMetadataHost: null,
      });

      await waitFor(() => expect(getByText('Clerk CLI')).toBeVisible());
      expect(queryByText(/registered itself/)).toBeNull();
      expect(queryByText(/Details published by/)).toBeNull();
    });

    it('shows no notice when the backend does not send the registration type', async () => {
      const { getByText, queryByText } = await renderWithConsentInfo({});

      await waitFor(() => expect(getByText('Clerk CLI')).toBeVisible());
      expect(queryByText(/registered itself/)).toBeNull();
      expect(queryByText(/Details published by/)).toBeNull();
    });
  });

  describe('account switcher', () => {
    const withTwoAccounts = createFixtures.config(f => {
      f.withMultiSessionMode();
      f.withUser({ id: 'user_1', first_name: 'Jane', last_name: 'Doe', email_addresses: ['jane@example.com'] });
      f.withUser({ id: 'user_2', first_name: 'John', last_name: 'Roe', email_addresses: ['john@example.com'] });
    });

    const renderSwitcher = async (config = withTwoAccounts, contextProps = {}, listeners = new Set<() => void>()) => {
      const { wrapper, fixtures, props } = await createFixtures(config);
      fixtures.clerk.addListener.mockImplementation((listener: any) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      });
      props.setProps({ componentName: 'OAuthConsent', ...contextProps } as any);
      mockOAuthApplication(fixtures.clerk, {
        getConsentInfo: vi.fn().mockResolvedValue(fakeConsentInfo),
        buildConsentActionUrl: vi.fn(
          () => `https://clerk.example/v1/me/oauth/consent/client_test?_clerk_session_id=${fixtures.clerk.session?.id}`,
        ),
      });
      const view = render(<OAuthConsent />, { wrapper });
      await view.findByRole('button', { name: 'Allow' });
      return { ...view, fixtures };
    };

    it('shows the current account and lists only the other accounts', async () => {
      const { findByRole, getByRole, getByText, getAllByRole, userEvent } = await renderSwitcher();

      expect(getByText(/wants to access your .+ account/)).toBeVisible();
      expect(getByText('jane@example.com')).toBeVisible();

      await userEvent.click(getByRole('button', { name: /Switch account/ }));
      expect(await findByRole('menuitem', { name: /john@example\.com/ })).toBeVisible();
      expect(getAllByRole('menuitem')).toHaveLength(2);
      expect(getByRole('menuitem', { name: 'Add account' })).toBeVisible();
    });

    it('shows the account in the subtitle without a switcher when the instance allows a single session', async () => {
      const { getByText, queryByRole } = await renderSwitcher(
        createFixtures.config(f => {
          f.withUser({ email_addresses: ['jane@example.com'] });
        }),
      );

      expect(getByText(/on behalf of jane@example\.com/)).toBeVisible();
      expect(queryByRole('button', { name: /Switch account/ })).toBeNull();
    });

    it('is hidden when the parent handles Allow and Deny', async () => {
      const { queryByRole } = await renderSwitcher(withTwoAccounts, {
        scopes: [],
        oAuthApplicationName: 'Clerk CLI',
        redirectUrl: 'https://app.example/callback',
        onAllow: vi.fn(),
        onDeny: vi.fn(),
      });

      expect(queryByRole('button', { name: /Switch account/ })).toBeNull();
    });

    it('activates the selected session and blocks Allow and Deny until the switch settles', async () => {
      const { findByRole, getByRole, fixtures, userEvent } = await renderSwitcher();
      let finishSwitch: () => void = () => {};
      fixtures.clerk.setActive.mockReturnValueOnce(
        new Promise<void>(resolve => {
          finishSwitch = resolve;
        }),
      );

      await userEvent.click(getByRole('button', { name: /Switch account/ }));
      await userEvent.click(await findByRole('menuitem', { name: /john@example\.com/ }));

      expect(fixtures.clerk.setActive).toHaveBeenCalledWith(
        expect.objectContaining({
          session: expect.objectContaining({ user: expect.objectContaining({ id: 'user_2' }) }),
        }),
      );
      expect(getByRole('button', { name: 'Allow' })).toBeDisabled();
      expect(getByRole('button', { name: 'Deny' })).toBeDisabled();

      finishSwitch();
      await waitFor(() => expect(getByRole('button', { name: 'Allow' })).toBeEnabled());
      expect(getByRole('button', { name: 'Deny' })).toBeEnabled();
    });

    it('submits as the new account and drops the choices of the previous one', async () => {
      const listeners = new Set<() => void>();
      const { baseElement, findByRole, findByText, getByRole, fixtures, userEvent } = await renderSwitcher(
        withTwoAccounts,
        {},
        listeners,
      );
      const [firstSession, secondSession] = fixtures.clerk.client.signedInSessions;
      const formAction = () => baseElement.querySelector('form')?.getAttribute('action');
      expect(formAction()).toContain(`_clerk_session_id=${firstSession.id}`);

      fixtures.clerk.setActive.mockImplementationOnce(() => {
        const clerk = fixtures.clerk as any;
        clerk.session = secondSession;
        clerk.user = secondSession.user;
        clerk.__internal_lastEmittedResources = {
          ...clerk.__internal_lastEmittedResources,
          session: secondSession,
          user: secondSession.user,
        };
        listeners.forEach(listener => listener());
        return Promise.resolve();
      });

      await userEvent.click(getByRole('checkbox', { name: 'Access your email address' }));
      expect(getByRole('checkbox', { name: 'Access your email address' })).not.toBeChecked();
      await userEvent.click(getByRole('button', { name: /Switch account/ }));
      await userEvent.click(await findByRole('menuitem', { name: /john@example\.com/ }));

      expect(await findByText('john@example.com')).toBeVisible();
      expect(await findByRole('checkbox', { name: 'Access your email address' })).toBeChecked();
      expect(formAction()).toContain(`_clerk_session_id=${secondSession.id}`);
    });

    it('keeps the consent card in place while the new account loads', async () => {
      const listeners = new Set<() => void>();
      const { findByRole, findByText, getByRole, getByText, queryByText, fixtures, userEvent } = await renderSwitcher(
        withTwoAccounts,
        {},
        listeners,
      );
      const clerk = fixtures.clerk as any;
      const [, secondSession] = fixtures.clerk.client.signedInSessions;
      const emit = (session: any) => {
        clerk.session = session;
        clerk.user = session?.user;
        clerk.__internal_lastEmittedResources = {
          ...clerk.__internal_lastEmittedResources,
          session,
          user: session?.user,
        };
        act(() => listeners.forEach(listener => listener()));
      };
      let finishSwitch: () => void = () => {};
      let finishLoading: (info: typeof fakeConsentInfo) => void = () => {};
      fixtures.clerk.setActive.mockReturnValueOnce(
        new Promise<void>(resolve => {
          finishSwitch = resolve;
        }),
      );

      await userEvent.click(getByRole('button', { name: /Switch account/ }));
      await userEvent.click(await findByRole('menuitem', { name: /john@example\.com/ }));

      emit(undefined);
      expect(getByText('Clerk CLI')).toBeVisible();
      expect(getByText('jane@example.com')).toBeVisible();
      expect(getByRole('button', { name: 'Allow' })).toBeDisabled();

      clerk.oauthApplication.getConsentInfo.mockReturnValueOnce(
        new Promise(resolve => {
          finishLoading = resolve;
        }),
      );
      emit(secondSession);
      await act(async () => finishSwitch());

      expect(await findByText('john@example.com')).toBeVisible();
      expect(queryByText('jane@example.com')).toBeNull();
      expect(getByText('Clerk CLI')).toBeVisible();
      expect(getByRole('button', { name: 'Allow' })).toBeDisabled();
      expect(getByRole('button', { name: 'Deny' })).toBeDisabled();

      await act(async () => finishLoading(fakeConsentInfo));
      await waitFor(() => expect(getByRole('button', { name: 'Allow' })).toBeEnabled());
      expect(getByRole('button', { name: 'Deny' })).toBeEnabled();
    });

    it('shows an error and keeps the current account when the switch fails', async () => {
      const { findByRole, findByText, getByRole, getByText, fixtures, userEvent } = await renderSwitcher();
      fixtures.clerk.setActive.mockRejectedValueOnce(
        new ClerkAPIResponseError('Error', {
          data: [{ code: 'session_error', message: 'Switch failed', long_message: 'We could not switch accounts.' }],
          status: 422,
        }),
      );

      await userEvent.click(getByRole('button', { name: /Switch account/ }));
      await userEvent.click(await findByRole('menuitem', { name: /john@example\.com/ }));

      expect(await findByText('We could not switch accounts.')).toBeVisible();
      expect(getByText('jane@example.com')).toBeVisible();
      expect(getByRole('button', { name: 'Allow' })).toBeEnabled();
    });

    it('sends the user to sign in when they add an account', async () => {
      const { findByRole, getByRole, fixtures, userEvent } = await renderSwitcher();
      const windowNavigate = vi.fn();
      (fixtures.clerk as any).__internal_windowNavigate = windowNavigate;

      await userEvent.click(getByRole('button', { name: /Switch account/ }));
      await userEvent.click(await findByRole('menuitem', { name: 'Add account' }));

      expect(windowNavigate).toHaveBeenCalledWith(fixtures.clerk.buildSignInUrl(), undefined);
      const redirectUrl = new URLSearchParams(windowNavigate.mock.calls[0][0].split('?')[1]).get('redirect_url');
      expect(redirectUrl).toBe(window.location.href);
    });

    it('sends the user to the pending task of the selected account and back to the consent screen', async () => {
      const { findByRole, getByRole, fixtures, userEvent } = await renderSwitcher(
        createFixtures.config(f => {
          f.withMultiSessionMode();
          f.withUser({ id: 'user_1', first_name: 'Jane', last_name: 'Doe', email_addresses: ['jane@example.com'] });
          f.withUser({
            id: 'user_2',
            first_name: 'John',
            last_name: 'Roe',
            email_addresses: ['john@example.com'],
            tasks: [{ key: 'choose-organization' }],
          });
        }),
      );
      fixtures.clerk.setActive.mockImplementationOnce(async ({ session, navigate }: any) => {
        await navigate({ session, decorateUrl: (url: string) => url });
      });

      await userEvent.click(getByRole('button', { name: /Switch account/ }));
      await userEvent.click(await findByRole('menuitem', { name: /john@example\.com/ }));

      const [taskUrl] = fixtures.router.navigate.mock.calls[0];
      expect(taskUrl).toContain('/tasks/choose-organization');
      expect(new URLSearchParams(taskUrl.split('?')[1]).get('redirect_url')).toBe(window.location.href);
    });
  });
});
