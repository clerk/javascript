import { test, expect, CLERK_TEST_CODE } from '../../fixtures.ts';
import { homeLinks, nativeAuth } from '../../native.ts';

const emailLinkAndCode = {
  config: {
    'auth_email.sign_in_strategies': ['email_code', 'email_link'],
    'auth_email.verification_strategies': ['email_code', 'email_link'],
  },
};

test('an email sign-in starts on the email link when AuthView prefers no email strategy', async ({
  host,
  screen,
  platform,
}) => {
  await host.useSettings(emailLinkAndCode);
  const user = await host.seedUser();
  await host.launch({ authMode: 'signIn' });
  const auth = nativeAuth(screen, platform);

  await host.evidence('email sign-in without preferredEmailStrategy lands on the email link screen', async () => {
    await host.tap(host.app.signInFullScreen);
    await host.fill(auth.identifier, user.email);
    await host.tap(auth.continue);
    await expect(auth.openEmailApp).toBeVisible({ timeout: 20_000 });
    await new Promise(resolve => setTimeout(resolve, 3_000));
    await expect(auth.openEmailApp).toBeVisible();
    await expect(screen.getByText(user.email).first()).toBeVisible();
    await host.screenshot('no-preference');
  });
});

test('an email sign-in starts on the email code when AuthView prefers email_code', async ({
  host,
  screen,
  platform,
}) => {
  await host.useSettings(emailLinkAndCode);
  const user = await host.seedUser();
  await host.launch({ authMode: 'signIn' });
  const auth = nativeAuth(screen, platform);

  await host.evidence('email sign-in with preferredEmailStrategy="email_code" signs in with the code', async () => {
    await host.tap(homeLinks(screen).signInPreferringEmailCode);
    await host.fill(auth.identifier, user.email);
    await host.tap(auth.continue);
    await expect(auth.codeScreen).toBeVisible({ timeout: 20_000 });
    await expect(auth.codeField).toBeVisible({ timeout: 20_000 });
    await new Promise(resolve => setTimeout(resolve, 3_000));
    await expect(auth.codeField).toBeVisible();
    await expect(auth.openEmailApp).toHaveCount(0);
    await expect(screen.getByText(user.email).first()).toBeVisible();
    await host.screenshot('email-code-preferred');
    await host.fill(auth.codeField, CLERK_TEST_CODE);
    await host.expectSignedInAs(user, 30_000);
  });
});

test('a user with a password still starts on the password when AuthView prefers email_code', async ({
  host,
  screen,
  platform,
}) => {
  await host.useSettings(emailLinkAndCode);
  const user = await host.seedUser({ password: true });
  await host.launch({ authMode: 'signIn' });
  const auth = nativeAuth(screen, platform);

  await host.evidence('a password user still lands on the password screen when preferring email_code', async () => {
    await host.tap(homeLinks(screen).signInPreferringEmailCode);
    await host.fill(auth.identifier, user.email);
    await host.tap(auth.continue);
    await expect(auth.passwordLabel.first()).toBeVisible({ timeout: 20_000 });
    await expect(auth.passwordField).toBeVisible();
    await host.screenshot('email-code-preferred-with-password');
  });
});
