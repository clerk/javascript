import { requireOptionalNativeModule } from 'expo';

import type {
  NativeAuthFlowModule,
  NativeClientSyncModule,
  NativeReverificationModule,
  NativeUpdateRequiredViewModule,
} from './NativeClerkModule.types';

interface Spec
  extends
    NativeAuthFlowModule,
    Partial<NativeClientSyncModule>,
    Partial<NativeUpdateRequiredViewModule>,
    Partial<NativeReverificationModule> {
  // Exposed by Expo Modules EventEmitter for the internal `clerkNativeClientInvalidated` event.
  // This is not part of the public @clerk/expo API.
  addListener?(eventName: string, listener?: (...args: unknown[]) => void): { remove: () => void };
}

// Optional so it resolves to null in Expo Go instead of throwing at import time.
export default requireOptionalNativeModule<Spec>('ClerkExpo');
