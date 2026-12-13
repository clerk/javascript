import { createClerkClient } from '@clerk/backend';
import { expect, test } from '@playwright/test';

import { resolveInstanceKeys } from '../../presets/envs';
import type { FakeUserWithEmail } from '../../testUtils';
import { createTestUtils, testAgainstRunningApps } from '../../testUtils';
import { withRetry } from '../../testUtils/retryableClerkClient';
import { createUserService } from '../../testUtils/usersService';

testAgainstRunningApps({ withPattern: ['next.appRouterMosaic.withLegalConsent'] })(
  'Mosaic SignUp @mosaic',
  ({ app }) => {
    test.describe.configure({ mode: 'serial' });

    const providerUsers: FakeUserWithEmail[] = [];

    const createProviderUser = async () => {
      const providerKeys = await resolveInstanceKeys('oauth-provider');
      const users = createUserService(
        withRetry(createClerkClient({ secretKey: providerKeys.sk, publishableKey: providerKeys.pk })),
      );
      const providerUser = users.createFakeUser(test, { withEmail: true, withUsername: true }) as FakeUserWithEmail;
      await users.createBapiUser(providerUser);
      providerUsers.push(providerUser);
      return providerUser;
    };

    test.afterAll(async () => {
      const u = await createTestUtils({ app });
      for (const providerUser of providerUsers) {
        await providerUser.deleteIfExists();
        await u.services.users.deleteIfExists({ email: providerUser.email });
      }
      await app.teardown();
    });

    test('finishes on the continue screen when a new user comes back from an OAuth provider', async ({
      page,
      context,
    }) => {
      const providerUser = await createProviderUser();
      const u = await createTestUtils({ app, page, context });
      await u.page.goToRelative('/sign-up');

      await u.page.getByRole('button', { name: /E2E OAuth Provider/ }).click();
      await u.page.getByText(/Sign in to .*oauth-provider/).waitFor();
      await u.po.signIn.setIdentifier(providerUser.email);
      await u.po.signIn.continue();
      await u.po.signIn.enterTestOtpCode();

      await u.page.waitForURL(url => url.pathname === '/sign-up/continue');
      await expect(u.page.getByRole('heading', { name: 'Legal consent' })).toBeVisible();
      await expect(u.page.locator('.cl-signUp-root')).toHaveCount(0);
      await u.page.getByRole('checkbox', { name: /I agree to the/ }).check();
      await u.page.getByRole('button', { name: 'Continue', exact: true }).click();

      await u.page.waitForURL(url => !url.pathname.startsWith('/sign-up'));
      await u.po.expect.toBeSignedIn();
    });

    test('finishes on the continue screen when a new user leaves the legacy SignIn for an OAuth provider', async ({
      page,
      context,
    }) => {
      const providerUser = await createProviderUser();
      const u = await createTestUtils({ app, page, context });
      await u.po.signIn.goTo();

      await u.page.getByRole('button', { name: /E2E OAuth Provider/ }).click();
      await u.page.getByText(/Sign in to .*oauth-provider/).waitFor();
      await u.po.signIn.setIdentifier(providerUser.email);
      await u.po.signIn.continue();
      await u.po.signIn.enterTestOtpCode();

      await u.page.waitForURL(url => url.pathname === '/sign-up/continue' && url.hash === '');
      await expect(u.page.getByRole('heading', { name: 'Legal consent' })).toBeVisible();
      await expect(u.page.locator('.cl-signUp-root')).toHaveCount(0);
      await u.page.getByRole('checkbox', { name: /I agree to the/ }).check();
      await u.page.getByRole('button', { name: 'Continue', exact: true }).click();

      await u.page.waitForURL(url => !url.pathname.startsWith('/sign-up') && !url.pathname.startsWith('/sign-in'));
      await u.po.expect.toBeSignedIn();
    });
  },
);
