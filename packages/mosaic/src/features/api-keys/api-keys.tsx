'use client';

import type { ReactElement, ReactNode } from 'react';

import { useAPIKeysModel } from './api-keys.model';
import type { APIKeysTableProps } from './api-keys-table';
import { APIKeysTable } from './api-keys-table';

/** Everything `<APIKeys />` takes. */
export interface APIKeysProps extends Pick<APIKeysTableProps, 'perPage' | 'showDescription'> {
  /**
   * Rendered while Clerk loads, and in place of the table when API keys are turned off for your app or
   * the user can't read the active organization's keys. Nothing renders once Clerk answers that
   * nobody is signed in.
   */
  fallback?: ReactNode;
}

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
