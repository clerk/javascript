import { waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { click, query, render, type } from '../../../../__tests__/testing';
import { Button } from '../../../../components/button';
import type { MosaicLocalization } from '../../../../localization';
import { MosaicProvider } from '../../../../mosaic-provider';
import { SaveError } from '../../../../utils/errors';
import { useUserProfileEditUsernameController } from '../user-profile-edit-username.controller';
import type { UserProfileEditUsernameDialogProps } from '../user-profile-edit-username.dialog';
import { UserProfileEditUsernameDialog } from '../user-profile-edit-username.dialog';

type ViewProps = Omit<UserProfileEditUsernameDialogProps, 'form'> & {
  onSubmit: (username: string) => Promise<void>;
};

function View({ onSubmit, ...props }: ViewProps) {
  const { form } = useUserProfileEditUsernameController({ username: 'prestonxyz', onSubmit });
  return (
    <UserProfileEditUsernameDialog
      {...props}
      form={form}
    />
  );
}

async function renderView(overrides: Partial<ViewProps> = {}, localization?: MosaicLocalization) {
  const props: ViewProps = {
    open: true,
    onOpenChange: vi.fn(),
    step: 'edit',
    onSubmit: vi.fn(() => Promise.resolve()),
    ...overrides,
  };
  await render(
    <MosaicProvider localization={localization}>
      <View {...props} />
    </MosaicProvider>,
  );
  return props;
}

const usernameField = () => query.labeled('Username');
const saveButton = () => query.button('Save changes');

describe('UserProfileEditUsernameDialog', () => {
  it('renders nothing until the caller opens it', async () => {
    await renderView({ open: false });

    expect(query.dialog.maybe()).toBeNull();
  });

  it('names the dialog and shows the saved username', async () => {
    await renderView();

    expect(query.dialog('Edit username')).toBeInTheDocument();
    expect(usernameField()).toHaveValue('prestonxyz');
  });

  it('opens on the field rather than the corner dismiss', async () => {
    await renderView();

    await waitFor(() => expect(usernameField()).toHaveFocus());
  });

  it('asks to open from the trigger', async () => {
    const props = await renderView({ open: false, trigger: <Button>Edit username</Button> });

    await click(query.button('Edit username'));

    expect(props.onOpenChange).toHaveBeenCalledWith(true, expect.anything());
  });

  it('withholds the save until the value moves, keeping the action reachable', async () => {
    const props = await renderView();

    expect(saveButton()).toHaveAttribute('aria-disabled', 'true');
    await click(saveButton());
    await type('\n', usernameField());

    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('submits from the action and from enter in the field', async () => {
    const props = await renderView({
      onSubmit: vi.fn(() => Promise.reject(new SaveError({ global: { message: 'no' } }))),
    });

    await type('x', usernameField());
    await click(saveButton());
    await waitFor(() => expect(query.alert()).toHaveTextContent('no'));
    await type('\n', usernameField());

    await waitFor(() => expect(props.onSubmit).toHaveBeenCalledTimes(2));
    expect(props.onSubmit).toHaveBeenCalledWith('prestonxyzx');
  });

  it('asks to close from cancel', async () => {
    const props = await renderView();

    await click(query.button('Cancel'));

    expect(props.onOpenChange).toHaveBeenCalledWith(false, expect.anything());
  });

  it('announces a general failure in a negative banner', async () => {
    await renderView({
      onSubmit: () => Promise.reject(new SaveError({ global: { message: 'Your username could not be updated.' } })),
    });

    await type('x', usernameField());
    await click(saveButton());

    const banner = query.alert();
    await waitFor(() => expect(banner).toHaveTextContent('Your username could not be updated.'));
    expect(banner.querySelector('.cl-banner-root')).toHaveAttribute('data-color', 'negative');
    expect(usernameField()).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('shows the translation for the error code on the field, with no banner', async () => {
    await renderView(
      {
        onSubmit: () =>
          Promise.reject(
            new SaveError({
              fields: { username: { code: 'form_identifier_exists', paramName: 'username', message: 'Taken.' } },
            }),
          ),
      },
      { overrides: { 'errors.form_identifier_exists__username': 'Ese nombre de usuario ya existe.' } },
    );

    await type('x', usernameField());
    await click(saveButton());

    await waitFor(() => expect(usernameField()).toHaveAccessibleDescription('Ese nombre de usuario ya existe.'));
    expect(usernameField()).toHaveAttribute('aria-invalid', 'true');
    expect(query.alert().textContent).toBe('');
  });

  it('stays inert while the save runs', async () => {
    const props = await renderView({ onSubmit: vi.fn(() => new Promise<void>(() => {})) });

    await type('x', usernameField());
    await click(saveButton());

    expect(usernameField()).toHaveAttribute('aria-disabled', 'true');
    expect(usernameField()).toHaveAttribute('readonly');
    expect(saveButton()).toHaveAttribute('aria-busy', 'true');
    await click(saveButton());
    expect(props.onSubmit).toHaveBeenCalledOnce();
  });
});
