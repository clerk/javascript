import { createDeferredPromise } from '@clerk/shared/utils';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, query } from '../../../__tests__/testing';
import { MosaicProvider } from '../../../mosaic-provider';
import { useUserProfileActiveDevicesController } from '../user-profile-active-devices-section/user-profile-active-devices-section.controller';
import type { UserProfileDevice } from '../user-profile-active-devices-section/user-profile-active-devices-section.view';
import { UserProfileActiveDevicesSectionView } from '../user-profile-active-devices-section/user-profile-active-devices-section.view';
import type { UserProfileMfaSectionViewProps } from '../user-profile-mfa-section/user-profile-mfa-section.view';
import { UserProfileMfaSectionView } from '../user-profile-mfa-section/user-profile-mfa-section.view';
import { useUserProfilePasskeysSectionController } from '../user-profile-passkeys-section/user-profile-passkeys-section.controller';
import type { UserProfilePasskey } from '../user-profile-passkeys-section/user-profile-passkeys-section.view';
import { UserProfilePasskeysSectionView } from '../user-profile-passkeys-section/user-profile-passkeys-section.view';
import { UserProfileSecurityPanelView } from '../user-profile-security-panel.view';

function ActiveDevices({
  devices,
  onSignOutDevice,
  onSignOutAllOtherDevices,
}: {
  devices: UserProfileDevice[];
  onSignOutDevice?: (id: string) => void;
  onSignOutAllOtherDevices?: () => void;
}) {
  const controller = useUserProfileActiveDevicesController({
    devices,
    revoke: onSignOutDevice ? async id => onSignOutDevice(id) : undefined,
    revokeAll: onSignOutAllOtherDevices ? async () => onSignOutAllOtherDevices() : undefined,
  });
  return <UserProfileActiveDevicesSectionView {...controller} />;
}

function Passkeys({ passkeys, onRemove }: { passkeys: UserProfilePasskey[]; onRemove: (id: string) => Promise<void> }) {
  const controller = useUserProfilePasskeysSectionController({
    passkeys,
    onRename: () => Promise.resolve(),
    validateName: () => undefined,
    onRemove,
  });
  return <UserProfilePasskeysSectionView {...controller} />;
}

const devices: UserProfileDevice[] = [
  {
    id: 'current',
    name: 'Safari on macOS',
    description: 'Salt Lake City, UT, United States',
    type: 'desktop',
    isCurrent: true,
  },
  {
    id: 'mobile',
    name: 'Safari on iOS',
    description: 'Last seen 2 weeks ago · Orem, UT, United States',
    type: 'mobile',
  },
  {
    id: 'desktop',
    name: 'Clerk App on macOS',
    description: 'Last seen May 14th, 2026 · San Francisco, CA, United States',
    type: 'desktop',
  },
];

const passkeys = [
  {
    id: 'passkey_1',
    name: 'Passkey',
    createdAtLabel: 'Created today at 10:12 PM',
    lastUsedAtLabel: 'Last used 1h ago',
  },
];

const mfaMethods: UserProfileMfaSectionViewProps['methods'] = [
  { id: 'sms_1', type: 'sms', description: '+1 801-888-8181' },
  { id: 'totp_1', type: 'authenticator' },
  { id: 'backup_1', type: 'backup-codes' },
];

async function renderView(children: ReactNode) {
  return render(
    <MosaicProvider>
      <UserProfileSecurityPanelView>{children}</UserProfileSecurityPanelView>
    </MosaicProvider>,
  );
}

describe('UserProfileSecurityPanelView', () => {
  it('renders its sections in the order given', async () => {
    await renderView(
      <>
        <UserProfilePasskeysSectionView
          registerTrigger={() => null}
          passkeys={passkeys}
        />
        <UserProfileMfaSectionView methods={mfaMethods} />
        <ActiveDevices devices={devices} />
      </>,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Security' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent)).toEqual([
      'Passkeys',
      '2-step verification',
      'Active devices',
    ]);
    const activeDevices = query.group('Active devices');
    expect(within(activeDevices).getAllByRole('listitem')).toHaveLength(3);
    expect(query.button.maybe('Sign out of all devices')).toBeNull();
    expect(query.text('This device')).toBeInTheDocument();
  });

  it('keeps the title when it has no sections', async () => {
    await renderView(null);

    expect(screen.getByRole('heading', { level: 2, name: 'Security' })).toBeInTheDocument();
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
  });

  it('adds an available MFA method through the picker', async () => {
    const onAdd = vi.fn();

    await renderView(
      <UserProfileMfaSectionView
        methods={[
          { id: 'sms_1', type: 'sms', description: '+1 801-888-8181' },
          { id: 'backup_1', type: 'backup-codes' },
        ]}
        onAdd={onAdd}
        addableMethods={['authenticator']}
      />,
    );

    await click(query.button('Add verification method'));
    expect(query.button.maybe(/SMS verification Get a code/)).toBeNull();
    await click(query.button(/Authenticator app Get codes/));
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(onAdd).toHaveBeenCalledWith('authenticator');
  });

  it('forwards security actions', async () => {
    const onSignOutDevice = vi.fn();
    const onSignOutAllOtherDevices = vi.fn();

    await renderView(
      <ActiveDevices
        devices={devices}
        onSignOutDevice={onSignOutDevice}
        onSignOutAllOtherDevices={onSignOutAllOtherDevices}
      />,
    );

    const signOutAll = query.button('Sign out of all devices');
    expect(signOutAll).toHaveAttribute('data-variant', 'outline');
    expect(query.group('Active devices').querySelector('.cl-section-header')).toContainElement(signOutAll);
    await click(signOutAll);
    await click(within(query.alertdialog()).getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());

    const activeDevices = query.group('Active devices');
    await click(within(activeDevices).getByRole('button', { name: 'Manage Safari on iOS' }));
    await click(query.menuitem('Sign out'));
    await click(within(query.alertdialog()).getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());

    expect(onSignOutDevice).toHaveBeenCalledWith('mobile');
    expect(onSignOutAllOtherDevices).toHaveBeenCalledOnce();
  });

  it('keeps supported empty MFA methods and devices actionable', async () => {
    await renderView(
      <>
        <UserProfilePasskeysSectionView
          registerTrigger={() => null}
          passkeys={[]}
          onAdd={vi.fn()}
        />
        <UserProfileMfaSectionView
          methods={[]}
          onAdd={vi.fn()}
          addableMethods={['sms', 'authenticator']}
        />
        <ActiveDevices devices={[]} />
      </>,
    );

    expect(query.text('No verification methods added')).toBeInTheDocument();
    expect(query.button('Add verification method')).toBeInTheDocument();
    expect(query.text('No current device available')).toBeInTheDocument();
  });

  it('withholds sign out from the current device', async () => {
    await renderView(
      <ActiveDevices
        devices={devices}
        onSignOutDevice={vi.fn()}
      />,
    );

    await click(query.button('Manage Safari on macOS'));
    expect(query.menuitem('View details')).toBeInTheDocument();
    expect(query.menuitem.maybe('Sign out')).toBeNull();
  });

  it('keeps the passkeys card when passkeys are empty and Add is unavailable', async () => {
    await renderView(
      <UserProfilePasskeysSectionView
        registerTrigger={() => null}
        passkeys={[]}
      />,
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Passkeys' })).toBeVisible();
    expect(query.text('No passkeys added')).toBeVisible();
    expect(query.button.maybe('Add passkey')).toBeNull();
  });

  it('keeps the empty section and final passkey confirmation mounted without Add', async () => {
    const removal = createDeferredPromise();
    const onRemovePasskey = vi.fn(async () => {
      await removal.promise;
    });
    const { rerender } = await renderView(
      <Passkeys
        passkeys={passkeys}
        onRemove={onRemovePasskey}
      />,
    );

    await click(query.button('Manage Passkey'));
    await click(query.menuitem('Remove passkey'));
    await click(within(query.alertdialog()).getByRole('button', { name: 'Remove' }));

    await rerender(
      <MosaicProvider>
        <UserProfileSecurityPanelView>
          <Passkeys
            passkeys={[]}
            onRemove={onRemovePasskey}
          />
        </UserProfileSecurityPanelView>
      </MosaicProvider>,
    );
    expect(query.alertdialog('Remove passkey')).toBeVisible();

    await act(async () => {
      removal.resolve();
      await removal.promise;
    });
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(query.heading('Passkeys')).toBeVisible();
    expect(query.text('No passkeys added')).toBeVisible();
    expect(query.button.maybe('Add passkey')).toBeNull();
  });

  it('shows supplied backup codes independently and only allows regeneration', async () => {
    const onRegenerateBackupCodes = vi.fn();
    const onRemove = vi.fn();
    const backupCodes = { id: 'backup_1', type: 'backup-codes' as const };
    const backupOnlyView = await renderView(
      <UserProfileMfaSectionView
        methods={[backupCodes]}
        regenerate={{ onClick: onRegenerateBackupCodes, status: 'idle' }}
        onRemove={onRemove}
      />,
    );

    expect(query.text('Backup codes')).toBeVisible();
    backupOnlyView.unmount();

    await renderView(
      <UserProfileMfaSectionView
        methods={[{ id: 'sms_1', type: 'sms' }, backupCodes]}
        regenerate={{ onClick: onRegenerateBackupCodes, status: 'idle' }}
        onRemove={onRemove}
      />,
    );

    expect(query.text('Backup codes')).toBeInTheDocument();
    await click(query.button('Manage SMS verification'));
    expect(query.menuitem.maybe('Manage')).toBeNull();
    await click(query.menuitem('Remove method'));
    const dialog = query.alertdialog('Remove SMS verification');
    expect(dialog).toHaveAccessibleDescription(
      'This phone number will no longer receive sign-in verification codes. It will remain on your account.',
    );
    expect(onRemove).not.toHaveBeenCalled();
    await click(within(dialog).getByRole('button', { name: 'Remove', exact: true }));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    await click(query.button('Manage Backup codes'));
    expect(query.menuitem.maybe('Remove method')).toBeNull();
    await click(query.menuitem('Regenerate'));

    expect(onRemove).toHaveBeenCalledWith('sms_1');
    expect(onRegenerateBackupCodes).toHaveBeenCalledOnce();
  });
});
