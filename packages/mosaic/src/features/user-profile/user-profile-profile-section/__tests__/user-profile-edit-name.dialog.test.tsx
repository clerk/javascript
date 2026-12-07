import { waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { clear, click, query, render, type } from '../../../../__tests__/testing';
import { Button } from '../../../../components/button';
import { MosaicProvider } from '../../../../mosaic-provider';
import { SaveError } from '../../../../utils/errors';
import { useUserProfileEditNameController } from '../user-profile-edit-name.controller';
import type { UserProfileEditNameDialogProps, UserProfileEditNameValue } from '../user-profile-edit-name.dialog';
import { UserProfileEditNameDialog } from '../user-profile-edit-name.dialog';

type ViewProps = Omit<UserProfileEditNameDialogProps, 'form'> & {
  onSubmit: (value: UserProfileEditNameValue) => Promise<void>;
};

function View({ onSubmit, ...props }: ViewProps) {
  const { form } = useUserProfileEditNameController({
    firstName: 'Preston',
    lastName: 'Booth',
    firstNameRequired: props.firstNameAttribute?.required,
    lastNameRequired: props.lastNameAttribute?.required,
    onSubmit,
  });
  return (
    <UserProfileEditNameDialog
      {...props}
      form={form}
    />
  );
}

async function renderView(overrides: Partial<ViewProps> = {}) {
  const props: ViewProps = {
    open: true,
    onOpenChange: vi.fn(),
    onSubmit: vi.fn(() => Promise.resolve()),
    ...overrides,
  };
  await render(
    <MosaicProvider>
      <View {...props} />
    </MosaicProvider>,
  );
  return props;
}

const firstNameField = () => query.labeled('First name');
const lastNameField = () => query.labeled('Last name');
const saveButton = () => query.button('Save changes');

describe('UserProfileEditNameDialog', () => {
  it('renders nothing until the caller opens it', async () => {
    await renderView({ open: false });

    expect(query.dialog.maybe()).toBeNull();
  });

  it('names the dialog and shows the saved name', async () => {
    await renderView();

    expect(query.dialog('Edit name')).toBeInTheDocument();
    expect(firstNameField()).toHaveValue('Preston');
    expect(lastNameField()).toHaveValue('Booth');
  });

  it('opens on the first name rather than the corner dismiss', async () => {
    await renderView();

    await waitFor(() => expect(firstNameField()).toHaveFocus());
  });

  it('asks to open from the trigger', async () => {
    const props = await renderView({ open: false, trigger: <Button>Edit name</Button> });

    await click(query.button('Edit name'));

    expect(props.onOpenChange).toHaveBeenCalledWith(true, expect.anything());
  });

  it('withholds the save until the name changes, then submits what was typed', async () => {
    const props = await renderView();
    expect(saveButton()).toHaveAttribute('aria-disabled', 'true');

    await type('x', lastNameField());
    await click(saveButton());

    expect(props.onSubmit).toHaveBeenCalledExactlyOnceWith({ firstName: 'Preston', lastName: 'Boothx' });
  });

  it('renders both fields optional unless told otherwise', async () => {
    await renderView();

    expect(firstNameField()).not.toBeRequired();
    expect(lastNameField()).not.toBeRequired();
  });

  it('holds the submit while a required field is empty', async () => {
    const props = await renderView({ firstNameAttribute: { required: true } });
    expect(firstNameField()).toBeRequired();

    await clear(firstNameField());
    await click(saveButton());

    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('drops a field the instance has disabled, and opens on the one that remains', async () => {
    await renderView({ firstNameAttribute: { enabled: false } });

    expect(query.labeled.maybe('First name')).toBeNull();
    await waitFor(() => expect(lastNameField()).toHaveFocus());
  });

  it('asks to close from cancel', async () => {
    const props = await renderView();

    await click(query.button('Cancel'));

    expect(props.onOpenChange).toHaveBeenCalledWith(false, expect.anything());
  });

  it('announces the failure in a negative banner and marks the blamed field invalid', async () => {
    await renderView({
      onSubmit: () =>
        Promise.reject(
          new SaveError({
            global: { message: 'Your name could not be updated.' },
            fields: { lastName: { message: 'Last name must be 64 characters or fewer.' } },
          }),
        ),
    });

    await type('x', lastNameField());
    await click(saveButton());

    const banner = query.alert();
    await waitFor(() => expect(banner).toHaveTextContent('Your name could not be updated.'));
    expect(banner.querySelector('.cl-banner-root')).toHaveAttribute('data-color', 'negative');
    expect(lastNameField()).toHaveAccessibleDescription('Last name must be 64 characters or fewer.');
    expect(lastNameField()).toHaveAttribute('aria-invalid', 'true');
    expect(firstNameField()).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('leaves the banner empty when only a field is blamed', async () => {
    await renderView({
      onSubmit: () => Promise.reject(new SaveError({ fields: { firstName: { message: 'First name is required.' } } })),
    });

    await type('x', lastNameField());
    await click(saveButton());

    await waitFor(() => expect(firstNameField()).toHaveAttribute('aria-invalid', 'true'));
    expect(firstNameField()).toHaveAccessibleDescription('First name is required.');
    expect(query.alert().textContent).toBe('');
  });

  it('stays inert while the save runs', async () => {
    const props = await renderView({ onSubmit: vi.fn(() => new Promise<void>(() => {})) });

    await type('x', firstNameField());
    await click(saveButton());

    expect(firstNameField()).toHaveAttribute('aria-disabled', 'true');
    expect(firstNameField()).toHaveAttribute('readonly');
    expect(saveButton()).toHaveAttribute('aria-busy', 'true');
    await click(saveButton());
    expect(props.onSubmit).toHaveBeenCalledOnce();
  });
});
