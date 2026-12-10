import { useState } from 'react';

import type { SignInFactorOneModel } from '../sign-in.model';
import type { SignInScreenFlow } from '../sign-in.types';
import { SignInFactorOneCode } from './sign-in-factor-one-code';
import { SignInFactorOnePassword } from './sign-in-factor-one-password';

export interface SignInFactorOneScreen extends SignInScreenFlow {
  factorOne: SignInFactorOneModel;
  applicationName: string;
  onEditIdentifier: () => void;
}

/**
 * Factor-one's card for the method it opens on, picked once when it mounts, as `ui`'s `SignInFactorOne` does. A sign-in
 * that completes lists no methods, so the card stays until the session is active.
 */
export function SignInFactorOne(props: SignInFactorOneScreen) {
  const [method] = useState(props.factorOne.startingMethod);

  if (method?.strategy === 'email_code' || method?.strategy === 'phone_code') {
    return (
      <SignInFactorOneCode
        {...props}
        method={method}
      />
    );
  }
  return <SignInFactorOnePassword {...props} />;
}
