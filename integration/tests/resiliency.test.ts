import { expect, test } from '@playwright/test';

import { appConfigs } from '../presets';
import type { FakeUser } from '../testUtils';
import { createTestUtils, testAgainstRunningApps } from '../testUtils';

const make429ClerkResponse = () => ({
  status: 429,
  headers: { 'retry-after': '1' },
  body: JSON.stringify({
    errors: [
      {
        message: 'Too many requests',
        long_message: 'Too many requests. Please retry later.',
        code: 'rate_limit_exceeded',
      },
    ],
    clerk_trace_id: 'some-trace-id',
  }),
});

const make500ClerkResponse = () => ({
  status: 500,
  body: JSON.stringify({
    errors: [
      {
        message: 'Oops, an unexpected error occurred',
        long_message: "There was an internal error on our servers. We've been notified and are working on fixing it.",
        code: 'internal_clerk_error',
      },
    ],
    clerk_trace_id: 'some-trace-id',
  }),
});

const makeDevBrowserUnauthenticatedResponse = () => ({
  status: 401,
  body: JSON.stringify({
    errors: [
      {
        message: '',
        long_message: '',
        code: 'dev_browser_unauthenticated',
      },
    ],
    clerk_trace_id: 'some-trace-id',
  }),
});

testAgainstRunningApps({ withEnv: [appConfigs.envs.withEmailCodes] })('resiliency @generic', ({ app }) => {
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

  test.describe('loading resiliency', () => {
    test('signed in users can get a fresh session token when Client fails to load', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });

      await u.po.signIn.goTo();
      await u.po.signIn.signInWithEmailAndInstantPassword({ email: fakeUser.email, password: fakeUser.password });
      await u.po.expect.toBeSignedIn();

      const tokenAfterSignIn = await page.evaluate(() => {
        return window.Clerk?.session?.getToken();
      });

      // Simulate developer coming back and client fails to load.
      await page.route('**/v1/client?**', route => route.fulfill(make500ClerkResponse()));

      await page.waitForTimeout(1_000);
      await page.reload();

      const waitForClientImmediately = page.waitForResponse(
        response => response.url().includes('/client?') && response.status() === 500,
        { timeout: 3_000 },
      );

      const waitForTokenImmediately = page.waitForResponse(
        response =>
          response.url().includes('/tokens?') && response.status() === 200 && response.request().method() === 'POST',
        { timeout: 3_000 },
      );

      await page.waitForLoadState('domcontentloaded');

      await waitForClientImmediately;
      await waitForTokenImmediately;

      // Wait for the client to be loaded. and the internal `getToken({skipCache: true})` to have been completed.
      await u.po.clerk.toBeLoaded();

      // Read the newly refreshed token.
      const tokenOnClientOutage = await page.evaluate(() => {
        return window.Clerk?.session?.getToken();
      });

      expect(tokenOnClientOutage).not.toEqual(tokenAfterSignIn);

      await u.po.expect.toBeSignedIn();
    });

    test('dev_browser_unauthenticated during runtime polling resets dev browser without infinite requests', async ({
      page,
      context,
    }) => {
      const u = await createTestUtils({ app, page, context });

      await u.po.signIn.goTo();
      await u.po.signIn.signInWithEmailAndInstantPassword({ email: fakeUser.email, password: fakeUser.password });
      await u.po.expect.toBeSignedIn();

      let clientRequestCount = 0;
      await page.route('**/v1/client?**', route => {
        clientRequestCount++;
        return route.continue();
      });

      // Intercept token requests to simulate a wiped __clerk_db_jwt cookie at runtime
      await page.route('**/v1/client/sessions/*/tokens**', route => {
        return route.fulfill(makeDevBrowserUnauthenticatedResponse());
      });

      const waitForDevBrowserRefresh = page.waitForResponse(
        response => response.url().includes('/dev_browser') && response.status() === 200,
        { timeout: 10_000 },
      );

      // Clear the token cache so the next poller tick makes a fresh network request
      await page.evaluate(() => window.Clerk?.session?.clearCache());

      await waitForDevBrowserRefresh;

      await page.unrouteAll();

      // Allow a window for any runaway requests to surface
      await page.waitForTimeout(2_000);

      // Without the fix, handleUnauthenticated would recursively call Client.fetch
      // hundreds of times. With the fix, /v1/client should only see normal poller activity.
      expect(clientRequestCount).toBeLessThan(5);
    });

    test('resiliency to not break devBrowser - dummy client and is not created on `/client` 4xx errors', async ({
      page,
      context,
    }) => {
      // Simulate "Needs new dev browser, when dev browser exists but does not match the instance".
      const response = makeDevBrowserUnauthenticatedResponse();

      const u = await createTestUtils({ app, page, context, useTestingToken: false });

      await page.route('**/v1/client?**', route => {
        return route.fulfill(response);
      });

      await page.route('**/v1/environment?**', route => {
        return route.fulfill(response);
      });

      const waitForClientImmediately = page.waitForResponse(
        response => response.url().includes('/client?') && response.status() === 401,
        { timeout: 3_000 },
      );

      const waitForEnvironmentImmediately = page.waitForResponse(
        response => response.url().includes('/environment?') && response.status() === 401,
        { timeout: 3_000 },
      );

      await u.page.goToAppHome();
      await page.waitForLoadState('domcontentloaded');

      await waitForEnvironmentImmediately;
      const waitForDevBrowserImmediately = page.waitForResponse(
        response => response.url().includes('/dev_browser') && response.status() === 200,
        {
          timeout: 4_000,
        },
      );
      await waitForClientImmediately;

      // To remove specific route handlers
      await page.unrouteAll();

      await waitForDevBrowserImmediately;

      await u.po.clerk.toBeLoaded();
    });

    test.describe('Clerk.status', () => {
      test('normal flow shows correct states and transitions', async ({ page, context }) => {
        const u = await createTestUtils({ app, page, context });
        await u.page.goToRelative('/clerk-status');

        // Initial state checks
        await expect(page.getByText('Status: loading', { exact: true })).toBeVisible();
        await expect(page.getByText('Clerk is loading', { exact: true })).toBeVisible();
        await expect(page.getByText('Clerk is NOT loaded', { exact: true })).toBeVisible();
        await expect(page.getByText('Clerk is out')).toBeHidden();
        await expect(page.getByText('Clerk is degraded')).toBeHidden();
        await expect(page.getByText('(comp) Waiting for clerk to fail, ready or degraded.')).toBeVisible();
        await u.po.clerk.toBeLoading();

        // Wait for loading to complete and verify final state
        await expect(page.getByText('Status: ready', { exact: true })).toBeVisible();
        await u.po.clerk.toBeLoaded();
        await u.po.clerk.toBeReady();
        await expect(page.getByText('Clerk is ready', { exact: true })).toBeVisible();
        await expect(page.getByText('Clerk is ready or degraded (loaded)')).toBeVisible();
        await expect(page.getByText('Clerk is loaded', { exact: true })).toBeVisible();
        await expect(page.getByText('(comp) Clerk is loaded,(ready or degraded)')).toBeVisible();

        // Verify loading component is no longer visible
        await expect(page.getByText('(comp) Waiting for clerk to fail, ready or degraded.')).toBeHidden();
      });

      test('clerk-js hotloading failed', async ({ page, context }) => {
        const u = await createTestUtils({ app, page, context });

        await page.route('**/clerk.browser.js', route => route.abort());

        await u.page.goToRelative('/clerk-status');

        // Initial state checks
        await expect(page.getByText('Status: loading', { exact: true })).toBeVisible();
        await expect(page.getByText('Clerk is loading', { exact: true })).toBeVisible();
        await expect(page.getByText('Clerk is NOT loaded', { exact: true })).toBeVisible();

        // Wait for loading to complete and verify final state
        // Account for the new 15-second script loading timeout plus buffer for UI updates
        await expect(page.getByText('Status: error', { exact: true })).toBeVisible({
          timeout: 16_000,
        });
        await expect(page.getByText('Clerk is out', { exact: true })).toBeVisible();
        await expect(page.getByText('Clerk is ready or degraded (loaded)')).toBeHidden();
        await expect(page.getByText('Clerk is loaded', { exact: true })).toBeHidden();
        await expect(page.getByText('(comp) Clerk is loaded,(ready or degraded)')).toBeHidden();
        await expect(page.getByText('Clerk is NOT loaded', { exact: true })).toBeVisible();

        // Verify loading component is no longer visible
        await expect(page.getByText('Clerk is loading', { exact: true })).toBeHidden();
      });

      test('clerk-js client fails and status degraded', async ({ page, context }) => {
        const u = await createTestUtils({ app, page, context });

        await page.route('**/v1/client?**', route => route.fulfill(make500ClerkResponse()));

        await u.page.goToRelative('/clerk-status');

        // Initial state checks
        await expect(page.getByText('Status: loading', { exact: true })).toBeVisible();
        await expect(page.getByText('Clerk is loading', { exact: true })).toBeVisible();
        await expect(page.getByText('Clerk is NOT loaded', { exact: true })).toBeVisible();

        // Wait for loading to complete and verify final state
        await expect(page.getByText('Status: degraded', { exact: true })).toBeVisible({
          timeout: 10_000,
        });
        await u.po.clerk.toBeDegraded();
        await expect(page.getByText('Clerk is degraded', { exact: true })).toBeVisible();
        await expect(page.getByText('Clerk is ready', { exact: true })).toBeHidden();
        await expect(page.getByText('Clerk is ready or degraded (loaded)')).toBeVisible();
        await expect(page.getByText('Clerk is loaded', { exact: true })).toBeVisible();
        await expect(page.getByText('(comp) Clerk is loaded,(ready or degraded)')).toBeVisible();
        await expect(page.getByText('Clerk is NOT loaded', { exact: true })).toBeHidden();
        await expect(page.getByText('(comp) Clerk is degraded')).toBeVisible();

        // Verify loading component is no longer visible
        await expect(page.getByText('Clerk is loading', { exact: true })).toBeHidden();
      });

      test('clerk-js environment fails and status degraded', async ({ page, context }) => {
        const u = await createTestUtils({ app, page, context });

        await page.route('**/v1/environment?**', route => route.fulfill(make500ClerkResponse()));

        await u.page.goToRelative('/clerk-status');

        // Initial state checks
        await expect(page.getByText('Status: loading', { exact: true })).toBeVisible();
        await expect(page.getByText('Clerk is loading', { exact: true })).toBeVisible();
        await expect(page.getByText('Clerk is NOT loaded', { exact: true })).toBeVisible();
        await u.po.clerk.toBeLoading();

        // Wait for loading to complete and verify final state
        await expect(page.getByText('Status: degraded', { exact: true })).toBeVisible();
        await u.po.clerk.toBeDegraded();
        await expect(page.getByText('Clerk is degraded', { exact: true })).toBeVisible();
        await expect(page.getByText('Clerk is ready', { exact: true })).toBeHidden();
        await expect(page.getByText('Clerk is ready or degraded (loaded)')).toBeVisible();
        await expect(page.getByText('Clerk is loaded', { exact: true })).toBeVisible();
        await expect(page.getByText('(comp) Clerk is loaded,(ready or degraded)')).toBeVisible();
        await expect(page.getByText('Clerk is NOT loaded', { exact: true })).toBeHidden();
        await expect(page.getByText('(comp) Clerk is degraded')).toBeVisible();

        // Verify loading component is no longer visible
        await expect(page.getByText('Clerk is loading', { exact: true })).toBeHidden();
      });
    });
  });

  test.describe('429 rate limit resiliency', () => {
    test('setActive surfaces 429 error to the developer instead of silently swallowing', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });

      await u.po.signIn.goTo();
      await u.po.signIn.signInWithEmailAndInstantPassword({ email: fakeUser.email, password: fakeUser.password });
      await u.po.expect.toBeSignedIn();

      // Intercept touch requests to return 429
      await page.route('**/v1/client/sessions/*/touch**', route => {
        return route.fulfill(make429ClerkResponse());
      });

      // setActive should surface the 429 error so the developer can handle it
      const error = await page.evaluate(async () => {
        const session = window.Clerk?.session;
        if (!session) {
          return null;
        }
        try {
          await window.Clerk?.setActive({ session });
          return null;
        } catch (e: any) {
          return { status: e.status, message: e.message };
        }
      });

      expect(error).not.toBeNull();
      expect(error!.status).toBe(429);

      await page.unrouteAll();

      // The user must still be signed in — 429 should not trigger handleUnauthenticated
      await u.po.expect.toBeSignedIn();
    });

    test('429 on /tokens does not cause recursive handleUnauthenticated calls', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });

      await u.po.signIn.goTo();
      await u.po.signIn.signInWithEmailAndInstantPassword({ email: fakeUser.email, password: fakeUser.password });
      await u.po.expect.toBeSignedIn();

      let clientRequestCount = 0;
      await page.route('**/v1/client?**', route => {
        clientRequestCount++;
        return route.continue();
      });

      // Intercept token requests to return 429
      await page.route('**/v1/client/sessions/*/tokens**', route => {
        return route.fulfill(make429ClerkResponse());
      });

      // Clear the token cache so the next poller tick makes a fresh network request
      await page.evaluate(() => window.Clerk?.session?.clearCache());

      await page.waitForTimeout(3_000);

      await page.unrouteAll();

      // Without the fix, 429 on /tokens would trigger handleUnauthenticated → Client.fetch loop.
      // With the fix, /v1/client should only see normal poller activity (not hundreds of requests).
      expect(clientRequestCount).toBeLessThan(5);
    });
  });

  test.describe('clerk-js script loading', () => {
    test('recovers from transient network failure on clerk-js script load', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });

      let requestCount = 0;
      await page.route('**/clerk.browser.js', route => {
        requestCount++;
        // Fail the first request, allow subsequent requests
        if (requestCount === 1) {
          return route.abort('failed');
        }
        return route.continue();
      });

      await u.page.goToRelative('/clerk-status');

      // Initial state should show loading
      await expect(page.getByText('Status: loading', { exact: true })).toBeVisible();

      // Wait for Clerk to eventually load after retry
      // Account for retry delay + script load time + initialization
      await expect(page.getByText('Status: ready', { exact: true })).toBeVisible({
        timeout: 20_000,
      });

      await u.po.clerk.toBeLoaded();
      await expect(page.getByText('Clerk is loaded', { exact: true })).toBeVisible();

      // Verify retry happened
      expect(requestCount).toBeGreaterThan(1);
    });

    test('recovers from HTTP 500 error on clerk-js script load', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });

      let requestCount = 0;
      await page.route('**/clerk.browser.js', route => {
        requestCount++;
        // Return 500 error on first request, succeed on subsequent
        if (requestCount === 1) {
          return route.fulfill({
            status: 500,
            body: 'Internal Server Error',
          });
        }
        return route.continue();
      });

      await u.page.goToRelative('/clerk-status');

      // Initial state should show loading
      await expect(page.getByText('Status: loading', { exact: true })).toBeVisible();

      // Wait for Clerk to eventually load after retry
      await expect(page.getByText('Status: ready', { exact: true })).toBeVisible({
        timeout: 20_000,
      });

      await u.po.clerk.toBeLoaded();

      // Verify retry happened
      expect(requestCount).toBeGreaterThan(1);
    });

    test('recovers from HTTP 503 service unavailable with retry', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });

      let requestCount = 0;
      await page.route('**/clerk.browser.js', route => {
        requestCount++;
        // Return 503 error on first two requests, succeed on third
        if (requestCount <= 2) {
          return route.fulfill({
            status: 503,
            body: 'Service Unavailable',
          });
        }
        return route.continue();
      });

      await u.page.goToRelative('/clerk-status');

      // Wait for Clerk to eventually load after multiple retries
      await expect(page.getByText('Status: ready', { exact: true })).toBeVisible({
        timeout: 25_000,
      });

      await u.po.clerk.toBeLoaded();

      // Verify multiple retries happened
      expect(requestCount).toBeGreaterThan(2);
    });

    test('fails with error status after exhausting all retries', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });

      // Block all clerk.browser.js requests permanently
      await page.route('**/clerk.browser.js', route => route.abort('failed'));

      await u.page.goToRelative('/clerk-status');

      // Initial state should show loading
      await expect(page.getByText('Status: loading', { exact: true })).toBeVisible();

      // Wait for error status after all retries are exhausted
      // This should take longer due to exponential backoff
      await expect(page.getByText('Status: error', { exact: true })).toBeVisible({
        timeout: 30_000,
      });

      await expect(page.getByText('Clerk is out', { exact: true })).toBeVisible();
      await expect(page.getByText('Clerk is NOT loaded', { exact: true })).toBeVisible();
    });

    test('handles slow network with eventual success', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });

      let requestCount = 0;
      await page.route('**/clerk.browser.js', async route => {
        requestCount++;
        // First request times out (simulate by very long delay)
        if (requestCount === 1) {
          // Wait longer than typical timeout, then abort
          await new Promise(resolve => setTimeout(resolve, 3000));
          return route.abort('timedout');
        }
        // Second request succeeds normally
        return route.continue();
      });

      await u.page.goToRelative('/clerk-status');

      // Wait for Clerk to eventually load
      await expect(page.getByText('Status: ready', { exact: true })).toBeVisible({
        timeout: 25_000,
      });

      await u.po.clerk.toBeLoaded();
    });
  });

  test.describe('token refresh with previous token in body', () => {
    test('token refresh includes previous token in POST body and succeeds', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });

      // Sign in
      await u.po.signIn.goTo();
      await u.po.signIn.signInWithEmailAndInstantPassword({ email: fakeUser.email, password: fakeUser.password });
      await u.po.expect.toBeSignedIn();

      // Track token request bodies
      const tokenRequestBodies: string[] = [];
      await context.route('**/v1/client/sessions/*/tokens*', async route => {
        const postData = route.request().postData();
        if (postData) {
          tokenRequestBodies.push(postData);
        }
        await route.continue();
      });

      // Force a fresh token fetch (cache miss -> hits /tokens endpoint)
      const token = await page.evaluate(async () => {
        const clerk = (window as any).Clerk;
        await clerk.session?.clearCache();
        return await clerk.session?.getToken({ skipCache: true });
      });

      // Token refresh should succeed (backend ignores the param for now)
      expect(token).toBeTruthy();

      // Verify token param is present in the POST body when sessionMinter is enabled.
      // fapiClient serializes body as form-urlencoded via qs.stringify(camelToSnake(body))
      // so "token" stays "token" (no case change) and the body looks like "organization_id=&token=<jwt>"
      const sessionMinterEnabled = await page.evaluate(() => {
        return !!(window as any).Clerk?.__internal_environment?.authConfig?.sessionMinter;
      });
      expect(tokenRequestBodies.length).toBeGreaterThanOrEqual(1);
      const lastBody = new URLSearchParams(tokenRequestBodies[tokenRequestBodies.length - 1]);
      expect(lastBody.has('token')).toBe(sessionMinterEnabled);

      // skipCache: true should send force_origin=true in the POST body when sessionMinter is enabled.
      // Session.ts sets forceOrigin: 'true' which fapiClient serializes to force_origin=true
      expect(lastBody.has('force_origin')).toBe(sessionMinterEnabled);

      // User should still be signed in after refresh
      await u.po.expect.toBeSignedIn();
    });

    test('token refresh without skipCache does not send force_origin', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });

      // Sign in
      await u.po.signIn.goTo();
      await u.po.signIn.signInWithEmailAndInstantPassword({ email: fakeUser.email, password: fakeUser.password });
      await u.po.expect.toBeSignedIn();

      // Track token request bodies
      const tokenRequestBodies: string[] = [];
      await context.route('**/v1/client/sessions/*/tokens*', async route => {
        const postData = route.request().postData();
        if (postData) {
          tokenRequestBodies.push(postData);
        }
        await route.continue();
      });

      // Force a fresh token fetch without skipCache
      const token = await page.evaluate(async () => {
        const clerk = (window as any).Clerk;
        await clerk.session?.clearCache();
        return await clerk.session?.getToken();
      });

      expect(token).toBeTruthy();

      // Without skipCache, force_origin should NOT be present in the POST body
      expect(tokenRequestBodies.length).toBeGreaterThanOrEqual(1);
      const lastBody = new URLSearchParams(tokenRequestBodies[tokenRequestBodies.length - 1]);
      expect(lastBody.has('force_origin')).toBe(false);

      await u.po.expect.toBeSignedIn();
    });
  });

  test.describe('clerk-ui script loading', () => {
    test('keeps auth working when clerk-ui fails to load', async ({ page, context }) => {
      test.setTimeout(60_000);
      const u = await createTestUtils({ app, page, context });

      await page.addInitScript(() => {
        const reasons: string[] = [];
        (window as any).__unhandledRejections = reasons;
        window.addEventListener('unhandledrejection', event => {
          reasons.push(String(event.reason?.message ?? event.reason));
        });
      });
      const consoleErrors: string[] = [];
      page.on('console', msg => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });
      await page.route('**/ui.browser.js', route => route.abort('failed'));

      await u.page.goToRelative('/clerk-status');

      await expect(page.getByText('Status: ready', { exact: true })).toBeVisible({ timeout: 40_000 });
      await expect(page.getByText('Clerk is loaded', { exact: true })).toBeVisible();
      await expect(page.getByText('(comp) Clerk is loaded,(ready or degraded)')).toBeVisible();
      await expect(page.getByText('(comp) Something went wrong with Clerk, refresh your page.')).toBeHidden();

      await expect
        .poll(() => consoleErrors.some(text => text.includes('failed_to_load_clerk_ui')), { timeout: 30_000 })
        .toBe(true);
      await page.waitForTimeout(1_000);

      const { unhandledRejections, clerkJsStatus, isSignedIn } = await page.evaluate(() => ({
        unhandledRejections: (window as any).__unhandledRejections as string[],
        clerkJsStatus: (window as any).Clerk?.status as string | undefined,
        isSignedIn: (window as any).Clerk?.isSignedIn as boolean | undefined,
      }));
      expect(clerkJsStatus).toBe('ready');
      expect(isSignedIn).toBe(false);
      expect(unhandledRejections).toEqual([expect.stringContaining('Failed to load Clerk UI, failed to load script')]);
    });

    test('requests the client while the clerk-ui script is still downloading', async ({ page, context }) => {
      const u = await createTestUtils({ app, page, context });

      const events: Array<'client requested' | 'clerk-ui downloaded'> = [];
      page.on('request', request => {
        if (new URL(request.url()).pathname === '/v1/client') {
          events.push('client requested');
        }
      });
      page.on('requestfinished', request => {
        if (request.url().endsWith('/ui.browser.js')) {
          events.push('clerk-ui downloaded');
        }
      });
      await page.route('**/ui.browser.js', async route => {
        await new Promise(resolve => setTimeout(resolve, 5_000));
        await route.continue();
      });

      await u.page.goToRelative('/clerk-status');

      await expect(page.getByText('Status: ready', { exact: true })).toBeVisible({ timeout: 30_000 });
      await expect.poll(() => events.includes('clerk-ui downloaded'), { timeout: 30_000 }).toBe(true);
      const uiDownloadedAt = events.indexOf('clerk-ui downloaded');
      expect(events.slice(0, uiDownloadedAt)).toContain('client requested');
    });
  });
});
