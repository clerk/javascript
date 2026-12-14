'use client';

import { UIProvider, TaskResetPassword } from '@clerk/nextjs/preview';

export default function Page() {
  return (
    <UIProvider>
      <TaskResetPassword
        redirectUrlComplete='/'
        fallback={<p>reset-password-loading</p>}
      />
    </UIProvider>
  );
}
