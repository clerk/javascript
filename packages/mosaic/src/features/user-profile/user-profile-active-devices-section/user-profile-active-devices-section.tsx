import { useUserProfileActiveDevicesController } from './user-profile-active-devices-section.controller';
import type { ReadyActiveDevicesModel } from './user-profile-active-devices-section.model';
import { useUserProfileActiveDevicesModel } from './user-profile-active-devices-section.model';
import { UserProfileActiveDevicesSectionSkeleton } from './user-profile-active-devices-section.skeleton';
import type { UserProfileActiveDevicesSectionProps } from './user-profile-active-devices-section.types';
import { UserProfileActiveDevicesSectionView } from './user-profile-active-devices-section.view';

/**
 * The devices signed in to the user's account, with a way to sign out of each one but the current
 * device. It reads the user from Clerk, so it takes no data. It renders `fallback` until Clerk
 * answers, and nothing at all when nobody is signed in.
 *
 * @example
 * ```tsx
 * <UserProfileActiveDevicesSection />
 * ```
 */
export function UserProfileActiveDevicesSection({ fallback = null }: UserProfileActiveDevicesSectionProps) {
  const model = useUserProfileActiveDevicesModel();
  if (model.status === 'hidden') {
    return null;
  }
  if (model.status === 'loading') {
    return fallback;
  }
  if (model.status === 'loadingDevices') {
    return <UserProfileActiveDevicesSectionSkeleton />;
  }
  return (
    <ActiveDevices
      key={model.identity}
      model={model}
    />
  );
}

function ActiveDevices({ model }: { model: ReadyActiveDevicesModel }) {
  const controller = useUserProfileActiveDevicesController(model);
  return <UserProfileActiveDevicesSectionView {...controller} />;
}
