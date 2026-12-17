import { expect, test } from '@playwright/test';

import type { Application } from '../models/application';
import { appConfigs } from '../presets';

const commonSetup = appConfigs.next.appRouterQuickstart.clone();

test.describe('Keyless mode @quickstart', () => {
  test.describe.configure({ mode: 'serial' });

  let app: Application;

  test.beforeAll(async () => {
    app = await commonSetup.commit();
    await app.setup();
    await app.withEnv(appConfigs.envs.withKeyless);
    // Without keys the app 500s on every request, so readiness can't wait for a 2xx
    await app.dev({ acceptAnyResponse: true });
  });

  test.afterAll(async () => {
    await app.teardown();
  });

  test('Without keys, the app fails with the missing env vars error instead of keyless bootstrap.', async ({
    page,
  }) => {
    const response = await page.goto(`${app.serverUrl}/`);
    expect(response?.status()).toBe(500);
    const content = await page.content();
    expect(content).toContain('Clerk keys are missing from your environment');
    expect(content).toContain('npx clerk@latest init');
  });
});
