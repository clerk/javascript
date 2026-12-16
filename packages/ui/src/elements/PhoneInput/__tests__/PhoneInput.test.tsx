import { frFR } from '@clerk/localizations';
import { describe, expect, it } from 'vitest';

import { bindCreateFixtures, render, screen } from '@/test/utils';

import { PhoneInput } from '../index';

const { createFixtures } = bindCreateFixtures('SignIn');

describe('PhoneInput', () => {
  it.each([
    { localization: { locale: 'fr-CA' }, placeholder: 'Search country or code', empty: 'No countries found' },
    { localization: frFR, placeholder: 'Rechercher un pays ou un indicatif', empty: 'Aucun pays trouvé' },
    {
      localization: {
        locale: 'fr-CA',
        phoneInput: { searchPlaceholder: 'Chercher un pays ou un indicatif', noResults: 'Aucun résultat' },
      },
      placeholder: 'Chercher un pays ou un indicatif',
      empty: 'Aucun résultat',
    },
  ])('uses "$placeholder" and "$empty" in the country picker', async ({ localization, placeholder, empty }) => {
    const { wrapper, fixtures } = await createFixtures();
    fixtures.options.localization = localization;
    const { userEvent } = render(<PhoneInput />, { wrapper });

    await userEvent.click(screen.getByRole('button'));
    await userEvent.type(await screen.findByPlaceholderText(placeholder), 'zzz');
    expect(await screen.findByText(empty)).toBeVisible();
  });
});
