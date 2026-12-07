'use client';

import type { ReactElement, ReactNode } from 'react';

import { useComponentMountedTelemetry } from '../../hooks/use-component-mounted-telemetry';
import { useAPIKeysModel } from './api-keys.model';
import type { APIKeysTableProps } from './api-keys-table';
import { APIKeysTable } from './api-keys-table';

/** Everything `<APIKeys />` takes. */
export interface APIKeysProps extends Pick<APIKeysTableProps, 'perPage' | 'showDescription'> {
  /**
   * Fallback while loading.
   *
   * Note that the component renders nothing when the user is signed out, so using this on pages that are
   * reachable while both signed-out and signed-in can result in Fallback->Nothing. It also stays on the fallback
   * when API keys are off for the instance, or the user can't read the organization's keys.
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
  useComponentMountedTelemetry('APIKeys', { showDescription: Boolean(props.showDescription) });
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
