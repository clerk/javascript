import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { hash } from '../../models/helpers';
import type { FakeUser } from '../../testUtils';
import { createTestUtils, testAgainstRunningApps } from '../../testUtils';

const path = '/preview-sign-in';

const enterPassword = async (page: Page, user: FakeUser) => {
  await page.getByRole('textbox', { name: /^Email address/ }).fill(user.email);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.waitForURL(url => url.pathname === `${path}/factor-one`);
  await expect(page.getByRole('heading', { name: 'Enter your password' })).toBeVisible();
  await page
    .locator('input')
    .and(page.getByLabel('Password', { exact: true }))
    .fill(user.password);
};

testAgainstRunningApps({ withPattern: ['next.appRouterMosaic.withEmailCodes'] })('Mosaic SignIn @mosaic', ({ app }) => {
  test.describe.configure({ mode: 'serial' });

  let fakeUser: FakeUser;

  test.beforeAll(async () => {
    const u = await createTestUtils({ app });
    fakeUser = u.services.users.createFakeUser(test);
    await u.services.users.createBapiUser(fakeUser);
  });

  test.afterAll(async () => {
    await fakeUser.deleteIfExists();
    await app.teardown();
  });

  test('signs in with a password, with each screen on its own route, and lands on redirect_url', async ({
    page,
    context,
  }) => {
    const u = await createTestUtils({ app, page, context });
    const redirectUrl = new URL('/user-profile', app.serverUrl).toString();
    await u.page.goToRelative(path, { searchParams: new URLSearchParams({ redirect_url: redirectUrl }) });

    await enterPassword(page, fakeUser);
    await expect(page.locator('.cl-signIn-root')).toHaveCount(0);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await page.waitForURL(url => url.pathname === '/user-profile');
    await u.po.expect.toBeSignedIn();
  });

  test('signs in with an email code instead of the password', async ({ page, context }) => {
    const u = await createTestUtils({ app, page, context });
    await u.page.goToRelative(path);

    await enterPassword(page, fakeUser);
    await page.getByRole('button', { name: 'Use another method' }).click();
    await page.getByRole('button', { name: /^Email code to/ }).click();
    await expect(page.getByRole('button', { name: /^Resend \(\d+\)$/ })).toBeVisible();
    await page.getByRole('textbox', { name: 'Verification code' }).click();
    await page.keyboard.type('424242');

    await page.waitForURL(url => !url.pathname.startsWith(path));
    await u.po.expect.toBeSignedIn();
  });
});

testAgainstRunningApps({ withPattern: ['next.appRouterMosaic.withSessionTasks'] })(
  'Mosaic SignIn with a session task @mosaic',
  ({ app }) => {
    let fakeUser: FakeUser;
    let userId: string;

    test.beforeAll(async () => {
      const u = await createTestUtils({ app });
      fakeUser = u.services.users.createFakeUser(test);
      userId = (await u.services.users.createBapiUser(fakeUser)).id;
    });

    test.afterAll(async () => {
      const u = await createTestUtils({ app });
      const { data } = await u.services.clerk.users.getOrganizationMembershipList({ userId });
      await Promise.all(
        data.map(({ organization }) => u.services.clerk.organizations.deleteOrganization(organization.id)),
      );
      await fakeUser.deleteIfExists();
      await app.teardown();
    });

    test('creates an organization in the card, then opens a page that auth.protect() guards', async ({
      page,
      context,
    }) => {
      const u = await createTestUtils({ app, page, context });
      const redirectUrl = new URL('/page-protected', app.serverUrl).toString();
      await u.page.goToRelative(path, { searchParams: new URLSearchParams({ redirect_url: redirectUrl }) });

      await enterPassword(page, fakeUser);
      await page.getByRole('button', { name: 'Continue', exact: true }).click();

      await page.waitForURL(url => url.pathname === `${path}/tasks/choose-organization`);
      await page.getByRole('textbox', { name: 'Name', exact: true }).fill(`Mosaic ${hash()}`);
      await page.getByRole('button', { name: 'Create organization', exact: true }).click();

      await page.waitForURL(url => url.pathname === '/page-protected');
      await expect(page.getByText('Protected Page')).toBeVisible();
      await u.po.expect.toHaveResolvedTask();
    });
  },
);
