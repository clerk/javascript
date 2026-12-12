import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { FakeUser } from '../../testUtils';
import { createTestUtils, testAgainstRunningApps } from '../../testUtils';

testAgainstRunningApps({ withPattern: ['react-router.node', 'tanstack.react-start'] })(
  'framework /preview entry points @mosaic',
  ({ app }) => {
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

    async function signInAndOpen({ page, context }: { page: Page; context: BrowserContext }, path: string) {
      const errors: string[] = [];
      page.on('pageerror', err => errors.push(err.message));
      const u = await createTestUtils({ app, page, context });
      await page.setViewportSize({ width: 1280, height: 800 });
      await u.po.signIn.goTo();
      await u.po.signIn.signInWithEmailAndInstantPassword({ email: fakeUser.email, password: fakeUser.password });
      await u.page.goToRelative(path);
      await u.po.expect.toBeSignedIn();
      const pageColor = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--cl-color-page').trim(),
      );
      expect(pageColor).not.toBe('');
      return errors;
    }

    test('renders a styled Switcher and opens its menu', async ({ page, context }) => {
      const errors = await signInAndOpen({ page, context }, '/preview-switcher');

      const trigger = page.getByRole('button', { name: /^Open account menu for / });
      await expect(trigger).toBeVisible();
      await trigger.click();
      await expect(page.getByRole('dialog', { name: 'Account' })).toBeVisible();
      expect(errors).toEqual([]);
    });

    test('renders Profile and moves between its pages', async ({ page, context }) => {
      const errors = await signInAndOpen({ page, context }, '/preview-profile');
      const tab = (name: string) => page.getByRole('navigation').getByRole('tab', { name, exact: true });

      await expect(tab('Account')).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByText(fakeUser.email)).toBeVisible();
      await tab('Security').click();
      await expect(tab('Security')).toHaveAttribute('aria-selected', 'true');
      expect(errors).toEqual([]);
    });
  },
);
