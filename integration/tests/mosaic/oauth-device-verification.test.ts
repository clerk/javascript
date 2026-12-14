import { parsePublishableKey } from '@clerk/shared/keys';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { FakeUser } from '../../testUtils';
import { createTestUtils, testAgainstRunningApps } from '../../testUtils';

type DeviceAuthorization = { device_code: string; user_code: string };

testAgainstRunningApps({ withPattern: ['next.appRouterMosaic.withEmailCodes'] })(
  'Mosaic OAuthDeviceVerification @mosaic',
  ({ app }) => {
    test.describe.configure({ mode: 'serial' });

    let fakeUser: FakeUser;
    let oauthApp: { id: string; client_id: string; name: string };
    const cleanups: Array<() => Promise<unknown>> = [];

    const path = '/oauth-device-verification';
    const frontendApi = () =>
      `https://${parsePublishableKey(app.env.publicVariables.get('CLERK_PUBLISHABLE_KEY'), { fatal: true }).frontendApi}`;

    async function backendApi(method: string, pathname: string, body?: unknown) {
      const apiUrl = app.env.privateVariables.get('CLERK_API_URL') || 'https://api.clerk.com';
      const response = await fetch(new URL(`/v1${pathname}`, apiUrl), {
        method,
        headers: {
          Authorization: `Bearer ${app.env.privateVariables.get('CLERK_SECRET_KEY')}`,
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      expect(response.ok, `${method} ${pathname} returned ${response.status}`).toBe(true);
      return response.json();
    }

    async function frontendForm(pathname: string, fields: Record<string, string>) {
      return fetch(new URL(pathname, frontendApi()), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(fields),
      });
    }

    async function startDeviceFlow(): Promise<DeviceAuthorization> {
      const response = await frontendForm('/oauth/device_authorization', {
        client_id: oauthApp.client_id,
        scope: 'profile email',
      });
      expect(response.ok).toBe(true);
      return response.json();
    }

    async function pollToken(deviceCode: string) {
      const response = await frontendForm('/oauth/token', {
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        device_code: deviceCode,
        client_id: oauthApp.client_id,
      });
      return response.json();
    }

    test.beforeAll(async () => {
      const u = await createTestUtils({ app });
      fakeUser = u.services.users.createFakeUser(test);
      cleanups.push(() => fakeUser.deleteIfExists());
      await u.services.users.createBapiUser(fakeUser);
      oauthApp = await backendApi('POST', '/oauth_applications', {
        name: `Mosaic OAuthDeviceVerification ${Date.now()}`,
        scopes: 'profile email',
        public: true,
        device_authorization_grant_enabled: true,
      });
      cleanups.push(() => backendApi('DELETE', `/oauth_applications/${oauthApp.id}`));
    });

    test.afterAll(async () => {
      const results = await Promise.allSettled(cleanups.map(cleanup => cleanup()));
      await app.teardown();
      const failures = results.flatMap(result => (result.status === 'rejected' ? [result.reason] : []));
      if (failures.length > 0) {
        throw new AggregateError(failures, 'Mosaic OAuthDeviceVerification cleanup failed');
      }
    });

    const confirmation = (page: Page) =>
      page.getByRole('heading', { name: `Allow ${oauthApp.name} to access your account?` });

    async function signIn({ page, context }: { page: Page; context: BrowserContext }) {
      const u = await createTestUtils({ app, page, context });
      await u.po.signIn.goTo();
      await u.po.signIn.signInWithEmailAndInstantPassword({ email: fakeUser.email, password: fakeUser.password });
      await u.po.expect.toBeSignedIn();
      return u;
    }

    test('renders nothing when signed out', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });
      await u.page.goToRelative(path);
      await u.page.waitForClerkJsLoaded();
      await expect(page.getByText('device-verification-loading')).toHaveCount(0);

      await expect(page.locator('.cl-card-root')).toHaveCount(0);
    });

    test('rejects a malformed code without looking it up', async ({ page, context }) => {
      const u = await signIn({ page, context });
      await u.page.goToRelative(path);
      await expect(page.getByRole('heading', { name: 'Verify a device' })).toBeVisible();
      let lookups = 0;
      page.on('request', request => {
        if (new URL(request.url()).pathname.includes('/oauth/device')) {
          lookups += 1;
        }
      });

      await page.getByRole('textbox', { name: 'Device code' }).fill('BCD1');
      await page.getByRole('button', { name: 'Continue' }).click();

      await expect(page.getByText('Enter a valid 8-character code.')).toBeVisible();
      expect(lookups).toBe(0);
    });

    test('approves a code the user types, and the device receives a token', async ({ page, context }) => {
      const { device_code, user_code } = await startDeviceFlow();
      const u = await signIn({ page, context });
      await u.page.goToRelative(path);
      const field = page.getByRole('textbox', { name: 'Device code' });

      await field.click();
      await page.keyboard.type(user_code.replace('-', '').toLowerCase());
      await expect(field).toHaveValue(user_code.replace('-', ''));
      await page.getByRole('button', { name: 'Continue' }).click();
      await expect(confirmation(page)).toBeVisible();
      await page.getByRole('button', { name: 'Approve' }).click();

      await expect(page.getByRole('heading', { name: 'Device approved' })).toBeVisible();
      const token = await pollToken(device_code);
      expect(token.access_token).toBeTruthy();
    });

    test('denies a code from the URL, and the device is refused', async ({ page, context }) => {
      const { device_code, user_code } = await startDeviceFlow();
      const u = await signIn({ page, context });
      await u.page.goToRelative(path, { searchParams: new URLSearchParams({ user_code }) });
      await expect(confirmation(page)).toBeVisible();

      await page.getByRole('button', { name: 'Deny' }).click();

      await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
      const token = await pollToken(device_code);
      expect(token.error).toBe('access_denied');
    });

    test('shows that a code was already used', async ({ page, context }) => {
      const { device_code, user_code } = await startDeviceFlow();
      const u = await signIn({ page, context });
      await u.page.goToRelative(path, { searchParams: new URLSearchParams({ user_code }) });
      await page.getByRole('button', { name: 'Approve' }).click();
      await expect(page.getByRole('heading', { name: 'Device approved' })).toBeVisible();
      expect((await pollToken(device_code)).access_token).toBeTruthy();

      await u.page.goToRelative(path, { searchParams: new URLSearchParams({ user_code }) });

      await expect(page.getByRole('heading', { name: 'This code has already been used' })).toBeVisible();
    });
  },
);
