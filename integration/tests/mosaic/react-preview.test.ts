import { expect, test } from '@playwright/test';

import type { FakeUser, FakeUserWithEmail } from '../../testUtils';
import { createTestUtils, testAgainstRunningApps } from '../../testUtils';

testAgainstRunningApps({ withPattern: ['react.vite.withEmailCodes'] })('@clerk/react/preview @mosaic', ({ app }) => {
  test.describe.configure({ mode: 'serial' });

  let fakeUser: FakeUser;
  let newUser: FakeUserWithEmail | undefined;

  test.beforeAll(async () => {
    const u = await createTestUtils({ app });
    fakeUser = u.services.users.createFakeUser(test);
    await u.services.users.createBapiUser(fakeUser);
  });

  test.afterAll(async () => {
    await fakeUser.deleteIfExists();
    await newUser?.deleteIfExists();
    await app.teardown();
  });

  test('renders a styled UserButton and opens its menu', async ({ page, context }) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));
    const u = await createTestUtils({ app, page, context });
    await u.po.signIn.goTo();
    await u.po.signIn.signInWithEmailAndInstantPassword({ email: fakeUser.email, password: fakeUser.password });
    await u.page.goToRelative('/preview-user-button');
    await u.po.expect.toBeSignedIn();

    const pageColor = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--cl-color-page').trim(),
    );
    expect(pageColor).not.toBe('');

    const trigger = page.getByRole('button', { name: /^Open account menu for / });
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(page.getByRole('dialog', { name: 'Account' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('signs in with SignIn and leaves the URL alone', async ({ page, context }) => {
    const u = await createTestUtils({ app, page, context });
    await u.page.goToRelative('/preview-sign-in');

    await page.getByRole('textbox', { name: /^Email address/ }).fill(fakeUser.email);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Enter your password' })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/preview-sign-in');
    await page
      .locator('input')
      .and(page.getByLabel('Password', { exact: true }))
      .fill(fakeUser.password);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await u.po.expect.toBeSignedIn();
  });

  test('signs a new user up with SignUp and leaves the URL alone', async ({ page, context }) => {
    const u = await createTestUtils({ app, page, context });
    newUser = u.services.users.createFakeUser(test, { withEmail: true }) as FakeUserWithEmail;
    await u.page.goToRelative('/preview-sign-up');

    await page.getByRole('textbox', { name: 'Email address' }).fill(newUser.email);
    await page
      .locator('input')
      .and(page.getByLabel('Password', { exact: true }))
      .fill(newUser.password);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/preview-sign-up');
    await page.getByRole('textbox', { name: 'Verification code' }).click();
    await page.keyboard.type('424242');

    await u.po.expect.toBeSignedIn();
  });
});
