import { useRef } from 'react';

/**
 * Tracks the code send in flight, because Clerk refuses a code checked before its send returns. `waitForSend` resolves
 * to `false` when that send fails. A send that has already settled is not waited on, so the code of an earlier send can
 * still be checked after a Resend fails.
 */
export function usePendingSend<Args extends unknown[]>(sendCode: (...args: Args) => Promise<void>) {
  const pending = useRef<Promise<boolean>>(undefined);

  return {
    sendCode: (...args: Args) => {
      const send = sendCode(...args);
      const settled = send.then(
        () => true,
        () => false,
      );
      pending.current = settled;
      void settled.then(() => {
        if (pending.current === settled) {
          pending.current = undefined;
        }
      });
      return send;
    },
    waitForSend: async () => (await pending.current) ?? true,
  };
}
