import { test, expect } from '../../fixtures.ts';
import { signInWithPassword } from '../../native.ts';

test('a native sign-in reaches the JS hooks after a relaunch whose native configure is slow', async ({
  host,
  screen,
  platform,
}) => {
  const user = await host.seedUser({ password: true });
  await host.launch();
  await host.tap(host.app.signIn);
  await signInWithPassword(host, screen, platform, user);
  await host.expectSignedInAs(user, 45_000);
  const session = (await host.app.sessionId.textContent()) ?? '';
  await host.tap(screen.getByTestId('verify.fault.slowConfigure'));
  await expect(screen.getByTestId('verify.fault.slowConfigureArmed')).toBeVisible();

  await host.evidence('relaunch while the native SDK takes 5 seconds to configure', async () => {
    const slowed = screen.getByTestId('verify.fault.slowedConfigures');
    await host.launch({ keepStorage: true, landsOn: slowed });
    await expect(slowed).toHaveText('1');
    await host.expectSignedInAs(user, 30_000);
    await expect(host.app.sessionId).toHaveText(session);
  });
  await host.screenshot('signed-in-after-slow-configure');
});
