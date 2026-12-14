import type { Organization } from '@clerk/backend';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { FakeUser } from '../../testUtils';
import { createTestUtils, testAgainstRunningApps } from '../../testUtils';

const panels = [
  'user-profile-profile-panel',
  'user-profile-security-panel',
  'user-profile-api-keys-panel',
  'organization-profile-general-panel',
  'organization-profile-members-panel',
  'organization-profile-security-panel',
  'organization-profile-api-keys-panel',
];

testAgainstRunningApps({ withPattern: ['next.appRouterMosaic.withCustomRoles'] })(
  'Mosaic profile panels @mosaic',
  ({ app }) => {
    test.describe.configure({ mode: 'serial' });

    let fakeUser: FakeUser;
    let organization: Organization;
    const cleanups: Array<() => Promise<unknown>> = [];

    test.beforeAll(async () => {
      const u = await createTestUtils({ app });
      fakeUser = u.services.users.createFakeUser(test);
      cleanups.push(() => fakeUser.deleteIfExists());
      const user = await u.services.users.createBapiUser(fakeUser);
      organization = await u.services.clerk.organizations.createOrganization({
        name: `Mosaic ${Date.now()}`,
        createdBy: user.id,
      });
      cleanups.push(() => u.services.clerk.organizations.deleteOrganization(organization.id));
    });

    test.afterAll(async () => {
      const results = await Promise.allSettled(cleanups.map(cleanup => cleanup()));
      await app.teardown();
      const failures = results.flatMap(result => (result.status === 'rejected' ? [result.reason] : []));
      if (failures.length > 0) {
        throw new AggregateError(failures, 'Mosaic profile panels cleanup failed');
      }
    });

    const path = '/profile-panels';

    function collectPageErrors(page: Page) {
      const errors: string[] = [];
      page.on('console', message => {
        if (message.type() === 'error' && /hydrat|client boundary|export \*/i.test(message.text())) {
          errors.push(message.text());
        }
      });
      page.on('pageerror', error => errors.push(error.message));
      return errors;
    }

    async function signIn({ page, context }: { page: Page; context: BrowserContext }, user: FakeUser) {
      const u = await createTestUtils({ app, page, context });
      await page.setViewportSize({ width: 1280, height: 800 });
      await u.po.signIn.goTo();
      await u.po.signIn.signInWithEmailAndInstantPassword({ email: user.email, password: user.password });
      await u.page.goToRelative(path);
      await u.po.expect.toBeSignedIn();
      await page.evaluate(orgId => window.Clerk?.setActive({ organization: orgId }), organization.id);
      await page.waitForFunction(orgId => window.Clerk?.organization?.id === orgId, organization.id);
      return u;
    }

    test('renders no panel when signed out', async ({ page, context }) => {
      const errors = collectPageErrors(page);
      const u = await createTestUtils({ app, page, context });
      await u.page.goToRelative(path);
      await u.page.waitForClerkJsLoaded();

      for (const panel of panels) {
        await expect(page.locator(`.cl-${panel}`)).toHaveCount(0);
      }
      expect(errors).toEqual([]);
    });

    test('mounts each panel with the signed-in user and active organization', async ({ page, context }) => {
      const errors = collectPageErrors(page);
      await signIn({ page, context }, fakeUser);

      const account = page.locator('.cl-user-profile-profile-panel');
      await expect(account.getByRole('heading', { name: 'Account', level: 2 })).toBeVisible();
      await expect(account.getByText(fakeUser.email).first()).toBeVisible();

      const security = page.locator('.cl-user-profile-security-panel');
      await expect(security.getByRole('heading', { name: 'Security', level: 2 })).toBeVisible();
      await expect(security.getByText('Active devices', { exact: true })).toBeVisible();

      const general = page.locator('.cl-organization-profile-general-panel');
      await expect(general.getByRole('heading', { name: 'General', level: 2 })).toBeVisible();
      await expect(general.getByText(organization.name).first()).toBeVisible();

      const members = page.locator('.cl-organization-profile-members-panel');
      await expect(members.getByRole('heading', { name: 'Members', level: 2 })).toBeVisible();
      await expect(members.getByText(fakeUser.email).first()).toBeVisible();

      expect(errors).toEqual([]);
    });
  },
);
