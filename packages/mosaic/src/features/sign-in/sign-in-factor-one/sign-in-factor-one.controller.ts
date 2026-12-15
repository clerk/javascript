import { useState } from 'react';

import type { FlowDirection } from '../../../components/flow';
import type { SignInFactorOneModel } from '../sign-in.model';
import type { SignInCodeMethod, SignInMethod, SignInScreen, SignInScreenFlow } from '../sign-in.types';

export interface SignInFactorOneScreen extends SignInScreenFlow {
  factorOne: SignInFactorOneModel;
  applicationName: string;
  onEditIdentifier: () => void;
  onUseAnotherMethod?: () => void;
}

type FactorOneOverlay = 'methods' | 'help';
type FactorOneScreenName = Exclude<SignInScreen, 'start'>;

interface FactorOneState {
  active: boolean;
  signInId: string | undefined;
  method: SignInMethod | null;
  overlay: readonly FactorOneOverlay[];
  direction: FlowDirection;
  preparedMethodId: string | null;
  visit: number;
}

function initialState(active: boolean, factorOne: SignInFactorOneModel): FactorOneState {
  return {
    active,
    signInId: factorOne.signInId,
    method: active ? factorOne.startingMethod : null,
    overlay: [],
    direction: 1,
    preparedMethodId: active ? factorOne.initialPreparedMethodId : null,
    visit: 0,
  };
}

function screenFor(
  method: SignInMethod | null,
  overlay: readonly FactorOneOverlay[],
  noMethods: boolean,
): FactorOneScreenName {
  const top = overlay[overlay.length - 1];
  if (top === 'help') {
    return 'factorOneHelp';
  }
  if (top === 'methods') {
    return 'factorOneMethods';
  }
  if (!method) {
    return noMethods ? 'factorOneNoMethods' : 'factorOnePassword';
  }
  return method.strategy === 'password' ? 'factorOnePassword' : 'factorOneCode';
}

export interface SignInFactorOneController {
  screen: FactorOneScreenName;
  direction: FlowDirection;
  cardKey: string;
  codeMethod: SignInCodeMethod | null;
  alternativeMethods: readonly SignInMethod[];
  preparedMethodId: string | null;
  onUseAnotherMethod?: () => void;
  onShowHelp: () => void;
  onSelectMethod: (id: string) => void;
  onBack: () => void;
  onPrepared: (signInId: string | undefined, methodId: string) => void;
}

/**
 * Owns factor-one's selected method, the method picker and help overlays, and which code method this mount last
 * prepared. Resets whenever the flow leaves `factorOne` or the sign-in is replaced, and keeps the selected method while a
 * completed sign-in activates.
 */
export function useSignInFactorOneController({
  active,
  factorOne,
  onDismissError,
}: {
  active: boolean;
  factorOne: SignInFactorOneModel;
  onDismissError: () => void;
}): SignInFactorOneController {
  const [state, setState] = useState(() => initialState(active, factorOne));
  const isCurrent = state.active === active && state.signInId === factorOne.signInId;
  const current = isCurrent ? state : initialState(active, factorOne);
  if (!isCurrent) {
    setState(current);
  }

  const alternativeMethods = current.method
    ? factorOne.methods.filter(method => method.id !== current.method?.id)
    : factorOne.methods;

  const showMethods = () => {
    onDismissError();
    setState(prev => ({ ...prev, overlay: ['methods'], direction: 1 }));
  };

  const showHelp = () => {
    onDismissError();
    setState(prev => ({ ...prev, overlay: [...prev.overlay, 'help'], direction: 1 }));
  };

  const selectMethod = (id: string) => {
    const next = factorOne.methods.find(method => method.id === id);
    if (!next) {
      return;
    }
    onDismissError();
    setState(prev => ({ ...prev, method: next, overlay: [], direction: 1, visit: prev.visit + 1 }));
  };

  const back = () => {
    onDismissError();
    setState(prev => ({
      ...prev,
      overlay: prev.overlay.slice(0, -1),
      direction: -1,
      visit: prev.overlay.length === 1 ? prev.visit + 1 : prev.visit,
    }));
  };

  const onPrepared = (signInId: string | undefined, methodId: string) => {
    setState(prev =>
      prev.signInId !== signInId || prev.preparedMethodId === methodId ? prev : { ...prev, preparedMethodId: methodId },
    );
  };

  const codeMethod = current.method && current.method.strategy !== 'password' ? current.method : null;

  return {
    screen: screenFor(current.method, current.overlay, factorOne.noMethods),
    direction: current.direction,
    cardKey: `${factorOne.signInId}:${current.method?.id ?? 'none'}:${current.visit}`,
    codeMethod,
    alternativeMethods,
    preparedMethodId: current.preparedMethodId,
    onUseAnotherMethod: alternativeMethods.length > 0 ? showMethods : undefined,
    onShowHelp: showHelp,
    onSelectMethod: selectMethod,
    onBack: back,
    onPrepared,
  };
}
