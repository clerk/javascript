import { runProtectCheck } from '@clerk/shared/internal/clerk-js/protectCheckRunner';

import type { SignUpCreateResult, SignUpProtectModel } from '../sign-up.model';
import type { SignUpModelScope } from '../sign-up.scope.model';
import { blockedBy, run } from '../sign-up.scope.model';

export function signUpProtect({ clerk, environment, signUp, next }: SignUpModelScope): SignUpProtectModel {
  return {
    challengeId: signUp.protectCheck?.token,
    resolve: async ({ container, setWidgetVisible, expiredReloads }) => {
      const challenge = signUp.protectCheck;
      if (challenge) {
        const outcome = await runProtectCheck<SignUpCreateResult>(
          {
            getProtectCheck: () => signUp.protectCheck,
            getResource: () => next(signUp),
            reload: () => clerk.client?.signUp.reload() ?? Promise.resolve(),
            submitProtectCheck: async params => {
              const result = await signUp.submitProtectCheck(params);
              const blocked = blockedBy(result.error);
              if (blocked) {
                return { type: 'blocked', details: blocked };
              }
              await run(() => Promise.resolve(result));
              return next(signUp);
            },
          },
          challenge,
          {
            container,
            expiredReloads,
            setWidgetVisible,
            loadTimeoutMs:
              clerk.__internal_protectChallengeLoadTimeoutMs ?? environment.protectConfig?.challenge_load_timeout_ms,
          },
        );
        if (outcome.status === 'resolved') {
          return outcome.resource;
        }
      }
      return next(signUp);
    },
  };
}
