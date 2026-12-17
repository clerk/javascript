import { expect, test } from '@playwright/test';

import type { FakeUserWithEmail } from '../../testUtils';
import { createTestUtils, testAgainstRunningApps } from '../../testUtils';

testAgainstRunningApps({ withPattern: ['next.appRouterMosaic.withEmailCodes'] })(
  'Mosaic SignUp with an email code @mosaic',
  ({ app }) => {
    test.describe.configure({ mode: 'serial' });

    const newUsers: FakeUserWithEmail[] = [];

    test.afterAll(async () => {
      for (const newUser of newUsers) {
        await newUser.deleteIfExists();
      }
      await app.teardown();
    });

    test('signs a new user up with an email code, with each screen on its own route', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });
      const newUser = u.services.users.createFakeUser(test, { withEmail: true }) as FakeUserWithEmail;
      newUsers.push(newUser);
      await u.page.goToRelative('/sign-up');

      await u.page.getByRole('textbox', { name: 'Email address' }).fill(newUser.email);
      await u.page
        .locator('input')
        .and(u.page.getByLabel('Password', { exact: true }))
        .fill(newUser.password);
      await u.page.getByRole('button', { name: 'Continue', exact: true }).click();

      await u.page.waitForURL(url => url.pathname === '/sign-up/verify-email-address');
      await expect(u.page.getByRole('heading', { name: 'Verify your email' })).toBeVisible();
      await expect(u.page.locator('.cl-signUp-root')).toHaveCount(0);
      await expect(u.page.getByRole('button', { name: /^Resend \(\d+\)$/ })).toBeVisible();
      await u.page.getByRole('textbox', { name: 'Verification code' }).click();
      await u.page.keyboard.type('424242');

      await u.page.waitForURL(url => !url.pathname.startsWith('/sign-up'));
      await u.po.expect.toBeSignedIn();
    });

    test('lands on the redirect_url the legacy SignIn passes in its Sign up link', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });
      const newUser = u.services.users.createFakeUser(test, { withEmail: true }) as FakeUserWithEmail;
      newUsers.push(newUser);
      const redirectUrl = new URL('/user-profile', app.serverUrl).toString();
      await u.po.signIn.goTo({ searchParams: new URLSearchParams({ redirect_url: redirectUrl }) });

      await u.page.getByRole('link', { name: 'Sign up' }).click();

      await u.page.waitForURL(
        url => url.pathname === '/sign-up' && url.hash === '' && url.searchParams.get('redirect_url') === redirectUrl,
      );
      await u.page.getByRole('textbox', { name: 'Email address' }).fill(newUser.email);
      await u.page
        .locator('input')
        .and(u.page.getByLabel('Password', { exact: true }))
        .fill(newUser.password);
      await u.page.getByRole('button', { name: 'Continue', exact: true }).click();
      await expect(u.page.getByRole('button', { name: /^Resend \(\d+\)$/ })).toBeVisible();
      await u.page.getByRole('textbox', { name: 'Verification code' }).click();
      await u.page.keyboard.type('424242');

      await u.page.waitForURL(url => url.pathname === '/user-profile');
      await u.po.expect.toBeSignedIn();
    });
  },
);
