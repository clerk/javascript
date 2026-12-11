'use client';

import type { ReactElement } from 'react';

import { useAPIKeysModel } from './api-keys.model';
import type { APIKeysProps } from './api-keys.types';
import { APIKeysTable } from './api-keys-table';

/**
 * The API keys of the active organization, or of the signed-in user when no organization is active: a table to
 * search, create and revoke them. It reads the subject from Clerk, so it takes no data. It renders `fallback` until
 * Clerk answers, or while API keys are unavailable to the user, and nothing when nobody is signed in.
 *
 * @example
 * ```tsx
 * import { APIKeys } from '@clerk/nextjs/preview';
 *
 * <APIKeys />
 * ```
 *
 * @example
 * `perPage` sets the page size, and `showDescription` adds a description field to the create form.
 * ```tsx
 * <APIKeys perPage={20} showDescription />
 * ```
 */
export function APIKeys({ fallback, ...props }: APIKeysProps = {}): ReactElement | null {
  const model = useAPIKeysModel();

  if (model.status === 'loading') {
    return <>{fallback}</>;
  }

  if (model.status === 'hidden') {
    return null;
  }

  return (
    <APIKeysTable
      {...props}
      subject={model.subject}
      fallback={fallback}
    />
  );
}
