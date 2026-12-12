import { createHash } from 'node:crypto';

import type { OAuthApplication, Organization, User } from '@clerk/backend';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { FakeUserWithEmail } from '../../testUtils';
import { createTestUtils, testAgainstRunningApps } from '../../testUtils';

type OAuthTokens = { access_token: string; refresh_token: string; scope: string };

testAgainstRunningApps({ withPattern: ['next.appRouterMosaic.withEmailCodes'] })(
  'Mosaic OAuthConsent @mosaic',
  ({ app }) => {
    test.describe.configure({ mode: 'serial' });

    let fakeUser: FakeUserWithEmail;
    let user: User;
    let organization: Organization;
    let otherOrganization: Organization;
    let oauthApp: OAuthApplication;
    const cleanups: Array<() => Promise<unknown>> = [];

    const path = '/oauth-consent';
    const state = 'mosaic-consent-state';
    const codeVerifier = 'mosaic-consent-code-verifier-0123456789abcdef';
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    const redirectUri = () => new URL('/oauth-consent/callback', app.serverUrl).toString();

    test.beforeAll(async () => {
      const u = await createTestUtils({ app });
      fakeUser = u.services.users.createFakeUser(test, { withEmail: true }) as FakeUserWithEmail;
      cleanups.push(() => fakeUser.deleteIfExists());
      user = await u.services.users.createBapiUser(fakeUser);
      organization = await u.services.clerk.organizations.createOrganization({
        name: `Mosaic OAuthConsent ${Date.now()}`,
        createdBy: user.id,
      });
      cleanups.push(() => u.services.clerk.organizations.deleteOrganization(organization.id));
      otherOrganization = await u.services.clerk.organizations.createOrganization({
        name: `Mosaic OAuthConsent Other ${Date.now()}`,
        createdBy: user.id,
      });
      cleanups.push(() => u.services.clerk.organizations.deleteOrganization(otherOrganization.id));
      oauthApp = await u.services.clerk.oauthApplications.create({
        name: `Mosaic OAuthConsent ${Date.now()}`,
        redirectUris: [redirectUri()],
        scopes: 'profile email user:org:read',
      });
      cleanups.push(() => u.services.clerk.oauthApplications.delete(oauthApp.id));
    });

    test.afterAll(async () => {
      const results = await Promise.allSettled(cleanups.map(cleanup => cleanup()));
      await app.teardown();
      const failures = results.flatMap(result => (result.status === 'rejected' ? [result.reason] : []));
      if (failures.length > 0) {
        throw new AggregateError(failures, 'Mosaic OAuthConsent cleanup failed');
      }
    });

    function authorizeParams(scope = 'profile email') {
      return new URLSearchParams({
        client_id: oauthApp.clientId,
        redirect_uri: redirectUri(),
        scope,
        response_type: 'code',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
      });
    }

    const heading = (page: Page) =>
      page.getByRole('heading', { name: new RegExp(`^${oauthApp.name} would like to access your .+ account$`) });

    async function signIn({ page, context }: { page: Page; context: BrowserContext }) {
      const u = await createTestUtils({ app, page, context });
      await u.po.signIn.goTo();
      await u.po.signIn.signInWithEmailAndInstantPassword({ email: fakeUser.email, password: fakeUser.password });
      await u.po.expect.toBeSignedIn();
      return u;
    }

    async function waitForCallback(page: Page) {
      await page.waitForURL(url => url.pathname === '/oauth-consent/callback');
      return new URL(page.url()).searchParams;
    }

    async function requestToken(fields: Record<string, string>): Promise<OAuthTokens> {
      if (!oauthApp.clientSecret) {
        throw new Error('The OAuth application has no client secret');
      }
      const response = await fetch(oauthApp.tokenFetchUrl, {
        method: 'POST',
        redirect: 'error',
        body: new URLSearchParams({
          client_id: oauthApp.clientId,
          client_secret: oauthApp.clientSecret,
          ...fields,
        }),
      });
      expect(response.status, fields.grant_type).toBe(200);
      return response.json();
    }

    async function exchangeCallbackCode(page: Page) {
      const params = await waitForCallback(page);
      const code = params.get('code');
      if (!code) {
        throw new Error('The OAuth callback has no authorization code');
      }
      expect(params.get('state')).toBe(state);
      return requestToken({
        grant_type: 'authorization_code',
        code,
        code_verifier: codeVerifier,
        redirect_uri: redirectUri(),
      });
    }

    async function getUserInfo(accessToken: string) {
      const response = await fetch(oauthApp.userInfoUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
        redirect: 'error',
      });
      expect(response.status, 'UserInfo').toBe(200);
      const info = await response.json();
      expect(info.sub).toBe(user.id);
      expect(info.given_name).toBe(fakeUser.firstName);
      return info;
    }

    async function expectProfileOnly(token: OAuthTokens) {
      expect(token.scope.split(' ').sort()).toEqual(['offline_access', 'profile']);
      const info = await getUserInfo(token.access_token);
      expect(info).not.toHaveProperty('email');
      expect(info).not.toHaveProperty('email_verified');
    }

    test('renders nothing when signed out', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });
      await u.page.goToRelative(path, { searchParams: authorizeParams() });
      await u.page.waitForClerkJsLoaded();
      await expect(page.getByText('consent-loading')).toHaveCount(0);

      await expect(page.locator('.cl-card-root')).toHaveCount(0);
    });

    test('shows an error without a client ID', async ({ page, context }) => {
      const u = await signIn({ page, context });
      const params = authorizeParams();
      params.delete('client_id');
      await u.page.goToRelative(path, { searchParams: params });

      await expect(page.getByText('The client ID is missing.')).toBeVisible();
    });

    test('shows the OAuth application and the requested scopes', async ({ page, context }) => {
      const u = await signIn({ page, context });
      await u.page.goToRelative(path, { searchParams: authorizeParams() });

      await expect(heading(page)).toBeVisible();
      await expect(
        page.getByRole('list', { name: /^This will allow .+ access to:$/ }).getByRole('listitem'),
      ).toHaveCount(2);
    });

    test('returns the approved email in UserInfo after exchanging the callback code', async ({ page, context }) => {
      const u = await signIn({ page, context });
      await u.page.goToRelative(path, { searchParams: authorizeParams() });
      await expect(heading(page)).toBeVisible();

      await page.getByRole('button', { name: 'Allow' }).click();

      const token = await exchangeCallbackCode(page);
      expect(token.scope.split(' ').sort()).toEqual(['email', 'offline_access', 'profile']);
      const info = await getUserInfo(token.access_token);
      expect(info.email).toBe(fakeUser.email);
      expect(info.email_verified).toBe(true);
    });

    test('redirects with access_denied and the state when the user denies access', async ({ page, context }) => {
      const u = await signIn({ page, context });
      await u.page.goToRelative(path, { searchParams: authorizeParams() });
      await expect(heading(page)).toBeVisible();

      await page.getByRole('button', { name: 'Deny' }).click();

      const params = await waitForCallback(page);
      expect(params.get('error')).toBe('access_denied');
      expect(params.get('state')).toBe(state);
    });

    test('grants access for every organization the user picks', async ({ page, context }) => {
      const u = await signIn({ page, context });
      await page.evaluate(orgId => window.Clerk?.setActive({ organization: orgId }), organization.id);
      await page.waitForFunction(orgId => window.Clerk?.session?.lastActiveOrganizationId === orgId, organization.id);
      const consentInfoResponse = page.waitForResponse(
        response =>
          response.request().method() === 'GET' &&
          new URL(response.url()).pathname.endsWith(`/me/oauth/consent/${oauthApp.clientId}`),
      );
      await u.page.goToRelative(path, { searchParams: authorizeParams('profile email user:org:read') });
      const consentInfoResult = await consentInfoResponse;
      expect(consentInfoResult.ok()).toBe(true);
      const consentInfo = await consentInfoResult.json();
      const maxOrganizations = (consentInfo.response ?? consentInfo).max_organizations;
      test.skip(
        !Number.isInteger(maxOrganizations) || maxOrganizations <= 1,
        'The instance allows only one organization per consent',
      );
      await expect(heading(page)).toBeVisible();
      const picker = page.getByRole('combobox', { name: /^Grant access for:/ });
      await expect(picker).toHaveText(organization.name);

      await picker.click();
      await page.getByRole('option', { name: otherOrganization.name }).click();
      await page.keyboard.press('Escape');
      await expect(picker).toHaveText('2 organizations');

      const consentRequest = page.waitForRequest(
        request => request.method() === 'POST' && request.url().includes(`/me/oauth/consent/`),
      );
      await page.getByRole('button', { name: 'Allow' }).click();

      const posted = new URLSearchParams((await consentRequest).postData() ?? '');
      expect(posted.getAll('organization_id')).toEqual([`${organization.id} ${otherOrganization.id}`]);
      const params = await waitForCallback(page);
      expect(params.get('code')).toBeTruthy();
      expect(params.get('state')).toBe(state);
    });

    test('keeps unchecked email out of UserInfo before and after refresh', async ({ page, context }) => {
      const u = await signIn({ page, context });
      await u.page.goToRelative(path, { searchParams: authorizeParams('profile email') });
      await expect(heading(page)).toBeVisible();

      await page.getByRole('checkbox', { name: 'Your email address' }).uncheck();

      const consentRequest = page.waitForRequest(
        request => request.method() === 'POST' && request.url().includes(`/me/oauth/consent/`),
      );
      await page.getByRole('button', { name: 'Allow' }).click();

      const posted = new URLSearchParams((await consentRequest).postData() ?? '');
      expect(posted.getAll('scope')).toEqual(['profile']);

      const token = await exchangeCallbackCode(page);
      await expectProfileOnly(token);
      expect(token.refresh_token).toBeTruthy();
      const refreshed = await requestToken({ grant_type: 'refresh_token', refresh_token: token.refresh_token });
      await expectProfileOnly(refreshed);
    });

    test('grants no organization when the user unchecks organization access', async ({ page, context }) => {
      const u = await signIn({ page, context });
      await u.page.goToRelative(path, { searchParams: authorizeParams('profile email user:org:read') });
      await expect(heading(page)).toBeVisible();
      const picker = page.getByRole('combobox', { name: /^Grant access for:/ });
      await expect(picker).toBeVisible();

      await page.getByRole('checkbox', { name: 'Your organization membership information' }).uncheck();
      await expect(picker).toHaveCount(0);

      const consentRequest = page.waitForRequest(
        request => request.method() === 'POST' && request.url().includes(`/me/oauth/consent/`),
      );
      await page.getByRole('button', { name: 'Allow' }).click();

      const posted = new URLSearchParams((await consentRequest).postData() ?? '');
      expect(posted.getAll('scope')).toEqual(['profile email']);
      expect(posted.has('organization_id')).toBe(false);
      const params = await waitForCallback(page);
      expect(params.get('code')).toBeTruthy();
      expect(params.get('state')).toBe(state);
    });
  },
);
