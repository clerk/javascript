import { Poller } from '@clerk/shared/poller';

import type { SignUpEmailLinkModel, SignUpEmailLinkOutcome, SignUpEmailLinkWait } from '../sign-up.model';
import type { SignUpModelScope } from '../sign-up.scope.model';
import { run } from '../sign-up.scope.model';

export function signUpEmailLink({ clerk, signUp, next, urls }: SignUpModelScope): SignUpEmailLinkModel {
  const wait = (): SignUpEmailLinkWait => {
    const resource = clerk.client?.signUp;
    const { run: poll, stop } = Poller();
    let cancelled = false;
    const cancel = () => {
      cancelled = true;
      stop();
    };
    const outcome = new Promise<SignUpEmailLinkOutcome>((resolve, reject) => {
      void poll(async () => {
        if (cancelled) {
          stop();
          return;
        }
        try {
          const reloaded = await resource?.reload();
          const verification = reloaded?.verifications.emailAddress;
          if (verification?.status === 'expired') {
            cancel();
            resolve({ type: 'expired' });
          } else if (reloaded && verification?.status === 'verified') {
            cancel();
            resolve({
              type: 'verified',
              result: verification.verifiedFromTheSameClient()
                ? { type: 'email_link_status', status: 'signed-in-other-tab' }
                : next(reloaded.__internal_future),
            });
          }
        } catch (cause) {
          cancel();
          reject(cause instanceof Error ? cause : new Error(String(cause)));
        }
      });
    });
    return { outcome, cancel };
  };

  return {
    target: signUp.emailAddress ?? '',
    send: () => run(() => signUp.verifications.sendEmailLink({ verificationUrl: urls.callback('verify') })),
    wait,
  };
}
