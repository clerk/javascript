import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { dragFilesOver, dropFiles } from '../../../../__tests__/feature/drag';
import {
  demandReverificationOnce,
  type FakeFapiSeed,
  fapiUrl,
  holdRequests,
  serveFapi,
  worker,
} from '../../../../__tests__/feature/fake-fapi';
import type { FapiAttributeOverrides } from '../../../../__tests__/feature/fapi';
import {
  fapiClient,
  fapiEmailAddress,
  fapiEnterpriseAccount,
  fapiEnvironment,
  fapiSession,
  fapiUser,
} from '../../../../__tests__/feature/fapi';
import { animatedPngFile, imageFile, saveCrop } from '../../../../__tests__/feature/image';
import { renderWithClerk } from '../../../../__tests__/feature/render';
import { clear, click, press, query, type, upload } from '../../../../__tests__/testing';
import { UserProfileProfileSection } from '../user-profile-profile-section';

function signedIn(environment = fapiEnvironment()): FakeFapiSeed {
  const user = fapiUser({
    id: 'user_1',
    first_name: 'Alice',
    last_name: 'Smith',
    email_addresses: [fapiEmailAddress({ id: 'idn_email' })],
  });
  return { environment, client: fapiClient([fapiSession({ id: 'sess_1', user })]) };
}

async function renderSection(seed: FakeFapiSeed = signedIn()) {
  const fapi = serveFapi(seed);
  const view = await renderWithClerk(<UserProfileProfileSection />);
  return { ...view, fapi };
}

function fileInput(container: Element): HTMLInputElement {
  const input = container.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('expected a file input');
  }
  return input;
}

const oversized = () => new File([new Uint8Array(10 * 1000 * 1000 + 1)], 'big.png', { type: 'image/png' });

function withUsername(username: string | null, attribute: FapiAttributeOverrides['username'] = {}): FakeFapiSeed {
  const user = fapiUser({ id: 'user_1', username, email_addresses: [fapiEmailAddress({ id: 'idn_email' })] });
  return {
    environment: fapiEnvironment({ attributes: { username: attribute } }),
    client: fapiClient([fapiSession({ id: 'sess_1', user })]),
  };
}

const profile = () => query.group('Profile');

function failsWith(path: string, error: Record<string, unknown>, status: number) {
  worker.use(http.post(fapiUrl(path), () => HttpResponse.json({ errors: [error] }, { status })));
}

describe('the user profile profile section', () => {
  it('names the section and shows the full name', async () => {
    await renderSection();

    expect(within(query.group('Profile')).getByText('Alice Smith')).toBeInTheDocument();
  });

  it('saves an edited name and closes the dialog', async () => {
    await renderSection();

    await click(query.button('Edit name'));
    const dialog = query.dialog('Edit name');
    await clear(within(dialog).getByLabelText('First name'));
    await type('Alicia', within(dialog).getByLabelText('First name'));
    await clear(within(dialog).getByLabelText('Last name'));
    await type('Jones', within(dialog).getByLabelText('Last name'));
    await click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(query.text('Alicia Jones')).toBeInTheDocument();
  });

  it('puts a last name the server rejects on the last name field', async () => {
    await renderSection();
    failsWith(
      '/v1/me',
      {
        code: 'form_param_format_invalid',
        message: 'Invalid',
        long_message: 'Last name contains invalid characters.',
        meta: { param_name: 'last_name' },
      },
      422,
    );

    await click(query.button('Edit name'));
    const dialog = query.dialog('Edit name');
    await type('!', within(dialog).getByLabelText('Last name'));
    await click(within(dialog).getByRole('button', { name: 'Save changes' }));

    const lastName = within(dialog).getByLabelText('Last name');
    await waitFor(() => expect(lastName).toHaveAccessibleDescription('Last name contains invalid characters.'));
    expect(lastName).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByLabelText('First name')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps Save disabled while a required half of the name is empty', async () => {
    await renderSection(
      signedIn(fapiEnvironment({ attributes: { first_name: { required: true }, last_name: { required: true } } })),
    );

    await click(query.button('Edit name'));
    const dialog = query.dialog('Edit name');
    const save = within(dialog).getByRole('button', { name: 'Save changes' });
    await clear(within(dialog).getByLabelText(/^First name/));
    expect(save).toHaveAttribute('aria-disabled', 'true');
    await type('Alicia', within(dialog).getByLabelText(/^First name/));
    await clear(within(dialog).getByLabelText(/^Last name/));
    expect(save).toHaveAttribute('aria-disabled', 'true');
    await type('Jones', within(dialog).getByLabelText(/^Last name/));
    expect(save).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('leaves the name out when the instance collects neither half of it', async () => {
    await renderSection(
      signedIn(fapiEnvironment({ attributes: { first_name: { enabled: false }, last_name: { enabled: false } } })),
    );

    expect(query.group('Profile')).toBeInTheDocument();
    expect(query.button.maybe('Edit name')).toBeNull();
  });

  it('uploads a picked picture and then offers to change or remove it', async () => {
    const { container } = await renderSection();

    expect(query.button.maybe('Manage profile picture')).toBeNull();
    await upload(fileInput(container), await imageFile('me.png'));
    await saveCrop('Adjust profile picture');

    await click(await query.button.wait('Manage profile picture'));
    expect(query.menuitem('Remove avatar')).toBeInTheDocument();
    expect(query.menuitem('Change avatar').querySelector('svg')).toBeNull();
    expect(query.menuitem('Remove avatar').querySelector('svg')).toBeNull();
    expect(query.menuitem('Remove avatar')).toHaveAttribute('data-color', 'negative');
  });

  it('crops a picked picture to a square before uploading it', async () => {
    const { container } = await renderSection();
    const uploadRequest = holdRequests('post', '/v1/me/profile_image');

    await upload(fileInput(container), await imageFile('me.jpg', { type: 'image/jpeg' }));
    await query.dialog.wait('Adjust profile picture');
    expect(uploadRequest.requests).toHaveLength(0);

    await saveCrop('Adjust profile picture');
    await waitFor(() => expect(uploadRequest.requests).toHaveLength(1));
    const sent = (await uploadRequest.requests[0].formData()).get('file');
    uploadRequest.release();

    if (!(sent instanceof File)) {
      throw new Error('expected an uploaded file');
    }
    expect(sent).toMatchObject({ name: 'me.jpg', type: 'image/jpeg' });
    const image = await createImageBitmap(sent);
    expect([image.width, image.height]).toEqual([100, 100]);
  });

  it('keeps a picked WebP a WebP', async () => {
    const { container } = await renderSection();
    const uploadRequest = holdRequests('post', '/v1/me/profile_image');

    await upload(fileInput(container), await imageFile('me.webp', { type: 'image/webp' }));
    await saveCrop('Adjust profile picture');

    await waitFor(() => expect(uploadRequest.requests).toHaveLength(1));
    expect((await uploadRequest.requests[0].formData()).get('file')).toMatchObject({
      name: 'me.webp',
      type: 'image/webp',
    });
    uploadRequest.release();
  });

  it('says a picture is too large when its crop cannot be saved under the limit, and uploads nothing', async () => {
    const { container } = await renderSection();
    const uploadRequest = holdRequests('post', '/v1/me/profile_image');
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation(callback =>
        callback(new Blob([new Uint8Array(10 * 1000 * 1000 + 1)], { type: 'image/png' })),
      );

    await upload(fileInput(container), await imageFile('me.png'));
    const dialog = await query.dialog.wait('Adjust profile picture');
    await waitFor(() => expect(within(dialog).getByRole('slider', { name: 'Zoom' })).toBeEnabled());
    await click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'File size exceeds the maximum limit of 10MB. Please choose a smaller file.',
      ),
    );
    expect(toBlob).toHaveBeenCalledTimes(3);
    expect(uploadRequest.requests).toHaveLength(0);
    uploadRequest.release();
  });

  it('uploads nothing when the crop is cancelled', async () => {
    const { container } = await renderSection();
    const uploadRequest = holdRequests('post', '/v1/me/profile_image');

    await upload(fileInput(container), await imageFile('me.png'));
    const dialog = await query.dialog.wait('Adjust profile picture');
    await click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(uploadRequest.requests).toHaveLength(0);
    expect(query.button.maybe('Manage profile picture')).toBeNull();
    uploadRequest.release();
  });

  it('keeps the crop open until a pending save finishes', async () => {
    const { container } = await renderSection();
    const uploadRequest = holdRequests('post', '/v1/me/profile_image');
    const encodes: Array<() => void> = [];
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      ...args: Parameters<HTMLCanvasElement['toBlob']>
    ) {
      encodes.push(() => toBlob.apply(this, args));
    });

    await upload(fileInput(container), await imageFile('me.png'));
    const dialog = await query.dialog.wait('Adjust profile picture');
    await waitFor(() => expect(within(dialog).getByRole('slider', { name: 'Zoom' })).toBeEnabled());
    await click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(encodes).toHaveLength(1));

    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await press.Escape();
    expect(dialog).toBeInTheDocument();
    expect(uploadRequest.requests).toHaveLength(0);

    encodes[0]();
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(uploadRequest.requests).toHaveLength(1));
    uploadRequest.release();
  });

  it('shows why a crop failed, and clears it for the next pick', async () => {
    const { container } = await renderSection();
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementationOnce(callback => callback(null));

    await upload(fileInput(container), await imageFile('me.png'));
    const dialog = await query.dialog.wait('Adjust profile picture');
    await waitFor(() => expect(within(dialog).getByRole('slider', { name: 'Zoom' })).toBeEnabled());
    await click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveAttribute('data-open'));

    await click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await upload(fileInput(container), await imageFile('me.png'));
    const next = await query.dialog.wait('Adjust profile picture');
    expect(within(next).getByRole('alert')).not.toHaveAttribute('data-open');
    expect(within(next).getByRole('alert').textContent).toBe('');
  });

  it('uploads a GIF as picked, without cropping it', async () => {
    const { container } = await renderSection();
    const uploadRequest = holdRequests('post', '/v1/me/profile_image');
    const gif = new File(['x'], 'me.gif', { type: 'image/gif' });

    await upload(fileInput(container), gif);

    await waitFor(() => expect(uploadRequest.requests).toHaveLength(1));
    expect(query.dialog.maybe()).toBeNull();
    expect((await uploadRequest.requests[0].formData()).get('file')).toMatchObject({
      name: 'me.gif',
      type: 'image/gif',
    });
    uploadRequest.release();
  });

  it('uploads an animated PNG as picked, without cropping it', async () => {
    const { container } = await renderSection();
    const uploadRequest = holdRequests('post', '/v1/me/profile_image');

    await upload(fileInput(container), await animatedPngFile('me.png'));

    await waitFor(() => expect(uploadRequest.requests).toHaveLength(1));
    expect(query.dialog.maybe()).toBeNull();
    expect((await uploadRequest.requests[0].formData()).get('file')).toMatchObject({
      name: 'me.png',
      type: 'image/png',
    });
    uploadRequest.release();
  });

  it('marks the row while a file is dragged over it and crops the file dropped on it', async () => {
    await renderSection();
    const row = query.text('Profile picture');
    const file = await imageFile('me.png');

    dragFilesOver(row, file);
    expect(row.closest('[data-dragging]')).not.toBeNull();

    dropFiles(row, file);
    expect(row.closest('[data-dragging]')).toBeNull();
    await saveCrop('Adjust profile picture');
    expect(await query.button.wait('Manage profile picture')).toBeInTheDocument();
  });

  it('turns away a dropped file of the wrong type without uploading it', async () => {
    await renderSection();
    const uploadRequest = holdRequests('post', '/v1/me/profile_image');
    const row = query.text('Profile picture');
    const file = new File(['x'], 'notes.pdf', { type: 'application/pdf' });

    dragFilesOver(row, file);
    dropFiles(row, file);

    expect(query.alert()).toBeInTheDocument();
    expect(uploadRequest.requests).toHaveLength(0);
    uploadRequest.release();
  });

  it('says why an upload was refused', async () => {
    const { container } = await renderSection();
    failsWith('/v1/me/profile_image', { code: 'avatar_file_size_exceeded', message: 'Too large' }, 413);

    await upload(fileInput(container), await imageFile('me.png'));
    await saveCrop('Adjust profile picture');

    await waitFor(() =>
      expect(query.alert()).toHaveTextContent(
        'File size exceeds the maximum limit of 10MB. Please choose a smaller file.',
      ),
    );
  });

  it('turns away a file past the size the row advertises without uploading it', async () => {
    const { container } = await renderSection();
    const uploadRequest = holdRequests('post', '/v1/me/profile_image');

    await upload(fileInput(container), oversized());

    expect(query.alert()).toHaveTextContent('File size exceeds the maximum limit of 10MB.');
    expect(uploadRequest.requests).toHaveLength(0);
    uploadRequest.release();
  });

  it('clears the rejection once an acceptable file is picked', async () => {
    const { container } = await renderSection();

    await upload(fileInput(container), oversized());
    expect(query.alert()).toBeInTheDocument();

    await upload(fileInput(container), await imageFile('me.png'));
    await saveCrop('Adjust profile picture');
    await waitFor(() => expect(query.alert.maybe()).toBeNull());
  });

  it('replaces a rejected pick with why removing the picture failed', async () => {
    const { container } = await renderSection();
    await upload(fileInput(container), await imageFile('me.png'));
    await saveCrop('Adjust profile picture');
    await query.button.wait('Manage profile picture');
    await waitFor(() => expect(fileInput(container)).toBeEnabled());

    await upload(fileInput(container), oversized());
    expect(query.alert()).toHaveTextContent('File size exceeds the maximum limit of 10MB.');

    failsWith('/v1/me/profile_image', { code: 'action_blocked', message: 'Blocked' }, 403);
    await click(query.button('Manage profile picture'));
    await click(query.menuitem('Remove avatar'));

    await waitFor(() => expect(query.alert()).toHaveTextContent("This action couldn't be completed."));
  });

  it('hands the name to an active enterprise connection instead of offering to edit it', async () => {
    const user = fapiUser({
      id: 'user_1',
      first_name: 'Alice',
      last_name: 'Smith',
      email_addresses: [fapiEmailAddress({ id: 'idn_primary', email_address: 'alice@acme.co' })],
      enterprise_accounts: [
        fapiEnterpriseAccount({ id: 'eac_1', email_address: 'alice@acme.co' }, { name: 'Acme Corp' }),
      ],
    });
    await renderSection({
      environment: fapiEnvironment({
        user_settings: {
          enterprise_sso: { enabled: true, self_serve_sso: false, self_serve_directory_sync: false },
        },
      }),
      client: fapiClient([fapiSession({ id: 'sess_1', user })]),
    });

    expect(await query.text.wait('Managed by Acme Corp')).toBeInTheDocument();
    expect(query.button.maybe('Edit name')).toBeNull();
  });

  it('shows the newly active account and drops the draft the other one left open', async () => {
    const alice = fapiUser({
      id: 'user_1',
      first_name: 'Alice',
      last_name: 'Smith',
      email_addresses: [fapiEmailAddress({ id: 'idn_alice' })],
    });
    const bob = fapiUser({
      id: 'user_2',
      first_name: 'Bob',
      last_name: 'Jones',
      email_addresses: [fapiEmailAddress({ id: 'idn_bob' })],
    });
    const { clerk } = await renderSection({
      environment: fapiEnvironment(),
      client: fapiClient([fapiSession({ id: 'sess_1', user: alice }), fapiSession({ id: 'sess_2', user: bob })]),
    });

    await click(query.button('Edit name'));
    const dialog = query.dialog('Edit name');
    await clear(within(dialog).getByLabelText('First name'));
    await type('Alicia', within(dialog).getByLabelText('First name'));

    await act(() => clerk.setActive({ session: 'sess_2' }));

    expect(query.dialog.maybe()).toBeNull();
    expect(await query.text.wait('Bob Jones')).toBeInTheDocument();
    expect(query.text.maybe(/Alic/)).toBeNull();
  });

  it('shows the username and saves an edited one', async () => {
    await renderSection(withUsername('alicesmith'));
    expect(profile()).toHaveTextContent('alicesmith');

    await click(within(profile()).getByRole('button', { name: 'Edit username' }));
    const dialog = query.dialog('Edit username');
    await clear(within(dialog).getByLabelText('Username'));
    await type('alicia', within(dialog).getByLabelText('Username'));
    await click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(profile()).toHaveTextContent('alicia');
  });

  it('keeps Save disabled while a required username is empty', async () => {
    await renderSection(withUsername('alicesmith', { required: true }));

    await click(within(profile()).getByRole('button', { name: 'Edit username' }));
    const dialog = query.dialog('Edit username');
    await clear(within(dialog).getByLabelText(/^Username/));

    expect(within(dialog).getByRole('button', { name: 'Save changes' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('tells the user the username length the instance allows', async () => {
    await renderSection({
      ...withUsername('alicesmith'),
      environment: fapiEnvironment({ user_settings: { username_settings: { min_length: 5, max_length: 20 } } }),
    });
    failsWith(
      '/v1/me',
      { code: 'form_username_invalid_length', message: 'Invalid length', meta: { param_name: 'username' } },
      422,
    );

    await click(within(profile()).getByRole('button', { name: 'Edit username' }));
    const dialog = query.dialog('Edit username');
    await type('2', within(dialog).getByLabelText('Username'));
    await click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(within(dialog).getByLabelText('Username')).toHaveAccessibleDescription(
        'Your username must be between 5 and 20 characters long.',
      ),
    );
  });

  it('offers to set a username the user has not picked yet', async () => {
    await renderSection(withUsername(null));

    expect(within(profile()).getByRole('button', { name: 'Add username' })).toBeInTheDocument();
  });

  it('keeps the username dialog open on the error the server names it for', async () => {
    await renderSection(withUsername('alicesmith'));
    worker.use(
      http.post(fapiUrl('/v1/me'), () =>
        HttpResponse.json(
          {
            errors: [
              {
                code: 'form_identifier_exists',
                message: 'Taken',
                long_message: 'That username is taken. Please try another.',
                meta: { param_name: 'username' },
              },
            ],
          },
          { status: 422 },
        ),
      ),
    );

    await click(query.button('Edit username'));
    const dialog = query.dialog('Edit username');
    await type('2', within(dialog).getByLabelText('Username'));
    await click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await within(dialog).findByText('That username is taken. Please try another.')).toBeInTheDocument();
  });

  it('leaves the username out when the instance does not collect it', async () => {
    await renderSection(withUsername('alicesmith', { enabled: false }));

    expect(within(profile()).queryByText('Username')).not.toBeInTheDocument();
  });

  it('shows an immutable username without offering to change it', async () => {
    await renderSection(withUsername('alicesmith', { immutable: true }));

    expect(profile()).toHaveTextContent('alicesmith');
    expect(query.button.maybe('Edit username')).toBeNull();
  });

  it('leaves the username out when it is immutable and was never set', async () => {
    await renderSection(withUsername(null, { immutable: true }));

    expect(within(profile()).queryByText('Username')).not.toBeInTheDocument();
  });
});

describe('username reverification', () => {
  async function renderUsernameNeedingReverification(prepare?: () => void): Promise<{
    fapi: ReturnType<typeof serveFapi>;
  }> {
    const fapi = serveFapi({
      ...withUsername('alicesmith'),
      verification: { secrets: { password: 'hunter2' }, firstFactors: [{ strategy: 'password' }] },
    });
    prepare?.();
    demandReverificationOnce('/v1/me');
    await renderWithClerk(<UserProfileProfileSection />);
    await click(within(profile()).getByRole('button', { name: 'Edit username' }));
    const dialog = query.dialog('Edit username');
    await clear(within(dialog).getByLabelText('Username'));
    await type('alicia', within(dialog).getByLabelText('Username'));
    await click(within(dialog).getByRole('button', { name: 'Save changes' }));
    return { fapi };
  }

  const savedUsername = (fapi: ReturnType<typeof serveFapi>): string | null | undefined =>
    fapi.client.sessions[0]?.user?.username;

  it('asks to verify before saving the username, then saves it', async () => {
    const { fapi } = await renderUsernameNeedingReverification();

    const field = await screen.findByPlaceholderText('Enter your password');
    expect(savedUsername(fapi)).toBe('alicesmith');
    await type('hunter2\n', field);

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(savedUsername(fapi)).toBe('alicia');
    expect(profile()).toHaveTextContent('alicia');
  });

  it('closes without saving when verification is dismissed, and reopens on the saved username', async () => {
    const { fapi } = await renderUsernameNeedingReverification();

    await screen.findByPlaceholderText('Enter your password');
    await press.Escape();

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(savedUsername(fapi)).toBe('alicesmith');
    await click(within(profile()).getByRole('button', { name: 'Edit username' }));
    expect(query.labeled('Username')).toHaveValue('alicesmith');
  });

  it('allows correcting and saving the username after a field error following verification', async () => {
    const updates: Array<ReturnType<typeof holdRequests>> = [];
    let handlers: ReturnType<typeof worker.listHandlers> = [];
    const { fapi } = await renderUsernameNeedingReverification(() => {
      handlers = worker.listHandlers();
      updates.push(holdRequests('post', '/v1/me'));
    });
    const update = updates[0];

    await type('hunter2\n', await screen.findByPlaceholderText('Enter your password'));
    await waitFor(() => expect(update.requests).toHaveLength(1));
    update.fail('form_identifier_exists', 'That username is taken. Please try another.', 'username');

    const field = await query.labeled.wait('Username');
    expect(field).toHaveValue('alicia');
    await waitFor(() => expect(field).toHaveAccessibleDescription(/That username is taken/));
    expect(savedUsername(fapi)).toBe('alicesmith');

    worker.resetHandlers(...handlers);
    await clear(field);
    await type('alicia2', field);
    await click(query.button('Save changes'));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(profile()).toHaveTextContent('alicia2');
    expect(savedUsername(fapi)).toBe('alicia2');
  });

  it('focuses the username field when returning to the form after verifying', async () => {
    const updates: Array<ReturnType<typeof holdRequests>> = [];
    await renderUsernameNeedingReverification(() => {
      updates.push(holdRequests('post', '/v1/me'));
    });
    const update = updates[0];

    await type('hunter2\n', await screen.findByPlaceholderText('Enter your password'));
    await waitFor(() => expect(update.requests).toHaveLength(1));
    update.fail('form_identifier_exists', 'That username is taken. Please try another.', 'username');

    const field = await query.labeled.wait('Username');
    await waitFor(() => expect(field).toHaveFocus());
  });

  it('closes the dialog from the verification error card', async () => {
    const { fapi } = await renderUsernameNeedingReverification(() =>
      holdRequests('post', '/v1/client/sessions/sess_1/verify').fail('some_new_error', 'Nope'),
    );

    expect(await query.text.wait('Something went wrong')).toBeVisible();
    const buttons = query.button.all('Close');
    await click(buttons[buttons.length - 1]);

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(savedUsername(fapi)).toBe('alicesmith');
  });

  it('cancels an in-progress username verification when the active session changes', async () => {
    const fapi = serveFapi({
      environment: fapiEnvironment({ attributes: { username: {} } }),
      client: fapiClient([
        fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1', username: 'alicesmith' }) }),
        fapiSession({ id: 'sess_2', user: fapiUser({ id: 'user_2', username: 'bob' }) }),
      ]),
      verification: { secrets: { password: 'hunter2' }, firstFactors: [{ strategy: 'password' }] },
    });
    demandReverificationOnce('/v1/me');
    const { clerk } = await renderWithClerk(<UserProfileProfileSection />);
    await click(within(profile()).getByRole('button', { name: 'Edit username' }));
    await clear(query.labeled('Username'));
    await type('alicia', query.labeled('Username'));
    await click(query.button('Save changes'));
    await screen.findByPlaceholderText('Enter your password');

    await act(() => clerk.setActive({ session: 'sess_2' }));

    await waitFor(() => expect(query.dialog.maybe()).toBeNull());
    expect(fapi.client.sessions.map(session => session.user.username)).toEqual(['alicesmith', 'bob']);
  });
});
