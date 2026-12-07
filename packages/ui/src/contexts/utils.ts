import { clerkCoreErrorContextProviderNotFound } from '@clerk/shared/internal/clerk-js/errors';

export { getInitialValuesFromQueryParams } from '@clerk/shared/internal/clerk-js/initialValues';
export { populateParamFromObject } from '@clerk/shared/url';

export function assertContextExists(contextVal: unknown, providerName: string): asserts contextVal {
  if (!contextVal) {
    clerkCoreErrorContextProviderNotFound(providerName);
  }
}
