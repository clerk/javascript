import { expect, test } from '@playwright/test';

import type { FakeUser } from '../../testUtils';
import { createTestUtils, testAgainstRunningApps } from '../../testUtils';

testAgainstRunningApps({ withPattern: ['next.appRouterMosaic.withEmailCodes'] })(
  '@clerk/nextjs/preview from a Server Component @mosaic',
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

    test('renders preview components imported in a Server Component', async ({ page, context }) => {
      const errors: string[] = [];
      page.on('console', msg => {
        if (msg.type() === 'error') {
          errors.push(msg.text());
        }
      });
      page.on('pageerror', err => errors.push(err.message));
      const u = await createTestUtils({ app, page, context });
      await u.po.signIn.goTo();
      await u.po.signIn.signInWithEmailAndInstantPassword({ email: fakeUser.email, password: fakeUser.password });
      await u.page.goToRelative('/rsc-preview');
      await expect(page.getByText('rsc-preview-page')).toBeVisible();
      await u.po.expect.toBeSignedIn();
      const trigger = page.getByRole('button', { name: /^Open account menu for / });
      await expect(trigger).toBeVisible();
      await trigger.click();
      await expect(page.getByRole('dialog', { name: 'Account' })).toBeVisible();
      await expect(page.getByTestId('rsc-avatar').locator('*').first()).toBeAttached();
      expect(errors.filter(e => /hydrat|client boundary|export \*/i.test(e))).toEqual([]);
    });
  },
);
