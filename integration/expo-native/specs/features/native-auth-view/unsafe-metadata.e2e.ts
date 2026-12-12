import { runPassword } from '@clerk/internal-mobile-e2e/specs/support/clerk';

import { test, expect, CLERK_TEST_CODE } from '../../fixtures.ts';
import { declineSavePassword, homeLinks, nativeAuth } from '../../native.ts';

const REFERRAL_CODE = 'SPRING26';

test('a sign-up through AuthView stores its unsafeMetadata on the new user', async ({ host, screen, platform }) => {
  const email = await host.newEmail();
  await host.launch();
  const auth = nativeAuth(screen, platform);
  const code = screen.getByTestId('clerk.auth.signUp.code');
  const password = screen.getByTestId('clerk.auth.signUp.password').first();
  const enterCode = async (): Promise<void> => {
    await expect(code).toBeVisible({ timeout: 20_000 });
    await host.fill(code, CLERK_TEST_CODE);
  };
  const enterPassword = async (): Promise<void> => {
    await expect(password).toBeVisible({ timeout: 20_000 });
    await host.fill(password, runPassword(host.runId));
    await host.tap(screen.getByTestId('clerk.auth.signUp.continue'));
  };

  await host.tap(homeLinks(screen).signUpWithReferralCode);
  await host.evidence(
    'a new user signs up through AuthView with unsafeMetadata, and the home shows its referral code',
    async () => {
      await host.fill(auth.identifier, email);
      await host.tap(auth.continue);
      if (platform === 'ios') {
        await enterCode();
        await enterPassword();
      } else {
        await enterPassword();
        await enterCode();
      }
      await declineSavePassword(host, screen, platform);
      await host.expectSignedInAs(email, 45_000);
      await expect(screen.getByTestId('e2e.auth.referralCode')).toHaveText(REFERRAL_CODE);
      await host.screenshot('signed-up-with-referral-code');
    },
  );
});

test('a sign-in through AuthView with unsafeMetadata leaves the existing user without it', async ({
  host,
  screen,
  platform,
}) => {
  const user = await host.seedUser();
  await host.launch();
  const auth = nativeAuth(screen, platform);

  await host.tap(homeLinks(screen).signUpWithReferralCode);
  await host.evidence(
    'an existing user signs in through the same AuthView, and the home shows no referral code',
    async () => {
      await host.fill(auth.identifier, user.email);
      await host.tap(auth.continue);
      await expect(auth.codeField).toBeVisible({ timeout: 20_000 });
      await host.fill(auth.codeField, CLERK_TEST_CODE);
      await host.expectSignedInAs(user, 45_000);
      await expect(screen.getByTestId('e2e.auth.referralCode')).toHaveCount(0);
      await host.screenshot('signed-in-without-referral-code');
    },
  );
});
