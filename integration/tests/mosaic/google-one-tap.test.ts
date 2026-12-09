import type { Page, Request } from '@playwright/test';
import { expect, test } from '@playwright/test';

import type { FakeUser } from '../../testUtils';
import { createTestUtils, testAgainstRunningApps } from '../../testUtils';

const GOOGLE_CLIENT_ID = 'mosaic-one-tap-test.apps.googleusercontent.com';
const GOOGLE_CREDENTIAL = 'mosaic-one-tap-test-credential';
const GIS_URL = 'https://accounts.google.com/gsi/client';

const GIS_STUB = `
window.google = {
  accounts: {
    id: {
      initialize(config) {
        window.__mosaicOneTap = { config: { ...config, callback: typeof config.callback } };
        window.__mosaicOneTapCallback = config.callback;
      },
      prompt() {
        window.__mosaicOneTapCallback({ credential: ${JSON.stringify(GOOGLE_CREDENTIAL)} });
      },
      cancel() {},
    },
  },
};
`;

async function stubGoogle(page: Page) {
  const scriptRequests: Request[] = [];
  page.on('request', request => {
    if (request.url().startsWith(GIS_URL)) {
      scriptRequests.push(request);
    }
  });
  await page.route(`${GIS_URL}*`, route =>
    route.fulfill({ status: 200, contentType: 'text/javascript', body: GIS_STUB }),
  );
  await page.route(
    url => url.pathname.endsWith('/v1/environment'),
    async route => {
      const response = await route.fetch();
      const environment = await response.json();
      environment.display_config.google_one_tap_client_id = GOOGLE_CLIENT_ID;
      await route.fulfill({ response, json: environment });
    },
  );
  return scriptRequests;
}

testAgainstRunningApps({ withPattern: ['next.appRouterMosaic.*'] })('Mosaic GoogleOneTap @mosaic', ({ app }) => {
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

  test("prompts with the instance's Google client ID and sends the credential to Clerk", async ({ page, context }) => {
    const u = await createTestUtils({ app, page, context });
    await stubGoogle(page);
    const signInRequest = page.waitForRequest(
      request => request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/v1/client/sign_ins'),
    );

    await u.page.goToRelative('/google-one-tap');

    const posted = new URLSearchParams((await signInRequest).postData() ?? '');
    expect(posted.get('strategy')).toBe('google_one_tap');
    expect(posted.get('token')).toBe(GOOGLE_CREDENTIAL);
    const config = await page.evaluate(() => (window as any).__mosaicOneTap.config);
    expect(config).toMatchObject({ client_id: GOOGLE_CLIENT_ID, auto_select: false, callback: 'function' });
  });

  test('does not load Google for a signed-in user', async ({ page, context }) => {
    const u = await createTestUtils({ app, page, context });
    await u.po.signIn.goTo();
    await u.po.signIn.signInWithEmailAndInstantPassword({ email: fakeUser.email, password: fakeUser.password });
    await u.po.expect.toBeSignedIn();
    const scriptRequests = await stubGoogle(page);

    await u.page.goToRelative('/google-one-tap');
    await expect(page.getByText('google-one-tap-page')).toBeVisible();
    await u.page.waitForClerkJsLoaded();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));

    expect(scriptRequests).toHaveLength(0);
  });
});
