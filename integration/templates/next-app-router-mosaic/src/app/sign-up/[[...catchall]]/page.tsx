'use client';

import { SignUp, UIProvider } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider>
      <SignUp
        path='/sign-up'
        fallback={<>Loading sign up</>}
      />
    </UIProvider>
  );
}
