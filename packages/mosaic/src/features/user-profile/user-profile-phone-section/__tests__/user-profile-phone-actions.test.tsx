import { waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { clerkApiError } from '../../../../__tests__/clerk-errors';
import { click, press, query, render } from '../../../../__tests__/testing';
import { MosaicProvider } from '../../../../mosaic-provider';
import { SaveError } from '../../../../utils/errors';
import type { ReverificationController } from '../../../reverification';
import { useUserProfilePhoneSectionController } from '../user-profile-phone-section.controller';
import type { ReadyPhoneSectionModel } from '../user-profile-phone-section.types';
import { UserProfilePhoneSectionView } from '../user-profile-phone-section.view';

const phoneVerifier = { sendCode: () => Promise.resolve(), verifyCode: () => Promise.resolve() };

type PhoneSectionProps = Partial<Omit<ReadyPhoneSectionModel, 'status' | 'userId'>>;
const idleReverification = { status: 'idle', visible: false } satisfies ReverificationController;

function PhoneSection({
  phones = [{ id: 'phone_1', value: '+18015550100', isDefault: false, isVerified: true }],
  getPhoneVerifier = () => phoneVerifier,
  onSetPrimaryPhone = () => Promise.resolve(),
  removeReverification = idleReverification,
  setPrimaryReverification = idleReverification,
  createReverification = idleReverification,
  ...rest
}: PhoneSectionProps) {
  const controller = useUserProfilePhoneSectionController({
    phones,
    getPhoneVerifier,
    onSetPrimaryPhone,
    removeReverification,
    setPrimaryReverification,
    createReverification,
    ...rest,
  });
  return <UserProfilePhoneSectionView {...controller} />;
}

async function renderPhone(overrides: PhoneSectionProps = {}) {
  return render(
    <MosaicProvider>
      <PhoneSection {...overrides} />
    </MosaicProvider>,
  );
}

describe('phone actions', () => {
  it('keeps the phone when removal is canceled with Escape', async () => {
    const onRemovePhone = vi.fn();
    await renderPhone({ onRemovePhone });
    await click(query.button('Manage +1 (801) 555-0100'));
    await click(query.menuitem('Remove phone number'));
    const dialog = query.alertdialog('Remove phone number?');
    await press.Escape();
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(onRemovePhone).not.toHaveBeenCalled();
  });

  it('keeps confirmation open until deletion finishes and prevents duplicate requests', async () => {
    let finish = () => {};
    const pending = new Promise<void>(resolve => {
      finish = resolve;
    });
    const onRemovePhone = vi.fn(() => pending);
    await renderPhone({ onRemovePhone });
    await click(query.button('Manage +1 (801) 555-0100'));
    await click(query.menuitem('Remove phone number'));
    const dialog = query.alertdialog();
    const remove = within(dialog).getByRole('button', { name: 'Remove' });
    await click(remove);
    expect(dialog).toBeInTheDocument();
    expect(remove).toHaveAttribute('aria-busy', 'true');
    await click(remove);
    expect(onRemovePhone).toHaveBeenCalledOnce();
    finish();
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
  });

  it('ignores a second set primary while the first is pending', async () => {
    let finish = () => {};
    const pending = new Promise<void>(resolve => {
      finish = resolve;
    });
    const onSetPrimaryPhone = vi.fn(() => pending);
    await renderPhone({ onSetPrimaryPhone, onRemovePhone: vi.fn() });
    await click(query.button('Manage +1 (801) 555-0100'));
    await click(query.menuitem('Set as primary'));
    await click(query.button('Manage +1 (801) 555-0100'));
    await click(query.menuitem('Set as primary'));

    expect(onSetPrimaryPhone).toHaveBeenCalledOnce();
    finish();
  });
  it.each([
    { isDefault: true, isVerified: true },
    { isDefault: false, isVerified: false },
  ])('hides set primary for an ineligible phone: %j', async flags => {
    await renderPhone({
      phones: [{ id: 'phone_1', value: '+18015550100', ...flags }],
      onSetPrimaryPhone: vi.fn(),
      onRemovePhone: vi.fn(),
    });
    await click(query.button('Manage +1 (801) 555-0100'));
    expect(query.menuitem.maybe('Set as primary')).toBeNull();
  });

  it('updates the primary badge immediately without confirmation', async () => {
    function Example() {
      const [phones, setPhones] = useState([
        { id: 'phone_1', value: '+18015550100', isVerified: true, isDefault: false },
      ]);
      return (
        <MosaicProvider>
          <PhoneSection
            phones={phones}
            onSetPrimaryPhone={id => {
              setPhones(current => current.map(phone => ({ ...phone, isDefault: phone.id === id })));
              return Promise.resolve();
            }}
          />
        </MosaicProvider>
      );
    }
    await render(<Example />);
    await click(query.button('Manage +1 (801) 555-0100'));
    await click(query.menuitem('Set as primary'));
    expect(query.text('Primary')).toBeInTheDocument();
    expect(query.dialog.maybe()).toBeNull();
    expect(query.button.maybe('Manage +1 (801) 555-0100')).not.toBeInTheDocument();
  });

  it('cancels removal without calling the mutation', async () => {
    const onRemovePhone = vi.fn();
    await renderPhone({ onRemovePhone });
    await click(query.button('Manage +1 (801) 555-0100'));
    await click(query.menuitem('Remove phone number'));
    await click(within(query.alertdialog()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(onRemovePhone).not.toHaveBeenCalled();
  });

  it('keeps the phone when removal opened from the keyboard is canceled with Escape', async () => {
    const onRemovePhone = vi.fn();
    await renderPhone({
      phones: [{ id: 'phone_1', value: '+18015550100', isDefault: true, isVerified: true }],
      onRemovePhone,
    });
    const trigger = query.button('Manage +1 (801) 555-0100');

    trigger.focus();
    await press.Enter();
    await press.Enter();
    expect(query.alertdialog('Remove phone number?')).toBeInTheDocument();

    await press.Escape();

    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(onRemovePhone).not.toHaveBeenCalled();
  });

  it('shows Add phone number after removing the last phone', async () => {
    function Example() {
      const [phones, setPhones] = useState([
        { id: 'phone_1', value: '+18015550100', isDefault: false, isVerified: true },
      ]);
      return (
        <MosaicProvider>
          <PhoneSection
            phones={phones}
            onCreatePhone={() => Promise.resolve(phoneVerifier)}
            onRemovePhone={id => {
              setPhones(current => current.filter(phone => phone.id !== id));
              return Promise.resolve();
            }}
          />
        </MosaicProvider>
      );
    }
    await render(<Example />);
    await click(query.button('Manage +1 (801) 555-0100'));
    await click(query.menuitem('Remove phone number'));
    await click(within(query.alertdialog()).getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(query.button.maybe('Manage +1 (801) 555-0100')).not.toBeInTheDocument();
    expect(query.button('Add phone number')).toBeEnabled();
  });

  it('shows a failed removal in the dialog and allows retry', async () => {
    const onRemovePhone = vi
      .fn()
      .mockRejectedValueOnce(clerkApiError('phone_number_in_use', 'Cannot remove this phone.'))
      .mockResolvedValue(undefined);
    await renderPhone({ onRemovePhone });
    await click(query.button('Manage +1 (801) 555-0100'));
    await click(query.menuitem('Remove phone number'));
    await click(within(query.alertdialog()).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(query.alert()).toHaveTextContent('Cannot remove this phone.'));
    await click(within(query.alertdialog()).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(onRemovePhone).toHaveBeenCalledTimes(2);
  });

  it('does not offer removal when it is forbidden', async () => {
    await renderPhone({
      phones: [{ id: 'phone_1', value: '+18015550100', isDefault: false, isVerified: true }],
      onSetPrimaryPhone: vi.fn(),
    });
    await click(query.button('Manage +1 (801) 555-0100'));
    expect(query.menuitem.maybe('Remove phone number')).toBeNull();
  });
  it('shows why the primary update failed, without opening a dialog', async () => {
    const onSetPrimaryPhone = vi.fn().mockRejectedValue(new SaveError({ global: { message: 'Not verified yet.' } }));
    await renderPhone({ onSetPrimaryPhone });
    await click(query.button('Manage +1 (801) 555-0100'));
    await click(query.menuitem('Set as primary'));
    expect(onSetPrimaryPhone).toHaveBeenCalledExactlyOnceWith('phone_1');
    await waitFor(() => expect(query.alert()).toHaveTextContent('Not verified yet.'));
    expect(query.dialog.maybe()).toBeNull();
  });

  it('shows the generic message and logs a primary update that threw unexpectedly', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new TypeError('boom');
    const onSetPrimaryPhone = vi.fn().mockRejectedValue(failure);
    await renderPhone({ onSetPrimaryPhone });
    await click(query.button('Manage +1 (801) 555-0100'));
    await click(query.menuitem('Set as primary'));
    await waitFor(() => expect(query.alert()).toHaveTextContent('Something went wrong. Please try again.'));
    expect(log).toHaveBeenCalledWith('[Clerk] Could not localize error', failure);
  });
  it('requires confirmation before removing a phone number', async () => {
    const onRemovePhone = vi.fn();
    await renderPhone({ onRemovePhone });
    await click(query.button('Manage +1 (801) 555-0100'));
    await click(query.menuitem('Remove phone number'));
    expect(onRemovePhone).not.toHaveBeenCalled();
    const dialog = query.alertdialog('Remove phone number?');
    expect(dialog).toHaveTextContent('+1 (801) 555-0100');
    await click(within(dialog).getByRole('button', { name: 'Remove' }));
    expect(onRemovePhone).toHaveBeenCalledExactlyOnceWith('phone_1');
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
  });
  it.each([
    [true, 'You won’t be able to use it to sign in.'],
    [false, undefined],
  ])('warns about signing in only when removing a verified phone (verified: %s)', async (isVerified, warning) => {
    await renderPhone({
      phones: [{ id: 'phone_1', value: '+18015550100', isDefault: false, isVerified }],
      onRemovePhone: vi.fn(),
    });
    await click(query.button('Manage +1 (801) 555-0100'));
    await click(query.menuitem('Remove phone number'));
    const dialog = query.alertdialog();
    if (warning) {
      expect(dialog).toHaveTextContent(warning);
    } else {
      expect(dialog).not.toHaveTextContent('sign in');
    }
  });

  it('formats normalized phone numbers', async () => {
    await renderPhone({
      phones: [{ id: 'phone_added', value: '+18015558181', isDefault: false, isVerified: true }],
      onRemovePhone: vi.fn(),
    });

    expect(query.button('Manage +1 (801) 555-8181')).toBeInTheDocument();
  });

  it('renders an actionable empty state when no phone number exists', async () => {
    await renderPhone({
      phones: [],
      onCreatePhone: () => Promise.resolve(phoneVerifier),
    });

    const group = query.group('Phone');
    const emptyState = within(group).getByText('No phone numbers added');
    expect(within(group).getByRole('heading', { name: 'Phone' })).toHaveClass('cl-section-title');
    expect(emptyState.closest('.cl-section-items')).not.toBeNull();
    expect(within(group).getByRole('button', { name: 'Add phone number' })).toHaveTextContent('Add');
  });

  it('offers verify and set primary where each applies', async () => {
    const getPhoneVerifier = vi.fn(() => phoneVerifier);
    const onSetPrimaryPhone = vi.fn().mockResolvedValue(undefined);
    await renderPhone({
      phones: [
        { id: 'phone_unverified', value: '+1 801-555-0100', isDefault: false, isVerified: false },
        { id: 'phone_secondary', value: '+1 801-555-0101', isDefault: false, isVerified: true },
      ],
      getPhoneVerifier,
      onSetPrimaryPhone,
      onRemovePhone: vi.fn(),
    });

    await click(query.button('Manage +1 (801) 555-0101'));
    await click(query.menuitem('Set as primary'));
    expect(onSetPrimaryPhone).toHaveBeenCalledWith('phone_secondary');

    await click(query.button('Manage +1 (801) 555-0100'));
    await click(query.menuitem('Verify phone number'));
    expect(getPhoneVerifier).toHaveBeenCalledExactlyOnceWith('phone_unverified');
    expect(await query.dialog.wait()).toBeInTheDocument();
  });

  it('returns focus to the row that opened verification when the dialog closes', async () => {
    await renderPhone({
      phones: [
        { id: 'phone_1', value: '+18015550100', isDefault: true, isVerified: true },
        { id: 'phone_2', value: '+18015550101', isDefault: false, isVerified: false },
      ],
    });
    const trigger = query.button('Manage +1 (801) 555-0101');

    await click(trigger);
    await click(query.menuitem('Verify phone number'));
    expect(await query.dialog.wait('Verify your phone number')).toBeInTheDocument();

    await press.Escape();

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});
