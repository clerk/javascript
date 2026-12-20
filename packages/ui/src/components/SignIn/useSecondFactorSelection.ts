import type { SignInFactor, VerificationResource } from '@clerk/shared/types';
import React from 'react';

import { useIsWebAuthnSupported } from '../../hooks';
import { determineStartingSignInSecondFactor } from './utils';

const secondFactorKey = (factor: SignInFactor | null | undefined) => {
  if (!factor) {
    return '';
  }
  let key = factor.strategy;
  if ('phoneNumberId' in factor) {
    key += factor.phoneNumberId;
  }
  return key;
};

export function useSecondFactorSelection<T extends SignInFactor = SignInFactor>(
  availableFactors: T[] | null,
  secondFactorVerification?: Pick<VerificationResource, 'status' | 'strategy'> | null,
) {
  const webAuthnSupported = useIsWebAuthnSupported();
  const [currentFactor, setCurrentFactor] = React.useState<T | null>(
    () => determineStartingSignInSecondFactor(availableFactors, webAuthnSupported) as T | null,
  );
  const lastPreparedFactorKeyRef = React.useRef(
    secondFactorVerification?.status === 'unverified' && secondFactorVerification.strategy === currentFactor?.strategy
      ? secondFactorKey(currentFactor)
      : '',
  );

  const [showAllStrategies, setShowAllStrategies] = React.useState<boolean>(!currentFactor);
  const toggleAllStrategies = () => setShowAllStrategies(s => !s);

  const handleFactorPrepare = () => {
    lastPreparedFactorKeyRef.current = secondFactorKey(currentFactor);
  };

  const selectFactor = (factor: T) => {
    setCurrentFactor(factor);
    setShowAllStrategies(false);
  };

  const factorAlreadyPrepared = lastPreparedFactorKeyRef.current === secondFactorKey(currentFactor);

  return {
    currentFactor,
    factorAlreadyPrepared,
    handleFactorPrepare,
    selectFactor,
    showAllStrategies,
    toggleAllStrategies,
  };
}
