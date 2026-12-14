'use client';

import { SignUp, UIProvider } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider>
      <SignUp fallback={<>Loading sign up</>} />
    </UIProvider>
  );
}
