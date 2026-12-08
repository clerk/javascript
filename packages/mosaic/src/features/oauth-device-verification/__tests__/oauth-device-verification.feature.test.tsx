import type { OAuthDeviceVerificationInfoJSON } from '@clerk/shared/types';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { userEvent as browserUser } from 'vitest/browser';

import { type FakeFapiSeed, fapiUrl, holdRequests, serveFapi, worker } from '../../../__tests__/feature/fake-fapi';
import {
  fapiClient,
  fapiEmailAddress,
  fapiEnvironment,
  fapiMembership,
  fapiOAuthDeviceVerificationInfo,
  fapiOrganization,
  fapiPhoneNumber,
  fapiSession,
  fapiUser,
} from '../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { OAuthDeviceVerification } from '../oauth-device-verification';

const CODE = 'BFWSZBZM';
const LOOKUP_PATH = '/v1/me/oauth/device/lookup';
const DECISION_PATH = '/v1/me/oauth/device';
const SIGNED_OUT_WARNING = '<OAuthDeviceVerification/> cannot render unless a user is signed in.';
const PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

const acme = fapiOrganization({ id: 'org_1', name: 'Acme Corp' });
const globex = fapiOrganization({ id: 'org_2', name: 'Globex' });

const jane = fapiUser({
  id: 'user_1',
  email_addresses: [fapiEmailAddress({ id: 'idn_jane', email_address: 'jane@example.com' })],
  organization_memberships: [fapiMembership(acme), fapiMembership(globex)],
});

const scope = (name: string, description: string | null = null) => ({
  scope: name,
  description,
  requires_consent: true,
});

const DEFAULT_SCOPES = [scope('openid', 'View your identity'), scope('email', 'Access your email address')];

function deviceRequest(info: Partial<OAuthDeviceVerificationInfoJSON> = {}) {
  return { user_code: CODE, info: fapiOAuthDeviceVerificationInfo({ scopes: DEFAULT_SCOPES, ...info }) };
}

function signedIn(
  info: Partial<OAuthDeviceVerificationInfoJSON> = {},
  overrides: FakeFapiSeed = {},
  lastActiveOrganizationId: string | null = null,
): FakeFapiSeed {
  return {
    client: fapiClient([
      fapiSession({ id: 'sess_1', user: jane, last_active_organization_id: lastActiveOrganizationId }),
    ]),
    oauthDevice: { requests: [deviceRequest(info)] },
    ...overrides,
  };
}

function visit(params: Record<string, string>) {
  const previous = window.location.href;
  window.history.replaceState(null, '', `?${new URLSearchParams(params).toString()}`);
  onTestFinished(() => window.history.replaceState(null, '', previous));
}

async function renderDeviceVerification(seed: FakeFapiSeed = signedIn()) {
  const fapi = serveFapi(seed);
  const view = await renderWithClerk(<OAuthDeviceVerification />);
  return { ...view, fapi, user: userEvent.setup() };
}

const codeField = () => screen.getByRole('group', { name: 'Device code' });
const codeSlots = () => within(codeField()).getAllByRole<HTMLInputElement>('textbox');
const enteredCode = () =>
  codeSlots()
    .map(slot => slot.value)
    .join('');
const continueButton = () => screen.getByRole('button', { name: 'Continue' });
const confirmation = () => screen.findByRole('heading', { name: 'Allow TV App to access your account?' });
const lookedUp = (fapi: ReturnType<typeof serveFapi>) => fapi.oauthDevice.lookups.map(body => body.get('user_code'));
const decisions = (fapi: ReturnType<typeof serveFapi>) =>
  fapi.oauthDevice.decisions.map(body => Object.fromEntries(body.entries()));

async function typeCode(user: ReturnType<typeof userEvent.setup>, code: string) {
  await screen.findByRole('heading', { name: 'Verify a device' });
  await user.click(codeSlots()[0]);
  await user.keyboard(code);
}

function arriveWithCode() {
  visit({ user_code: 'BFWS-ZBZM' });
}

describe('OAuthDeviceVerification', () => {
  describe('entering a code', () => {
    it('splits the code into two groups of four and sends what the user types normalized', async () => {
      const { fapi, user } = await renderDeviceVerification();

      await typeCode(user, 'bfws zbzm');

      expect(codeSlots()).toHaveLength(8);
      expect(within(codeField()).getByText('-')).toBeVisible();
      expect(enteredCode()).toBe('bfwszbzm');
      await user.click(continueButton());

      await confirmation();
      expect(lookedUp(fapi)).toEqual([CODE]);
      expect(screen.getByText('View your identity')).toBeVisible();
      expect(screen.getByText('Access your email address')).toBeVisible();
      expect(screen.getByText('Confirm this request for jane@example.com')).toBeVisible();
      expect(screen.getByText('Only approve this request if you started it on your other device.')).toBeVisible();
    });

    it('spreads a pasted code across the boxes', async () => {
      const { fapi, user } = await renderDeviceVerification();

      await screen.findByRole('heading', { name: 'Verify a device' });
      await user.click(codeSlots()[0]);
      await user.paste('bfws-zbzm');

      expect(enteredCode()).toBe('bfwszbzm');
      await browserUser.keyboard('{Enter}');
      await confirmation();
      expect(lookedUp(fapi)).toEqual([CODE]);
    });

    it.each([
      ['has a digit', 'BFWS2BZM'],
      ['has a vowel', 'AEIOBCDF'],
      ['is too short', 'BFWS'],
    ])('rejects a code that %s without asking the Frontend API', async (_, code) => {
      const { fapi, user } = await renderDeviceVerification();

      await typeCode(user, code);
      await user.click(continueButton());

      expect(await screen.findByText('Enter a valid 8-character code.')).toBeVisible();
      expect(lookedUp(fapi)).toEqual([]);
    });

    it('clears the error once the user edits the code', async () => {
      const { user } = await renderDeviceVerification();

      await typeCode(user, 'BFWS');
      await user.click(continueButton());
      await screen.findByText('Enter a valid 8-character code.');
      await user.click(codeSlots()[4]);
      await user.keyboard('Z');

      expect(screen.queryByText('Enter a valid 8-character code.')).toBeNull();
    });

    it('explains an unknown code next to the field and keeps it editable', async () => {
      const { fapi, user } = await renderDeviceVerification();

      await typeCode(user, 'GHJKLMNP');
      await user.click(continueButton());

      expect(await screen.findByText("We couldn't find that code. Check it and try again.")).toBeVisible();
      expect(codeSlots().every(slot => !slot.disabled && !slot.readOnly)).toBe(true);
      expect(enteredCode()).toBe('GHJKLMNP');
      expect(lookedUp(fapi)).toEqual(['GHJKLMNP']);
    });

    it('offers another code when the lookup fails unexpectedly', async () => {
      const { user } = await renderDeviceVerification();
      const held = holdRequests('post', LOOKUP_PATH);

      await typeCode(user, CODE);
      await user.click(continueButton());
      await waitFor(() => expect(held.requests).toHaveLength(1));
      held.fail('internal_clerk_error');

      expect(await screen.findByRole('heading', { name: 'We could not verify this code' })).toBeVisible();
      expect(screen.getByText('Check your connection and try again.')).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Enter another code' }));
      expect(await screen.findByRole('heading', { name: 'Verify a device' })).toBeVisible();
    });

    it('holds Continue and the field while the code is checked', async () => {
      const { user } = await renderDeviceVerification();
      const held = holdRequests('post', LOOKUP_PATH);

      await typeCode(user, CODE);
      await user.click(continueButton());

      await waitFor(() => expect(continueButton()).toHaveAttribute('aria-busy', 'true'));
      expect(codeSlots().every(slot => slot.readOnly || slot.disabled)).toBe(true);
      held.release();
      await confirmation();
    });
  });

  describe('arriving with a code in the URL', () => {
    it('looks the code up once and skips entry', async () => {
      visit({ user_code: 'bfws -zbzm' });
      const { fapi } = await renderDeviceVerification();

      await confirmation();
      expect(lookedUp(fapi)).toEqual([CODE]);
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull());
    });

    it('keeps an invalid code editable without asking the Frontend API', async () => {
      visit({ user_code: 'AEIO-1234' });
      const { fapi } = await renderDeviceVerification();

      expect(await screen.findByText('Enter a valid 8-character code.')).toBeVisible();
      expect(enteredCode()).toBe('AEIO1234');
      expect(lookedUp(fapi)).toEqual([]);
    });
  });

  describe('confirming the request', () => {
    it('leaves offline access out of the scope list, describes private metadata in its own words, and says the user stays signed in', async () => {
      arriveWithCode();
      await renderDeviceVerification(
        signedIn({
          scopes: [
            ...DEFAULT_SCOPES,
            scope('offline_access', 'Offline access'),
            scope('private_metadata', 'Raw API description'),
          ],
        }),
      );

      await confirmation();
      const list = screen.getByRole('list', { name: 'This will allow TV App access to:' });
      expect(
        within(list)
          .getAllByRole('listitem')
          .map(item => item.textContent),
      ).toEqual([
        'View your identity',
        'Access your email address',
        'Your private metadata set by Acme, which may include sensitive information',
      ]);
      expect(screen.queryByText('Offline access')).toBeNull();
      expect(screen.queryByText('Raw API description')).toBeNull();
      expect(screen.getByText("You'll stay signed in until you sign out or revoke access.")).toBeVisible();
    });

    it('hides the scope list when offline access is the only scope', async () => {
      arriveWithCode();
      await renderDeviceVerification(signedIn({ scopes: [scope('offline_access', 'Offline access')] }));

      await confirmation();
      expect(screen.queryByRole('list', { name: 'This will allow TV App access to:' })).toBeNull();
      expect(screen.getByText("You'll stay signed in until you sign out or revoke access.")).toBeVisible();
    });

    it('leaves out the offline access notice when it is not requested', async () => {
      arriveWithCode();
      await renderDeviceVerification();

      await confirmation();
      expect(screen.queryByText(/You'll stay signed in/)).toBeNull();
    });

    it('falls back to the scope name when a scope has no description', async () => {
      arriveWithCode();
      await renderDeviceVerification(signedIn({ scopes: [scope('openid')] }));

      await confirmation();
      expect(
        within(screen.getByRole('list', { name: 'This will allow TV App access to:' })).getByText('openid'),
      ).toBeVisible();
    });

    it('names the user by phone number when they have no email address', async () => {
      arriveWithCode();
      const phoneOnly = fapiUser({
        id: 'user_2',
        phone_numbers: [fapiPhoneNumber({ id: 'idn_phone', phone_number: '+15555550100' })],
        primary_phone_number_id: 'idn_phone',
      });
      await renderDeviceVerification(
        signedIn({}, { client: fapiClient([fapiSession({ id: 'sess_2', user: phoneOnly })]) }),
      );

      await confirmation();
      expect(screen.getByText('Confirm this request for +15555550100')).toBeVisible();
    });

    it('shows the OAuth application logo beside the application logo, under the card logo', async () => {
      arriveWithCode();
      await renderDeviceVerification(
        signedIn(
          { oauth_application_logo_url: `${PIXEL}#tv` },
          { environment: fapiEnvironment({ display_config: { logo_image_url: `${PIXEL}#app` } }) },
        ),
      );

      await confirmation();
      expect(await screen.findByRole('img', { name: 'TV App' })).toHaveAttribute('src', `${PIXEL}#tv`);
      await waitFor(() => expect(screen.getAllByRole('img', { name: 'Acme' })).toHaveLength(2));
      for (const logo of screen.getAllByRole('img', { name: 'Acme' })) {
        expect(logo).toHaveAttribute('src', `${PIXEL}#app`);
      }
    });

    it('shows the OAuth application initials when it has no logo', async () => {
      arriveWithCode();
      await renderDeviceVerification(signedIn({ oauth_application_logo_url: null }));

      await confirmation();
      expect(screen.queryByRole('img', { name: 'TV App' })).toBeNull();
      expect(screen.getByText('TA')).toBeVisible();
    });
  });

  describe('approving or denying', () => {
    it.each([
      ['Approve', 'true', 'Device approved', 'You approved this request. Return to your device to continue.'],
      ['Deny', 'false', 'Access denied', 'You denied this request. Return to your device.'],
    ])('sends %s once and reports the decision', async (action, approved, title, description) => {
      arriveWithCode();
      const { fapi, user } = await renderDeviceVerification();

      await confirmation();
      await user.click(screen.getByRole('button', { name: action }));

      expect(await screen.findByRole('heading', { name: title })).toBeVisible();
      expect(screen.getByText(description)).toBeVisible();
      expect(decisions(fapi)).toEqual([{ user_code: CODE, approved }]);
      expect(fapi.oauthDevice.requests[0]?.info.status).toBe(approved === 'true' ? 'approved' : 'denied');
    });

    it.each([
      ['Approve', 'Deny', 'Device approved'],
      ['Deny', 'Approve', 'Access denied'],
    ])('shows only %s as pending and locks %s', async (action, other, title) => {
      arriveWithCode();
      const { user } = await renderDeviceVerification();

      await confirmation();
      const held = holdRequests('post', DECISION_PATH);
      await user.click(screen.getByRole('button', { name: action }));

      await waitFor(() => expect(screen.getByRole('button', { name: action })).toHaveAttribute('aria-busy', 'true'));
      expect(screen.getByRole('button', { name: other })).toBeDisabled();
      expect(screen.getByRole('button', { name: other })).not.toHaveAttribute('aria-busy');
      held.release();
      expect(await screen.findByRole('heading', { name: title })).toBeVisible();
    });

    it('ignores a second decision while the first is pending', async () => {
      arriveWithCode();
      const { fapi } = await renderDeviceVerification();

      await confirmation();
      const held = holdRequests('post', DECISION_PATH);
      act(() => {
        screen.getByRole('button', { name: 'Approve' }).click();
        screen.getByRole('button', { name: 'Deny' }).click();
      });
      await waitFor(() => expect(held.requests).toHaveLength(1));
      held.release();

      expect(await screen.findByRole('heading', { name: 'Device approved' })).toBeVisible();
      expect(decisions(fapi)).toEqual([{ user_code: CODE, approved: 'true' }]);
    });

    it('reports a request decided elsewhere without claiming success', async () => {
      arriveWithCode();
      const { fapi, user } = await renderDeviceVerification();

      await confirmation();
      fapi.oauthDevice.requests = fapi.oauthDevice.requests.map(request => ({
        ...request,
        info: { ...request.info, status: 'approved' },
      }));
      await user.click(screen.getByRole('button', { name: 'Approve' }));

      expect(await screen.findByRole('heading', { name: 'This request was already completed' })).toBeVisible();
      expect(screen.getByText('It was decided elsewhere. Return to your device.')).toBeVisible();
      expect(screen.queryByText('Device approved')).toBeNull();
      await waitFor(() => expect(screen.queryAllByRole('button')).toEqual([]));
    });

    it('reports a code that expired before the decision', async () => {
      arriveWithCode();
      const { fapi, user } = await renderDeviceVerification();

      await confirmation();
      fapi.oauthDevice.requests = fapi.oauthDevice.requests.map(request => ({
        ...request,
        info: { ...request.info, expires_at: 0 },
      }));
      await user.click(screen.getByRole('button', { name: 'Deny' }));

      expect(await screen.findByRole('heading', { name: 'This code expired' })).toBeVisible();
      expect(screen.getByText('Start over on your device.')).toBeVisible();
    });

    it('reports too many attempts at decision time', async () => {
      arriveWithCode();
      const { fapi, user } = await renderDeviceVerification();

      await confirmation();
      fapi.oauthDevice.rateLimited = true;
      await user.click(screen.getByRole('button', { name: 'Approve' }));

      expect(await screen.findByRole('heading', { name: 'Too many attempts' })).toBeVisible();
      expect(screen.getByText('Wait before trying another code.')).toBeVisible();
    });

    it('offers another code after an unexpected failure', async () => {
      arriveWithCode();
      const { user } = await renderDeviceVerification();

      await confirmation();
      const held = holdRequests('post', DECISION_PATH);
      await user.click(screen.getByRole('button', { name: 'Approve' }));
      await waitFor(() => expect(held.requests).toHaveLength(1));
      held.fail('internal_clerk_error');

      expect(await screen.findByRole('heading', { name: 'We could not verify this code' })).toBeVisible();
      expect(screen.getByText('Check your connection and try again.')).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Enter another code' }));

      expect(await screen.findByRole('heading', { name: 'Verify a device' })).toBeVisible();
      expect(enteredCode()).toBe('');
    });

    it('logs an error Clerk has no screen for once', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      arriveWithCode();
      const { user } = await renderDeviceVerification();

      await confirmation();
      const held = holdRequests('post', DECISION_PATH);
      await user.click(screen.getByRole('button', { name: 'Approve' }));
      await waitFor(() => expect(held.requests).toHaveLength(1));
      held.fail('internal_clerk_error');

      expect(await screen.findByRole('heading', { name: 'We could not verify this code' })).toBeVisible();
      expect(log).toHaveBeenCalledOnce();
    });
  });

  describe('a code that was already used or decided', () => {
    it('keeps the application logo in place from entry to the outcome', async () => {
      const { user } = await renderDeviceVerification(
        signedIn(
          { status: 'approved' },
          { environment: fapiEnvironment({ display_config: { logo_image_url: `${PIXEL}#app` } }) },
        ),
      );

      await typeCode(user, CODE);
      const logo = await screen.findByRole('img', { name: 'Acme' });
      await user.click(continueButton());

      expect(await screen.findByRole('heading', { name: "You've approved this" })).toBeVisible();
      expect(screen.getByRole('img', { name: 'Acme' })).toBe(logo);
    });

    it.each([
      ['approved', "You've approved this", 'Return to your device to continue.'],
      ['denied', 'This request was denied', 'Start over on your device if you want to try again.'],
      ['consumed', 'This code has already been used', 'Your device is authorized. You can close this window.'],
    ] as const)('reports a %s code without an action', async (status, title, description) => {
      arriveWithCode();
      const { fapi } = await renderDeviceVerification(signedIn({ status }));

      expect(await screen.findByRole('heading', { name: title })).toBeVisible();
      expect(screen.getByText(description)).toBeVisible();
      expect(screen.queryByText('Device approved')).toBeNull();
      await waitFor(() => expect(screen.queryAllByRole('button')).toEqual([]));
      expect(decisions(fapi)).toEqual([]);
    });

    it.each<[string, FakeFapiSeed, string, string]>([
      ['an expired code', signedIn({ expires_at: 0 }), 'This code expired', 'Start over on your device.'],
      [
        'an approved code that has since expired',
        signedIn({ status: 'approved', expires_at: 0 }),
        'This code expired',
        'Start over on your device.',
      ],
      [
        'too many attempts',
        { ...signedIn(), oauthDevice: { requests: [deviceRequest()], rateLimited: true } },
        'Too many attempts',
        'Wait before trying another code.',
      ],
    ])('reports %s without looking the code up again', async (_, seed, title, description) => {
      arriveWithCode();
      const { fapi } = await renderDeviceVerification(seed);

      expect(await screen.findByRole('heading', { name: title })).toBeVisible();
      expect(screen.getByText(description)).toBeVisible();
      expect(lookedUp(fapi)).toEqual([CODE]);
      await waitFor(() => expect(screen.queryAllByRole('button')).toEqual([]));
    });

    it('offers another code when the Frontend API reports a status it does not know', async () => {
      const revoked = { ...fapiOAuthDeviceVerificationInfo(), status: 'revoked' };
      const { user } = await renderDeviceVerification();
      worker.use(http.post(fapiUrl(LOOKUP_PATH), () => HttpResponse.json({ response: revoked, client: null })));

      await typeCode(user, CODE);
      await user.click(continueButton());

      expect(await screen.findByRole('heading', { name: 'We could not verify this code' })).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Enter another code' }));
      expect(await screen.findByRole('heading', { name: 'Verify a device' })).toBeVisible();
    });
  });

  describe('organization', () => {
    const readsOrganizations = { scopes: [...DEFAULT_SCOPES, scope('user:org:read', 'Access your organizations')] };

    it('asks which organization to approve for and defaults to the last active one', async () => {
      arriveWithCode();
      const { fapi, user } = await renderDeviceVerification(signedIn(readsOrganizations, {}, globex.id));

      await confirmation();
      expect(screen.getByRole('combobox', { name: /^Grant access for:/ })).toHaveTextContent('Globex');
      await user.click(screen.getByRole('button', { name: 'Approve' }));

      await screen.findByRole('heading', { name: 'Device approved' });
      expect(decisions(fapi)).toEqual([{ user_code: CODE, approved: 'true', organization_id: 'org_2' }]);
    });

    it('approves for the organization the user picks', async () => {
      arriveWithCode();
      const { fapi, user } = await renderDeviceVerification(signedIn(readsOrganizations, {}, globex.id));

      await confirmation();
      await user.click(screen.getByRole('combobox', { name: /^Grant access for:/ }));
      await user.click(await screen.findByRole('option', { name: 'Acme Corp' }));
      await user.click(screen.getByRole('button', { name: 'Approve' }));

      await screen.findByRole('heading', { name: 'Device approved' });
      expect(decisions(fapi)).toEqual([{ user_code: CODE, approved: 'true', organization_id: 'org_1' }]);
    });

    it('falls back to the first membership when no organization is active', async () => {
      arriveWithCode();
      await renderDeviceVerification(signedIn(readsOrganizations));

      await confirmation();
      expect(screen.getByRole('combobox', { name: /^Grant access for:/ })).toHaveTextContent('Acme Corp');
    });

    it('does not ask when the application does not read organizations', async () => {
      arriveWithCode();
      const { fapi, user } = await renderDeviceVerification(signedIn({}, {}, globex.id));

      await confirmation();
      expect(screen.queryByRole('combobox')).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Approve' }));
      await screen.findByRole('heading', { name: 'Device approved' });
      expect(decisions(fapi)).toEqual([{ user_code: CODE, approved: 'true' }]);
    });

    it('does not ask when organizations are disabled', async () => {
      arriveWithCode();
      await renderDeviceVerification(
        signedIn(readsOrganizations, {
          environment: fapiEnvironment({ organization_settings: { enabled: false } }),
        }),
      );

      await confirmation();
      expect(screen.queryByRole('combobox')).toBeNull();
    });
  });

  describe('availability', () => {
    it('renders nothing, asks the Frontend API nothing and logs nothing when signed out', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      arriveWithCode();
      const { fapi } = await renderDeviceVerification({ oauthDevice: { requests: [deviceRequest()] } });

      await waitFor(() => expect(screen.queryByRole('heading')).toBeNull());
      expect(lookedUp(fapi)).toEqual([]);
      expect(warn).not.toHaveBeenCalledWith(expect.stringContaining(SIGNED_OUT_WARNING));
    });

    it('tells the developer why nothing renders when signed out on a development instance', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await renderDeviceVerification({
        environment: fapiEnvironment({ display_config: { instance_environment_type: 'development' } }),
        oauthDevice: { requests: [deviceRequest()] },
      });

      expect(warn).toHaveBeenCalledWith(expect.stringContaining(SIGNED_OUT_WARNING));
      expect(screen.queryByRole('heading')).toBeNull();
    });

    it('renders the fallback until Clerk loads', async () => {
      serveFapi(signedIn());
      const held = holdRequests('get', '/v1/environment');
      const rendering = renderWithClerk(<OAuthDeviceVerification fallback={<p>Waiting for Clerk</p>} />);

      expect(await screen.findByText('Waiting for Clerk')).toBeVisible();
      held.release();
      await rendering;
      expect(await screen.findByRole('heading', { name: 'Verify a device' })).toBeVisible();
      expect(screen.queryByText('Waiting for Clerk')).toBeNull();
    });
  });
});
