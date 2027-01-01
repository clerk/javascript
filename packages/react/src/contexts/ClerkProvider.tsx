import { ClerkContextProvider, ClerkInstanceContext } from '@clerk/shared/react';
import React from 'react';

import { errorThrower } from '../errors/errorThrower';
import { multipleClerkProvidersError } from '../errors/messages';
import { IsomorphicClerk } from '../isomorphicClerk';
import type { ClerkProviderProps, IsomorphicClerkOptions, Ui } from '../types';
import { mergeWithEnv } from '../utils';
import { IS_REACT_SHARED_VARIANT_COMPATIBLE } from '../utils/versionCheck';

function ClerkProviderBase<TUi extends Ui>(props: ClerkProviderProps<TUi>) {
  const { initialState, children, ...restIsomorphicClerkOptions } = props;

  // Merge options with environment variable fallbacks (supports Vite's VITE_CLERK_* env vars)
  const mergedOptions = mergeWithEnv(restIsomorphicClerkOptions as unknown as IsomorphicClerkOptions);
  const { isomorphicClerk, clerkStatus } = useLoadedIsomorphicClerk(mergedOptions);

  return (
    <ClerkContextProvider
      initialState={initialState}
      // @ts-expect-error - Fixme!
      clerk={isomorphicClerk}
      clerkStatus={clerkStatus}
    >
      {children}
    </ClerkContextProvider>
  );
}

function ClerkProviderGuard<TUi extends Ui>(props: ClerkProviderProps<TUi>) {
  // Context is per React tree, so a second root or React Native surface sharing
  // the JS runtime can never false-positive as a nested provider.
  if (React.useContext(ClerkInstanceContext)) {
    errorThrower.throw(multipleClerkProvidersError);
  }
  return <ClerkProviderBase {...props} />;
}

// Cast preserves the pre-existing public type of ClerkProvider so the export is not a breaking change.
const ClerkProvider = ClerkProviderGuard as typeof ClerkProviderBase & { displayName: string };

ClerkProvider.displayName = 'ClerkProvider';

export { ClerkProvider };

// Default clerkUIVariant based on React version compatibility.
// Computed once at module level for optimal performance.
const DEFAULT_CLERK_UI_VARIANT = IS_REACT_SHARED_VARIANT_COMPATIBLE ? ('shared' as const) : ('' as const);

const useLoadedIsomorphicClerk = (mergedOptions: IsomorphicClerkOptions) => {
  // Merge default clerkUIVariant with user options.
  // User-provided options spread last to allow explicit overrides.
  // The shared variant expects React to be provided via globalThis.__clerkSharedModules
  // (set up by @clerk/ui/register import), which reduces bundle size.
  const optionsWithDefaults = React.useMemo(
    () => ({
      clerkUIVariant: DEFAULT_CLERK_UI_VARIANT,
      ...mergedOptions,
    }),
    [mergedOptions],
  );
  const isomorphicClerkRef = React.useRef(IsomorphicClerk.getOrCreateInstance(optionsWithDefaults));
  const [clerkStatus, setClerkStatus] = React.useState(isomorphicClerkRef.current.status);
  const shouldSyncAppearanceOnMountRef = React.useRef(isomorphicClerkRef.current.loaded);
  const shouldSyncLocalizationOnMountRef = React.useRef(isomorphicClerkRef.current.loaded);
  const prevAppearanceRef = React.useRef(mergedOptions.appearance);
  const prevLocalizationRef = React.useRef(mergedOptions.localization);

  React.useEffect(() => {
    if (prevAppearanceRef.current === mergedOptions.appearance && !shouldSyncAppearanceOnMountRef.current) {
      return;
    }
    shouldSyncAppearanceOnMountRef.current = false;
    prevAppearanceRef.current = mergedOptions.appearance;
    void isomorphicClerkRef.current.__internal_updateProps({ appearance: mergedOptions.appearance });
  }, [mergedOptions.appearance]);

  React.useEffect(() => {
    if (prevLocalizationRef.current === mergedOptions.localization && !shouldSyncLocalizationOnMountRef.current) {
      return;
    }
    shouldSyncLocalizationOnMountRef.current = false;
    prevLocalizationRef.current = mergedOptions.localization;
    void isomorphicClerkRef.current.__internal_updateProps({ options: mergedOptions });
  }, [mergedOptions.localization]);

  React.useEffect(() => {
    isomorphicClerkRef.current.on('status', setClerkStatus);
    return () => {
      if (isomorphicClerkRef.current) {
        isomorphicClerkRef.current.off('status', setClerkStatus);
      }
      IsomorphicClerk.clearInstance();
    };
  }, []);

  return { isomorphicClerk: isomorphicClerkRef.current, clerkStatus };
};
