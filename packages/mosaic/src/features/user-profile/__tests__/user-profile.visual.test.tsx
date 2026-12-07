import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { renderWithClerk } from '../../../__tests__/feature/render';
import { click, query, render, type } from '../../../__tests__/testing';
import { MosaicProvider } from '../../../mosaic-provider';
import { SaveError } from '../../../utils/errors';
import { UserProfile } from '../user-profile';
import { useUserProfileEditNameController } from '../user-profile-profile-section/user-profile-edit-name.controller';
import { UserProfileEditNameDialog } from '../user-profile-profile-section/user-profile-edit-name.dialog';
import { longProfile, serveVisualProfile, shortProfile } from './user-profile.visual.fixtures';

async function renderProfile(profile = shortProfile) {
  serveVisualProfile(profile);
  const { container } = await renderWithClerk(<UserProfile />);
  await query.heading.wait('Profile');
  await query.heading.wait('Email');
  await query.text.wait('Google');
  await Promise.all(Array.from(container.querySelectorAll('img'), image => image.decode()));
  await document.fonts.ready;
  await page.viewport(window.innerWidth, document.documentElement.scrollHeight);
  return container;
}

function FailedEditName() {
  const { form } = useUserProfileEditNameController({
    firstName: 'Alex',
    lastName: 'Morgan',
    onSubmit: () =>
      Promise.reject(
        new SaveError({
          global: { code: 'internal_clerk_error', message: 'Your name could not be updated.' },
          fields: {
            lastName: { code: 'form_param_max_length_exceeded', message: 'Last name must be 64 characters or fewer.' },
          },
        }),
      ),
  });
  return (
    <UserProfileEditNameDialog
      open
      onOpenChange={() => {}}
      form={form}
    />
  );
}

afterEach(() => {
  document.documentElement.style.colorScheme = '';
});

describe('UserProfile visual states', () => {
  it('shows the account page on desktop in light mode', async () => {
    const profile = await renderProfile();

    await expect(page.elementLocator(profile)).toMatchScreenshot('user-profile-account-desktop-light');
  });

  it('shows the account page on desktop in dark mode', async () => {
    document.documentElement.style.colorScheme = 'dark';
    const profile = await renderProfile();

    await expect(page.elementLocator(profile)).toMatchScreenshot('user-profile-account-desktop-dark');
  });

  it('shows long names and several contacts in the narrow account page', async () => {
    await page.viewport(390, 844);
    const profile = await renderProfile(longProfile);
    await screen.findAllByText('alexandria.montgomery@longcompanydomain.example');
    const viewport = profile.querySelector('.cl-profile-content-viewport');
    if (!viewport) {
      throw new Error('User profile content viewport is missing');
    }
    expect(viewport.scrollWidth).toBeLessThanOrEqual(viewport.clientWidth);

    await expect(page.elementLocator(profile)).toMatchScreenshot('user-profile-account-narrow-light');
  });

  it('shows a failed edit with its banner and last name field error', async () => {
    await render(
      <MosaicProvider>
        <FailedEditName />
      </MosaicProvider>,
    );
    await type('x', query.textbox('Last name'));
    await click(query.button('Save changes'));
    await waitFor(() => expect(query.alert()).toHaveTextContent('Your name could not be updated.'));
    expect(query.textbox('Last name')).toHaveAccessibleDescription('Last name must be 64 characters or fewer.');
    await document.fonts.ready;

    await expect(page.elementLocator(query.dialog())).toMatchScreenshot('user-profile-edit-name-error');
  });
});
