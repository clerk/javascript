import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { Application } from '../../models/application';
import { hash } from '../../models/helpers';
import { appConfigs } from '../../presets';
import type { FakeUser } from '../../testUtils';
import { createTestUtils } from '../../testUtils';

test.describe('Mosaic TaskResetPassword @mosaic', () => {
  test.describe.configure({ mode: 'serial' });

  let app: Application;
  const cleanups: Array<() => Promise<unknown>> = [];
  const path = '/tasks/reset-password';

  test.beforeAll(async () => {
    test.setTimeout(150_000);
    app = await appConfigs.next.appRouterMosaic.clone().commit();
    await app.setup();
    await app.withEnv(appConfigs.envs.withSessionTasksResetPassword);
    await app.dev();
  });

  test.afterAll(async () => {
    const results = await Promise.allSettled(cleanups.map(cleanup => cleanup()));
    await app.teardown();
    const failures = results.flatMap(result => (result.status === 'rejected' ? [result.reason] : []));
    if (failures.length > 0) {
      throw new AggregateError(failures, 'Mosaic TaskResetPassword cleanup failed');
    }
  });

  async function createUserWithCompromisedPassword(page: Page, context: BrowserContext) {
    const u = await createTestUtils({ app, page, context });
    const fakeUser = u.services.users.createFakeUser(test);
    const user = await u.services.users.createBapiUser(fakeUser);
    cleanups.push(() => fakeUser.deleteIfExists());
    const organization = u.services.organizations.createFakeOrganization();
    const created = await u.services.organizations.createBapiOrganization({
      name: organization.name,
      slug: `${organization.slug}${Date.now()}`,
      createdBy: user.id,
    });
    cleanups.push(() => u.services.clerk.organizations.deleteOrganization(created.id));
    await u.services.users.setPasswordCompromised(user.id);
    return { u, fakeUser };
  }

  async function signInWithEmailCode(u: Awaited<ReturnType<typeof createTestUtils>>, fakeUser: FakeUser) {
    await u.po.signIn.goTo();
    await u.po.signIn.setIdentifier(fakeUser.email);
    await u.po.signIn.continue();
    await u.po.signIn.setPassword(fakeUser.password);
    await u.po.signIn.continue();
    await u.po.signIn.getAltMethodsEmailCodeButton().click();
    const attempt = u.page.waitForResponse(
      response => response.request().method() === 'POST' && response.url().includes('/attempt_first_factor'),
    );
    await u.page.getByRole('textbox', { name: 'code' }).click();
    await u.page.keyboard.type('424242', { delay: 100 });
    expect((await attempt).ok()).toBe(true);
    await u.page.waitForFunction(() => window.Clerk?.session?.currentTask?.key === 'reset-password');
  }

  test('sends a signed-out visitor to sign-in', async ({ page, context }) => {
    const u = await createTestUtils({ app, page, context });
    await u.page.goToRelative(path);

    await page.waitForURL(url => url.pathname.startsWith('/sign-in'));
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toHaveCount(0);
  });

  test('sets a new password, resolves the task and continues to redirectUrlComplete', async ({ page, context }) => {
    const { u, fakeUser } = await createUserWithCompromisedPassword(page, context);
    await signInWithEmailCode(u, fakeUser);
    await u.page.goToRelative(path);
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();

    const newPassword = `${hash()}_testtest`;
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByLabel('Confirm password', { exact: true }).fill(newPassword);
    await page.getByRole('button', { name: 'Reset password' }).click();

    await page.waitForURL(url => url.pathname === '/');
    await page.waitForFunction(() => window.Clerk?.session?.status === 'active');
    expect(await page.evaluate(() => window.Clerk?.session?.currentTask)).toBeUndefined();

    await u.page.signOut();
    await u.po.signIn.goTo();
    await u.po.signIn.signInWithEmailAndInstantPassword({ email: fakeUser.email, password: newPassword });
    await u.po.expect.toBeSignedIn();
  });
});
