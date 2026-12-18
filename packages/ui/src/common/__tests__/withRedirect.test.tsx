import React from 'react';
import { describe, expect, it } from 'vitest';

import { bindCreateFixtures } from '@/test/create-fixtures';
import { render } from '@/test/utils';
import { withRedirect, withRedirectToAfterSignIn } from '@/ui/common/withRedirect';

const { createFixtures } = bindCreateFixtures('SignIn');

describe('withRedirect', () => {
  it('redirects to the redirect url provided when condition is met', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.withUser({});
    });

    const WithHOC = withRedirect(
      () => <></>,
      () => true,
      () => '/',
      'Redirecting to /',
    );

    render(<WithHOC />, { wrapper });

    expect(fixtures.router.navigate).toHaveBeenCalledWith('/');
  });

  it('does no redirects to the redirect url provided when the condition is not met', async () => {
    const { wrapper, fixtures } = await createFixtures(f => {
      f.withUser({});
    });

    const WithHOC = withRedirect(
      () => <></>,
      () => false,
      () => '/',
      'Redirecting to /',
    );

    render(<WithHOC />, { wrapper });

    expect(fixtures.router.navigate).not.toHaveBeenCalledWith('/');
  });
});

describe('withRedirectToAfterSignIn', () => {
  const Form = withRedirectToAfterSignIn(() => <p>Sign in form</p>);
  const consentUrl = 'http://localhost/oauth-consent?client_id=client_1';
  const withHint = bindCreateFixtures('SignIn', {
    router: { queryParams: { oauth_consent_forward: 'true', redirect_url: consentUrl } },
  });
  const withoutHint = bindCreateFixtures('SignIn', { router: { queryParams: { redirect_url: consentUrl } } });

  it('forwards a signed-in user to the redirect url when the OAuth consent hint is present', async () => {
    const { wrapper, fixtures } = await withHint.createFixtures(f => {
      f.withMultiSessionMode();
      f.withUser({});
    });

    const { queryByText } = render(<Form />, { wrapper });

    expect(fixtures.router.navigate).toHaveBeenCalledWith(consentUrl);
    expect(queryByText('Sign in form')).toBeNull();
  });

  it('shows the form to a signed-in user in multi-session mode without the hint', async () => {
    const { wrapper, fixtures } = await withoutHint.createFixtures(f => {
      f.withMultiSessionMode();
      f.withUser({});
    });

    const { getByText } = render(<Form />, { wrapper });

    expect(getByText('Sign in form')).toBeInTheDocument();
    expect(fixtures.router.navigate).not.toHaveBeenCalled();
  });

  it('shows the form to a signed-out user when the hint is present', async () => {
    const { wrapper, fixtures } = await withHint.createFixtures(f => f.withMultiSessionMode());

    const { getByText } = render(<Form />, { wrapper });

    expect(getByText('Sign in form')).toBeInTheDocument();
    expect(fixtures.router.navigate).not.toHaveBeenCalled();
  });
});
