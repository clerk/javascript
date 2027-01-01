import { expect, test } from '@playwright/test';

import type { Application } from '../models/application';
import { appConfigs } from '../presets';
import type { FakeUser } from '../testUtils';
import { createTestUtils } from '../testUtils';

test.describe('Account Portal redirects from a protected route @ap-flows', () => {
  test.describe.configure({ mode: 'serial' });

  let app: Application;
  let fakeUser: FakeUser;

  test.beforeAll(async () => {
    test.setTimeout(90_000);
    app = await appConfigs.next.appRouter.clone().setName('next-app-router-protected-portal').commit();
    await app.setup();
    await app.withEnv(appConfigs.envs.withAPCore3ClerkLatest);
    await app.dev();
    const u = await createTestUtils({ app });
    fakeUser = u.services.users.createFakeUser(test, { fictionalEmail: true });
  });

  test.afterAll(async () => {
    try {
      await fakeUser?.deleteIfExists();
    } finally {
      await app?.teardown();
    }
  });

  test('sign up through Account Portal', async ({ page, context }) => {
    const u = await createTestUtils({ app, page, context, useTestingToken: false });
    await u.page.goToRelative('/protected');
    await u.po.signIn.waitForMounted();
    expect(new URL(page.url()).hostname).toMatch(/\.accounts(stage\.dev|\.dev|\.stg)$/);
    await u.po.signIn.getGoToSignUp().click();
    await u.po.signUp.waitForMounted();
    await u.po.signUp.signUpWithEmailAndPassword({ email: fakeUser.email, password: fakeUser.password });
    await u.po.signUp.enterTestOtpCode();
    await u.page.waitForAppUrl('/protected');
    await u.po.expect.toBeSignedIn();
    await expect(page.getByTestId('protected')).toBeVisible();
  });

  test('sign in through Account Portal', async ({ page, context }) => {
    const u = await createTestUtils({ app, page, context, useTestingToken: false });
    await u.page.goToRelative('/protected');
    await u.po.signIn.waitForMounted();
    expect(new URL(page.url()).hostname).toMatch(/\.accounts(stage\.dev|\.dev|\.stg)$/);
    await u.po.signIn.signInWithEmailAndInstantPassword({ email: fakeUser.email, password: fakeUser.password });
    await u.page.waitForAppUrl('/protected');
    await u.po.expect.toBeSignedIn();
    await expect(page.getByTestId('protected')).toBeVisible();
  });

  test.skip('Dev browser ID that gets appended to the URL when redirecting to Accounts Portal, overrides any existing dev browser in AP', async () => {
    // TODO: Implement this test
  });

  /*
        - Try to access a protected page in localhost
        - You get redirected to Accounts Portal
        - Sign in with email and password
        - You get redirected back to localhost and are signed in
        - Delete cookies and storage on the browser on localhost
        - Try to access a protected page in localhost
        - Should be redirected to Accounts Portal and prompt to sign in
        - Sign in with email and password
        - Should be redirected back to localhost and are signed in
       */
  test.skip('Deleting localhost dev browser should clear the signed in state in Accounts Portal when redirected', async () => {
    // TODO: Implement this test
  });

  /*
      - Access Accounts Portal directly
      - Sign in with email and password
      - You get redirected to accounts/default-redirect and are signed in
      - Access a protected page in localhost
      - Should be redirected to Accounts Portal and prompt to sign in
      - Sign in with email and password
      - Should be redirected back to localhost and are signed in
     */
  test.skip('Signing in to Accounts Portal directly and then trying to access localhost will redirect to Accounts Portal with a new Dev Browser', async () => {
    // TODO: Implement this test
  });
});
