import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { holdRequests } from '../../../__tests__/feature/fake-fapi';
import type { RoutingMode } from '../../../routing/use-mosaic-location';
import { SignUp, type SignUpProps } from '../sign-up';
import { enterCode, renderSignUp, submitStart, visitWithQuery } from './sign-up.fixtures';

const ACTIVATION = '/v1/client/sessions/:id/touch';
const ACTIVATION_ERROR = 'The session could not be activated.';

const MODES: Array<{ routing: RoutingMode; page: string; props: SignUpProps }> = [
  { routing: 'virtual', page: '/app', props: {} },
  { routing: 'path', page: '/sign-up', props: { routing: 'path', path: '/sign-up' } },
  { routing: 'hash', page: '/app', props: { routing: 'hash' } },
  { routing: 'query', page: '/app', props: { routing: 'query' } },
];

describe('opening sign-up on a sign-up that is already complete', () => {
  it.each(MODES)(
    'activates the session once behind the loading screen, in $routing routing',
    async ({ page, props }) => {
      visitWithQuery(page);
      const { fapi, user, navigate, rerender } = await renderSignUp({}, props, {
        signUpFallbackRedirectUrl: '/welcome',
      });
      const failed = holdRequests('post', ACTIVATION);
      await submitStart(user);
      await enterCode(user);
      await waitFor(() => expect(failed.requests).toHaveLength(1));
      failed.fail('form_param_invalid', ACTIVATION_ERROR);
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(ACTIVATION_ERROR));

      const retry = holdRequests('post', ACTIVATION);
      rerender(<span />);
      rerender(<SignUp {...props} />);

      expect(await screen.findByRole('progressbar', { name: 'Loading…' })).toBeInTheDocument();
      await waitFor(() => expect(retry.requests).toHaveLength(1));
      expect(screen.queryByRole('heading', { name: 'Verify your email' })).toBeNull();
      retry.release();

      await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.stringContaining('/welcome')));
      expect(retry.requests).toHaveLength(1);
      expect(fapi.signUp.preparations).toEqual(['email_code']);
      expect(fapi.client.sessions).toHaveLength(1);
    },
  );
});
