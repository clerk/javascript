import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { resetAuthSignals } from '../../../__tests__/feature/auth-signals';
import { renderWithClerk } from '../../../__tests__/feature/render';
import { SignIn, type SignInProps } from '../sign-in';
import {
  EMAIL,
  enterSecondFactorCode,
  PASSWORD,
  passwordHeading,
  renderSignIn,
  submitIdentifier,
  submitPassword,
  totpHeading,
  visit,
} from './sign-in.fixtures';

const PATH_ROUTING: SignInProps = { routing: 'path', path: '/sign-in' };
const FORCE_REDIRECT = 'sign_in_force_redirect_url=%2Ffrom-one-tap';

const shownUrl = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;

async function arriveAt(url: string, pending: 'first factor' | 'second factor', props: SignInProps = PATH_ROUTING) {
  visit('/sign-in');
  const rendered = await renderSignIn(
    { signIn: { users: { [EMAIL]: { password: PASSWORD, secondFactors: ['totp'] } } } },
    PATH_ROUTING,
  );
  await submitIdentifier(rendered.user);
  await passwordHeading();
  if (pending === 'second factor') {
    await submitPassword(rendered.user);
    await totpHeading();
  }
  rendered.unmount();
  resetAuthSignals();
  visit(url);
  const view = await renderWithClerk(<SignIn {...props} />);
  return { ...rendered, ...view };
}

describe('opening the first factor from a legacy link, in path routing', () => {
  it.each([
    ['the redirect callback’s default first-factor URL', '/sign-in#/factor-one', '/sign-in/factor-one'],
    ['One Tap’s first-factor URL', `/sign-in#/factor-one?${FORCE_REDIRECT}`, `/sign-in/factor-one?${FORCE_REDIRECT}`],
  ])('shows the password screen from %s and moves the hash into the path', async (_producer, link, url) => {
    await arriveAt(link, 'first factor');

    expect(await passwordHeading()).toBeInTheDocument();
    expect(screen.getByText(EMAIL)).toBeInTheDocument();
    expect(shownUrl()).toBe(url);
  });

  it('lands a sign-in from One Tap’s first-factor URL on the URL it carries', async () => {
    const { user, navigate } = await arriveAt(`/sign-in#/factor-one?${FORCE_REDIRECT}`, 'first factor');
    await passwordHeading();

    await submitPassword(user);
    await totpHeading();
    await enterSecondFactorCode(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/from-one-tap'));
  });
});

describe('opening the second factor from a legacy link, in path routing', () => {
  it.each([
    ['the redirect callback’s default second-factor URL', '/sign-in#/factor-two', '/sign-in/factor-two'],
    ['the Web3 sign-in’s default second-factor URL', '/sign-in#/factor-two', '/sign-in/factor-two'],
    ['sign-up’s second-factor URL', '/sign-in#/factor-two', '/sign-in/factor-two'],
    ['One Tap’s second-factor URL', `/sign-in#/factor-two?${FORCE_REDIRECT}`, `/sign-in/factor-two?${FORCE_REDIRECT}`],
  ])('shows the second factor from %s and moves the hash into the path', async (_producer, link, url) => {
    const { fapi } = await arriveAt(link, 'second factor');

    expect(await totpHeading()).toBeInTheDocument();
    expect(shownUrl()).toBe(url);
    expect(fapi.signIn.creations).toHaveLength(1);
  });

  it('lands a sign-in from One Tap’s second-factor URL on the URL it carries', async () => {
    const { user, navigate } = await arriveAt(`/sign-in#/factor-two?${FORCE_REDIRECT}`, 'second factor');
    await totpHeading();

    await enterSecondFactorCode(user);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/from-one-tap'));
  });

  it('replaces a legacy second-factor link with start when no sign-in is pending', async () => {
    visit('/sign-in#/factor-two');
    await renderSignIn({}, PATH_ROUTING);

    expect(await screen.findByRole('heading', { name: 'Sign in to Acme' })).toBeInTheDocument();
    await waitFor(() => expect(shownUrl()).toBe('/sign-in'));
  });
});

describe('opening a step from a legacy link, in virtual routing', () => {
  it.each([
    { link: `/app#/factor-one?${FORCE_REDIRECT}`, pending: 'first factor', heading: passwordHeading },
    { link: `/app#/factor-two?${FORCE_REDIRECT}`, pending: 'second factor', heading: totpHeading },
  ] as const)(
    'shows the $pending screen and moves only the redirect into the query',
    async ({ link, pending, heading }) => {
      await arriveAt(link, pending, {});

      expect(await heading()).toBeInTheDocument();
      expect(shownUrl()).toBe(`/app?${FORCE_REDIRECT}`);
    },
  );
});
