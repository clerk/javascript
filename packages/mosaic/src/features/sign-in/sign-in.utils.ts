import type { ClientTrustState, VerificationResource } from '@clerk/shared/types';

import type { MosaicMessages } from '../../localization';
import { fill } from '../../localization';
import { formatPhoneIdentifier } from '../auth-flow/auth-flow.utils';
import type { SignInRoute } from './sign-in.routes';
import type {
  SignInCodeMethod,
  SignInFactorOneCodeMethod,
  SignInFactorTwoMethod,
  SignInMethod,
  SignInOverlay,
  SignInPasswordOverlay,
  SignInResetMethod,
  SignInScreen,
  SignInStatus,
} from './sign-in.types';

export type FactorVerificationState = Pick<VerificationResource, 'status' | 'strategy'>;

/** Whether the method's card has a code sent to an email address or a phone number. */
export function isCodeMethod(method: SignInMethod | SignInFactorTwoMethod): method is SignInCodeMethod {
  return method.strategy === 'email_code' || method.strategy === 'phone_code';
}

/** Whether `strategy` is a reset code's, the first factor that lets the user set a new password. */
export function isResetStrategy(strategy: string | null): strategy is SignInResetMethod['strategy'] {
  return strategy === 'reset_password_email_code' || strategy === 'reset_password_phone_code';
}

/**
 * The starting method's id when a code is already out on arrival, matching `ui`'s `lastPreparedFactorKeyRef`
 * initialization so a reload on a code card does not send a second code. Factor-two follows the same rule, where `ui`
 * sends a code on every load. FAPI's verification names a strategy but not the address, so when another method shares
 * the starting method's strategy the code may have gone there, and the card sends a new one.
 */
export function initialPreparedMethodId(
  startingMethod: SignInMethod | SignInFactorTwoMethod | null,
  methods: readonly (SignInMethod | SignInFactorTwoMethod)[],
  verification: FactorVerificationState,
): string | null {
  if (!startingMethod || !isCodeMethod(startingMethod)) {
    return null;
  }
  const sharesStrategy = methods.some(
    method => method.id !== startingMethod.id && method.strategy === startingMethod.strategy,
  );
  return !sharesStrategy && verification.status === 'unverified' && verification.strategy === startingMethod.strategy
    ? startingMethod.id
    : null;
}

/**
 * Whether opening `method` needs a code sent. Skips when this sign-in already prepared the same method (by id, so a
 * second email address still sends) and its verification is still pending or verified, as `ui`'s code form checks.
 */
export function needsCodeSent(
  method: SignInFactorOneCodeMethod,
  verification: FactorVerificationState,
  preparedMethodId: string | null,
): boolean {
  const active = verification.status === 'unverified' || verification.status === 'verified';
  return !(preparedMethodId === method.id && active && verification.strategy === method.strategy);
}

/** The methods the list offers: every drawn method but the card's. */
export function otherMethods<Method extends { id: string }>(
  methods: readonly Method[],
  method: { id: string } | null,
): readonly Method[] {
  return methods.filter(candidate => candidate.id !== method?.id);
}

/**
 * The second factor the screen opens on, in `ui`'s order of preference: the authenticator app, then an SMS code, then
 * the first one listed.
 */
export function startingFactorTwoMethod(methods: readonly SignInFactorTwoMethod[]): SignInFactorTwoMethod | null {
  return (
    methods.find(method => method.strategy === 'totp') ??
    methods.find(method => method.strategy === 'phone_code') ??
    methods[0] ??
    null
  );
}

/**
 * Whether a second-factor card says the sign-in comes from a new device. The new-device check always does. Factor-two
 * does when Clerk has not seen the client and the instance has no second factor of its own, as `ui`'s code form checks.
 */
export function showsNewDeviceNotice(
  status: SignInStatus,
  clientTrustState: ClientTrustState | undefined,
  hasSecondFactorAttribute: boolean,
): boolean {
  return status === 'client_trust' || (clientTrustState === 'new' && !hasSecondFactorAttribute);
}

const FACTOR_TWO_OVERLAY = {
  methods: 'factorTwoMethods',
  help: 'factorTwoHelp',
} as const satisfies Record<SignInOverlay, SignInScreen>;

interface FactorScreenState<Method, Overlay = SignInOverlay> {
  method: Method | null;
  overlay: readonly Overlay[];
}

type FactorOneScreenState = FactorScreenState<SignInMethod | SignInResetMethod, SignInOverlay | SignInPasswordOverlay>;

function factorOneScreen({ method, overlay }: FactorOneScreenState, noMethods: boolean): SignInScreen {
  const top = overlay.at(-1);
  if (top) {
    return top;
  }
  if (!method) {
    return noMethods ? 'noMethods' : 'password';
  }
  return method.strategy === 'password' ? 'password' : 'code';
}

function factorTwoScreen({ method, overlay }: FactorScreenState<SignInFactorTwoMethod>): SignInScreen {
  const top = overlay.at(-1);
  if (top) {
    return FACTOR_TWO_OVERLAY[top];
  }
  if (!method) {
    return 'loading';
  }
  return method.strategy === 'backup_code' ? 'factorTwoBackupCode' : 'factorTwoCode';
}

/**
 * The screen sign-in shows. On a factor's route that is the top overlay, else the card for the factor's method. With
 * no method, factor-one shows no-methods or the password card, and factor-two shows loading, as `ui`'s does. A
 * provider's return shows loading.
 */
export function signInScreen(
  route: SignInRoute,
  factorOne: FactorOneScreenState,
  factorTwo: FactorScreenState<SignInFactorTwoMethod>,
  noMethods: boolean,
): SignInScreen {
  switch (route) {
    case 'start':
      return 'start';
    case 'factorOne':
      return factorOneScreen(factorOne, noMethods);
    case 'factorTwo':
    case 'clientTrust':
      return factorTwoScreen(factorTwo);
    case 'resetPassword':
      return 'resetPassword';
    case 'ssoCallback':
      return 'loading';
    case 'taskChooseOrganization':
      return 'taskChooseOrganization';
    case 'taskResetPassword':
      return 'taskResetPassword';
    case 'taskSetupMfa':
      return 'taskSetupMfa';
  }
}

/** The methods list's label for `method`. */
export function methodLabel(method: SignInMethod, m: MosaicMessages['signIn']): string {
  switch (method.strategy) {
    case 'password':
      return m.alternativeMethods.password;
    case 'email_code':
      return fill(m.alternativeMethods.emailCode, { identifier: method.identifier });
    case 'phone_code':
      return fill(m.alternativeMethods.phoneCode, { identifier: formatPhoneIdentifier(method.identifier) });
  }
}

/**
 * A second-factor card's notice. The new-device notice wins over the reset note, which `ui` shows under the code too and
 * drops from the notice when the device is new.
 */
export function factorTwoNotice(
  showsNewDeviceNotice: boolean,
  isResettingPassword: boolean,
  m: MosaicMessages['signIn'],
): string | undefined {
  if (showsNewDeviceNotice) {
    return m.clientTrust.notice;
  }
  return isResettingPassword ? m.resetPasswordMfa.notice : undefined;
}

/** The second-factor list's label for `method`. */
export function factorTwoMethodLabel(method: SignInFactorTwoMethod, m: MosaicMessages['signIn']): string {
  switch (method.strategy) {
    case 'totp':
      return m.alternativeMethods.totp;
    case 'backup_code':
      return m.alternativeMethods.backupCode;
    case 'email_code':
    case 'phone_code':
      return methodLabel(method, m);
  }
}
