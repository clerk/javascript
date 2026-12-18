import { createDeferredPromise } from '@clerk/shared/utils';
import { act, render, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { click, query } from '../../../../__tests__/testing';
import { MosaicProvider } from '../../../../mosaic-provider';
import { useUserProfileActiveDevicesController } from '../user-profile-active-devices-section.controller';
import type { UserProfileDevice } from '../user-profile-active-devices-section.types';
import { UserProfileActiveDevicesSectionView } from '../user-profile-active-devices-section.view';

const current: UserProfileDevice = {
  id: 'current',
  name: 'Safari on macOS',
  description: 'Salt Lake City, UT, United States',
  type: 'desktop',
  isCurrent: true,
};

const mobile: UserProfileDevice = {
  id: 'mobile',
  name: 'Safari on iOS',
  description: 'Last seen 2 weeks ago · Orem, UT, United States',
  type: 'mobile',
};

function ActiveDevices({ devices, revokeAll }: { devices: UserProfileDevice[]; revokeAll: () => Promise<void> }) {
  const controller = useUserProfileActiveDevicesController({ devices, revokeAll });
  return <UserProfileActiveDevicesSectionView {...controller} />;
}

describe('signing out of all other devices', () => {
  async function renderAll(onSignOutAllOtherDevices: () => void | Promise<void>, devices = [current, mobile]) {
    return render(
      <MosaicProvider>
        <ActiveDevices
          devices={devices}
          revokeAll={async () => {
            await onSignOutAllOtherDevices();
          }}
        />
      </MosaicProvider>,
    );
  }

  const confirmation = () => query.alertdialog();

  it('confirms first, naming how many devices it covers', async () => {
    const onSignOutAllOtherDevices = vi.fn();
    await renderAll(onSignOutAllOtherDevices, [current, mobile, { id: 'desktop', name: 'Clerk App', type: 'desktop' }]);
    await click(query.button('Sign out of all devices'));

    expect(within(confirmation()).getByText(/2 other devices will be signed out/)).toBeInTheDocument();
    expect(onSignOutAllOtherDevices).not.toHaveBeenCalled();

    await click(within(confirmation()).getByRole('button', { name: 'Sign out' }));
    expect(onSignOutAllOtherDevices).toHaveBeenCalledOnce();
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
  });

  it('leaves the devices alone when the confirmation is cancelled', async () => {
    const onSignOutAllOtherDevices = vi.fn();
    await renderAll(onSignOutAllOtherDevices);
    await click(query.button('Sign out of all devices'));
    await click(within(confirmation()).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(onSignOutAllOtherDevices).not.toHaveBeenCalled();
  });

  it('holds the confirmation open and explains a failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onSignOutAllOtherDevices = vi
      .fn()
      .mockRejectedValueOnce(new Error('Cannot read properties of undefined'))
      .mockResolvedValue(undefined);
    await renderAll(onSignOutAllOtherDevices);
    await click(query.button('Sign out of all devices'));
    await click(within(confirmation()).getByRole('button', { name: 'Sign out' }));

    await waitFor(() =>
      expect(query.alert()).toHaveTextContent('Something went wrong signing these devices out. Please try again.'),
    );
    expect(confirmation()).toBeInTheDocument();

    await click(within(confirmation()).getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(onSignOutAllOtherDevices).toHaveBeenCalledTimes(2);
  });

  it('ignores a second press while one is in flight', async () => {
    const signOutAll = createDeferredPromise();
    const onSignOutAllOtherDevices = vi.fn(() => signOutAll.promise);
    await renderAll(onSignOutAllOtherDevices);
    await click(query.button('Sign out of all devices'));
    const confirm = within(confirmation()).getByRole('button', { name: 'Sign out' });
    await click(confirm);
    await waitFor(() => expect(confirm).toHaveAttribute('aria-busy'));
    await click(confirm);

    expect(onSignOutAllOtherDevices).toHaveBeenCalledTimes(1);

    await act(async () => {
      signOutAll.resolve();
      await signOutAll.promise;
    });
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
  });
});
