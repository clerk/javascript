import { createDeferredPromise } from '@clerk/shared/utils';
import { act, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { clerkApiError } from '../../../../__tests__/clerk-errors';
import { click, press, query, render } from '../../../../__tests__/testing';
import { MosaicProvider } from '../../../../mosaic-provider';
import { SaveError } from '../../../../utils/errors';
import type { ReverificationController } from '../../../reverification';
import { useUserProfileEmailSectionController } from '../user-profile-email-section.controller';
import type { ReadyEmailSectionModel } from '../user-profile-email-section.types';
import { UserProfileEmailSectionView } from '../user-profile-email-section.view';

const codeVerifier = {
  start: () => ({ method: 'code', sent: Promise.resolve() }) as const,
  verifyCode: () => Promise.resolve(),
};

type EmailSectionProps = Partial<Omit<ReadyEmailSectionModel, 'status' | 'userId'>>;
const idleReverification = { status: 'idle', visible: false } satisfies ReverificationController;

function EmailSection({
  emails = [{ id: 'email_1', value: 'test@example.com', isDefault: false, isVerified: true }],
  getEmailVerifier = () => codeVerifier,
  onSetPrimaryEmail = () => Promise.resolve(),
  removeReverification = idleReverification,
  setPrimaryReverification = idleReverification,
  createReverification = idleReverification,
  ...rest
}: EmailSectionProps) {
  const controller = useUserProfileEmailSectionController({
    emails,
    getEmailVerifier,
    onSetPrimaryEmail,
    removeReverification,
    setPrimaryReverification,
    createReverification,
    ...rest,
  });
  return <UserProfileEmailSectionView {...controller} />;
}

async function renderEmail(overrides: EmailSectionProps = {}) {
  return render(
    <MosaicProvider>
      <EmailSection
        username='test'
        {...overrides}
      />
    </MosaicProvider>,
  );
}

describe('email actions', () => {
  it('keeps the email when removal is canceled with Escape', async () => {
    const onRemoveEmail = vi.fn();
    await renderEmail({
      emails: [{ id: 'email_1', value: 'test@example.com', isDefault: true, isVerified: true }],
      onRemoveEmail,
    });
    const trigger = query.button('Manage test@example.com');

    trigger.focus();
    await press.Enter();
    await press.Enter();
    expect(query.alertdialog('Remove email address?')).toBeInTheDocument();

    await press.Escape();

    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(onRemoveEmail).not.toHaveBeenCalled();
  });

  it('shows Add email after removing the last email', async () => {
    function Example() {
      const [emails, setEmails] = useState([
        { id: 'email_1', value: 'test@example.com', isDefault: false, isVerified: true },
      ]);
      return (
        <MosaicProvider>
          <EmailSection
            username='test'
            emails={emails}
            onCreateEmail={() => Promise.resolve(codeVerifier)}
            onRemoveEmail={id => {
              setEmails(current => current.filter(email => email.id !== id));
              return Promise.resolve();
            }}
          />
        </MosaicProvider>
      );
    }
    await render(<Example />);
    await click(query.button('Manage test@example.com'));
    await click(query.menuitem('Remove email'));
    await click(within(query.alertdialog()).getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(query.button.maybe('Manage test@example.com')).toBeNull();
    expect(query.button('Add email')).toBeEnabled();
  });

  it('shows why the primary update failed, without opening a dialog', async () => {
    const onSetPrimaryEmail = vi.fn().mockRejectedValue(new SaveError({ global: { message: 'Not verified yet.' } }));
    await renderEmail({ onSetPrimaryEmail });
    await click(query.button('Manage test@example.com'));
    await click(query.menuitem('Set as primary'));
    expect(onSetPrimaryEmail).toHaveBeenCalledExactlyOnceWith('email_1');
    await waitFor(() => expect(query.alert()).toHaveTextContent('Not verified yet.'));
    expect(query.alertdialog.maybe()).toBeNull();
  });

  it('shows the generic message and logs a primary update that threw unexpectedly', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new TypeError('boom');
    const onSetPrimaryEmail = vi.fn().mockRejectedValue(failure);
    await renderEmail({ onSetPrimaryEmail });
    await click(query.button('Manage test@example.com'));
    await click(query.menuitem('Set as primary'));
    await waitFor(() => expect(query.alert()).toHaveTextContent('Something went wrong. Please try again.'));
    expect(log).toHaveBeenCalledWith('[Clerk] Could not localize error', failure);
  });

  it('keeps removal pending and lets the user retry a failure in the dialog', async () => {
    const removal = createDeferredPromise();
    const onRemoveEmail = vi.fn().mockReturnValueOnce(removal.promise).mockResolvedValue(undefined);
    await renderEmail({ onRemoveEmail });
    await click(query.button('Manage test@example.com'));
    await click(query.menuitem('Remove email'));
    const dialog = query.alertdialog('Remove email address?');
    expect(dialog).toHaveAccessibleDescription(/test@example.com/);
    await click(within(dialog).getByRole('button', { name: 'Remove' }));
    expect(within(dialog).getByRole('button', { name: 'Remove' })).toHaveAttribute('aria-busy', 'true');

    await act(async () => {
      removal.reject(clerkApiError('email_address_in_use', 'Unable to remove email.'));
      await removal.promise.catch(() => undefined);
    });
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Unable to remove email.');
    await click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(query.alertdialog.maybe()).toBeNull());
    expect(onRemoveEmail).toHaveBeenNthCalledWith(1, 'email_1');
    expect(onRemoveEmail).toHaveBeenNthCalledWith(2, 'email_1');
  });
  it.each([
    [true, 'You won’t be able to use it to sign in.'],
    [false, undefined],
  ])('warns about signing in only when removing a verified email (verified: %s)', async (isVerified, warning) => {
    await renderEmail({
      emails: [{ id: 'email_1', value: 'test@example.com', isDefault: false, isVerified }],
      onRemoveEmail: vi.fn(),
    });
    await click(query.button('Manage test@example.com'));
    await click(query.menuitem('Remove email'));
    const dialog = query.alertdialog();
    if (warning) {
      expect(dialog).toHaveTextContent(warning);
    } else {
      expect(dialog).not.toHaveTextContent('sign in');
    }
  });

  it('renders the emails as a group with an Add action', async () => {
    await renderEmail({
      emails: [{ id: 'email_1', value: 'item1@clerk.dev', isDefault: true, isVerified: true }],
      onCreateEmail: () => Promise.resolve(codeVerifier),
    });

    const group = query.group('Email');
    expect(within(group).getByRole('heading', { name: 'Email' })).toHaveClass('cl-section-title');
    expect(within(group).getByRole('list')).toContainElement(query.text('item1@clerk.dev'));
    expect(query.text('item1@clerk.dev').closest('.cl-section-item')).toHaveTextContent('Primary');
    expect(within(group).getByRole('button', { name: 'Add email' })).toHaveTextContent('Add');
  });

  it('offers set primary and remove where each applies', async () => {
    const onSetPrimaryEmail = vi.fn().mockResolvedValue(undefined);
    const onRemoveEmail = vi.fn().mockResolvedValue(undefined);
    await renderEmail({
      emails: [
        { id: 'email_primary', value: 'primary@clerk.dev', isDefault: true, isVerified: true },
        { id: 'email_secondary', value: 'secondary@clerk.dev', isDefault: false, isVerified: true },
      ],
      onSetPrimaryEmail,
      onRemoveEmail,
    });

    await click(query.button('Manage secondary@clerk.dev'));
    await click(query.menuitem('Set as primary'));
    expect(onSetPrimaryEmail).toHaveBeenCalledWith('email_secondary');

    await click(query.button('Manage secondary@clerk.dev'));
    const removeEmail = query.menuitem('Remove email');
    expect(removeEmail).toHaveAttribute('data-color', 'negative');
    await click(removeEmail);
    await click(
      within(query.alertdialog('Remove email address?')).getByRole('button', {
        name: 'Remove',
      }),
    );
    expect(onRemoveEmail).toHaveBeenCalledWith('email_secondary');
  });

  it('returns focus to the row that opened verification when the dialog closes', async () => {
    await renderEmail({
      emails: [
        { id: 'email_1', value: 'primary@clerk.dev', isDefault: true, isVerified: true },
        { id: 'email_2', value: 'unverified@clerk.dev', isDefault: false, isVerified: false },
      ],
    });
    const trigger = query.button('Manage unverified@clerk.dev');

    await click(trigger);
    await click(query.menuitem('Verify'));
    expect(await query.dialog.wait('Verify your email')).toBeInTheDocument();

    await press.Escape();

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it.each([
    ['email_primary', 'primary@clerk.dev', true, 'Complete verification'],
    ['email_unverified', 'unverified@clerk.dev', false, 'Verify'],
  ])('opens verification for %s', async (id, value, isDefault, action) => {
    const getEmailVerifier = vi.fn(() => codeVerifier);
    await renderEmail({ emails: [{ id, value, isDefault, isVerified: false }], getEmailVerifier });

    await click(screen.getByRole('button', { name: `Manage ${value}` }));
    await click(query.menuitem(action));

    expect(getEmailVerifier).toHaveBeenCalledExactlyOnceWith(id);
    expect(await query.dialog.wait('Verify your email')).toBeInTheDocument();
  });
});
