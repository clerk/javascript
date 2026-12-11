import type { ReactNode } from 'react';

/** Everything `<APIKeys />` takes. */
export interface APIKeysProps {
  /**
   * How many API keys each page of the table lists. A value that isn't a positive whole number uses
   * the default.
   *
   * @default 10
   */
  perPage?: number;
  /**
   * When set to `true`, adds an optional description field to the form that creates a key.
   *
   * @default false
   */
  showDescription?: boolean;
  /**
   * Rendered while Clerk loads, and in place of the table when API keys are turned off for your app or
   * the user can't read the active organization's keys. Nothing renders once Clerk answers that
   * nobody is signed in.
   */
  fallback?: ReactNode;
}

export interface APIKeysPageProps extends Pick<APIKeysProps, 'perPage' | 'showDescription'> {
  /**
   * When set to `true`, removes the API keys page from the profile.
   *
   * @default false
   */
  hide?: boolean;
}
