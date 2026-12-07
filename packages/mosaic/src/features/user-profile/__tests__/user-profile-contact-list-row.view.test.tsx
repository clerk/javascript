import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { click, query, render } from '../../../__tests__/testing';
import { UserProfileContactListRowView } from '../user-profile-contact-list-row.view';

describe('UserProfileContactListRowView', () => {
  it.each(['email', 'phone'] as const)('hides the menu when no %s action applies', async kind => {
    const onVerify = vi.fn();
    const onSetPrimary = vi.fn();
    const item = { id: 'contact_1', value: 'Contact', isDefault: true, isVerified: true };
    await render(
      <UserProfileContactListRowView
        kind={kind}
        label='Contacts'
        items={[item]}
        onVerify={onVerify}
        onSetPrimary={onSetPrimary}
      />,
    );

    expect(query.button.maybe('Manage Contact')).toBeNull();
  });

  it.each(['email', 'phone'] as const)('marks an unverified %s', async kind => {
    await render(
      <UserProfileContactListRowView
        kind={kind}
        label='Contacts'
        items={[
          { id: 'contact_1', value: 'Verified contact', isDefault: false, isVerified: true },
          { id: 'contact_2', value: 'Pending contact', isDefault: false, isVerified: false },
        ]}
      />,
    );

    expect(query.text.all('Unverified')).toHaveLength(1);
    expect(query.text('Pending contact').parentElement).toHaveTextContent('Unverified');
  });

  it('offers removal when it applies', async () => {
    const onRemove = vi.fn();
    const item = { id: 'contact_1', value: 'Contact', isDefault: false, isVerified: true };
    await render(
      <UserProfileContactListRowView
        kind='phone'
        label='Phones'
        items={[item]}
        onRemove={onRemove}
      />,
    );
    await click(query.button('Manage Contact'));
    expect(screen.queryByRole('menuitem', { name: 'Manage', exact: true })).not.toBeInTheDocument();
    await click(query.menuitem('Remove phone number'));
    expect(onRemove).toHaveBeenCalledExactlyOnceWith(item);
  });
});
