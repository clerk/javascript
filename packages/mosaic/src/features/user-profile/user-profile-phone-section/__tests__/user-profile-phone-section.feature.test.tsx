import type { EnterpriseAccountConnectionJSON, PhoneNumberJSON } from '@clerk/shared/types';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import {
  demandReverificationOnce,
  type FakeFapiSeed,
  fapiUrl,
  holdRequests,
  serveFapi,
  VERIFICATION_CODE,
  worker,
} from '../../../../__tests__/feature/fake-fapi';
import type { FapiAttributeOverrides } from '../../../../__tests__/feature/fapi';
import {
  fapiClient,
  fapiEmailAddress,
  fapiEnterpriseAccount,
  fapiEnvironment,
  fapiPhoneNumber,
  fapiSession,
  fapiUser,
  fapiVerification,
} from '../../../../__tests__/feature/fapi';
import { renderWithClerk } from '../../../../__tests__/feature/render';
import { click, press, query, type } from '../../../../__tests__/testing';
import { MosaicProvider } from '../../../../mosaic-provider';
import { UserProfilePhoneSection } from '../user-profile-phone-section';

const HOME = fapiPhoneNumber({
  id: 'idn_home',
  phone_number: '+18015550100',
  verification: fapiVerification('phone_code', { status: 'verified' }),
});
const WORK = fapiPhoneNumber({
  id: 'idn_work',
  phone_number: '+18015550199',
  verification: fapiVerification('phone_code', { status: 'verified' }),
});
const HOME_LABEL = '+1 (801) 555-0100';
const WORK_LABEL = '+1 (801) 555-0199';

function signedIn(phones: PhoneNumberJSON[] = [], overrides: Partial<FakeFapiSeed> = {}): FakeFapiSeed {
  const user = fapiUser({
    id: 'user_1',
    first_name: 'Alice',
    last_name: 'Smith',
    username: 'alicesmith',
    email_addresses: [fapiEmailAddress({ id: 'idn_email' })],
    phone_numbers: phones,
    primary_phone_number_id: phones[0]?.id ?? null,
  });
  return {
    environment: fapiEnvironment({ attributes: { phone_number: { enabled: true } } }),
    client: fapiClient([fapiSession({ id: 'sess_1', user })]),
    ...overrides,
  };
}

function withPhoneAttribute(overrides: FapiAttributeOverrides['phone_number']): FakeFapiSeed {
  return signedIn([HOME, WORK], { environment: fapiEnvironment({ attributes: { phone_number: overrides } }) });
}

async function renderSection(seed: FakeFapiSeed = signedIn()) {
  const fapi = serveFapi(seed);
  const view = await renderWithClerk(<UserProfilePhoneSection />);
  return { ...view, fapi };
}

const row = () => query.group('Phone');
const listed = (group = row()) =>
  within(group)
    .queryAllByText(/^\+\d/)
    .map(node => node.textContent);

async function manage(label: string, action: string) {
  await click(within(row()).getByRole('button', { name: `Manage ${label}` }));
  await click(query.menuitem(action));
}

async function addPhone(digits: string) {
  await click(query.button('Add phone number'));
  await type(digits, query.textbox('Phone'));
  await click(query.button('Send code'));
}

async function enterCode(code: string) {
  const input = await query.textbox.wait('Verification code');
  await waitFor(() => expect(input).not.toHaveAttribute('aria-disabled'));
  await click(input);
  await type(code);
}

describe('the user profile phone section', () => {
  it('holds the menu and row order while setting a number as primary', async () => {
    await renderSection(signedIn([HOME, WORK]));
    const primary = holdRequests('post', '/v1/me');
    try {
      await manage(WORK_LABEL, 'Set as primary');
      await waitFor(() => expect(primary.requests).toHaveLength(1));
      const menu = query.menu();
      const item = within(menu).getByRole('menuitem', { name: 'Set as primary' });
      expect(item).toHaveAttribute('aria-busy', 'true');
      const manageWork = screen.getByRole('button', { name: `Manage ${WORK_LABEL}` });
      expect(manageWork).toHaveAttribute('aria-disabled', 'true');
      expect(within(menu).getByRole('menuitem', { name: 'Remove phone number' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(query.alertdialog.maybe()).toBeNull();
      expect(query.button('Add phone number')).toBeDisabled();
      expect(await within(item).findByRole('progressbar', { name: 'Set as primary' })).toBeVisible();
      expect(listed()).toEqual([HOME_LABEL, WORK_LABEL]);
    } finally {
      primary.release();
      await waitFor(() => expect(within(row()).getByText(WORK_LABEL).parentElement).toHaveTextContent('Primary'));
    }
    expect(screen.getByRole('button', { name: `Manage ${WORK_LABEL}` })).not.toHaveAttribute('aria-disabled', 'true');
    await waitFor(() => expect(query.menu.maybe()).toBeNull());
    expect(listed()).toEqual([HOME_LABEL, WORK_LABEL]);
    expect(query.progressbar.maybe('Set as primary')).toBeNull();
  });

  it('lists the primary number first and marks it', async () => {
    await renderSection(signedIn([HOME, WORK]));

    expect(listed()).toEqual([HOME_LABEL, WORK_LABEL]);
    expect(within(row()).getByText(HOME_LABEL).parentElement).toHaveTextContent('Primary');
  });

  it('says so when no number has been added', async () => {
    await renderSection();

    expect(row()).toHaveTextContent('No phone numbers added');
  });

  it('adds a number, verifies the code it was sent, and lists it', async () => {
    await renderSection();

    await addPhone('8015550100');
    await enterCode(VERIFICATION_CODE);

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(listed()).toEqual([HOME_LABEL]);
    expect(row()).not.toHaveTextContent('Unverified');
  });

  it('starts the country on the one the instance located the user in', async () => {
    await renderSection(signedIn([], { country: 'de' }));

    await click(query.button('Add phone number'));

    expect(query.button('Country, Germany')).toBeInTheDocument();
    expect(query.text('+49')).toBeInTheDocument();
  });

  it('uses the localization of its provider for the country picker', async () => {
    serveFapi(signedIn([], { country: 'de' }));
    await renderWithClerk(
      <MosaicProvider
        localization={{
          overrides: {
            'userProfile.phone.addDialog.phone.selectedCountry': 'Land: {country}',
            'userProfile.phone.addDialog.phone.chooseCountry': 'Land wählen',
            'userProfile.phone.addDialog.phone.searchCountries': 'Länder durchsuchen',
            'userProfile.phone.addDialog.phone.countrySearchPlaceholder': 'Suchen',
            'userProfile.phone.addDialog.phone.noCountries': 'Keine Länder gefunden',
          },
        }}
      >
        <UserProfilePhoneSection />
      </MosaicProvider>,
    );

    await click(query.button('Add phone number'));
    await click(await screen.findByRole('button', { name: 'Land: Germany' }));

    const picker = await query.dialog.wait('Land wählen');
    const search = within(picker).getByRole('combobox', { name: 'Länder durchsuchen' });
    expect(search).toHaveAttribute('placeholder', 'Suchen');
    await type('zzzz', search);
    await waitFor(() => expect(picker).toHaveTextContent('Keine Länder gefunden'));
  });

  it('says something went wrong when sending the code fails without details', async () => {
    await renderSection();
    worker.use(
      http.post(fapiUrl('/v1/me/phone_numbers/:id/prepare_verification'), () =>
        HttpResponse.json({ errors: [] }, { status: 500 }),
      ),
    );

    await addPhone('8015550100');

    expect(await query.text.wait('Something went wrong. Please try again.')).toBeInTheDocument();
  });

  it('holds the phone entry step until the first code is sent', async () => {
    const { fapi } = await renderSection();
    const prepare = holdRequests('post', '/v1/me/phone_numbers/:id/prepare_verification');

    try {
      await addPhone('8015550100');
      await waitFor(() => expect(prepare.requests).toHaveLength(1));
      expect(query.dialog('Add phone number')).toBeVisible();
      expect(query.textbox('Phone')).toHaveAttribute('aria-disabled', 'true');
      expect(query.button('Send code')).toHaveAttribute('aria-busy', 'true');
      expect(query.button('Send code')).toHaveAttribute('aria-disabled', 'true');
      expect(query.textbox.maybe('Verification code')).toBeNull();
      await press.Escape();
      await press.Enter();
      expect(query.dialog('Add phone number')).toBeVisible();
      expect(prepare.requests).toHaveLength(1);
      expect(fapi.client.sessions[0]?.user.phone_numbers).toHaveLength(1);
    } finally {
      prepare.release();
    }

    await enterCode(VERIFICATION_CODE);
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(listed()).toEqual([HOME_LABEL]);
  });

  it('recovers from a failed first code without creating the phone again', async () => {
    const { fapi } = await renderSection();
    const prepare = holdRequests('post', '/v1/me/phone_numbers/:id/prepare_verification');

    try {
      await addPhone('8015550100');
      await waitFor(() => expect(prepare.requests).toHaveLength(1));
      expect(query.dialog('Add phone number')).toBeVisible();
      prepare.fail('phone_number_invalid', 'Unable to send a code.');
    } finally {
      prepare.release();
    }

    expect(await query.text.wait('Unable to send a code.')).toBeVisible();
    expect(query.button('Cancel')).toBeEnabled();
    const retryFapi = serveFapi(fapi);
    await click(query.button('Resend'));
    expect(await query.button.wait(/Resend \(\d+\)/)).toBeDisabled();
    await enterCode(VERIFICATION_CODE);
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(retryFapi.client.sessions[0]?.user.phone_numbers).toHaveLength(1);
    expect(listed()).toEqual([HOME_LABEL]);
  });

  it('keeps the dialog open and says the code was wrong', async () => {
    await renderSection();

    await addPhone('8015550100');
    await enterCode('000000');

    expect(await query.text.wait('Incorrect code')).toBeInTheDocument();
    expect(query.dialog('Verify your phone number')).toBeInTheDocument();
  });

  it('holds the resend behind a countdown while the code is still fresh', async () => {
    await renderSection();

    await addPhone('8015550100');

    expect(await query.button.wait(/Resend \(\d+\)/)).toBeDisabled();
  });

  it('disables Cancel while verifying a phone code and allows cancellation after an error', async () => {
    await renderSection();
    await addPhone('8015550100');
    const attempt = holdRequests('post', '/v1/me/phone_numbers/:id/attempt_verification');

    try {
      await enterCode('000000');
      await waitFor(() => expect(attempt.requests).toHaveLength(1));
      expect(query.button('Cancel')).toBeDisabled();
      expect(query.dialog('Verify your phone number')).toBeVisible();
    } finally {
      attempt.release();
    }

    expect(await query.text.wait('Incorrect code')).toBeVisible();
    const cancel = query.button('Cancel');
    expect(cancel).toBeEnabled();
    await click(cancel);
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
  });

  it('disables Cancel while resending a phone code and allows cancellation once sent', async ({ onTestFinished }) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => vi.useRealTimers());
    await renderSection();
    await addPhone('8015550100');
    await query.textbox.wait('Verification code');
    const prepare = holdRequests('post', '/v1/me/phone_numbers/:id/prepare_verification');

    try {
      for (let second = 0; second < 30; second++) {
        await act(() => vi.advanceTimersByTimeAsync(1000));
      }
      const resend = query.button(/Resend/);
      await waitFor(() => expect(resend).toBeEnabled());
      await click(resend);
      await waitFor(() => expect(prepare.requests).toHaveLength(1));
      expect(query.button('Cancel')).toBeDisabled();
      expect(query.dialog('Verify your phone number')).toBeVisible();
    } finally {
      prepare.release();
    }

    const cancel = query.button('Cancel');
    await waitFor(() => expect(cancel).toBeEnabled());
    await click(cancel);
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
  });

  it('verifies a number that was left unverified', async () => {
    const pending = fapiPhoneNumber({ id: 'idn_new', phone_number: '+18015550199' });
    await renderSection(signedIn([HOME, pending]));

    expect(within(row()).getByText(WORK_LABEL).parentElement).toHaveTextContent('Unverified');
    await manage(WORK_LABEL, 'Verify phone number');
    await waitFor(() => expect(query.button('Close')).toHaveFocus());
    await enterCode(VERIFICATION_CODE);

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    await waitFor(() => expect(within(row()).getByText(WORK_LABEL).parentElement).not.toHaveTextContent('Unverified'));
  });

  it('holds the menu open with a spinner on Verify until the code is sent', async () => {
    const pending = fapiPhoneNumber({ id: 'idn_new', phone_number: '+18015550199' });
    await renderSection(signedIn([HOME, pending]));
    const prepare = holdRequests('post', '/v1/me/phone_numbers/:id/prepare_verification');

    try {
      await manage(WORK_LABEL, 'Verify phone number');
      await waitFor(() => expect(prepare.requests).toHaveLength(1));
      expect(query.menu()).toBeVisible();
      expect(query.menuitem('Verify phone number')).toHaveAttribute('aria-busy', 'true');
      expect(await query.progressbar.wait('Verify phone number')).toBeVisible();
      expect(query.dialog.maybe()).toBeNull();
    } finally {
      prepare.release();
    }

    await waitFor(() => expect(query.button('Close')).toHaveFocus());
    await enterCode(VERIFICATION_CODE);
    expect(query.menu.maybe()).toBeNull();
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
  });

  it('makes another verified number the primary one', async () => {
    await renderSection(signedIn([HOME, WORK]));

    await manage(WORK_LABEL, 'Set as primary');

    await waitFor(() => expect(within(row()).getByText(WORK_LABEL).parentElement).toHaveTextContent('Primary'));
    expect(listed()).toEqual([HOME_LABEL, WORK_LABEL]);
  });

  it('removes a number once the removal is confirmed', async () => {
    await renderSection(signedIn([HOME, WORK]));

    await manage(WORK_LABEL, 'Remove phone number');
    const dialog = await query.alertdialog.wait('Remove phone number?');
    expect(dialog).toHaveTextContent(WORK_LABEL);
    await click(within(dialog).getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(listed()).toEqual([HOME_LABEL]));
  });

  it('explains a refused removal in the instance’s own copy', async () => {
    await renderSection(signedIn([HOME, WORK]));
    const destroy = holdRequests('post', '/v1/me/phone_numbers/:id');

    await manage(WORK_LABEL, 'Remove phone number');
    const dialog = await query.alertdialog.wait('Remove phone number?');
    await click(within(dialog).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(destroy.requests).toHaveLength(1));
    destroy.fail('action_blocked', 'Raw server sentence.');

    expect(await within(dialog).findByText(/Please try again later or contact support/)).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent('Raw server sentence.');
    expect(listed(query.group.hidden('Phone'))).toEqual([HOME_LABEL, WORK_LABEL]);
  });

  it('is left out when the instance does not collect phone numbers', async () => {
    await renderSection(withPhoneAttribute({ enabled: false }));

    expect(query.group.maybe('Phone')).toBeNull();
  });

  it('lists immutable numbers without offering to add or remove one', async () => {
    await renderSection(withPhoneAttribute({ enabled: true, immutable: true }));

    expect(listed()).toEqual([HOME_LABEL, WORK_LABEL]);
    expect(query.button.maybe('Add phone number')).toBeNull();
    await click(within(row()).getByRole('button', { name: `Manage ${WORK_LABEL}` }));

    expect(await query.menuitem.wait('Set as primary')).toBeInTheDocument();
    expect(query.menuitem.maybe('Remove phone number')).toBeNull();
  });

  it('is left out when it is immutable and has nothing to list', async () => {
    await renderSection(
      signedIn([], {
        environment: fapiEnvironment({ attributes: { phone_number: { enabled: true, immutable: true } } }),
      }),
    );

    expect(query.group.maybe('Phone')).toBeNull();
  });
});

describe('the phone section for a user signed in through an enterprise connection', () => {
  function signedInThroughSso(connection: Partial<EnterpriseAccountConnectionJSON>): FakeFapiSeed {
    const user = fapiUser({
      id: 'user_1',
      email_addresses: [fapiEmailAddress({ id: 'idn_primary', email_address: 'alice@acme.co' })],
      phone_numbers: [HOME],
      primary_phone_number_id: HOME.id,
      enterprise_accounts: [
        fapiEnterpriseAccount({ id: 'eac_1', email_address: 'alice@acme.co' }, { name: 'Acme Corp', ...connection }),
      ],
    });
    return {
      environment: fapiEnvironment({
        attributes: { phone_number: { enabled: true } },
        user_settings: {
          enterprise_sso: { enabled: true, self_serve_sso: false, self_serve_directory_sync: false },
        },
      }),
      client: fapiClient([fapiSession({ id: 'sess_1', user })]),
    };
  }

  it('stops the user adding a number when the connection disables additional identifications', async () => {
    await renderSection(signedInThroughSso({ disable_additional_identifications: true }));

    expect(listed()).toEqual([HOME_LABEL]);
    expect(query.button.maybe('Add phone number')).toBeNull();
  });

  it('still lets the user add a number when the connection allows it', async () => {
    await renderSection(signedInThroughSso({ disable_additional_identifications: false }));

    expect(within(row()).getByRole('button', { name: 'Add phone number' })).toBeInTheDocument();
  });
});

describe('phone reverification', () => {
  const challenged = (overrides: Partial<FakeFapiSeed> = {}): FakeFapiSeed =>
    signedIn([], {
      verification: { secrets: { password: 'hunter2' }, firstFactors: [{ strategy: 'password' }] },
      ...overrides,
    });
  const savedPhones = (fapi: ReturnType<typeof serveFapi>) => fapi.client.sessions[0]?.user.phone_numbers;

  it('confirms it is the user before a phone number is added, then verifies its code', async () => {
    const { fapi } = await renderSection(challenged());
    demandReverificationOnce('/v1/me/phone_numbers');

    await addPhone('8015550100');

    expect(await query.text.wait('Enter your current password to continue')).toBeVisible();
    expect(savedPhones(fapi)).toHaveLength(0);
    await waitFor(() => expect(query.labeled('Password')).toHaveFocus());
    await type('hunter2');
    await press.Enter();
    await enterCode(VERIFICATION_CODE);

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(listed()).toEqual([HOME_LABEL]);
  });

  it('focuses the session verification code before adding a phone number', async () => {
    const { fapi } = await renderSection(
      challenged({
        verification: {
          firstFactors: [
            { strategy: 'email_code', email_address_id: 'idn_email', safe_identifier: 'alice@example.com' },
          ],
          secrets: { email_code: VERIFICATION_CODE },
        },
      }),
    );
    demandReverificationOnce('/v1/me/phone_numbers');

    await addPhone('8015550100');
    const code = await query.textbox.wait('Verification code');
    await waitFor(() => expect(code).toHaveFocus());
    await waitFor(() => expect(fapi.verification.firstFactorVerification?.strategy).toBe('email_code'));
    await type(VERIFICATION_CODE);

    await query.dialog.wait('Verify your phone number');
    await enterCode(VERIFICATION_CODE);
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(listed()).toEqual([HOME_LABEL]);
  });

  it('closes quietly when confirmation is dismissed and starts clean on reopen', async () => {
    const { fapi } = await renderSection(challenged());
    demandReverificationOnce('/v1/me/phone_numbers');

    await addPhone('8015550100');
    await screen.findByPlaceholderText('Enter your password');
    await press.Escape();

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(savedPhones(fapi)).toHaveLength(0);
    await click(query.button('Add phone number'));
    expect(query.textbox('Phone')).toHaveValue('');
    await type('8015550199', query.textbox('Phone'));
    await click(query.button('Send code'));
    await enterCode(VERIFICATION_CODE);
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(listed()).toEqual([WORK_LABEL]);
  });

  it('keeps an initial create pending through duplicate submit and dismissal attempts', async () => {
    await renderSection();
    const create = holdRequests('post', '/v1/me/phone_numbers');

    await addPhone('8015550100');
    await waitFor(() => expect(create.requests).toHaveLength(1));
    await press.Escape();
    await press.Enter();
    expect(query.dialog()).toBeInTheDocument();
    expect(create.requests).toHaveLength(1);

    create.release();
    await enterCode(VERIFICATION_CODE);
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(listed()).toEqual([HOME_LABEL]);
  });

  it('allows cancellation while the session challenge loads', async () => {
    const { fapi } = await renderSection(challenged());
    const start = holdRequests('post', '/v1/client/sessions/sess_1/verify');
    demandReverificationOnce('/v1/me/phone_numbers');

    await addPhone('8015550100');
    await waitFor(() => expect(start.requests).toHaveLength(1));
    await press.Escape();
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(savedPhones(fapi)).toHaveLength(0);
    start.release();
  });

  it('keeps the retried create locked and returns the phone field error without a duplicate', async () => {
    const { fapi } = await renderSection(challenged());
    const retry = holdRequests('post', '/v1/me/phone_numbers');
    demandReverificationOnce('/v1/me/phone_numbers');

    await addPhone('8015550100');
    await type('hunter2\n', await screen.findByPlaceholderText('Enter your password'));
    await waitFor(() => expect(retry.requests).toHaveLength(1));
    await press.Escape();
    await press.Enter();
    expect(query.dialog()).toBeInTheDocument();
    expect(retry.requests).toHaveLength(1);
    retry.fail('form_identifier_exists', 'That phone number is taken.', 'phone_number');

    const phone = await query.textbox.wait('Phone');
    await waitFor(() => expect(phone).toHaveAccessibleDescription(/That phone number is taken/));
    expect(savedPhones(fapi)).toHaveLength(0);
  });

  it('focuses the phone field when returning to the form after verifying', async () => {
    await renderSection(challenged());
    const retry = holdRequests('post', '/v1/me/phone_numbers');
    demandReverificationOnce('/v1/me/phone_numbers');

    await addPhone('8015550100');
    await type('hunter2\n', await screen.findByPlaceholderText('Enter your password'));
    await waitFor(() => expect(retry.requests).toHaveLength(1));
    retry.fail('form_identifier_exists', 'That phone number is taken.', 'phone_number');

    const phone = await query.textbox.wait('Phone');
    await waitFor(() => expect(phone).toHaveFocus());
  });

  it('cancels an in-progress verification when the active session changes', async () => {
    const seed = challenged();
    const { fapi, clerk } = await renderSection({
      ...seed,
      client: fapiClient([
        ...seed.client.sessions,
        fapiSession({ id: 'sess_2', user: fapiUser({ id: 'user_2', username: 'bob' }) }),
      ]),
    });
    demandReverificationOnce('/v1/me/phone_numbers');

    await addPhone('8015550100');
    await screen.findByPlaceholderText('Enter your password');
    await act(() => clerk.setActive({ session: 'sess_2' }));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.client.sessions.map(session => session.user.phone_numbers)).toEqual([[], []]);
  });

  it('closes the host from the challenge error card', async () => {
    const { fapi } = await renderSection(challenged());
    holdRequests('post', '/v1/client/sessions/sess_1/verify').fail('some_new_error', 'Nope');
    demandReverificationOnce('/v1/me/phone_numbers');

    await addPhone('8015550100');
    expect(await query.text.wait('Something went wrong')).toBeVisible();
    const close = query.button.all('Close').at(-1);
    if (!close) {
      throw new Error('Expected a close button');
    }
    await click(close);
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(savedPhones(fapi)).toHaveLength(0);
  });

  it('sets a verified number as primary without a challenge when none is required', async () => {
    const { fapi } = await renderSection(signedIn([HOME, WORK]));

    await manage(WORK_LABEL, 'Set as primary');

    await waitFor(() => expect(fapi.client.sessions[0]?.user?.primary_phone_number_id).toBe('idn_work'));
    expect(query.dialog.maybe()).toBeNull();
  });

  it('verifies the session before setting a number as primary and returns focus to its menu', async () => {
    const { fapi } = await renderSection(
      signedIn([HOME, WORK], { verification: { secrets: { password: 'hunter2' } } }),
    );
    demandReverificationOnce('/v1/me');

    await manage(WORK_LABEL, 'Set as primary');
    expect(await query.text.wait('Enter your current password to continue')).toBeVisible();
    await waitFor(() => expect(query.menu.maybe.hidden()).toBeNull());
    await waitFor(() => expect(query.labeled('Password')).toHaveFocus());
    await type('hunter2');
    await press.Enter();

    await waitFor(() => expect(fapi.client.sessions[0]?.user?.primary_phone_number_id).toBe('idn_work'));
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(within(row()).getByRole('button', { name: `Manage ${WORK_LABEL}` })).toHaveFocus();
  });

  it('lets the user cancel verification quietly and retry the primary action', async () => {
    const { fapi } = await renderSection(
      signedIn([HOME, WORK], { verification: { secrets: { password: 'hunter2' } } }),
    );
    demandReverificationOnce('/v1/me');

    await manage(WORK_LABEL, 'Set as primary');
    await query.text.wait('Enter your current password to continue');
    const dialog = query.dialog();
    await click(within(dialog).getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.client.sessions[0]?.user?.primary_phone_number_id).toBe('idn_home');
    expect(within(row()).queryByRole('alert')).toBeNull();
    expect(within(row()).getByRole('button', { name: `Manage ${WORK_LABEL}` })).toHaveFocus();

    await waitFor(() => expect(query.menu.maybe()).toBeNull());
    await manage(WORK_LABEL, 'Set as primary');
    await waitFor(() => expect(fapi.client.sessions[0]?.user?.primary_phone_number_id).toBe('idn_work'));
  });

  it('keeps the verification dialog open while retrying and reports an ordinary retry error', async () => {
    const { fapi } = await renderSection(
      signedIn([HOME, WORK], { verification: { secrets: { password: 'hunter2' } } }),
    );
    demandReverificationOnce('/v1/me');

    await manage(WORK_LABEL, 'Set as primary');
    await query.text.wait('Enter your current password to continue');
    const dialog = query.dialog();
    const replay = holdRequests('post', '/v1/me');
    await waitFor(() => expect(query.labeled('Password')).toHaveFocus());
    await type('hunter2');
    await press.Enter();
    await waitFor(() => expect(replay.requests).toHaveLength(1));

    expect(within(dialog).queryByRole('button', { name: 'Close' })).toBeNull();
    await press.Escape();
    expect(dialog).toBeVisible();
    expect(fapi.client.sessions[0]?.user?.primary_phone_number_id).toBe('idn_home');

    replay.fail('action_blocked', 'Unable to set primary number.');
    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    await waitFor(() =>
      expect(within(row()).getByRole('alert')).toHaveTextContent("This action couldn't be completed."),
    );
  });

  it('waits for a verification factor before opening the dialog', async () => {
    await renderSection(signedIn([HOME, WORK], { verification: { secrets: { password: 'hunter2' } } }));
    demandReverificationOnce('/v1/me');
    const start = holdRequests('post', '/v1/client/sessions/:id/verify');

    await manage(WORK_LABEL, 'Set as primary');
    await waitFor(() => expect(start.requests).toHaveLength(1));
    expect(query.dialog.maybe()).toBeNull();

    start.release();
    expect(await query.text.wait('Enter your current password to continue')).toBeVisible();
  });
});

describe('Removing a number', () => {
  it('verifies the session when the removal demands it, then removes the number', async () => {
    await renderSection(signedIn([HOME, WORK], { verification: { secrets: { password: 'hunter2' } } }));
    demandReverificationOnce('/v1/me/phone_numbers/idn_work');

    await manage(WORK_LABEL, 'Remove phone number');
    const dialog = await query.alertdialog.wait('Remove phone number?');
    await click(within(dialog).getByRole('button', { name: 'Remove' }));

    expect(await query.text.wait('Enter your current password to continue')).toBeVisible();
    await type('hunter2\n', query.labeled('Password'));

    await waitFor(() => expect(listed()).toEqual([HOME_LABEL]));
    expect(query.alertdialog.maybe()).toBeNull();
  });
});
