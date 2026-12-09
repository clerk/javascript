import type { Organization } from '@clerk/backend';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { FakeUser } from '../../testUtils';
import { createTestUtils, testAgainstRunningApps } from '../../testUtils';

testAgainstRunningApps({ withPattern: ['next.appRouterMosaic.withCustomRoles'] })(
  'Mosaic profile sections @mosaic',
  ({ app }) => {
    test.describe.configure({ mode: 'serial' });

    let fakeUser: FakeUser;
    let fakeMember: FakeUser;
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
      fakeMember = u.services.users.createFakeUser(test);
      cleanups.push(() => fakeMember.deleteIfExists());
      const member = await u.services.users.createBapiUser(fakeMember);
      await u.services.clerk.organizations.createOrganizationMembership({
        organizationId: organization.id,
        userId: member.id,
        role: 'org:viewer',
      });
    });

    test.afterAll(async () => {
      const results = await Promise.allSettled(cleanups.map(cleanup => cleanup()));
      await app.teardown();
      const failures = results.flatMap(result => (result.status === 'rejected' ? [result.reason] : []));
      if (failures.length > 0) {
        throw new AggregateError(failures, 'Mosaic profile sections cleanup failed');
      }
    });

    const path = '/profile-sections';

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

    test('renders nothing when signed out', async ({ page, context }) => {
      const errors = collectPageErrors(page);
      const u = await createTestUtils({ app, page, context });
      await u.page.goToRelative(path);
      await u.page.waitForClerkJsLoaded();

      await expect(page.getByText('Active devices', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Leave organization' })).toHaveCount(0);
      expect(errors).toEqual([]);
    });

    test('mounts every section with the signed-in user and active organization', async ({ page, context }) => {
      const errors = collectPageErrors(page);
      await signIn({ page, context }, fakeUser);

      await expect(page.getByText(fakeUser.email).first()).toBeVisible();
      await expect(page.getByText('Active devices', { exact: true })).toBeVisible();
      await expect(page.getByText(organization.name).first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'Leave organization' })).toBeVisible();
      expect(errors).toEqual([]);
    });

    test('sends a member who leaves the organization to afterLeaveOrganizationUrl', async ({ page, context }) => {
      await signIn({ page, context }, fakeMember);

      await page.getByRole('button', { name: 'Leave organization' }).click();
      const dialog = page.getByRole('alertdialog', { name: 'Leave organization' });
      await dialog.getByRole('textbox').fill(organization.name);
      await dialog.getByRole('button', { name: 'Leave organization' }).click();

      await page.waitForURL(url => url.pathname === '/user-profile');
      await page.waitForFunction(() => window.Clerk?.organization === null);
    });
  },
);
