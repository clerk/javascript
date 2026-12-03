import { Clerk } from '@clerk/clerk-js';

import { publishableKey } from './fake-fapi';

type Signal<T> = (value: T) => void;

interface AuthSignals {
  signInResourceSignal: Signal<{ resource: null }>;
  signInErrorSignal: Signal<{ error: null }>;
  signInFetchSignal: Signal<{ status: 'idle' }>;
  signUpResourceSignal: Signal<{ resource: null }>;
  signUpErrorSignal: Signal<{ error: null }>;
  signUpFetchSignal: Signal<{ status: 'idle' }>;
}

const signals = new Clerk(publishableKey()).__internal_state as unknown as AuthSignals;

export function resetAuthSignals() {
  signals.signInResourceSignal({ resource: null });
  signals.signInErrorSignal({ error: null });
  signals.signInFetchSignal({ status: 'idle' });
  signals.signUpResourceSignal({ resource: null });
  signals.signUpErrorSignal({ error: null });
  signals.signUpFetchSignal({ status: 'idle' });
}
