import { useEffect } from 'react';

import { setup } from '../../machine/setup';
import type { DoneInvokeEvent } from '../../machine/types';
import { useMachine } from '../../machine/use-machine';
import type { GoogleIdentity, GoogleOneTapModel } from './google-one-tap.model';

export interface GoogleOneTapPromptOptions {
  cancelOnTapOutside?: boolean;
  itpSupport?: boolean;
  fedCmSupport?: boolean;
}

type GoogleOneTapReadyModel = Extract<GoogleOneTapModel, { status: 'ready' }>;

type PromptMoment = { type: 'credential'; token: string } | { type: 'skipped' };

interface OneTapContext {
  google: GoogleIdentity | undefined;
  token: string;
  load: () => Promise<GoogleIdentity>;
  prompt: (google: GoogleIdentity | undefined) => Promise<PromptMoment>;
  authenticate: (token: string) => Promise<void>;
}

const openPrompts = new WeakMap<GoogleIdentity, { close: () => void }>();

const { createMachine, assign, fromPromise } = setup<OneTapContext, never>();

const oneTapMachine = createMachine({
  id: 'googleOneTap',
  initial: 'loading',
  context: {
    google: undefined,
    token: '',
    load: () => Promise.reject(new Error('[Clerk] Google One Tap has no loader')),
    prompt: () => Promise.resolve({ type: 'skipped' }),
    authenticate: () => Promise.resolve(),
  },
  states: {
    loading: {
      invoke: fromPromise(context => context.load(), {
        onDone: {
          target: 'prompting',
          actions: assign<DoneInvokeEvent<GoogleIdentity>>((_, event) => ({ google: event.output })),
        },
        onError: {
          target: 'stopped',
          actions: (_, event) => console.error('[Clerk] Could not load Google One Tap', event.error),
        },
      }),
    },
    prompting: {
      invoke: fromPromise(context => context.prompt(context.google), {
        onDone: [
          {
            target: 'authenticating',
            guard: (_, event) => event.output.type === 'credential',
            actions: assign<DoneInvokeEvent<PromptMoment>>((_, event) => ({
              token: event.output.type === 'credential' ? event.output.token : '',
            })),
          },
          { target: 'stopped' },
        ],
      }),
    },
    authenticating: {
      invoke: fromPromise(context => context.authenticate(context.token), {
        onDone: { target: 'stopped' },
        onError: {
          target: 'stopped',
          actions: (_, event) => console.error('[Clerk] Google One Tap could not sign the user in', event.error),
        },
      }),
    },
    stopped: {},
  },
});

export function useGoogleOneTapController(
  { clientId, load, authenticate }: GoogleOneTapReadyModel,
  { cancelOnTapOutside, itpSupport, fedCmSupport }: GoogleOneTapPromptOptions,
): void {
  const [, , actor] = useMachine(oneTapMachine, {
    context: {
      load,
      authenticate,
      prompt: google =>
        new Promise(resolve => {
          if (!google || openPrompts.has(google)) {
            resolve({ type: 'skipped' });
            return;
          }
          const settle = (moment: PromptMoment) => {
            openPrompts.delete(google);
            resolve(moment);
          };
          openPrompts.set(google, {
            close: () => {
              google.accounts.id.cancel();
              settle({ type: 'skipped' });
            },
          });
          google.accounts.id.initialize({
            client_id: clientId,
            callback: ({ credential }) => settle({ type: 'credential', token: credential }),
            itp_support: itpSupport,
            cancel_on_tap_outside: cancelOnTapOutside,
            auto_select: false,
            use_fedcm_for_prompt: fedCmSupport,
          });
          google.accounts.id.prompt(moment => {
            if (moment.getMomentType() === 'skipped') {
              settle({ type: 'skipped' });
            }
          });
        }),
    },
  });

  useEffect(
    () => () => {
      const { google } = actor.getSnapshot().context;
      if (google) {
        openPrompts.get(google)?.close();
      }
    },
    [actor],
  );
}
