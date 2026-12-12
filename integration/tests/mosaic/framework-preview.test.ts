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
  },
);
